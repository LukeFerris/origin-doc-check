import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { existsSync, rmSync, mkdirSync } from 'fs';
import { join } from 'path';
import {
  getStaleDocuments,
  buildFullIndex,
  updateIndex,
  removeDocument,
} from './indexer.js';
import {
  initDatabase,
  insertDocument,
  getDocumentByPath,
} from './db.js';
import { embedTexts } from './embeddings.js';
import { hashFile } from './chunker.js';
import type { DocFile } from '../types.js';

vi.mock('./embeddings.js', () => ({
  embedTexts: vi.fn(),
  toFloat32Array: vi.fn((arr: number[]) => new Float32Array(arr)),
}));

const TEST_DB_DIR = join(process.cwd(), '.test-indexer');
const TEST_DB_PATH = join(TEST_DB_DIR, 'test-index.db');

const createMockDocs = (): DocFile[] => [
  { path: '/p/docs/a.md', relativePath: 'docs/a.md', content: '# Doc A\n\nContent A' },
  { path: '/p/docs/b.md', relativePath: 'docs/b.md', content: '# Doc B\n\nContent B' },
];

describe('Indexer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (existsSync(TEST_DB_DIR)) {
      rmSync(TEST_DB_DIR, { recursive: true });
    }
    mkdirSync(TEST_DB_DIR, { recursive: true });

    // Mock embedTexts to return valid embeddings
    vi.mocked(embedTexts).mockResolvedValue({
      embeddings: [],
      totalTokens: 0,
    });
  });

  afterEach(() => {
    if (existsSync(TEST_DB_DIR)) {
      rmSync(TEST_DB_DIR, { recursive: true });
    }
  });

  describe('getStaleDocuments', () => {
    it('should identify new documents', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });
      const docs = createMockDocs();

      const { toAdd, toUpdate, toRemove } = getStaleDocuments(docs, semanticDb);

      expect(toAdd).toHaveLength(2);
      expect(toUpdate).toHaveLength(0);
      expect(toRemove).toHaveLength(0);

      semanticDb.close();
    });

    it('should identify removed documents', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      // Add documents to index
      insertDocument(semanticDb.db, 'docs/a.md', 'hash-a');
      insertDocument(semanticDb.db, 'docs/old.md', 'hash-old');

      // Only one doc remains
      const docs: DocFile[] = [{ path: '/p/docs/a.md', relativePath: 'docs/a.md', content: '# Doc A' }];

      const { toAdd, toUpdate: _toUpdate, toRemove } = getStaleDocuments(docs, semanticDb);

      expect(toAdd).toHaveLength(0);
      // toUpdate may have items if hash doesn't match - that's expected behavior
      expect(toRemove).toContain('docs/old.md');

      semanticDb.close();
    });

    it('should identify changed documents', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      // Add document with original hash
      insertDocument(semanticDb.db, 'docs/a.md', 'original-hash');

      // Doc now has different content (different hash)
      const docs: DocFile[] = [
        { path: '/p/docs/a.md', relativePath: 'docs/a.md', content: '# Updated Doc A\n\nNew content' },
      ];

      const { toAdd, toUpdate, toRemove } = getStaleDocuments(docs, semanticDb);

      expect(toAdd).toHaveLength(0);
      expect(toUpdate).toHaveLength(1);
      expect(toUpdate[0].relativePath).toBe('docs/a.md');
      expect(toRemove).toHaveLength(0);

      semanticDb.close();
    });

    it('should skip unchanged documents', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      const docs: DocFile[] = [
        { path: '/p/docs/a.md', relativePath: 'docs/a.md', content: '# Doc A' },
      ];

      // Insert with matching hash
      const actualHash = hashFile('# Doc A');
      insertDocument(semanticDb.db, 'docs/a.md', actualHash);

      const { toAdd, toUpdate, toRemove } = getStaleDocuments(docs, semanticDb);

      expect(toAdd).toHaveLength(0);
      expect(toUpdate).toHaveLength(0);
      expect(toRemove).toHaveLength(0);

      semanticDb.close();
    });
  });

  describe('buildFullIndex', () => {
    it('should process documents and create embeddings', async () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });
      const docs = createMockDocs();

      // Mock embedTexts to return embeddings for chunks
      vi.mocked(embedTexts).mockResolvedValue({
        embeddings: [
          new Array(512).fill(0.1),
          new Array(512).fill(0.2),
        ],
        totalTokens: 100,
      });

      const stats = await buildFullIndex(docs, semanticDb);

      expect(stats.documentsProcessed).toBe(2);
      expect(stats.embeddingsGenerated).toBeGreaterThan(0);
      expect(embedTexts).toHaveBeenCalled();

      semanticDb.close();
    });

    it('should clear existing data on forceRebuild', async () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      // Pre-populate with data
      insertDocument(semanticDb.db, 'docs/old.md', 'old-hash');

      vi.mocked(embedTexts).mockResolvedValue({
        embeddings: [new Array(512).fill(0.1)],
        totalTokens: 50,
      });

      const docs: DocFile[] = [
        { path: '/p/docs/new.md', relativePath: 'docs/new.md', content: '# New' },
      ];

      await buildFullIndex(docs, semanticDb, { forceRebuild: true });

      // Old doc should be gone
      expect(getDocumentByPath(semanticDb.db, 'docs/old.md')).toBeUndefined();
      // New doc should exist
      expect(getDocumentByPath(semanticDb.db, 'docs/new.md')).toBeDefined();

      semanticDb.close();
    });

    it('should log progress in verbose mode', async () => {
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });
      const docs = createMockDocs();

      // Return enough embeddings for all chunks (each doc creates 1 chunk)
      vi.mocked(embedTexts).mockResolvedValue({
        embeddings: [
          new Array(512).fill(0.1),
          new Array(512).fill(0.2),
        ],
        totalTokens: 50,
      });

      await buildFullIndex(docs, semanticDb, { verbose: true });

      expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('Processing documents'));

      consoleSpy.mockRestore();
      semanticDb.close();
    });

    it('should track duration', async () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      vi.mocked(embedTexts).mockResolvedValue({
        embeddings: [],
        totalTokens: 0,
      });

      const stats = await buildFullIndex([], semanticDb);

      expect(stats.durationMs).toBeGreaterThanOrEqual(0);

      semanticDb.close();
    });

    it('should update existing document with different hash', async () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      // Pre-populate with existing document and chunks
      const oldHash = 'old-hash-value';
      insertDocument(semanticDb.db, 'docs/existing.md', oldHash);

      vi.mocked(embedTexts).mockResolvedValue({
        embeddings: [new Array(512).fill(0.5)],
        totalTokens: 50,
      });

      // Update with new content (different hash)
      const docs: DocFile[] = [
        { path: '/p/docs/existing.md', relativePath: 'docs/existing.md', content: '# New Content' },
      ];

      const stats = await buildFullIndex(docs, semanticDb);

      // Document should be processed (updated)
      expect(stats.documentsProcessed).toBe(1);
      expect(stats.documentsSkipped).toBe(0);

      semanticDb.close();
    });

    it('should skip existing document with same hash', async () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      // Pre-populate with existing document using correct hash
      const content = '# Same Content';
      const hash = hashFile(content);
      insertDocument(semanticDb.db, 'docs/unchanged.md', hash);

      vi.mocked(embedTexts).mockResolvedValue({
        embeddings: [new Array(512).fill(0.5)],
        totalTokens: 50,
      });

      // Try to index same content
      const docs: DocFile[] = [
        { path: '/p/docs/unchanged.md', relativePath: 'docs/unchanged.md', content },
      ];

      const stats = await buildFullIndex(docs, semanticDb);

      expect(stats.documentsSkipped).toBe(1);
      expect(stats.documentsProcessed).toBe(0);

      semanticDb.close();
    });
  });

  describe('updateIndex', () => {
    it('should skip unchanged documents', async () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      // Pre-populate index
      const hash = hashFile('# Doc A');
      insertDocument(semanticDb.db, 'docs/a.md', hash);

      const docs: DocFile[] = [
        { path: '/p/docs/a.md', relativePath: 'docs/a.md', content: '# Doc A' },
      ];

      vi.mocked(embedTexts).mockResolvedValue({
        embeddings: [],
        totalTokens: 0,
      });

      const stats = await updateIndex(docs, semanticDb);

      expect(stats.documentsSkipped).toBe(1);
      expect(stats.documentsProcessed).toBe(0);

      semanticDb.close();
    });

    it('should remove deleted documents', async () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      insertDocument(semanticDb.db, 'docs/deleted.md', 'hash');

      vi.mocked(embedTexts).mockResolvedValue({
        embeddings: [],
        totalTokens: 0,
      });

      const stats = await updateIndex([], semanticDb);

      expect(stats.documentsRemoved).toBe(1);
      expect(getDocumentByPath(semanticDb.db, 'docs/deleted.md')).toBeUndefined();

      semanticDb.close();
    });

    it('should log changes in verbose mode', async () => {
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });
      const docs = createMockDocs();

      // Return enough embeddings for all chunks (each doc creates 1 chunk)
      vi.mocked(embedTexts).mockResolvedValue({
        embeddings: [
          new Array(512).fill(0.1),
          new Array(512).fill(0.2),
        ],
        totalTokens: 50,
      });

      await updateIndex(docs, semanticDb, { verbose: true });

      expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('Found'));

      consoleSpy.mockRestore();
      semanticDb.close();
    });
  });

  describe('removeDocument', () => {
    it('should remove document from index', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      insertDocument(semanticDb.db, 'docs/test.md', 'hash');
      expect(getDocumentByPath(semanticDb.db, 'docs/test.md')).toBeDefined();

      removeDocument('docs/test.md', semanticDb);

      expect(getDocumentByPath(semanticDb.db, 'docs/test.md')).toBeUndefined();

      semanticDb.close();
    });

    it('should not throw for non-existent document', () => {
      const semanticDb = initDatabase({ dbPath: TEST_DB_PATH, dimensions: 512 });

      expect(() => removeDocument('docs/nonexistent.md', semanticDb)).not.toThrow();

      semanticDb.close();
    });
  });
});
