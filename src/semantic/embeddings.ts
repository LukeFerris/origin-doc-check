import { embed, embedMany } from 'ai';
import { openai } from '@ai-sdk/openai';
import type { EmbeddingResult, BatchEmbeddingResult } from './types.js';

const EMBEDDING_MODEL = 'text-embedding-3-small';
const EMBEDDING_DIMENSIONS = 512;
const MAX_BATCH_SIZE = 2048; // OpenAI limit

/**
 * Get the OpenAI API key from environment
 * Required for embeddings regardless of main LLM provider
 */
export function getEmbeddingApiKey(): string {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'OPENAI_API_KEY environment variable is required for semantic search. ' +
      'Set it in your .env file or environment.'
    );
  }
  return apiKey;
}

/**
 * Check if OpenAI API key is available
 */
export function hasEmbeddingApiKey(): boolean {
  return !!process.env.OPENAI_API_KEY;
}

/**
 * Create the embedding model with reduced dimensions
 */
function createEmbeddingModel() {
  return openai.embedding(EMBEDDING_MODEL, {
    dimensions: EMBEDDING_DIMENSIONS,
  });
}

/**
 * Generate embedding for a single text chunk
 * Uses text-embedding-3-small with 512 dimensions
 */
export async function embedText(text: string): Promise<EmbeddingResult> {
  const model = createEmbeddingModel();

  const result = await embed({
    model,
    value: text,
  });

  return {
    embedding: result.embedding,
    tokenCount: result.usage?.tokens ?? 0,
  };
}

/**
 * Generate embeddings for multiple text chunks
 * Handles batching internally (max 2048 texts per batch)
 */
export async function embedTexts(texts: string[]): Promise<BatchEmbeddingResult> {
  if (texts.length === 0) {
    return { embeddings: [], totalTokens: 0 };
  }

  const model = createEmbeddingModel();
  const allEmbeddings: number[][] = [];
  let totalTokens = 0;

  // Process in batches
  for (let i = 0; i < texts.length; i += MAX_BATCH_SIZE) {
    const batch = texts.slice(i, i + MAX_BATCH_SIZE);

    const result = await embedMany({
      model,
      values: batch,
    });

    allEmbeddings.push(...result.embeddings);
    totalTokens += result.usage?.tokens ?? 0;
  }

  return {
    embeddings: allEmbeddings,
    totalTokens,
  };
}

/**
 * Convert number array to Float32Array for SQLite vec storage
 */
export function toFloat32Array(embedding: number[]): Float32Array {
  return new Float32Array(embedding);
}

/**
 * Get embedding dimensions
 */
export function getEmbeddingDimensions(): number {
  return EMBEDDING_DIMENSIONS;
}

/**
 * Get embedding model name
 */
export function getEmbeddingModelName(): string {
  return `${EMBEDDING_MODEL}:${EMBEDDING_DIMENSIONS}d`;
}
