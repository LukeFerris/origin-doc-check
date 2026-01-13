import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getProviderForModel,
  getApiKeyEnvVar,
  loadConfig,
  getSupportedModels,
  getCostConfig,
} from './config.js';

describe('getProviderForModel', () => {
  it('should return google for gemini models', () => {
    expect(getProviderForModel('gemini-3-flash')).toBe('google');
    expect(getProviderForModel('gemini-3-pro')).toBe('google');
    expect(getProviderForModel('gemini-2.0-flash')).toBe('google');
  });

  it('should return anthropic for claude models', () => {
    expect(getProviderForModel('claude-opus-4-5')).toBe('anthropic');
    expect(getProviderForModel('claude-sonnet-4-5')).toBe('anthropic');
    expect(getProviderForModel('claude-haiku-4-5')).toBe('anthropic');
  });

  it('should return openai for gpt models', () => {
    expect(getProviderForModel('gpt-5.2')).toBe('openai');
    expect(getProviderForModel('gpt-5.1')).toBe('openai');
    expect(getProviderForModel('gpt-5-mini')).toBe('openai');
    expect(getProviderForModel('gpt-4.1')).toBe('openai');
    expect(getProviderForModel('gpt-4.1-mini')).toBe('openai');
  });

  it('should use prefix matching for unknown variants', () => {
    expect(getProviderForModel('gemini-future')).toBe('google');
    expect(getProviderForModel('claude-future')).toBe('anthropic');
    expect(getProviderForModel('gpt-future')).toBe('openai');
  });

  it('should throw for completely unknown models', () => {
    expect(() => getProviderForModel('unknown-model')).toThrow('Unknown model');
    expect(() => getProviderForModel('llama-3')).toThrow('Unknown model');
  });
});

describe('getApiKeyEnvVar', () => {
  it('should return correct env var for each provider', () => {
    expect(getApiKeyEnvVar('google')).toBe('GOOGLE_API_KEY');
    expect(getApiKeyEnvVar('anthropic')).toBe('ANTHROPIC_API_KEY');
    expect(getApiKeyEnvVar('openai')).toBe('OPENAI_API_KEY');
  });
});

describe('getSupportedModels', () => {
  it('should return array of supported model names', () => {
    const models = getSupportedModels();
    expect(Array.isArray(models)).toBe(true);
    expect(models.length).toBeGreaterThan(0);
    expect(models).toContain('gemini-3-flash');
    expect(models).toContain('claude-opus-4-5');
    expect(models).toContain('gpt-4.1-mini');
  });
});

describe('getCostConfig', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should return undefined costs when env vars not set', () => {
    delete process.env.COST_INPUT_gpt_4_1_mini;
    delete process.env.COST_OUTPUT_gpt_4_1_mini;

    const config = getCostConfig('gpt-4.1-mini');
    expect(config.input).toBeUndefined();
    expect(config.output).toBeUndefined();
  });

  it('should parse cost values from env vars', () => {
    // Note: only dashes are replaced with underscores, dots remain
    process.env['COST_INPUT_gpt_4.1_mini'] = '0.15';
    process.env['COST_OUTPUT_gpt_4.1_mini'] = '0.60';

    const config = getCostConfig('gpt-4.1-mini');
    expect(config.input).toBe(0.15);
    expect(config.output).toBe(0.60);
  });

  it('should normalize model name (replace dashes with underscores)', () => {
    process.env.COST_INPUT_gemini_3_flash = '0.10';
    process.env.COST_OUTPUT_gemini_3_flash = '0.40';

    const config = getCostConfig('gemini-3-flash');
    expect(config.input).toBe(0.10);
    expect(config.output).toBe(0.40);
  });

  it('should return undefined for invalid float values', () => {
    process.env.COST_INPUT_gpt_4_1_mini = 'not-a-number';
    process.env.COST_OUTPUT_gpt_4_1_mini = 'also-not-a-number';

    const config = getCostConfig('gpt-4.1-mini');
    expect(config.input).toBeUndefined();
    expect(config.output).toBeUndefined();
  });
});

describe('loadConfig', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
    // Clear all API keys
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    delete process.env.LLM_MODEL;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should auto-detect OpenAI when OPENAI_API_KEY is set', () => {
    process.env.OPENAI_API_KEY = 'test-key';

    const config = loadConfig();
    expect(config.model).toBe('gpt-4.1-mini');
    expect(config.provider).toBe('openai');
    expect(config.apiKey).toBe('test-key');
  });

  it('should auto-detect Anthropic when only ANTHROPIC_API_KEY is set', () => {
    process.env.ANTHROPIC_API_KEY = 'test-anthropic-key';

    const config = loadConfig();
    expect(config.model).toBe('claude-haiku-4-5');
    expect(config.provider).toBe('anthropic');
    expect(config.apiKey).toBe('test-anthropic-key');
  });

  it('should auto-detect Google when only GOOGLE_API_KEY is set', () => {
    process.env.GOOGLE_API_KEY = 'test-google-key';

    const config = loadConfig();
    expect(config.model).toBe('gemini-3-flash');
    expect(config.provider).toBe('google');
    expect(config.apiKey).toBe('test-google-key');
  });

  it('should prefer OpenAI when multiple keys are set', () => {
    process.env.OPENAI_API_KEY = 'openai-key';
    process.env.ANTHROPIC_API_KEY = 'anthropic-key';
    process.env.GOOGLE_API_KEY = 'google-key';

    const config = loadConfig();
    expect(config.provider).toBe('openai');
  });

  it('should use CLI model option over env var', () => {
    process.env.OPENAI_API_KEY = 'test-key';
    process.env.LLM_MODEL = 'gpt-5-mini';

    const config = loadConfig({ model: 'gpt-4.1' });
    expect(config.model).toBe('gpt-4.1');
  });

  it('should use env var model when CLI option not provided', () => {
    process.env.OPENAI_API_KEY = 'test-key';
    process.env.LLM_MODEL = 'gpt-5-mini';

    const config = loadConfig();
    expect(config.model).toBe('gpt-5-mini');
  });

  it('should throw when no API key is available', () => {
    expect(() => loadConfig()).toThrow('Missing API key');
  });

  it('should throw when API key for selected model is missing', () => {
    process.env.GOOGLE_API_KEY = 'google-key';

    expect(() => loadConfig({ model: 'gpt-4.1-mini' })).toThrow('OPENAI_API_KEY');
  });

  it('should use default config values', () => {
    process.env.OPENAI_API_KEY = 'test-key';

    const config = loadConfig();
    expect(config.docsRoot).toBe('documentation/');
    expect(config.maxBatchSize).toBe(30);
    expect(config.outputFormat).toBe('text');
    expect(config.timeoutMs).toBe(120000);
    expect(config.verbose).toBe(false);
    expect(config.dryRun).toBe(false);
    expect(config.debug).toBe(false);
  });

  it('should apply CLI options', () => {
    process.env.OPENAI_API_KEY = 'test-key';

    const config = loadConfig({
      docsRoot: 'docs/',
      maxBatchSize: 50,
      output: 'json',
      timeout: 60000,
      verbose: true,
      dryRun: true,
      debug: true,
      commitMsgFile: '/path/to/msg',
    });

    expect(config.docsRoot).toBe('docs/');
    expect(config.maxBatchSize).toBe(50);
    expect(config.outputFormat).toBe('json');
    expect(config.timeoutMs).toBe(60000);
    expect(config.verbose).toBe(true);
    expect(config.dryRun).toBe(true);
    expect(config.debug).toBe(true);
    expect(config.commitMsgFile).toBe('/path/to/msg');
  });

  it('should parse integer env vars with defaults', () => {
    process.env.OPENAI_API_KEY = 'test-key';
    process.env.MAX_BATCH_SIZE = '100';
    process.env.TIMEOUT_MS = '30000';

    const config = loadConfig();
    expect(config.maxBatchSize).toBe(100);
    expect(config.timeoutMs).toBe(30000);
  });

  it('should use defaults for invalid integer env vars', () => {
    process.env.OPENAI_API_KEY = 'test-key';
    process.env.MAX_BATCH_SIZE = 'not-a-number';
    process.env.TIMEOUT_MS = 'invalid';

    const config = loadConfig();
    expect(config.maxBatchSize).toBe(30);
    expect(config.timeoutMs).toBe(120000);
  });

  it('should configure semantic options', () => {
    process.env.OPENAI_API_KEY = 'test-key';
    process.env.SEMANTIC_THRESHOLD = '0.5';
    process.env.SEMANTIC_TOP_K = '10';

    const config = loadConfig();
    expect(config.semantic.threshold).toBe(0.5);
    expect(config.semantic.topK).toBe(10);
  });

  it('should apply CLI semantic options over env vars', () => {
    process.env.OPENAI_API_KEY = 'test-key';
    process.env.SEMANTIC_THRESHOLD = '0.5';

    const config = loadConfig({ similarityThreshold: 0.8, topK: 15 });
    expect(config.semantic.threshold).toBe(0.8);
    expect(config.semantic.topK).toBe(15);
  });

  it('should handle skipSemantic option', () => {
    process.env.OPENAI_API_KEY = 'test-key';

    const config = loadConfig({ skipSemantic: true });
    expect(config.skipSemantic).toBe(true);
  });

  it('should handle SEMANTIC_SKIP env var', () => {
    process.env.OPENAI_API_KEY = 'test-key';
    process.env.SEMANTIC_SKIP = 'true';

    const config = loadConfig();
    expect(config.skipSemantic).toBe(true);
    expect(config.semantic.enabled).toBe(false);
  });
});
