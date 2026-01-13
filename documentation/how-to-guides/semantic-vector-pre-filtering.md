# How to Use Semantic Vector Pre-Filtering

doc-check includes optional semantic vector search to pre-filter documentation files before Scout analysis. This reduces LLM costs and improves performance as your documentation base grows.

## Overview

Semantic pre-filtering uses OpenAI embeddings to find documentation files semantically related to your commit message. Only relevant docs are passed to Scout agents for analysis, reducing token usage.

**Requirements:**
- `OPENAI_API_KEY` environment variable (for embeddings)
- The semantic index must be built before use

## Building the Semantic Index

Before using semantic pre-filtering, you must build the index:

```bash
# Build the full index
doc-check index

# With verbose output
doc-check index --verbose

# Check index statistics
doc-check index --stats
```

### The `doc-check index` Subcommand

The index subcommand builds and manages the semantic vector index:

```bash
# Build full index (rebuilds everything)
doc-check index

# Show progress during indexing
doc-check index --verbose

# Only update changed/new documents
doc-check index --incremental

# Show index statistics without rebuilding
doc-check index --stats
```

### What the Index Contains

The index stores:
- Document metadata (paths, file hashes for change detection)
- Paragraph-based chunks of document content (split on `\n\n`)
- 512-dimensional embeddings from OpenAI's `text-embedding-3-small` model
- SQLite database with sqlite-vec extension for KNN vector search

**Chunking Strategy**: Documents are split into paragraphs (on double newlines). Chunks are sized between 50-2000 characters, with long paragraphs split at sentence boundaries. This provides granular matching while keeping embedding costs low.

**Embedding Model**: OpenAI's `text-embedding-3-small` produces 512-dimensional vectors, balancing quality and storage efficiency (~2KB per chunk).

The index is stored in `.semantic/index.db` (approximately 1-2MB for 100 documents).

### Incremental Updates

When documentation changes, update the index incrementally:

```bash
doc-check index --incremental
```

This only re-processes documents that have changed, saving embedding API calls.

## Configuration Options

### Similarity Threshold

The minimum cosine similarity score for a document to be considered relevant:

```bash
# Default: 0.3
doc-check --similarity-threshold 0.3

# Lower threshold = more docs (more inclusive)
doc-check --similarity-threshold 0.2

# Higher threshold = fewer docs (more strict)
doc-check --similarity-threshold 0.5
```

### Top-K Limit

Maximum number of documents to return from semantic search:

```bash
# Default: 20
doc-check --top-k 20

# Analyze more docs
doc-check --top-k 50

# Analyze fewer docs (faster)
doc-check --top-k 10
```

### Disabling Semantic Search

To bypass semantic pre-filtering and analyze all documents:

```bash
doc-check --skip-semantic
```

This is useful when:
- The semantic index doesn't exist yet
- You want to ensure all docs are checked
- Debugging semantic search behavior

### Environment Variables

You can also configure via environment variables:

```bash
# .env
SEMANTIC_THRESHOLD=0.3   # Similarity threshold
SEMANTIC_TOP_K=20        # Max docs to return
SEMANTIC_SKIP=false      # Set to true to bypass
```

## How It Works

1. **Commit message embedding**: Your commit message is converted to a 512-dimensional vector
2. **KNN search**: The vector is compared against all indexed document chunks
3. **Filtering**: Chunks with similarity above the threshold are selected
4. **Aggregation**: Chunks are grouped by document, best score per doc
5. **Top-K selection**: Top K documents are passed to Scout agents

### Example Output

With verbose mode, you'll see the semantic filter results:

```
Found 50 documentation files in documentation/
Staged files: 2 (1 docs)
Docs to analyze: 49
Semantic filter: 12/49 docs relevant (avg similarity: 0.421)
```

The output format shows:
- `12/49` - 12 docs passed the filter out of 49 total
- `avg similarity: 0.421` - Average similarity score of matching docs

## Troubleshooting

### "Semantic index not found"

Run `doc-check index` to build the index first.

### "OPENAI_API_KEY environment variable is required"

Semantic indexing requires an OpenAI API key for embeddings:

```bash
export OPENAI_API_KEY=sk-...
```

### Low similarity scores

If commit messages aren't matching relevant docs:
- Lower the threshold: `--similarity-threshold 0.2`
- Rebuild the index to ensure all docs are indexed
- Check that documentation content is descriptive

### Index out of date

If the index doesn't include recent documentation:

```bash
# Check index statistics
doc-check index --stats

# Update incrementally
doc-check index --incremental
```

### sqlite-vec errors

If you encounter sqlite-vec extension errors:
1. Ensure `npm install` completed successfully
2. Check Node.js version (requires Node 18+)
3. On macOS, you may need to allow unsigned extensions

## Best Practices

1. **Rebuild index in CI**: Run `doc-check index` as part of your CI pipeline to keep the index updated
2. **Commit the index**: The `.semantic/` folder can be committed to share the index with your team
3. **Tune threshold per project**: Start with 0.3 and adjust based on your documentation structure
4. **Use incremental updates**: For large documentation bases, use `--incremental` to save time

## Integration with Pre-Commit Hooks

When using doc-check as a pre-commit hook:

1. Ensure the index exists before commits
2. Consider running `doc-check index --incremental` as part of your workflow
3. Use `--skip-semantic` if index maintenance isn't feasible

Example hook configuration:

```bash
# Run indexer before validation (optional)
doc-check index --incremental 2>/dev/null || true

# Run validation with semantic search
doc-check
```
