import { createHash } from 'crypto';
import type { Chunk, ChunkOptions } from './types.js';

const DEFAULT_MIN_CHUNK_LENGTH = 50;
const DEFAULT_MAX_CHUNK_LENGTH = 2000;
const DEFAULT_SEPARATOR = '\n\n';

/**
 * Generate a stable hash for chunk content
 */
export function hashContent(content: string): string {
  return createHash('sha256').update(content).digest('hex').slice(0, 16);
}

/**
 * Generate a stable hash for file content
 */
export function hashFile(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

/**
 * Split document content into chunks based on paragraph boundaries
 */
export function chunkDocument(content: string, options: ChunkOptions = {}): Chunk[] {
  const minLength = options.minChunkLength ?? DEFAULT_MIN_CHUNK_LENGTH;
  const maxLength = options.maxChunkLength ?? DEFAULT_MAX_CHUNK_LENGTH;
  const separator = options.separator ?? DEFAULT_SEPARATOR;

  // Split on double newlines (paragraphs)
  const rawParagraphs = content.split(separator);

  const chunks: Chunk[] = [];
  let currentChunk = '';
  let currentStartLine = 1;
  let lineNumber = 1;

  for (const paragraph of rawParagraphs) {
    const paragraphLines = paragraph.split('\n').length;

    // If adding this paragraph would exceed max length, finalize current chunk
    if (currentChunk && (currentChunk.length + paragraph.length + 2 > maxLength)) {
      if (currentChunk.length >= minLength) {
        chunks.push(createChunk(chunks.length, currentChunk.trim(), currentStartLine, lineNumber - 1));
      }
      currentChunk = '';
      currentStartLine = lineNumber;
    }

    // Add paragraph to current chunk
    if (currentChunk) {
      currentChunk += separator + paragraph;
    } else {
      currentChunk = paragraph;
      currentStartLine = lineNumber;
    }

    lineNumber += paragraphLines + 1; // +1 for the separator
  }

  // Add final chunk if it meets minimum length
  if (currentChunk.trim().length >= minLength) {
    chunks.push(createChunk(chunks.length, currentChunk.trim(), currentStartLine, lineNumber - 1));
  }

  // If no chunks were created (document too small), create one chunk from entire content
  if (chunks.length === 0 && content.trim().length > 0) {
    chunks.push(createChunk(0, content.trim(), 1, content.split('\n').length));
  }

  // Handle very long chunks by splitting at sentence boundaries
  return chunks.flatMap((chunk, idx) => {
    if (chunk.content.length <= maxLength) {
      return [chunk];
    }
    return splitLongChunk(chunk, maxLength, minLength, idx);
  }).map((chunk, idx) => ({ ...chunk, index: idx }));
}

/**
 * Create a chunk object with hash
 */
function createChunk(index: number, content: string, startLine: number, endLine: number): Chunk {
  return {
    index,
    content,
    contentHash: hashContent(content),
    startLine,
    endLine,
  };
}

/**
 * Split a long chunk at sentence boundaries
 */
function splitLongChunk(chunk: Chunk, maxLength: number, minLength: number, baseIndex: number): Chunk[] {
  const sentences = chunk.content.split(/(?<=[.!?])\s+/);
  const result: Chunk[] = [];

  let current = '';
  let currentStart = chunk.startLine;
  let lineOffset = 0;

  for (const sentence of sentences) {
    if (current.length + sentence.length + 1 > maxLength && current.length >= minLength) {
      const lines = current.split('\n').length;
      result.push(createChunk(baseIndex + result.length, current.trim(), currentStart, currentStart + lines - 1));
      current = '';
      currentStart = chunk.startLine + lineOffset;
    }

    current = current ? current + ' ' + sentence : sentence;
    lineOffset += sentence.split('\n').length;
  }

  if (current.trim().length >= minLength) {
    const lines = current.split('\n').length;
    result.push(createChunk(baseIndex + result.length, current.trim(), currentStart, currentStart + lines - 1));
  }

  return result.length > 0 ? result : [chunk];
}

/**
 * Merge small consecutive chunks to meet minimum length
 */
export function mergeSmallChunks(chunks: Chunk[], minLength: number): Chunk[] {
  if (chunks.length === 0) return [];

  const result: Chunk[] = [];
  let current = chunks[0];

  for (let i = 1; i < chunks.length; i++) {
    const next = chunks[i];

    if (current.content.length < minLength) {
      // Merge with next chunk
      current = {
        index: current.index,
        content: current.content + '\n\n' + next.content,
        contentHash: hashContent(current.content + '\n\n' + next.content),
        startLine: current.startLine,
        endLine: next.endLine,
      };
    } else {
      result.push(current);
      current = next;
    }
  }

  result.push(current);

  // Re-index chunks
  return result.map((chunk, idx) => ({ ...chunk, index: idx }));
}
