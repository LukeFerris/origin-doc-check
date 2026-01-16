/**
 * Semantic search configuration
 */
export interface SemanticConfig {
  enabled: boolean;
  dbPath: string;
  dimensions: number;
  topK: number;
  threshold: number;
  embeddingModel: string;
}

/**
 * Individual document score from semantic search
 */
export interface DocScore {
  path: string;
  score: number;
  relevant: boolean;
}

/**
 * Statistics for semantic search operations
 */
export interface SemanticStats {
  enabled: boolean;
  queryTimeMs: number;
  totalDocs: number;
  filteredDocs: number;
  avgSimilarity: number;
  /** All document scores for logging (sorted by score descending) */
  docScores?: DocScore[];
}

/**
 * Index status information
 */
export interface IndexStatus {
  exists: boolean;
  documentCount: number;
  chunkCount: number;
  lastUpdated: string | null;
  schemaVersion: number;
}

/**
 * Indexing operation statistics
 */
export interface IndexStats {
  documentsProcessed: number;
  documentsSkipped: number;
  documentsRemoved: number;
  chunksCreated: number;
  chunksRemoved: number;
  embeddingsGenerated: number;
  durationMs: number;
}

/**
 * A chunk of document content for embedding
 */
export interface Chunk {
  index: number;
  content: string;
  contentHash: string;
  startLine: number;
  endLine: number;
}

/**
 * Search result for a document
 */
export interface SearchResult {
  docPath: string;
  score: number;
  matchingChunks: number;
  bestChunkContent: string;
}

/**
 * Options for semantic search
 */
export interface SearchOptions {
  topK?: number;
  threshold?: number;
  maxChunksPerDoc?: number;
}

/**
 * Options for chunking documents
 */
export interface ChunkOptions {
  minChunkLength?: number;
  maxChunkLength?: number;
  separator?: string;
}

/**
 * Options for indexing operations
 */
export interface IndexOptions {
  verbose?: boolean;
  forceRebuild?: boolean;
}

/**
 * Database configuration
 */
export interface DBConfig {
  dbPath: string;
  dimensions: number;
}

/**
 * Embedding result for a single text
 */
export interface EmbeddingResult {
  embedding: number[];
  tokenCount: number;
}

/**
 * Batch embedding result
 */
export interface BatchEmbeddingResult {
  embeddings: number[][];
  totalTokens: number;
}
