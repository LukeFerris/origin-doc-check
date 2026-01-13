import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import { existsSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import type { DBConfig, IndexStatus } from './types.js';

const SCHEMA_VERSION = 1;
const DEFAULT_DB_DIR = '.semantic';
const DEFAULT_DB_NAME = 'index.db';

export interface SemanticDB {
  readonly db: Database.Database;
  close(): void;
}

/**
 * Get the default database path (.semantic/index.db in cwd)
 */
export function getDefaultDBPath(): string {
  return join(process.cwd(), DEFAULT_DB_DIR, DEFAULT_DB_NAME);
}

/**
 * Check if the database exists and is valid
 */
export function isDatabaseInitialized(dbPath?: string): boolean {
  const path = dbPath ?? getDefaultDBPath();
  if (!existsSync(path)) {
    return false;
  }

  try {
    const db = new Database(path, { readonly: true });
    sqliteVec.load(db);

    const row = db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value: string } | undefined;
    db.close();

    return row !== undefined && parseInt(row.value, 10) === SCHEMA_VERSION;
  } catch {
    return false;
  }
}

/**
 * Initialize the semantic database with sqlite-vec extension
 */
export function initDatabase(config: DBConfig): SemanticDB {
  const dbDir = dirname(config.dbPath);
  if (!existsSync(dbDir)) {
    mkdirSync(dbDir, { recursive: true });
  }

  const db = new Database(config.dbPath);
  sqliteVec.load(db);

  // Enable foreign keys
  db.pragma('foreign_keys = ON');

  // Create schema
  db.exec(`
    -- Meta table for version/config
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- Document tracking for incremental updates
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path TEXT UNIQUE NOT NULL,
      file_hash TEXT NOT NULL,
      indexed_at TEXT NOT NULL
    );

    -- Chunks with content
    CREATE TABLE IF NOT EXISTS chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id INTEGER NOT NULL,
      chunk_index INTEGER NOT NULL,
      content_hash TEXT NOT NULL,
      content TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
      UNIQUE(document_id, chunk_index)
    );
  `);

  // Create vec0 virtual table if it doesn't exist
  // Check if table exists first
  const vecTableExists = db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='vec_chunks'"
  ).get();

  if (!vecTableExists) {
    // Use rowid as primary key (default for vec0)
    // rowid will match the chunk.id from the chunks table
    db.exec(`
      CREATE VIRTUAL TABLE vec_chunks USING vec0(
        embedding float[${config.dimensions}] distance_metric=cosine
      );
    `);
  }

  // Set schema version
  db.prepare(
    "INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', ?)"
  ).run(String(SCHEMA_VERSION));

  db.prepare(
    "INSERT OR REPLACE INTO meta (key, value) VALUES ('dimensions', ?)"
  ).run(String(config.dimensions));

  return {
    db,
    close: () => db.close(),
  };
}

/**
 * Get schema version from meta table
 */
export function getSchemaVersion(db: Database.Database): number {
  const row = db.prepare(
    "SELECT value FROM meta WHERE key = 'schema_version'"
  ).get() as { value: string } | undefined;

  return row ? parseInt(row.value, 10) : 0;
}

/**
 * Get index statistics
 */
export function getIndexStats(db: Database.Database): IndexStatus {
  const schemaVersion = getSchemaVersion(db);

  const docCount = db.prepare('SELECT COUNT(*) as count FROM documents').get() as { count: number };
  const chunkCount = db.prepare('SELECT COUNT(*) as count FROM chunks').get() as { count: number };
  const lastDoc = db.prepare(
    'SELECT indexed_at FROM documents ORDER BY indexed_at DESC LIMIT 1'
  ).get() as { indexed_at: string } | undefined;

  return {
    exists: true,
    documentCount: docCount.count,
    chunkCount: chunkCount.count,
    lastUpdated: lastDoc?.indexed_at ?? null,
    schemaVersion,
  };
}

/**
 * Get document by path
 */
export function getDocumentByPath(db: Database.Database, path: string): { id: number; file_hash: string } | undefined {
  return db.prepare(
    'SELECT id, file_hash FROM documents WHERE path = ?'
  ).get(path) as { id: number; file_hash: string } | undefined;
}

/**
 * Get all indexed document paths
 */
export function getAllDocumentPaths(db: Database.Database): string[] {
  const rows = db.prepare('SELECT path FROM documents').all() as { path: string }[];
  return rows.map(r => r.path);
}

/**
 * Insert a document record
 */
export function insertDocument(
  db: Database.Database,
  path: string,
  fileHash: string
): number {
  const result = db.prepare(
    'INSERT INTO documents (path, file_hash, indexed_at) VALUES (?, ?, ?)'
  ).run(path, fileHash, new Date().toISOString());

  return Number(result.lastInsertRowid);
}

/**
 * Update a document record
 */
export function updateDocument(
  db: Database.Database,
  id: number,
  fileHash: string
): void {
  db.prepare(
    'UPDATE documents SET file_hash = ?, indexed_at = ? WHERE id = ?'
  ).run(fileHash, new Date().toISOString(), id);
}

/**
 * Delete a document and its chunks (cascades via foreign key)
 */
export function deleteDocument(db: Database.Database, path: string): void {
  const doc = getDocumentByPath(db, path);
  if (doc) {
    // Delete from vec_chunks first (not covered by FK cascade)
    // Use rowid which matches chunks.id
    db.prepare(
      'DELETE FROM vec_chunks WHERE rowid IN (SELECT id FROM chunks WHERE document_id = ?)'
    ).run(doc.id);

    // Delete document (chunks cascade)
    db.prepare('DELETE FROM documents WHERE id = ?').run(doc.id);
  }
}

/**
 * Insert a chunk record
 * Returns bigint to maintain compatibility with sqlite-vec rowid
 */
export function insertChunk(
  db: Database.Database,
  documentId: number,
  chunkIndex: number,
  contentHash: string,
  content: string
): bigint {
  const result = db.prepare(
    'INSERT INTO chunks (document_id, chunk_index, content_hash, content) VALUES (?, ?, ?, ?)'
  ).run(documentId, chunkIndex, contentHash, content);

  // Must use BigInt() to convert - sqlite-vec requires actual bigint, not number
  return BigInt(result.lastInsertRowid);
}

/**
 * Delete chunks for a document
 */
export function deleteChunksForDocument(db: Database.Database, documentId: number): void {
  // Delete from vec_chunks first (use rowid which matches chunks.id)
  db.prepare(
    'DELETE FROM vec_chunks WHERE rowid IN (SELECT id FROM chunks WHERE document_id = ?)'
  ).run(documentId);

  // Delete chunks
  db.prepare('DELETE FROM chunks WHERE document_id = ?').run(documentId);
}

/**
 * Insert embedding into vec_chunks
 */
export function insertEmbedding(
  db: Database.Database,
  chunkId: bigint,
  embedding: Float32Array
): void {
  // Use rowid to store the chunk ID - must be bigint for sqlite-vec
  db.prepare(
    'INSERT INTO vec_chunks (rowid, embedding) VALUES (?, ?)'
  ).run(chunkId, embedding);
}

/**
 * Search for similar chunks using KNN
 */
export function searchSimilarChunks(
  db: Database.Database,
  queryEmbedding: Float32Array,
  limit: number
): Array<{ chunk_id: number; distance: number }> {
  // rowid stores the chunk ID
  return db.prepare(`
    SELECT rowid as chunk_id, distance
    FROM vec_chunks
    WHERE embedding MATCH ?
    ORDER BY distance
    LIMIT ?
  `).all(queryEmbedding, limit) as Array<{ chunk_id: number; distance: number }>;
}

/**
 * Get chunk with document info by chunk ID
 */
export function getChunkWithDocument(
  db: Database.Database,
  chunkId: number
): { path: string; content: string; chunk_index: number } | undefined {
  return db.prepare(`
    SELECT d.path, c.content, c.chunk_index
    FROM chunks c
    JOIN documents d ON d.id = c.document_id
    WHERE c.id = ?
  `).get(chunkId) as { path: string; content: string; chunk_index: number } | undefined;
}
