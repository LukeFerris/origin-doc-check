# Error Handling Pattern

This document describes how doc-check handles errors at each layer to ensure robust operation without blocking developer workflows unnecessarily.

## Design Philosophy

doc-check follows a **fail-open** strategy for errors:

> System errors should allow commits to proceed with warnings, not block developers.

This is because:
1. Documentation checks are advisory, not security-critical
2. Blocking commits due to API outages frustrates developers
3. False negatives (missed doc updates) are less harmful than blocked productivity

## Error Categories

### 1. Configuration Errors (Fatal)

Missing or invalid configuration blocks startup:

```typescript
// Missing API key - fatal error
if (!apiKey) {
  throw new Error(
    `Missing API key: ${apiKeyEnvVar} environment variable is required`
  );
}
```

**Examples**:
- Missing API key for selected provider
- Invalid model name
- Invalid configuration values

**Behavior**: Exit immediately with clear error message.

### 2. Git Errors (Fail-Open)

Git operations may fail in edge cases:

```typescript
export function getCommitMessage(): string {
  try {
    // Try multiple sources
  } catch {
    return '';  // Return empty, don't throw
  }
}
```

**Examples**:
- Not in a git repository
- No commit message available
- Git command execution failure

**Behavior**: Return empty/default values, allow validation to handle gracefully.

### 3. LLM API Errors (Fail-Open)

API calls may fail due to network issues, rate limits, or service outages:

```typescript
// Scout batch processing
try {
  const result = await generate({ prompt, schema, config });
  return { result, error: null, index };
} catch (error) {
  debugLogger.error(`Scout[${index}]`, error as Error);
  return { result: null, error: error as Error, index };
}
```

**Examples**:
- Network timeout
- Rate limit exceeded
- Invalid API key
- Service unavailable

**Behavior**: Log error, continue with other operations, return conservative defaults.

### 4. Semantic Index/Embedding Errors (Fatal)

Semantic pre-filtering is mandatory and will fail validation if prerequisites are not met:

```typescript
// Missing index - return ERROR verdict
if (!isDatabaseInitialized(dbPath)) {
  return {
    verdict: 'ERROR',
    error: 'Semantic index not found. Run "doc-check index" to build it.',
  };
}

// Missing API key - return ERROR verdict
if (!hasEmbeddingApiKey()) {
  return {
    verdict: 'ERROR',
    error: 'OPENAI_API_KEY environment variable is required for semantic search.',
  };
}
```

**Examples**:
- Semantic index doesn't exist
- `OPENAI_API_KEY` environment variable missing

**Behavior**: Return ERROR verdict (exit code 2), blocking the commit.

**Operator response**:
- Build index: `doc-check index`
- Set API key: `export OPENAI_API_KEY=sk-...` or add to `.env`
- Check OpenAI API key and quota

**Note**: Runtime errors during semantic search (API failures, corrupt index) still follow fail-open behavior to avoid blocking commits due to transient issues.

### 5. Schema Validation Errors (Retry + Fail-Open)

LLM responses may not match expected schemas:

```typescript
const result = await generateObject({
  model,
  schema,
  prompt,
  maxRetries: 2,  // Automatic retry on validation failure
});
```

**Examples**:
- Malformed JSON response
- Missing required fields
- Value constraint violations

**Behavior**: Retry up to 2 times, then fail-open with default values.

## Layer-by-Layer Error Handling

### CLI Layer (`src/index.ts`)

Top-level error boundary:

```typescript
try {
  const result = await runValidation(config);
  // ... format and output
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exit(2);  // ERROR exit code
}
```

Exit code 2 indicates system error (vs. 1 for FAIL verdict).

### Orchestrator Layer (`src/core/orchestrator.ts`)

Handles missing prerequisites:

```typescript
if (!commitMessage) {
  return {
    verdict: 'ERROR',
    error: 'No commit message found...',
    // ...
  };
}
```

Returns ERROR verdict (exit code 2) for missing inputs.

### Agent Layer (`src/agents/*.ts`)

Each agent has its own error handling:

**Scout** (batch processing):
```typescript
// Individual Scout failures don't fail the batch
for (const { result, error, index } of results) {
  if (error) {
    if (config.verbose) {
      console.error(`Scout error for ${docs[index].relativePath}`);
    }
    continue;  // Skip failed Scouts
  }
  // Process successful results
}
```

**Factory**:
```typescript
try {
  return await generate({ prompt, schema, config });
} catch (error) {
  // Return conservative default
  return {
    new_files_required: false,
    proposed_files: [],
  };
}
```

**Judge**:
```typescript
try {
  return await generate({ prompt, schema, config });
} catch (error) {
  // Default to PASS to avoid blocking CI
  return {
    verdict: 'PASS',
    required_actions: [],
  };
}
```

### commit-msg Hook Layer (`scripts/run-doc-check.sh`)

Shell-level error handling in the commit-msg hook:

```bash
# $1 is the commit message file path from git
node dist/index.js --debug --commit-msg-file "$1"
exit_code=$?

# Exit code 2 = ERROR (allow commit with warning)
if [ $exit_code -eq 2 ]; then
    echo "⚠️  doc-check: System error occurred. Allowing commit."
    exit 0
fi

exit $exit_code
```

System errors (exit code 2) are converted to success (exit 0) to unblock commits.

The `--commit-msg-file "$1"` flag ensures doc-check reads the actual commit message being submitted, as the commit-msg hook receives this path from git.

## Error Defaults Summary

| Component | Error Default | Rationale |
|-----------|---------------|-----------|
| Scout | Skip file, continue batch | One file failure shouldn't fail all |
| Factory | `new_files_required: false` | Conservative: don't suggest new docs |
| Judge | `verdict: PASS` | Conservative: don't block commit |
| commit-msg hook | Exit 0 | Don't block developer workflow |

## Logging and Debugging

Errors are captured in debug logs:

```typescript
debugLogger.error(role, error as Error);
```

Debug logs include:
- Timestamp
- Component/role that failed
- Full error message and stack trace
- Context (prompt, config) for reproduction
- Per-agent token usage (input/output counts)
- Per-agent costs (when `COST_INPUT_<model>` and `COST_OUTPUT_<model>` are configured)

Enable with `--debug` flag to write logs to timestamped files.

Note: doc-check automatically loads environment variables from `.env` files via `dotenv/config`, so API keys and cost settings can be stored there instead of requiring manual export.

### Token and Cost Information

Debug logs and verbose output (`--verbose`) display:
- **Token usage**: Input and output tokens per agent (always shown)
- **Costs**: Per-agent and total costs in dollars (shown when configured)

Example debug summary:
```
Token Usage:
  Scout:   8500 in / 320 out
  Factory: 2100 in / 85 out
  Judge:   1900 in / 45 out
  Total:   12500 in / 450 out

Costs:
  Scout:   $0.001425
  Factory: $0.000366
  Judge:   $0.000312
  Total:   $0.002103
```

If costs are not configured, debug logs show:
```
Cost tracking not configured.
To enable, add to .env: COST_INPUT_gpt_5_mini=<cost> COST_OUTPUT_gpt_5_mini=<cost>
```

## Recovery Strategies

### Automatic Retry

LLM calls retry automatically on transient failures:

```typescript
generateObject({
  maxRetries: 2,
});
```

### Graceful Degradation

If Scouts fail, Judge still runs with available findings:

```typescript
// Even if some Scouts fail, we proceed with successful ones
const findings: ScoutFinding[] = [];
for (const { result, error } of results) {
  if (!error && result?.needs_change) {
    findings.push(...);
  }
}
// Judge receives whatever findings succeeded
```

### User Communication

Verbose mode surfaces errors to users:

```typescript
if (config.verbose) {
  console.error(`Scout error for ${doc.relativePath}: ${error.message}`);
}
```

## Exit Code Contract

| Code | Meaning | CI Behavior |
|------|---------|-------------|
| 0 | PASS | Commit allowed |
| 1 | FAIL | Commit blocked |
| 2 | ERROR | Commit allowed (with warning) |

This contract ensures:
- Documentation issues (FAIL) block commits
- System issues (ERROR) don't block commits
- Clear distinction for CI/CD integration
