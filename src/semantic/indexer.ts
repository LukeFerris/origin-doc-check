import type { DocFile } from '../types.js';
import type { SemanticDB } from './db.js';
import type { IndexStats, IndexOptions } from './types.js';
import {
  getDocumentByPath,
  getAllDocumentPaths,
  insertDocument,
  updateDocument,
  deleteDocument,
  insertChunk,
  deleteChunksForDocument,
  insertEmbedding,
} from './db.js';
import { chunkDocument, hashFile } from './chunker.js';
import { embedTexts, toFloat32Array } from './embeddings.js';

/**
 * Check which documents need re-indexing
 */
export function getStaleDocuments(
  docs: DocFile[],
  semanticDb: SemanticDB
): { toAdd: DocFile[]; toUpdate: DocFile[]; toRemove: string[] } {
  const db = semanticDb.db;
  const currentPaths = new Set(docs.map(d => d.relativePath));
  const indexedPaths = new Set(getAllDocumentPaths(db));

  const toAdd: DocFile[] = [];
  const toUpdate: DocFile[] = [];
  const toRemove: string[] = [];

  // Check for new or changed documents
  for (const doc of docs) {
    const existing = getDocumentByPath(db, doc.relativePath);

    if (!existing) {
      toAdd.push(doc);
    } else {
      const currentHash = hashFile(doc.content);
      if (existing.file_hash !== currentHash) {
        toUpdate.push(doc);
      }
    }
  }

  // Check for removed documents
  for (const path of indexedPaths) {
    if (!currentPaths.has(path)) {
      toRemove.push(path);
    }
  }

  return { toAdd, toUpdate, toRemove };
}

/**
 * Build or rebuild the full semantic index
 */
export async function buildFullIndex(
  docs: DocFile[],
  semanticDb: SemanticDB,
  options: IndexOptions = {}
): Promise<IndexStats> {
  const startTime = Date.now();
  const db = semanticDb.db;

  const stats: IndexStats = {
    documentsProcessed: 0,
    documentsSkipped: 0,
    documentsRemoved: 0,
    chunksCreated: 0,
    chunksRemoved: 0,
    embeddingsGenerated: 0,
    durationMs: 0,
  };

  // Clear existing data if rebuilding
  if (options.forceRebuild) {
    db.exec('DELETE FROM vec_chunks');
    db.exec('DELETE FROM chunks');
    db.exec('DELETE FROM documents');
    if (options.verbose) {
      console.log('Cleared existing index data');
    }
  }

  // Process documents in batches
  const BATCH_SIZE = 10;

  for (let i = 0; i < docs.length; i += BATCH_SIZE) {
    const batch = docs.slice(i, i + BATCH_SIZE);

    if (options.verbose) {
      console.log(`Processing documents ${i + 1}-${Math.min(i + BATCH_SIZE, docs.length)} of ${docs.length}...`);
    }

    // Prepare all chunks for this batch
    const batchData: Array<{
      doc: DocFile;
      chunks: Array<{ index: number; content: string; contentHash: string }>;
      fileHash: string;
    }> = [];

    for (const doc of batch) {
      const chunks = chunkDocument(doc.content);
      const fileHash = hashFile(doc.content);
      batchData.push({ doc, chunks, fileHash });
    }

    // Collect all chunk contents for embedding
    const allChunkContents: string[] = [];
    const chunkMapping: Array<{ batchIdx: number; chunkIdx: number }> = [];

    for (let batchIdx = 0; batchIdx < batchData.length; batchIdx++) {
      const { chunks } = batchData[batchIdx];
      for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx++) {
        allChunkContents.push(chunks[chunkIdx].content);
        chunkMapping.push({ batchIdx, chunkIdx });
      }
    }

    // Generate embeddings for all chunks in batch
    const { embeddings } = await embedTexts(allChunkContents);
    stats.embeddingsGenerated += embeddings.length;

    // Insert documents and chunks with embeddings
    const transaction = db.transaction(() => {
      let embeddingIdx = 0;

      for (const { doc, chunks, fileHash } of batchData) {
        // Check if document already exists
        const existing = getDocumentByPath(db, doc.relativePath);

        if (existing) {
          if (existing.file_hash === fileHash) {
            stats.documentsSkipped++;
            embeddingIdx += chunks.length;
            continue;
          }
          // Remove old chunks for this document
          const oldChunkCount = db.prepare(
            'SELECT COUNT(*) as count FROM chunks WHERE document_id = ?'
          ).get(existing.id) as { count: number };
          stats.chunksRemoved += oldChunkCount.count;

          deleteChunksForDocument(db, existing.id);
          updateDocument(db, existing.id, fileHash);
        }

        const docId = existing?.id ?? insertDocument(db, doc.relativePath, fileHash);

        // Insert chunks and embeddings
        for (const chunk of chunks) {
          const chunkId = insertChunk(
            db,
            docId,
            chunk.index,
            chunk.contentHash,
            chunk.content
          );

          insertEmbedding(db, chunkId, toFloat32Array(embeddings[embeddingIdx]));
          embeddingIdx++;
          stats.chunksCreated++;
        }

        stats.documentsProcessed++;
      }
    });

    transaction();
  }

  stats.durationMs = Date.now() - startTime;
  return stats;
}

/**
 * Update index incrementally for changed files
 */
export async function updateIndex(
  docs: DocFile[],
  semanticDb: SemanticDB,
  options: IndexOptions = {}
): Promise<IndexStats> {
  const startTime = Date.now();
  const db = semanticDb.db;

  const stats: IndexStats = {
    documentsProcessed: 0,
    documentsSkipped: 0,
    documentsRemoved: 0,
    chunksCreated: 0,
    chunksRemoved: 0,
    embeddingsGenerated: 0,
    durationMs: 0,
  };

  // Find stale documents
  const { toAdd, toUpdate, toRemove } = getStaleDocuments(docs, semanticDb);

  if (options.verbose) {
    console.log(`Found ${toAdd.length} new, ${toUpdate.length} changed, ${toRemove.length} removed documents`);
  }

  // Remove deleted documents
  for (const path of toRemove) {
    const doc = getDocumentByPath(db, path);
    if (doc) {
      const chunkCount = db.prepare(
        'SELECT COUNT(*) as count FROM chunks WHERE document_id = ?'
      ).get(doc.id) as { count: number };
      stats.chunksRemoved += chunkCount.count;
    }
    deleteDocument(db, path);
    stats.documentsRemoved++;
  }

  // Process new and updated documents
  const docsToProcess = [...toAdd, ...toUpdate];

  if (docsToProcess.length === 0) {
    stats.documentsSkipped = docs.length;
    stats.durationMs = Date.now() - startTime;
    return stats;
  }

  // Use buildFullIndex logic for the documents that need processing
  const subStats = await buildFullIndex(docsToProcess, semanticDb, {
    ...options,
    forceRebuild: false,
  });

  stats.documentsProcessed = subStats.documentsProcessed;
  stats.chunksCreated = subStats.chunksCreated + stats.chunksCreated;
  stats.embeddingsGenerated = subStats.embeddingsGenerated;
  stats.documentsSkipped = docs.length - toAdd.length - toUpdate.length;

  stats.durationMs = Date.now() - startTime;
  return stats;
}

/**
 * Remove a document and its chunks from the index
 */
export function removeDocument(path: string, semanticDb: SemanticDB): void {
  deleteDocument(semanticDb.db, path);
}
