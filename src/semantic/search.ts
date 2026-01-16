import type { DocFile } from '../types.js';
import type { SemanticDB } from './db.js';
import type { SearchResult, SearchOptions } from './types.js';
import { searchSimilarChunks, getChunkWithDocument } from './db.js';
import { embedText, toFloat32Array } from './embeddings.js';

const DEFAULT_TOP_K = 20;
const DEFAULT_THRESHOLD = 0.3;
const DEFAULT_MAX_CHUNKS_PER_DOC = 3;

export interface SearchDocumentsResult {
  /** Results above threshold, sorted and limited to topK */
  results: SearchResult[];
  /** All document scores (including below threshold) for logging */
  allScores: Map<string, number>;
}

/**
 * Search for documents relevant to a query (commit message)
 * Returns ranked list of documents with similarity scores
 */
export async function searchDocuments(
  query: string,
  semanticDb: SemanticDB,
  options: SearchOptions = {}
): Promise<SearchDocumentsResult> {
  const topK = options.topK ?? DEFAULT_TOP_K;
  const threshold = options.threshold ?? DEFAULT_THRESHOLD;
  const maxChunksPerDoc = options.maxChunksPerDoc ?? DEFAULT_MAX_CHUNKS_PER_DOC;

  // Embed the query
  const { embedding } = await embedText(query);
  const queryEmbedding = toFloat32Array(embedding);

  // Search for similar chunks (fetch more than needed for aggregation)
  const chunkLimit = topK * maxChunksPerDoc * 2;
  const results = searchSimilarChunks(semanticDb.db, queryEmbedding, chunkLimit);

  // Aggregate results by document - track ALL scores
  const docScores = new Map<string, {
    bestScore: number;
    matchCount: number;
    bestChunkContent: string;
  }>();

  for (const result of results) {
    // Convert distance to similarity (cosine distance is 1 - similarity)
    const similarity = 1 - result.distance;

    const chunkInfo = getChunkWithDocument(semanticDb.db, result.chunk_id);
    if (!chunkInfo) continue;

    const existing = docScores.get(chunkInfo.path);

    if (!existing) {
      docScores.set(chunkInfo.path, {
        bestScore: similarity,
        matchCount: 1,
        bestChunkContent: chunkInfo.content,
      });
    } else if (existing.matchCount < maxChunksPerDoc) {
      existing.matchCount++;
      if (similarity > existing.bestScore) {
        existing.bestScore = similarity;
        existing.bestChunkContent = chunkInfo.content;
      }
    }
  }

  // Build allScores map with all document scores
  const allScores = new Map<string, number>();
  for (const [path, data] of docScores) {
    allScores.set(path, data.bestScore);
  }

  // Convert to array, filter by threshold, sort by best score, and limit
  const searchResults: SearchResult[] = Array.from(docScores.entries())
    .filter(([, data]) => data.bestScore >= threshold)
    .map(([docPath, data]) => ({
      docPath,
      score: data.bestScore,
      matchingChunks: data.matchCount,
      bestChunkContent: data.bestChunkContent.slice(0, 200),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return { results: searchResults, allScores };
}

/**
 * Filter DocFile array to only include semantically relevant docs
 * Returns filtered docs, their similarity scores, and all document scores for logging
 */
export async function filterRelevantDocs(
  query: string,
  docs: DocFile[],
  semanticDb: SemanticDB,
  options: SearchOptions = {}
): Promise<{ relevant: DocFile[]; scores: Map<string, number>; allScores: Map<string, number> }> {
  const { results: searchResults, allScores } = await searchDocuments(query, semanticDb, options);

  // Create a set of relevant paths
  const relevantPaths = new Set(searchResults.map(r => r.docPath));
  const scores = new Map(searchResults.map(r => [r.docPath, r.score]));

  // Filter docs to only include relevant ones
  const relevant = docs.filter(doc => relevantPaths.has(doc.relativePath));

  return { relevant, scores, allScores };
}

/**
 * Check if a document is indexed
 */
export function isDocumentIndexed(docPath: string, semanticDb: SemanticDB): boolean {
  const result = semanticDb.db.prepare(
    'SELECT id FROM documents WHERE path = ?'
  ).get(docPath);
  return result !== undefined;
}

/**
 * Get the number of indexed documents
 */
export function getIndexedDocumentCount(semanticDb: SemanticDB): number {
  const result = semanticDb.db.prepare(
    'SELECT COUNT(*) as count FROM documents'
  ).get() as { count: number };
  return result.count;
}
