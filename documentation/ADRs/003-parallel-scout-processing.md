# ADR-003: Parallel Scout Processing with Configurable Batch Size

## Status

Accepted

## Context

Documentation repositories can contain dozens or hundreds of files. Analyzing each file sequentially would create unacceptable latency for a commit hook that developers run frequently.

LLM API providers have rate limits that restrict concurrent requests. Exceeding these limits results in errors and degraded performance. Different providers and pricing tiers have different limits.

## Decision

We implement parallel Scout processing with configurable batch size:

1. **Parallel execution**: Scouts run concurrently using `Promise.all()` within each batch
2. **Batch processing**: Large doc sets are processed in batches of `maxBatchSize` (default: 30)
3. **Configurable limit**: Users can adjust `maxBatchSize` via environment variable (including `.env` files auto-loaded via `dotenv/config`) or CLI option to match their provider's rate limits
4. **Error isolation**: Individual Scout failures don't fail the entire batch; errors are logged and processing continues

The `generateBatch()` function in the LLM provider handles orchestration:
```typescript
for (let i = 0; i < prompts.length; i += maxBatchSize) {
  const batch = prompts.slice(i, i + maxBatchSize);
  const batchResults = await Promise.all(batch.map(...));
  results.push(...batchResults);
}
```

Additionally, Scouts and Factory run in parallel with each other since they have no dependencies:
```typescript
const [scoutFindings, factoryOutput] = await Promise.all([
  runScouts(commitMessage, docsToAnalyze, config),
  runFactory(commitMessage, allDocs, folderStructure, config),
]);
```

## Semantic Pre-Filtering Impact

Semantic pre-filtering (via `doc-check index`) reduces the input set for Scouts before batching begins. This affects parallel processing:

- **Reduced batch count**: If semantic search filters 100 docs to 15 relevant ones, only 1 batch runs instead of 4
- **Faster total time**: Fewer docs means fewer LLM calls, even with the embedding overhead
- **Tuning trade-offs**: Lower `--similarity-threshold` includes more docs (more batches), higher threshold reduces docs (fewer batches)
- **Verbose diagnostics**: Use `--verbose` to see per-document similarity scores with ✓/✗ markers showing which docs were deemed relevant vs filtered out

The Factory always receives all docs regardless of semantic filtering, ensuring complete context for new doc proposals.

## Consequences

### Positive

- **Reduced latency**: 30 Scouts complete in ~1 request time instead of 30x
- **Rate limit compliance**: Configurable batch size prevents API throttling
- **Fault tolerance**: Single Scout failures don't block the entire validation
- **Predictable performance**: Batching provides consistent timing characteristics

### Negative

- **Memory overhead**: All batch prompts must be held in memory simultaneously
- **Burst load**: Sudden batch of requests may still trigger rate limiting
- **Debugging complexity**: Parallel execution makes log ordering non-deterministic

### Neutral

- Default batch size of 30 works well for Google Gemini's rate limits
- Larger repositories may require multiple batch rounds
- Error handling defaults to continuing (failures logged, not fatal)
