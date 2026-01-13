import { z } from 'zod';
import type { LLMProvider, OutputFormat } from './types.js';

/**
 * Supported models mapped to their providers
 */
const MODEL_PROVIDER_MAP: Record<string, LLMProvider> = {
  // Google Gemini
  'gemini-3-flash': 'google',
  'gemini-3-pro': 'google',
  'gemini-2.0-flash': 'google',
  // Anthropic Claude
  'claude-opus-4-5': 'anthropic',
  'claude-sonnet-4-5': 'anthropic',
  'claude-haiku-4-5': 'anthropic',
  // OpenAI GPT
  'gpt-5.2': 'openai',
  'gpt-5.1': 'openai',
  'gpt-5-mini': 'openai',
  'gpt-4.1': 'openai',
  'gpt-4.1-mini': 'openai',
};

/**
 * Get the provider for a given model
 */
export function getProviderForModel(model: string): LLMProvider {
  const provider = MODEL_PROVIDER_MAP[model];
  if (!provider) {
    // Try prefix matching for flexibility
    if (model.startsWith('gemini-')) return 'google';
    if (model.startsWith('claude-')) return 'anthropic';
    if (model.startsWith('gpt-')) return 'openai';
    throw new Error(`Unknown model: ${model}. Supported models: ${Object.keys(MODEL_PROVIDER_MAP).join(', ')}`);
  }
  return provider;
}

/**
 * Get the API key environment variable name for a provider
 */
export function getApiKeyEnvVar(provider: LLMProvider): string {
  switch (provider) {
    case 'google': return 'GOOGLE_API_KEY';
    case 'anthropic': return 'ANTHROPIC_API_KEY';
    case 'openai': return 'OPENAI_API_KEY';
  }
}

/**
 * Semantic search configuration schema
 */
const SemanticConfigSchema = z.object({
  enabled: z.boolean().default(true),
  threshold: z.number().min(0).max(1).default(0.3),
  topK: z.number().int().positive().default(20),
  dbPath: z.string().default('.semantic/index.db'),
});

/**
 * Configuration schema
 */
const ConfigSchema = z.object({
  model: z.string(),  // Default is computed dynamically based on available API keys
  docsRoot: z.string().default('documentation/'),
  maxBatchSize: z.number().int().positive().default(30),
  outputFormat: z.enum(['text', 'json']).default('text'),
  timeoutMs: z.number().int().positive().default(120000),
  verbose: z.boolean().default(false),
  dryRun: z.boolean().default(false),
  debug: z.boolean().default(false),
  commitMsgFile: z.string().optional(),  // Path to commit message file (from commit-msg hook $1)
  semantic: SemanticConfigSchema.default({}),
  skipSemantic: z.boolean().default(false),
});

export type Config = z.infer<typeof ConfigSchema> & {
  provider: LLMProvider;
  apiKey: string;
};

/**
 * CLI options that can override config
 */
export interface CLIOptions {
  model?: string;
  docsRoot?: string;
  maxBatchSize?: number;
  output?: OutputFormat;
  timeout?: number;
  verbose?: boolean;
  dryRun?: boolean;
  debug?: boolean;
  commitMsgFile?: string;  // Path to commit message file (from commit-msg hook $1)
  similarityThreshold?: number;
  topK?: number;
  skipSemantic?: boolean;
}

/**
 * Auto-detect the best default model based on available API keys
 */
function getDefaultModel(): string {
  // Check for available API keys in preference order
  if (process.env.OPENAI_API_KEY) return 'gpt-4.1-mini';
  if (process.env.ANTHROPIC_API_KEY) return 'claude-haiku-4-5';
  if (process.env.GOOGLE_API_KEY) return 'gemini-3-flash';

  // No API key found - return a default, error will be thrown later
  return 'gpt-4.1-mini';
}

/**
 * Load and validate configuration from environment and CLI options
 */
export function loadConfig(cliOptions: CLIOptions = {}): Config {
  // Determine model: CLI > env var > auto-detect from available API keys
  const model = cliOptions.model ?? process.env.LLM_MODEL ?? getDefaultModel();

  // Build raw config from env vars and CLI options
  const rawConfig = {
    model,
    docsRoot: cliOptions.docsRoot ?? process.env.DOCS_ROOT ?? 'documentation/',
    maxBatchSize: cliOptions.maxBatchSize ?? parseIntEnv('MAX_BATCH_SIZE', 30),
    outputFormat: cliOptions.output ?? (process.env.OUTPUT_FORMAT as OutputFormat) ?? 'text',
    timeoutMs: cliOptions.timeout ?? parseIntEnv('TIMEOUT_MS', 120000),
    verbose: cliOptions.verbose ?? process.env.VERBOSE === 'true',
    dryRun: cliOptions.dryRun ?? false,
    debug: cliOptions.debug ?? process.env.DEBUG === 'true',
    commitMsgFile: cliOptions.commitMsgFile,
    semantic: {
      enabled: process.env.SEMANTIC_SKIP !== 'true',
      threshold: cliOptions.similarityThreshold ?? parseFloatEnv('SEMANTIC_THRESHOLD') ?? 0.3,
      topK: cliOptions.topK ?? parseIntEnv('SEMANTIC_TOP_K', 20),
      dbPath: '.semantic/index.db',
    },
    skipSemantic: cliOptions.skipSemantic ?? process.env.SEMANTIC_SKIP === 'true',
  };

  // Validate with zod
  const parsed = ConfigSchema.parse(rawConfig);

  // Determine provider from model
  const provider = getProviderForModel(parsed.model);

  // Get API key for provider
  const apiKeyEnvVar = getApiKeyEnvVar(provider);
  const apiKey = process.env[apiKeyEnvVar];

  if (!apiKey) {
    throw new Error(
      `Missing API key: ${apiKeyEnvVar} environment variable is required for model ${parsed.model}`
    );
  }

  return {
    ...parsed,
    provider,
    apiKey,
  };
}

/**
 * Parse integer from environment variable with default
 */
function parseIntEnv(name: string, defaultValue: number): number {
  const value = process.env[name];
  if (!value) return defaultValue;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * Get list of supported models
 */
export function getSupportedModels(): string[] {
  return Object.keys(MODEL_PROVIDER_MAP);
}

/**
 * Cost configuration for a model (per million tokens)
 */
export interface CostConfig {
  input?: number;
  output?: number;
}

/**
 * Get cost configuration for a model from environment variables.
 * Looks for COST_INPUT_<model> and COST_OUTPUT_<model> where
 * dashes in model name are replaced with underscores.
 */
export function getCostConfig(model: string): CostConfig {
  const normalizedModel = model.replaceAll('-', '_');
  const inputKey = `COST_INPUT_${normalizedModel}`;
  const outputKey = `COST_OUTPUT_${normalizedModel}`;

  const inputCost = parseFloatEnv(inputKey);
  const outputCost = parseFloatEnv(outputKey);

  return {
    input: inputCost,
    output: outputCost,
  };
}

/**
 * Parse float from environment variable, returns undefined if not set or invalid
 */
function parseFloatEnv(name: string): number | undefined {
  const value = process.env[name];
  if (!value) return undefined;
  const parsed = Number.parseFloat(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}
