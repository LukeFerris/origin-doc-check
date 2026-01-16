# ADR-005: Semantic Pre-Filtering with SQLite and sqlite-vec

## Status

Accepted

## Context

As documentation repositories grow, analyzing every file with LLM calls becomes expensive and slow. A repository with 100+ documentation files could require 100+ Scout LLM calls per commit, even when most docs are irrelevant to the changes.

We need a way to pre-filter documentation files based on semantic relevance to the commit message, reducing the number of LLM calls while maintaining validation quality.

## Decision

We implement semantic pre-filtering using:

1. **SQLite + sqlite-vec**: Local vector database using sqlite-vec extension for KNN search
2. **OpenAI text-embedding-3-small**: 512-dimensional embeddings balancing quality and storage
3. **Paragraph-based chunking**: Split documents on double newlines for granular matching
4. **Threshold + Top-K filtering**: Combine similarity threshold with maximum document limit

### Architecture

```
┌─────────────────┐    ┌──────────────────────────┐
│ doc-check index │───►│ .semantic/index.db       │
│   (build time)  │    │  - documents table       │
└─────────────────┘    │  - chunks table          │
                       │  - vec_chunks (sqlite-vec)│
                       └──────────────────────────┘
                                    │
                                    ▼
┌─────────────────┐    ┌──────────────────────────┐
│  Commit Message │───►│   Semantic Pre-Filter    │
│   (run time)    │    │  - embed commit message  │
└─────────────────┘    │  - KNN search chunks     │
                       │  - filter by threshold   │
                       │  - limit to top-K docs   │
                       └──────────────────────────┘
                                    │
                                    ▼
                       ┌──────────────────────────┐
                       │   Filtered Doc List      │
                       │   (sent to Scouts)       │
                       └──────────────────────────┘
```

### Why SQLite + sqlite-vec?

- **Zero infrastructure**: Single file database, no external services
- **Portable**: Works on any platform with Node.js
- **Committable**: Small enough to commit to repository (~1-2MB for 100 docs)
- **Fast**: Native C extension for vector operations

### Why text-embedding-3-small with 512 dimensions?

- **Quality**: Sufficient for documentation similarity matching
- **Size**: 512 dimensions × 4 bytes = 2KB per chunk (vs 6KB for 1536d)
- **Cost**: Lowest cost OpenAI embedding model
- **Speed**: Smaller vectors = faster KNN search

### Why paragraph-based chunking?

- **Natural boundaries**: Paragraphs represent coherent units of information
- **Granular matching**: Find specific sections, not just whole documents
- **Balanced size**: 50-2000 characters per chunk provides good coverage

## Implementation

### Database Schema

```sql
-- Document tracking for incremental updates
CREATE TABLE documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT UNIQUE NOT NULL,
  file_hash TEXT NOT NULL,  -- For change detection
  indexed_at TEXT NOT NULL
);

-- Chunks with content
CREATE TABLE chunks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id INTEGER NOT NULL REFERENCES documents(id),
  chunk_index INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  content TEXT NOT NULL
);

-- Vector index (sqlite-vec virtual table)
CREATE VIRTUAL TABLE vec_chunks USING vec0(
  embedding float[512] distance_metric=cosine
);
```

### CLI Integration

```bash
# Build full index (required before first commit)
doc-check index

# Incremental update (only changed docs)
doc-check index --incremental

# Show statistics
doc-check index --stats

# Validation with semantic filtering
doc-check --similarity-threshold 0.3 --top-k 20
```

**Note**: Semantic pre-filtering is mandatory. Validation fails with ERROR if the index is not built or `OPENAI_API_KEY` is missing.

**Verbose diagnostics**: Use `--verbose` to see per-document similarity scores with ✓/✗ markers indicating which documents were deemed relevant vs filtered out.

## Consequences

### Positive

- **Cost reduction**: Fewer Scout LLM calls for large documentation sets
- **Faster validation**: Less total LLM processing time
- **Scalable**: O(log n) vector search vs O(n) full analysis
- **Incremental updates**: Only re-embed changed documents

### Negative

- **Additional dependency**: Requires OpenAI API key for embeddings (separate from LLM provider)
- **Index maintenance**: Must rebuild/update index when docs change
- **False negatives**: Threshold too high may exclude relevant docs
- **Storage**: Index adds ~1-2MB to repository

### Trade-offs

| Setting | Effect |
|---------|--------|
| Lower threshold (0.2) | More docs analyzed, higher cost, fewer misses |
| Higher threshold (0.5) | Fewer docs analyzed, lower cost, more misses |
| Higher top-K (50) | More docs analyzed, higher cost |
| Lower top-K (10) | Faster, may miss relevant docs |

## Failure Modes

| Scenario | Behavior |
|----------|----------|
| Index doesn't exist | ERROR verdict, blocks commit |
| `OPENAI_API_KEY` missing | ERROR verdict, blocks commit |
| Index corrupt | Rebuild with `doc-check index` |
| Runtime embedding API fails | Fail-open, analyze all docs |
| sqlite-vec load fails | Error with installation instructions |

**Note**: Missing index or API key are fatal errors that block commits. Runtime failures (API timeouts, etc.) still fail-open to avoid blocking on transient issues.

## Alternatives Considered

### 1. External Vector Database (Pinecone, Weaviate)
- Rejected: Requires infrastructure, not portable, overkill for small-medium doc sets

### 2. In-memory vectors (no persistence)
- Rejected: Would require embedding all docs on every run, expensive

### 3. TF-IDF / BM25 keyword matching
- Rejected: Semantic understanding superior for matching commit messages to documentation concepts

### 4. Larger embedding models (text-embedding-3-large)
- Rejected: 3x storage cost, marginal quality improvement for this use case

## References

- [sqlite-vec documentation](https://github.com/asg017/sqlite-vec)
- [OpenAI Embeddings](https://platform.openai.com/docs/guides/embeddings)
- [Vercel AI SDK Embeddings](https://sdk.vercel.ai/docs/ai-sdk-core/embeddings)
