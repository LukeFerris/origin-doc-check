# ADR-001: Three-Role LLM Architecture (Scout, Factory, Judge)

## Status

Accepted

## Context

The doc-check tool needs to determine whether a code commit requires documentation updates. This involves multiple distinct analysis tasks:

1. Checking if existing documentation files need updates
2. Determining if new documentation files should be created
3. Making a final decision that balances thoroughness against noise

A single monolithic prompt attempting all three tasks would be complex, hard to debug, and difficult to optimize. Different tasks also benefit from different processing strategies (parallel vs. sequential).

## Decision

We implement a three-role LLM architecture:

1. **Scout** - Per-file analysis agents that run in parallel. Each Scout examines one documentation file against the commit message to determine if it needs changes. Scouts are conservative and only flag files that clearly need updates.

2. **Factory** - A single agent that speculates on whether new documentation files should be created. It receives a summary of existing documentation and proposes new files only for significant new features or concepts.

3. **Judge** - The final authority that synthesizes Scout findings and Factory proposals. The Judge has full authority to accept, reject, or modify suggestions. It produces the binding PASS/FAIL verdict with required actions.

The flow is:
```
Commit Message
      │
      ▼
Semantic Pre-Filter (required)
      │
      ├──► Scouts (parallel) ──┐
      │                        │
      └──► Factory ───────────►├──► Judge ──► Verdict
```

## Semantic Pre-Filtering

Semantic vector search pre-filters documentation files before passing them to Scouts. This reduces LLM costs as the documentation base grows by only analyzing docs that are semantically relevant to the commit message.

This step is mandatory and requires:
1. Building the semantic index: `doc-check index`
2. `OPENAI_API_KEY` environment variable set

How it works:
- The commit message is embedded using OpenAI's `text-embedding-3-small` model
- KNN search finds document chunks with high cosine similarity
- Only docs passing the similarity threshold (default 0.3) and top-K cutoff (default 20) are sent to Scouts
- Factory still receives all docs for complete context on where new docs might fit

Configuration options:
- `--similarity-threshold <n>` - Adjust minimum similarity (0-1)
- `--top-k <n>` - Maximum docs to analyze

**Note**: Validation fails with ERROR if the semantic index is not built or `OPENAI_API_KEY` is missing.

See [Semantic Vector Pre-Filtering](../how-to-guides/semantic-vector-pre-filtering.md) for setup details.

## Consequences

### Positive

- **Separation of concerns**: Each role has a focused, well-defined task that can be optimized independently
- **Parallelization**: Scouts can run concurrently across all documentation files, reducing total latency
- **Debuggability**: Issues can be traced to specific roles, making prompt engineering easier
- **Flexibility**: Individual roles can be replaced or upgraded without affecting others
- **Conservative by design**: Multiple layers of filtering reduce false positives

### Negative

- **Increased token usage**: Three separate LLM calls consume more tokens than a single call
- **Complexity**: More moving parts to coordinate and test
- **Latency floor**: Sequential Judge step adds minimum latency regardless of doc count

### Neutral

- The architecture mirrors human review processes (individual reviewers → coordinator → final decision)
- Each role can use different models if cost/performance optimization is needed

## Token and Cost Tracking

Each agent tracks its token usage (input and output tokens) separately. This provides visibility into:

- **Per-agent costs**: Identify which agent consumes the most tokens
- **Optimization opportunities**: Scout batching, prompt length tuning
- **Budget monitoring**: Track costs over time

Token counts are always available. Optional cost calculation is enabled via `COST_INPUT_<model>` and `COST_OUTPUT_<model>` environment variables, with costs displayed in debug logs and verbose CLI output.
