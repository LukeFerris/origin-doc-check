# Validation Flow

This document describes the main orchestration flow that doc-check executes during a commit.

## Pre-Commit Validation (lint-staged)

Before doc-check runs, lint-staged performs pre-commit validation on staged TypeScript files:

```
┌─────────────────────────────────────────────────────────────────┐
│                        pre-commit Hook                          │
│                     (runs npx lint-staged)                      │
└─────────────────────────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│  lint-staged Pipeline (for src/**/*.ts)                         │
│     1. ESLint with --max-warnings 0                             │
│     2. TypeScript type-check (tsc --noEmit)                     │
│     3. Vitest with coverage (npm run test:coverage)             │
│     4. Coverage threshold check (check-staged-coverage.mjs)     │
└─────────────────────────────────────────────────────────────────┘
```

Coverage thresholds are defined in `vitest.config.ts`:
- **Statements**: 95%
- **Branches**: 90%
- **Functions**: 95%
- **Lines**: 95%

Note: Type-only files (`src/types.ts`, `src/semantic/types.ts`) are excluded from coverage as they contain no executable code.

If any step fails, the commit is blocked before doc-check runs.

## Overview

The validation flow is a pipeline that processes a git commit and produces a PASS/FAIL verdict on documentation completeness.

```
┌─────────────────────────────────────────────────────────────────┐
│                        commit-msg Hook                          │
│                  (receives commit msg file as $1)               │
└─────────────────────────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│  1. Git Context Extraction                                      │
│     • Read commit message from --commit-msg-file path           │
│     • Fallback to .git/COMMIT_EDITMSG if not provided           │
│     • Get list of staged files via git diff --cached            │
└─────────────────────────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│  2. Documentation Scanning                                      │
│     • Scan docsRoot for .md, .mdx, .rst, .txt, .adoc files      │
│     • Filter out docs that are already staged (being modified)  │
│     • Generate folder structure tree for context                │
└─────────────────────────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│  2.5. Semantic Pre-Filtering (Required)                         │
│     • Embed commit message using OpenAI text-embedding-3-small  │
│     • KNN search against indexed document chunks                │
│     • Filter docs by similarity threshold and top-K             │
│     • Pass only relevant docs to Scout analysis                 │
│     • ERROR if index not built or OPENAI_API_KEY missing        │
└─────────────────────────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│  3. Parallel Analysis                                           │
│                                                                 │
│     ┌──────────────┐              ┌──────────────┐              │
│     │   Scouts     │              │   Factory    │              │
│     │  (parallel)  │              │   (single)   │              │
│     └──────────────┘              └──────────────┘              │
│           │                              │                      │
│           ▼                              ▼                      │
│     ScoutFinding[]               FactoryOutput                  │
└─────────────────────────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│  4. Judge Synthesis                                             │
│     • Receives Scout findings and Factory proposals             │
│     • Has authority to accept/reject/modify suggestions         │
│     • Produces final PASS/FAIL verdict with required actions    │
└─────────────────────────────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│  5. Output Formatting                                           │
│     • Format result as text or JSON                             │
│     • Return exit code: 0=PASS, 1=FAIL, 2=ERROR                 │
└─────────────────────────────────────────────────────────────────┘
```

## Step Details

### 1. Git Context Extraction

**Location**: `src/core/git.ts`

The flow begins by extracting context from the git environment:

```typescript
const commitMessage = getCommitMessage(config.commitMsgFile);  // From --commit-msg-file or COMMIT_EDITMSG
const stagedPaths = getStagedFilePaths();  // From git diff --cached
```

The commit message is resolved in priority order:
1. **Explicit file path** - From `--commit-msg-file` (passed by commit-msg hook as `$1`)
2. **COMMIT_EDITMSG** - Standard `.git/COMMIT_EDITMSG` location
3. **Empty string** - If no message found (results in ERROR verdict)

Using the commit-msg hook with `--commit-msg-file "$1"` ensures reliable access to the actual commit message being submitted.

### 2. Documentation Scanning

**Location**: `src/core/scanner.ts`

Documentation files are discovered and loaded:

```typescript
const allDocs = await scanDocsRoot(config.docsRoot);
const docsToAnalyze = filterStagedDocs(allDocs, stagedDocPaths);
const folderStructure = getDocsFolderStructure(allDocs, config.docsRoot);
```

Key behaviors:
- Recursively scans the docs root directory
- Supports extensions: `.md`, `.mdx`, `.rst`, `.txt`, `.adoc`
- Excludes docs that are already staged (they're being actively modified)
- Generates a tree view of the folder structure for agent context

### 2.5. Semantic Pre-Filtering (Required)

**Location**: `src/core/orchestrator.ts`, `src/semantic/`

doc-check requires semantic pre-filtering to reduce LLM costs and improve relevance. The commit message is compared against indexed documentation using vector similarity:

```typescript
const { relevant, scores } = await filterRelevantDocs(
  commitMessage,
  docsToAnalyze,
  db,
  { threshold: config.semantic.threshold, topK: config.semantic.topK }
);
docsForScouts = relevant;
```

Key behaviors:
- **Index required**: Run `doc-check index` to build the SQLite + sqlite-vec index
- **Embedding model**: Uses OpenAI `text-embedding-3-small` with 512 dimensions
- **Chunking**: Documents are split by paragraphs for fine-grained matching
- **Threshold**: Only docs with similarity > threshold (default 0.3) are included
- **Top-K**: Maximum number of docs to pass to Scouts (default 20)
- **Mandatory**: Validation fails with ERROR if index doesn't exist or `OPENAI_API_KEY` is missing

Configuration flags:
- `--similarity-threshold <n>` - Adjust minimum similarity (0-1)
- `--top-k <n>` - Maximum docs to analyze

**Verbose diagnostics**: With `--verbose`, doc-check displays per-document similarity scores showing which documents were marked as relevant (✓) vs filtered out (✗). This helps diagnose why specific documents were or weren't analyzed.

See [How to Use Semantic Vector Pre-Filtering](../how-to-guides/semantic-vector-pre-filtering.md) for setup details.

### 3. Parallel Analysis

**Location**: `src/core/orchestrator.ts`

Scouts and Factory run concurrently since they have no dependencies:

```typescript
const [scoutFindings, factoryOutput] = await Promise.all([
  runScouts(commitMessage, docsToAnalyze, config),
  runFactory(commitMessage, allDocs, folderStructure, config),
]);
```

This parallelization reduces total latency significantly compared to sequential execution.

### 4. Judge Synthesis

**Location**: `src/agents/judge.ts`

The Judge receives all analysis results and produces the final verdict:

```typescript
const judgeOutput = await runJudge(
  commitMessage,
  scoutFindings,
  factoryOutput,
  folderStructure,
  config
);
```

The Judge has full authority to:
- Accept Scout findings as-is
- Reject Scout findings as false positives
- Accept Factory proposals
- Reject Factory proposals as over-engineering
- Consolidate overlapping recommendations

### 5. Output Formatting

**Location**: `src/output/formatter.ts`

Results are formatted based on configuration:

```typescript
const output = formatOutput(result, config);
const exitCode = getExitCode(result.verdict);
```

Exit codes:
- `0` - PASS: Documentation is complete
- `1` - FAIL: Documentation changes required (blocks commit)
- `2` - ERROR: System error (allows commit with warning)

## Timing Characteristics

Typical execution times:
- Git context extraction: ~10ms
- Documentation scanning: ~50-200ms (depends on doc count)
- Scout analysis: ~1-3s (parallelized, depends on batch size)
- Factory analysis: ~1-2s
- Judge synthesis: ~1-2s
- **Total**: ~3-7s for typical repositories

## Dry Run Mode

When `--dry-run` is enabled, the flow executes steps 1-2 but skips LLM calls:

```typescript
if (config.dryRun) {
  return {
    verdict: 'PASS',
    // ... stats without LLM timing
  };
}
```

This is useful for testing the git integration without consuming API tokens.

## Token Usage and Cost Tracking

doc-check tracks token usage for each agent (scout, factory, judge) and can calculate costs when configured.

### Token Tracking

Each LLM call returns token counts:
- **Input tokens**: Prompt tokens sent to the model
- **Output tokens**: Completion tokens received

These are aggregated per agent:
```typescript
stats: {
  scoutTokens: { inputTokens: 8500, outputTokens: 320 },
  factoryTokens: { inputTokens: 2100, outputTokens: 85 },
  judgeTokens: { inputTokens: 1900, outputTokens: 45 },
}
```

### Cost Calculation

When `COST_INPUT_<model>` and `COST_OUTPUT_<model>` environment variables are configured:
```
Cost = (inputTokens × inputCost + outputTokens × outputCost) / 1,000,000
```

Costs are displayed in:
- **Debug logs** (with `--debug`): Detailed per-agent breakdown
- **Verbose output** (with `--verbose`): Summary line with totals

If cost configuration is missing, token counts are still shown but costs are omitted with a configuration hint.

## Environment Variable Loading

doc-check automatically loads environment variables from a `.env` file in the project root via `dotenv/config`. This means API keys and cost configuration can be stored in `.env` instead of requiring manual export:

```bash
# .env (auto-loaded, should be in .gitignore)
OPENAI_API_KEY=sk-...
GOOGLE_API_KEY=...
ANTHROPIC_API_KEY=...

# Optional cost tracking
COST_INPUT_gpt_5_mini=0.15
COST_OUTPUT_gpt_5_mini=0.60
```

Environment variables set in the shell take precedence over `.env` file values.
