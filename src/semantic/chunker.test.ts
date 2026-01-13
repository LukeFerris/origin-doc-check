import { describe, it, expect } from 'vitest';
import { hashContent, hashFile, chunkDocument, mergeSmallChunks } from './chunker.js';
import type { Chunk } from './types.js';

describe('hashContent', () => {
  it('should generate a 16-character hex hash', () => {
    const hash = hashContent('test content');
    expect(hash).toHaveLength(16);
    expect(hash).toMatch(/^[a-f0-9]+$/);
  });

  it('should generate the same hash for the same content', () => {
    const hash1 = hashContent('identical content');
    const hash2 = hashContent('identical content');
    expect(hash1).toBe(hash2);
  });

  it('should generate different hashes for different content', () => {
    const hash1 = hashContent('content A');
    const hash2 = hashContent('content B');
    expect(hash1).not.toBe(hash2);
  });
});

describe('hashFile', () => {
  it('should generate a 64-character hex hash (full SHA256)', () => {
    const hash = hashFile('file content');
    expect(hash).toHaveLength(64);
    expect(hash).toMatch(/^[a-f0-9]+$/);
  });

  it('should generate the same hash for the same content', () => {
    const hash1 = hashFile('same file');
    const hash2 = hashFile('same file');
    expect(hash1).toBe(hash2);
  });
});

describe('chunkDocument', () => {
  it('should split content by paragraphs (double newlines)', () => {
    const content = 'First paragraph with enough content to meet minimum.\n\nSecond paragraph with enough content to meet minimum.';
    const chunks = chunkDocument(content);

    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks[0].content).toContain('First paragraph');
  });

  it('should return single chunk for small documents', () => {
    const content = 'This is a small document that fits in one chunk and has enough content.';
    const chunks = chunkDocument(content);

    expect(chunks).toHaveLength(1);
    expect(chunks[0].content).toBe(content);
    expect(chunks[0].index).toBe(0);
  });

  it('should generate content hashes for each chunk', () => {
    const content = 'Paragraph one with sufficient length for testing purposes here.\n\nParagraph two with sufficient length for testing purposes here.';
    const chunks = chunkDocument(content);

    for (const chunk of chunks) {
      expect(chunk.contentHash).toHaveLength(16);
      expect(chunk.contentHash).toMatch(/^[a-f0-9]+$/);
    }
  });

  it('should track line numbers', () => {
    const content = 'Line 1\nLine 2\nLine 3\n\nLine 5\nLine 6';
    const chunks = chunkDocument(content, { minChunkLength: 10 });

    expect(chunks[0].startLine).toBe(1);
    expect(chunks[0].endLine).toBeGreaterThan(0);
  });

  it('should respect minChunkLength option', () => {
    const content = 'Short\n\nAnother short\n\nThis is a longer paragraph that should be included.';
    const chunks = chunkDocument(content, { minChunkLength: 20 });

    // Short paragraphs should be merged or excluded
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeGreaterThanOrEqual(20);
    }
  });

  it('should respect maxChunkLength option', () => {
    const content = 'A'.repeat(100) + '\n\n' + 'B'.repeat(100) + '\n\n' + 'C'.repeat(100);
    const chunks = chunkDocument(content, { maxChunkLength: 150, minChunkLength: 50 });

    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(150);
    }
  });

  it('should handle empty content', () => {
    const chunks = chunkDocument('');
    expect(chunks).toHaveLength(0);
  });

  it('should handle whitespace-only content', () => {
    const chunks = chunkDocument('   \n\n   ');
    expect(chunks).toHaveLength(0);
  });

  it('should use custom separator', () => {
    const content = 'Section 1---Section 2---Section 3';
    const chunks = chunkDocument(content, { separator: '---', minChunkLength: 5 });

    expect(chunks.length).toBeGreaterThanOrEqual(1);
  });

  it('should assign sequential indices to chunks', () => {
    const content = 'Para 1 with enough content for minimum.\n\nPara 2 with enough content for minimum.\n\nPara 3 with enough content for minimum.';
    const chunks = chunkDocument(content, { minChunkLength: 20 });

    for (let i = 0; i < chunks.length; i++) {
      expect(chunks[i].index).toBe(i);
    }
  });

  it('should split very long chunks at sentence boundaries', () => {
    // Create a single paragraph that exceeds maxChunkLength with multiple sentences
    const sentences = [
      'This is the first sentence with enough content.',
      'Here is another sentence that adds more length.',
      'Yet another sentence to make this paragraph very long.',
      'And more content to push us over the limit.',
      'Final sentence to ensure we exceed the threshold.',
    ];
    const content = sentences.join(' ');

    const chunks = chunkDocument(content, { maxChunkLength: 100, minChunkLength: 30 });

    // Should be split into multiple chunks
    expect(chunks.length).toBeGreaterThan(1);
    // Each chunk should be under max length
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(100);
    }
  });

  it('should handle splitting when sentences cannot meet minimum length', () => {
    // Content that when split results in chunks below minLength
    const content = 'A. B. C. D. E. F. G. H.';
    const chunks = chunkDocument(content, { maxChunkLength: 10, minChunkLength: 5 });

    // Should handle gracefully
    expect(chunks.length).toBeGreaterThanOrEqual(1);
  });

  it('should preserve original chunk when splitting produces no valid chunks', () => {
    // Single long sentence that cannot be split
    const content = 'A'.repeat(200);
    const chunks = chunkDocument(content, { maxChunkLength: 100, minChunkLength: 50 });

    // Should return at least one chunk
    expect(chunks.length).toBeGreaterThanOrEqual(1);
  });
});

describe('mergeSmallChunks', () => {
  const createTestChunk = (index: number, content: string): Chunk => ({
    index,
    content,
    contentHash: hashContent(content),
    startLine: index * 10 + 1,
    endLine: index * 10 + 5,
  });

  it('should return empty array for empty input', () => {
    const result = mergeSmallChunks([], 50);
    expect(result).toHaveLength(0);
  });

  it('should merge small chunks with next chunk', () => {
    const chunks: Chunk[] = [
      createTestChunk(0, 'Small'), // 5 chars
      createTestChunk(1, 'This is a longer chunk that meets minimum'), // > 20 chars
    ];

    const result = mergeSmallChunks(chunks, 20);

    expect(result).toHaveLength(1);
    expect(result[0].content).toContain('Small');
    expect(result[0].content).toContain('longer chunk');
  });

  it('should not merge chunks that meet minimum length', () => {
    const chunks: Chunk[] = [
      createTestChunk(0, 'This chunk is long enough to stand alone'),
      createTestChunk(1, 'This chunk is also long enough to stand alone'),
    ];

    const result = mergeSmallChunks(chunks, 20);

    expect(result).toHaveLength(2);
  });

  it('should re-index merged chunks', () => {
    const chunks: Chunk[] = [
      createTestChunk(0, 'Short'),
      createTestChunk(1, 'This is long enough'),
      createTestChunk(2, 'Also long enough here'),
    ];

    const result = mergeSmallChunks(chunks, 10);

    for (let i = 0; i < result.length; i++) {
      expect(result[i].index).toBe(i);
    }
  });

  it('should update content hash after merge', () => {
    const chunks: Chunk[] = [
      createTestChunk(0, 'A'),
      createTestChunk(1, 'B'),
    ];

    const result = mergeSmallChunks(chunks, 50);

    expect(result[0].contentHash).toBe(hashContent('A\n\nB'));
  });

  it('should preserve line numbers from original chunks', () => {
    const chunks: Chunk[] = [
      { index: 0, content: 'Small', contentHash: 'abc', startLine: 1, endLine: 3 },
      { index: 1, content: 'Also small', contentHash: 'def', startLine: 5, endLine: 8 },
    ];

    const result = mergeSmallChunks(chunks, 50);

    expect(result[0].startLine).toBe(1);
    expect(result[0].endLine).toBe(8);
  });
});
