# Validation Flow

This document describes the main orchestration flow that doc-check executes during a commit.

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
