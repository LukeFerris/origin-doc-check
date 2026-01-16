import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { existsSync, rmSync, mkdirSync } from 'fs';
import { join } from 'path';
import {
  searchDocuments,
  filterRelevantDocs,
  isDocumentIndexed,
  getIndexedDocumentCount,
} from './search.js';
import {
  initDatabase,
  insertDocument,
  insertChunk,
  insertEmbedding,
} from './db.js';
import { embedText } from './embeddings.js';
import type { DocFile } from '../types.js';

vi.mock('./embeddings.js', () => ({
  embedText: vi.fn(),
  toFloat32Array: vi.fn((arr: number[]) => new Float32Array(arr)),
}));

const TEST_DB_DIR = join(process.cwd(), '.test-search');
const TEST_DB_PATH = join(TEST_DB_DIR, 'test-index.db');

describe('Search', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (existsSync(TEST_DB_DIR)) {
      rmSync(TEST_DB_DIR, { recursive: true });
    }
    mkdirSync(TEST_DB_DIR, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(TEST_DB_DIR)) {
      rmSync(TEST_DB_DIR, { recursive: true });
    }
  });

  describe('searchDocuments', () => {
    it('should return results ordered by similarity', async () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      // Insert documents with chunks and embeddings
      const doc1Id = insertDocument(semanticDb.db, 'docs/api.md', 'hash1');
      const doc2Id = insertDocument(semanticDb.db, 'docs/guide.md', 'hash2');

      const chunk1Id = insertChunk(semanticDb.db, doc1Id, 0, 'chash1', 'API documentation content');
      const chunk2Id = insertChunk(semanticDb.db, doc2Id, 0, 'chash2', 'Guide documentation content');

      // Create embeddings with different directions for cosine similarity
      const emb1 = new Float32Array(512);
      const emb2 = new Float32Array(512);
      for (let i = 0; i < 512; i++) {
        emb1[i] = i < 256 ? 1 : 0; // First half positive
        emb2[i] = i >= 256 ? 1 : 0; // Second half positive
      }

      insertEmbedding(semanticDb.db, chunk1Id, emb1);
      insertEmbedding(semanticDb.db, chunk2Id, emb2);

      // Query with embedding similar to emb1
      const queryEmb = new Array(512);
      for (let i = 0; i < 512; i++) {
        queryEmb[i] = i < 256 ? 1 : 0;
      }

      vi.mocked(embedText).mockResolvedValue({
        embedding: queryEmb,
        tokenCount: 5,
      });

      const { results } = await searchDocuments('API query', semanticDb, { threshold: 0 });

      expect(results.length).toBeGreaterThan(0);
      // First result should be api.md (most similar)
      expect(results[0].docPath).toBe('docs/api.md');

      semanticDb.close();
    });

    it('should filter results below threshold', async () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const docId = insertDocument(semanticDb.db, 'docs/test.md', 'hash');
      const chunkId = insertChunk(semanticDb.db, docId, 0, 'chash', 'content');

      // Create embedding pointing in one direction
      const emb = new Float32Array(512);
      for (let i = 0; i < 512; i++) emb[i] = i < 256 ? 1 : 0;
      insertEmbedding(semanticDb.db, chunkId, emb);

      // Query with orthogonal embedding (low similarity)
      const queryEmb = new Array(512);
      for (let i = 0; i < 512; i++) queryEmb[i] = i >= 256 ? 1 : 0;

      vi.mocked(embedText).mockResolvedValue({
        embedding: queryEmb,
        tokenCount: 5,
      });

      const { results } = await searchDocuments('query', semanticDb, { threshold: 0.9 });

      expect(results).toHaveLength(0);

      semanticDb.close();
    });

    it('should respect topK limit', async () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      // Create multiple documents
      for (let i = 0; i < 5; i++) {
        const docId = insertDocument(semanticDb.db, `docs/file${i}.md`, `hash${i}`);
        const chunkId = insertChunk(semanticDb.db, docId, 0, `chash${i}`, `content ${i}`);
        const emb = new Float32Array(512).fill(0.1 * (i + 1));
        insertEmbedding(semanticDb.db, chunkId, emb);
      }

      vi.mocked(embedText).mockResolvedValue({
        embedding: new Array(512).fill(0.5),
        tokenCount: 5,
      });

      const { results } = await searchDocuments('query', semanticDb, { topK: 3, threshold: 0 });

      expect(results.length).toBeLessThanOrEqual(3);

      semanticDb.close();
    });

    it('should aggregate multiple chunks per document', async () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const docId = insertDocument(semanticDb.db, 'docs/test.md', 'hash');

      // Insert multiple chunks for same document
      const chunk1Id = insertChunk(semanticDb.db, docId, 0, 'ch1', 'chunk 1 content');
      const chunk2Id = insertChunk(semanticDb.db, docId, 1, 'ch2', 'chunk 2 content');

      const emb = new Float32Array(512).fill(0.5);
      insertEmbedding(semanticDb.db, chunk1Id, emb);
      insertEmbedding(semanticDb.db, chunk2Id, emb);

      vi.mocked(embedText).mockResolvedValue({
        embedding: new Array(512).fill(0.5),
        tokenCount: 5,
      });

      const { results } = await searchDocuments('query', semanticDb, { threshold: 0 });

      // Should aggregate into single doc result
      const testDocResults = results.filter(r => r.docPath === 'docs/test.md');
      expect(testDocResults.length).toBe(1);

      semanticDb.close();
    });
  });

  describe('filterRelevantDocs', () => {
    it('should filter docs based on search results', async () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      // Setup: index one doc
      const docId = insertDocument(semanticDb.db, 'docs/relevant.md', 'hash');
      const chunkId = insertChunk(semanticDb.db, docId, 0, 'ch', 'relevant content');
      insertEmbedding(semanticDb.db, chunkId, new Float32Array(512).fill(0.5));

      vi.mocked(embedText).mockResolvedValue({
        embedding: new Array(512).fill(0.5),
        tokenCount: 5,
      });

      // Filter: have 2 docs, only 1 is indexed
      const docs: DocFile[] = [
        { path: '/p/docs/relevant.md', relativePath: 'docs/relevant.md', content: 'relevant' },
        { path: '/p/docs/unrelated.md', relativePath: 'docs/unrelated.md', content: 'unrelated' },
      ];

      const { relevant, scores } = await filterRelevantDocs('query', docs, semanticDb, { threshold: 0 });

      expect(relevant).toHaveLength(1);
      expect(relevant[0].relativePath).toBe('docs/relevant.md');
      expect(scores.has('docs/relevant.md')).toBe(true);

      semanticDb.close();
    });

    it('should return empty when no matches', async () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      vi.mocked(embedText).mockResolvedValue({
        embedding: new Array(512).fill(0.5),
        tokenCount: 5,
      });

      const docs: DocFile[] = [
        { path: '/p/docs/test.md', relativePath: 'docs/test.md', content: 'test' },
      ];

      const { relevant, scores } = await filterRelevantDocs('query', docs, semanticDb);

      expect(relevant).toHaveLength(0);
      expect(scores.size).toBe(0);

      semanticDb.close();
    });
  });

  describe('isDocumentIndexed', () => {
    it('should return true for indexed document', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      insertDocument(semanticDb.db, 'docs/test.md', 'hash');

      expect(isDocumentIndexed('docs/test.md', semanticDb)).toBe(true);

      semanticDb.close();
    });

    it('should return false for non-indexed document', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      expect(isDocumentIndexed('docs/nonexistent.md', semanticDb)).toBe(false);

      semanticDb.close();
    });
  });

  describe('getIndexedDocumentCount', () => {
    it('should return correct count', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      expect(getIndexedDocumentCount(semanticDb)).toBe(0);

      insertDocument(semanticDb.db, 'docs/a.md', 'hash1');
      insertDocument(semanticDb.db, 'docs/b.md', 'hash2');

      expect(getIndexedDocumentCount(semanticDb)).toBe(2);

      semanticDb.close();
    });
  });
});
