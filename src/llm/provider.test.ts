import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateObject } from 'ai';
import { z } from 'zod';
import { generate, generateBatch, getProviderDisplayName } from './provider.js';
import type { Config } from '../config.js';

vi.mock('ai', () => ({
  generateObject: vi.fn(),
}));

vi.mock('@ai-sdk/google', () => ({
  createGoogleGenerativeAI: vi.fn(() => vi.fn((model: string) => ({ modelId: model, provider: 'google' }))),
}));

vi.mock('@ai-sdk/anthropic', () => ({
  createAnthropic: vi.fn(() => vi.fn((model: string) => ({ modelId: model, provider: 'anthropic' }))),
}));

vi.mock('@ai-sdk/openai', () => ({
  createOpenAI: vi.fn(() => vi.fn((model: string) => ({ modelId: model, provider: 'openai' }))),
}));

vi.mock('../debug/logger.js', () => ({
  debugLogger: {
    llmCall: vi.fn(),
    error: vi.fn(),
  },
}));

const createMockConfig = (overrides: Partial<Config> = {}): Config => ({
  model: 'gpt-4.1-mini',
  provider: 'openai',
  apiKey: 'test-key',
  docsRoot: 'documentation/',
  maxBatchSize: 2,
  outputFormat: 'text',
  timeoutMs: 120000,
  verbose: false,
  dryRun: false,
  debug: false,
  semantic: { enabled: true, threshold: 0.3, topK: 20, dbPath: '.semantic/index.db' },
  skipSemantic: false,
  ...overrides,
});

const TestSchema = z.object({
  result: z.string(),
  count: z.number(),
});

describe('generate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should call generateObject with correct params', async () => {
    vi.mocked(generateObject).mockResolvedValue({
      object: { result: 'success', count: 42 },
      usage: { promptTokens: 100, completionTokens: 20 },
    } as never);

    const config = createMockConfig();
    const result = await generate({
      prompt: 'Test prompt',
      schema: TestSchema,
      config,
      role: 'Test',
    });

    expect(generateObject).toHaveBeenCalledWith(
      expect.objectContaining({
        prompt: 'Test prompt',
        schema: TestSchema,
        temperature: 0,
        maxRetries: 2,
      })
    );
    expect(result.object).toEqual({ result: 'success', count: 42 });
    expect(result.usage).toEqual({ inputTokens: 100, outputTokens: 20 });
  });

  it('should use Google provider when configured', async () => {
    vi.mocked(generateObject).mockResolvedValue({
      object: { result: 'test', count: 1 },
      usage: { promptTokens: 50, completionTokens: 10 },
    } as never);

    const config = createMockConfig({ provider: 'google', model: 'gemini-3-flash' });
    await generate({ prompt: 'test', schema: TestSchema, config });

    expect(generateObject).toHaveBeenCalled();
  });

  it('should use Anthropic provider when configured', async () => {
    vi.mocked(generateObject).mockResolvedValue({
      object: { result: 'test', count: 1 },
      usage: { promptTokens: 50, completionTokens: 10 },
    } as never);

    const config = createMockConfig({ provider: 'anthropic', model: 'claude-haiku-4-5' });
    await generate({ prompt: 'test', schema: TestSchema, config });

    expect(generateObject).toHaveBeenCalled();
  });

  it('should handle missing usage data', async () => {
    vi.mocked(generateObject).mockResolvedValue({
      object: { result: 'test', count: 1 },
      usage: undefined,
    } as never);

    const config = createMockConfig();
    const result = await generate({ prompt: 'test', schema: TestSchema, config });

    expect(result.usage).toEqual({ inputTokens: 0, outputTokens: 0 });
  });
});

describe('generateBatch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should process prompts in batches', async () => {
    let callCount = 0;
    vi.mocked(generateObject).mockImplementation(async () => {
      callCount++;
      return {
        object: { result: `result-${callCount}`, count: callCount },
        usage: { promptTokens: 100, completionTokens: 20 },
      } as never;
    });

    const config = createMockConfig({ maxBatchSize: 2 });
    const prompts = ['prompt1', 'prompt2', 'prompt3'];

    const { results, totalUsage } = await generateBatch(prompts, TestSchema, config, 'Test');

    expect(results).toHaveLength(3);
    expect(results.every(r => r.result !== null)).toBe(true);
    expect(totalUsage.inputTokens).toBe(300);
    expect(totalUsage.outputTokens).toBe(60);
  });

  it('should handle errors in individual prompts', async () => {
    let callCount = 0;
    vi.mocked(generateObject).mockImplementation(async () => {
      callCount++;
      if (callCount === 2) {
        throw new Error('API error');
      }
      return {
        object: { result: `result-${callCount}`, count: callCount },
        usage: { promptTokens: 100, completionTokens: 20 },
      } as never;
    });

    const config = createMockConfig({ maxBatchSize: 5 });
    const prompts = ['prompt1', 'prompt2', 'prompt3'];

    const { results } = await generateBatch(prompts, TestSchema, config);

    expect(results[0].result).not.toBe(null);
    expect(results[1].error).not.toBe(null);
    expect(results[1].error?.message).toBe('API error');
    expect(results[2].result).not.toBe(null);
  });

  it('should return correct indices', async () => {
    vi.mocked(generateObject).mockResolvedValue({
      object: { result: 'test', count: 1 },
      usage: { promptTokens: 100, completionTokens: 20 },
    } as never);

    const config = createMockConfig({ maxBatchSize: 2 });
    const prompts = ['a', 'b', 'c', 'd'];

    const { results } = await generateBatch(prompts, TestSchema, config);

    expect(results.map(r => r.index)).toEqual([0, 1, 2, 3]);
  });

  it('should aggregate usage across batches', async () => {
    vi.mocked(generateObject).mockResolvedValue({
      object: { result: 'test', count: 1 },
      usage: { promptTokens: 100, completionTokens: 20 },
    } as never);

    const config = createMockConfig({ maxBatchSize: 2 });
    const prompts = ['a', 'b', 'c', 'd'];

    const { totalUsage } = await generateBatch(prompts, TestSchema, config);

    expect(totalUsage.inputTokens).toBe(400);
    expect(totalUsage.outputTokens).toBe(80);
  });

  it('should not count usage for failed requests', async () => {
    let callCount = 0;
    vi.mocked(generateObject).mockImplementation(async () => {
      callCount++;
      if (callCount === 2) throw new Error('fail');
      return {
        object: { result: 'test', count: 1 },
        usage: { promptTokens: 100, completionTokens: 20 },
      } as never;
    });

    const config = createMockConfig({ maxBatchSize: 5 });
    const prompts = ['a', 'b', 'c'];

    const { totalUsage } = await generateBatch(prompts, TestSchema, config);

    // Only 2 successful calls
    expect(totalUsage.inputTokens).toBe(200);
    expect(totalUsage.outputTokens).toBe(40);
  });
});

describe('getProviderDisplayName', () => {
  it('should return correct display names', () => {
    expect(getProviderDisplayName('google')).toBe('Google Gemini');
    expect(getProviderDisplayName('anthropic')).toBe('Anthropic Claude');
    expect(getProviderDisplayName('openai')).toBe('OpenAI GPT');
  });
});
