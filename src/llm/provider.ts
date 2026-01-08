import { generateObject } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import type { z } from 'zod';
import type { Config } from '../config.js';
import type { LLMProvider, TokenUsage } from '../types.js';
import { debugLogger } from '../debug/logger.js';

/**
 * Result from LLM generation including usage stats
 */
export interface GenerateResult<T> {
  object: T;
  usage: TokenUsage;
}

/**
 * LLM generation options
 */
interface GenerateOptions<T extends z.ZodType> {
  prompt: string;
  schema: T;
  config: Config;
  role?: string; // For debug logging (e.g., 'Scout', 'Factory', 'Judge')
}

/**
 * Create a language model instance based on provider and config
 */
function createModel(config: Config) {
  const { provider, model, apiKey } = config;

  switch (provider) {
    case 'google': {
      const google = createGoogleGenerativeAI({ apiKey });
      return google(model);
    }
    case 'anthropic': {
      const anthropic = createAnthropic({ apiKey });
      return anthropic(model);
    }
    case 'openai': {
      const openai = createOpenAI({ apiKey });
      return openai(model);
    }
    default:
      throw new Error(`Unsupported provider: ${provider}`);
  }
}

/**
 * Generate a structured object from an LLM prompt
 */
export async function generate<T extends z.ZodType>(
  options: GenerateOptions<T>
): Promise<GenerateResult<z.infer<T>>> {
  const { prompt, schema, config, role = 'Unknown' } = options;

  const model = createModel(config);
  const startTime = Date.now();

  const result = await generateObject({
    model,
    schema,
    prompt,
    temperature: 0, // Deterministic output
    maxRetries: 2,
  });

  const durationMs = Date.now() - startTime;
  const usage: TokenUsage = {
    inputTokens: result.usage?.promptTokens ?? 0,
    outputTokens: result.usage?.completionTokens ?? 0,
  };
  debugLogger.llmCall(role, prompt, result.object, durationMs, usage);

  return { object: result.object, usage };
}

/**
 * Result from batch generation including total usage
 */
export interface BatchResult<T> {
  results: Array<{ result: T | null; error: Error | null; index: number }>;
  totalUsage: TokenUsage;
}

/**
 * Generate multiple objects in parallel batches
 */
export async function generateBatch<T extends z.ZodType>(
  prompts: string[],
  schema: T,
  config: Config,
  role?: string
): Promise<BatchResult<z.infer<T>>> {
  const { maxBatchSize } = config;
  const results: Array<{ result: z.infer<T> | null; error: Error | null; index: number }> = [];
  const totalUsage: TokenUsage = { inputTokens: 0, outputTokens: 0 };

  // Process in batches
  for (let i = 0; i < prompts.length; i += maxBatchSize) {
    const batch = prompts.slice(i, i + maxBatchSize);
    const batchPromises = batch.map(async (prompt, batchIndex) => {
      const index = i + batchIndex;
      try {
        const { object, usage } = await generate({ prompt, schema, config, role: role ? `${role}[${index}]` : undefined });
        return { result: object, error: null, index, usage };
      } catch (error) {
        debugLogger.error(role ? `${role}[${index}]` : `Batch[${index}]`, error as Error);
        return { result: null, error: error as Error, index, usage: null };
      }
    });

    const batchResults = await Promise.all(batchPromises);
    for (const br of batchResults) {
      results.push({ result: br.result, error: br.error, index: br.index });
      if (br.usage) {
        totalUsage.inputTokens += br.usage.inputTokens;
        totalUsage.outputTokens += br.usage.outputTokens;
      }
    }
  }

  return { results, totalUsage };
}

/**
 * Get provider display name
 */
export function getProviderDisplayName(provider: LLMProvider): string {
  switch (provider) {
    case 'google': return 'Google Gemini';
    case 'anthropic': return 'Anthropic Claude';
    case 'openai': return 'OpenAI GPT';
  }
}
