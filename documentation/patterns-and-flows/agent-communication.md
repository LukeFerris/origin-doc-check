# Agent Communication Pattern

This document describes how the three LLM agents (Scout, Factory, Judge) communicate through structured data contracts.

## Communication Architecture

```
                    ┌───────────────────────┐
                    │    Commit Message     │
                    │      (string)         │
                    └───────────────────────┘
                               │
                               ▼
                    ┌───────────────────────┐
                    │  Semantic Pre-Filter  │
                    │   (required step)     │
                    └───────────────────────┘
                               │
              ┌────────────────┼────────────────┐
              │                │                │
              ▼                ▼                ▼
       ┌────────────┐   ┌────────────┐   ┌────────────┐
       │  Scout 1   │   │  Scout 2   │   │  Factory   │
       │ (doc1.md)  │   │ (doc2.md)  │   │            │
       └────────────┘   └────────────┘   └────────────┘
              │                │                │
              ▼                ▼                ▼
       ┌────────────┐   ┌────────────┐   ┌────────────┐
       │ScoutOutput │   │ScoutOutput │   │FactoryOut  │
       └────────────┘   └────────────┘   └────────────┘
              │                │                │
              └────────────────┼────────────────┘
                               │
                               ▼
                    ┌───────────────────────┐
                    │        Judge          │
                    └───────────────────────┘
                               │
                               ▼
                    ┌───────────────────────┐
                    │     JudgeOutput       │
                    │  (final verdict)      │
                    └───────────────────────┘
```

## Semantic Pre-Filtering (Required)

Before documentation files reach Scout agents, semantic pre-filtering reduces the input set to relevant documents:

### How It Works

1. **Commit message embedding**: The commit message is converted to a 512-dimensional vector using OpenAI's `text-embedding-3-small` model
2. **KNN search**: The vector is compared against indexed document chunks in the sqlite-vec index
3. **Filtering**: Documents with chunks above the similarity threshold are selected
4. **Top-K cutoff**: Only the top K most relevant documents pass through

### Impact on Scouts

- **Without pre-filtering**: All docs in `docsRoot` are sent to Scouts (minus staged files)
- **With pre-filtering**: Only semantically relevant docs are sent to Scouts

This reduces the number of Scout LLM calls, saving tokens and cost.

### Configuration

| Flag | Default | Effect |
|------|---------|--------|
| `--similarity-threshold` | `0.3` | Lower = more docs pass through |
| `--top-k` | `20` | Maximum docs sent to Scouts |

**Note**: Semantic pre-filtering is mandatory. Validation will fail with ERROR if the semantic index is not built or `OPENAI_API_KEY` is missing.

**Verbose diagnostics**: Use `--verbose` to see per-document similarity scores with ✓/✗ markers indicating which docs were deemed relevant vs filtered out.

### Factory Receives All Docs

The Factory agent always receives all documentation files (as summaries), regardless of semantic filtering. This ensures it has complete context for proposing new documentation.

## Data Contracts

### Scout Input

Each Scout receives:
1. **Commit message** - The full commit message text
2. **Single doc file** - Path, relative path, and content (truncated to 8000 chars)

```typescript
interface ScoutInput {
  commitMessage: string;
  doc: {
    path: string;
    relativePath: string;
    content: string;  // Max 8000 chars
  };
}
```

### Scout Output

```typescript
interface ScoutOutput {
  needs_change: boolean;
  change_summary: string;  // Max 200 chars, empty if needs_change=false
}
```

The output is intentionally minimal to:
- Reduce token usage
- Keep downstream processing simple
- Force Scouts to make binary decisions

### Scout Finding (Enriched)

Positive Scout results are wrapped with file context:

```typescript
interface ScoutFinding {
  docFilePath: string;
  assessment: ScoutOutput;
}
```

Only files where `needs_change=true` are passed to the Judge.

### Factory Input

Factory receives:
1. **Commit message** - The full commit message text
2. **All docs summary** - List of all doc files with their titles
3. **Folder structure** - Tree view of documentation directories

```typescript
interface FactoryInput {
  commitMessage: string;
  docsSummary: string;      // "- path: title" for each doc
  folderStructure: string;  // Tree structure of docs folder
}
```

### Factory Output

```typescript
interface FactoryOutput {
  new_files_required: boolean;
  proposed_files: Array<{
    path: string;
    purpose: string;  // Max 150 chars
  }>;  // Max 5 proposals
}
```

Constraints:
- Maximum 5 proposed files to prevent over-engineering
- Purpose limited to 150 chars for concise descriptions
- Paths must follow existing folder structure

### Judge Input

Judge receives all upstream outputs plus context about staged docs:

```typescript
interface JudgeInput {
  commitMessage: string;
  scoutFindings: ScoutFinding[];  // Only positive findings
  factoryOutput: FactoryOutput;
  folderStructure: string;
  stagedDocPaths: string[];       // Doc files already staged (being updated)
}
```

The `stagedDocPaths` field tells the Judge which documentation files are already being updated in the current commit. This prevents the Judge from requesting new files when staged files already cover the topic.

### Judge Output

```typescript
interface JudgeOutput {
  verdict: 'PASS' | 'FAIL';
  required_actions: Array<{
    type: 'modify_existing' | 'create_new';
    path: string;
    rationale: string;  // Max 300 chars
  }>;  // Max 10 actions
}
```

The Judge output is the final contract:
- `PASS` with empty `required_actions` = commit allowed
- `FAIL` with `required_actions` = commit blocked with actionable feedback

## Information Flow Principles

### 1. Unidirectional Flow

Data flows in one direction: Scouts/Factory → Judge → Output

There is no feedback loop or iteration. This simplifies:
- Debugging (clear cause-effect chains)
- Testing (each agent can be tested in isolation)
- Performance (no retry loops)

### 2. Lossy Aggregation

Scout results are filtered before reaching Judge:
- Only `needs_change=true` findings are passed
- This reduces noise and Judge prompt size

### 3. Context Isolation

Each Scout only sees one document. This:
- Enables parallel processing
- Prevents cross-document confusion
- Keeps prompts focused

Factory sees all documents but only as summaries, not full content. This:
- Provides structural awareness
- Avoids prompt size explosion
- Focuses on gaps, not updates

### 4. Authority Hierarchy

The Judge has explicit authority to override upstream suggestions:

```
Scout says "needs update" → Judge can reject as false positive
Factory proposes new doc  → Judge can reject as unnecessary
```

This prevents overly aggressive documentation requirements.

## Prompt Templates

Each agent has a dedicated prompt builder that structures the input:

| Agent   | Prompt Builder Location        |
|---------|--------------------------------|
| Scout   | `src/agents/scout.ts:8`        |
| Factory | `src/agents/factory.ts:9`      |
| Judge   | `src/agents/judge.ts:13`       |

All prompts follow the pattern:
1. Role definition ("You are a...")
2. Input data (commit message, relevant context)
3. Task description
4. Rules/constraints
5. Output format instruction ("Output JSON only")
