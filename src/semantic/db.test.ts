import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, rmSync, mkdirSync } from 'fs';
import { join } from 'path';
import {
  getDefaultDBPath,
  isDatabaseInitialized,
  initDatabase,
  getSchemaVersion,
  getIndexStats,
  getDocumentByPath,
  getAllDocumentPaths,
  insertDocument,
  updateDocument,
  deleteDocument,
  insertChunk,
  deleteChunksForDocument,
  insertEmbedding,
  searchSimilarChunks,
  getChunkWithDocument,
} from './db.js';

const TEST_DB_DIR = join(process.cwd(), '.test-semantic');
const TEST_DB_PATH = join(TEST_DB_DIR, 'test-index.db');

describe('getDefaultDBPath', () => {
  it('should return path in .semantic directory', () => {
    const path = getDefaultDBPath();
    expect(path).toContain('.semantic');
    expect(path).toContain('index.db');
  });
});

describe('isDatabaseInitialized', () => {
  it('should return false for non-existent path', () => {
    const result = isDatabaseInitialized('/non/existent/path.db');
    expect(result).toBe(false);
  });
});

describe('Database operations', () => {
  beforeEach(() => {
    // Clean up test directory
    if (existsSync(TEST_DB_DIR)) {
      rmSync(TEST_DB_DIR, { recursive: true });
    }
    mkdirSync(TEST_DB_DIR, { recursive: true });
  });

  afterEach(() => {
    // Clean up after tests
    if (existsSync(TEST_DB_DIR)) {
      rmSync(TEST_DB_DIR, { recursive: true });
    }
  });

  describe('initDatabase', () => {
    it('should create database file', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      expect(existsSync(TEST_DB_PATH)).toBe(true);

      semanticDb.close();
    });

    it('should create required tables', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      // Check tables exist by querying them
      const tables = semanticDb.db
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all() as { name: string }[];

      const tableNames = tables.map((t) => t.name);

      expect(tableNames).toContain('meta');
      expect(tableNames).toContain('documents');
      expect(tableNames).toContain('chunks');
      expect(tableNames).toContain('vec_chunks');

      semanticDb.close();
    });

    it('should set schema version', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const version = getSchemaVersion(semanticDb.db);
      expect(version).toBe(1);

      semanticDb.close();
    });
  });

  describe('isDatabaseInitialized with real database', () => {
    it('should return true for valid initialized database', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });
      semanticDb.close();

      const result = isDatabaseInitialized(TEST_DB_PATH);
      expect(result).toBe(true);
    });
  });

  describe('getIndexStats', () => {
    it('should return zero counts for empty database', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const stats = getIndexStats(semanticDb.db);

      expect(stats.exists).toBe(true);
      expect(stats.documentCount).toBe(0);
      expect(stats.chunkCount).toBe(0);
      expect(stats.schemaVersion).toBe(1);

      semanticDb.close();
    });
  });

  describe('Document operations', () => {
    it('should insert and retrieve document', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const docId = insertDocument(semanticDb.db, 'docs/test.md', 'hash123');
      expect(docId).toBeGreaterThan(0);

      const doc = getDocumentByPath(semanticDb.db, 'docs/test.md');
      expect(doc).toBeDefined();
      expect(doc?.id).toBe(docId);
      expect(doc?.file_hash).toBe('hash123');

      semanticDb.close();
    });

    it('should update document hash', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const docId = insertDocument(semanticDb.db, 'docs/test.md', 'hash123');
      updateDocument(semanticDb.db, docId, 'newhash456');

      const doc = getDocumentByPath(semanticDb.db, 'docs/test.md');
      expect(doc?.file_hash).toBe('newhash456');

      semanticDb.close();
    });

    it('should get all document paths', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      insertDocument(semanticDb.db, 'docs/a.md', 'hash1');
      insertDocument(semanticDb.db, 'docs/b.md', 'hash2');
      insertDocument(semanticDb.db, 'docs/c.md', 'hash3');

      const paths = getAllDocumentPaths(semanticDb.db);

      expect(paths).toContain('docs/a.md');
      expect(paths).toContain('docs/b.md');
      expect(paths).toContain('docs/c.md');
      expect(paths).toHaveLength(3);

      semanticDb.close();
    });

    it('should delete document', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      insertDocument(semanticDb.db, 'docs/test.md', 'hash123');
      deleteDocument(semanticDb.db, 'docs/test.md');

      const doc = getDocumentByPath(semanticDb.db, 'docs/test.md');
      expect(doc).toBeUndefined();

      semanticDb.close();
    });
  });

  describe('Chunk operations', () => {
    it('should insert chunk and get bigint id', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const docId = insertDocument(semanticDb.db, 'docs/test.md', 'hash123');
      const chunkId = insertChunk(semanticDb.db, docId, 0, 'chunkhash', 'chunk content');

      expect(typeof chunkId).toBe('bigint');
      expect(chunkId).toBeGreaterThan(0n);

      semanticDb.close();
    });

    it('should delete chunks for document', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const docId = insertDocument(semanticDb.db, 'docs/test.md', 'hash123');
      insertChunk(semanticDb.db, docId, 0, 'hash1', 'content 1');
      insertChunk(semanticDb.db, docId, 1, 'hash2', 'content 2');

      const statsBefore = getIndexStats(semanticDb.db);
      expect(statsBefore.chunkCount).toBe(2);

      deleteChunksForDocument(semanticDb.db, docId);

      const statsAfter = getIndexStats(semanticDb.db);
      expect(statsAfter.chunkCount).toBe(0);

      semanticDb.close();
    });

    it('should get chunk with document info', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const docId = insertDocument(semanticDb.db, 'docs/test.md', 'hash123');
      const chunkId = insertChunk(semanticDb.db, docId, 0, 'chunkhash', 'test chunk content');

      const result = getChunkWithDocument(semanticDb.db, Number(chunkId));

      expect(result).toBeDefined();
      expect(result?.path).toBe('docs/test.md');
      expect(result?.content).toBe('test chunk content');
      expect(result?.chunk_index).toBe(0);

      semanticDb.close();
    });
  });

  describe('Embedding operations', () => {
    it('should insert and search embeddings', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const docId = insertDocument(semanticDb.db, 'docs/test.md', 'hash123');
      const chunkId = insertChunk(semanticDb.db, docId, 0, 'chunkhash', 'content');

      // Create a simple embedding
      const embedding = new Float32Array(512).fill(0.1);
      insertEmbedding(semanticDb.db, chunkId, embedding);

      // Search with similar embedding
      const queryEmbedding = new Float32Array(512).fill(0.1);
      const results = searchSimilarChunks(semanticDb.db, queryEmbedding, 10);

      expect(results.length).toBe(1);
      expect(results[0].chunk_id).toBe(Number(chunkId));
      expect(results[0].distance).toBeCloseTo(0, 5); // Should be very close

      semanticDb.close();
    });

    it('should return results ordered by distance', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const docId = insertDocument(semanticDb.db, 'docs/test.md', 'hash123');

      // Insert three chunks with different embeddings
      const chunk1 = insertChunk(semanticDb.db, docId, 0, 'hash1', 'content1');
      const chunk2 = insertChunk(semanticDb.db, docId, 1, 'hash2', 'content2');
      const chunk3 = insertChunk(semanticDb.db, docId, 2, 'hash3', 'content3');

      // Create embeddings with different directions (not just different magnitudes)
      // Cosine similarity measures direction, so we need vectors pointing different ways
      const emb1 = new Float32Array(512);
      const emb2 = new Float32Array(512);
      const emb3 = new Float32Array(512);

      // emb1: mostly positive in first half
      for (let i = 0; i < 512; i++) {
        emb1[i] = i < 256 ? 1 : 0;
      }
      // emb2: positive in second half
      for (let i = 0; i < 512; i++) {
        emb2[i] = i >= 256 ? 1 : 0;
      }
      // emb3: alternating pattern
      for (let i = 0; i < 512; i++) {
        emb3[i] = i % 2 === 0 ? 1 : -1;
      }

      insertEmbedding(semanticDb.db, chunk1, emb1);
      insertEmbedding(semanticDb.db, chunk2, emb2);
      insertEmbedding(semanticDb.db, chunk3, emb3);

      // Query with embedding similar to emb1
      const query = new Float32Array(512);
      for (let i = 0; i < 512; i++) {
        query[i] = i < 256 ? 1 : 0;
      }
      const results = searchSimilarChunks(semanticDb.db, query, 10);

      expect(results.length).toBe(3);
      // First result should be chunk1 (exact match)
      expect(results[0].chunk_id).toBe(Number(chunk1));
      // Results should be ordered by distance (ascending)
      expect(results[0].distance).toBeLessThanOrEqual(results[1].distance);
      expect(results[1].distance).toBeLessThanOrEqual(results[2].distance);

      semanticDb.close();
    });

    it('should respect limit parameter', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const docId = insertDocument(semanticDb.db, 'docs/test.md', 'hash123');

      // Insert 5 chunks
      for (let i = 0; i < 5; i++) {
        const chunkId = insertChunk(semanticDb.db, docId, i, `hash${i}`, `content${i}`);
        const emb = new Float32Array(512).fill(i * 0.1);
        insertEmbedding(semanticDb.db, chunkId, emb);
      }

      const query = new Float32Array(512).fill(0.1);
      const results = searchSimilarChunks(semanticDb.db, query, 3);

      expect(results.length).toBe(3);

      semanticDb.close();
    });
  });

  describe('Cascade delete', () => {
    it('should delete chunks when document is deleted', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const docId = insertDocument(semanticDb.db, 'docs/test.md', 'hash123');
      const chunkId = insertChunk(semanticDb.db, docId, 0, 'chunkhash', 'content');
      insertEmbedding(semanticDb.db, chunkId, new Float32Array(512).fill(0.1));

      // Verify data exists
      expect(getIndexStats(semanticDb.db).documentCount).toBe(1);
      expect(getIndexStats(semanticDb.db).chunkCount).toBe(1);

      // Delete document
      deleteDocument(semanticDb.db, 'docs/test.md');

      // Verify all data is gone
      expect(getIndexStats(semanticDb.db).documentCount).toBe(0);
      expect(getIndexStats(semanticDb.db).chunkCount).toBe(0);

      semanticDb.close();
    });
  });
});
