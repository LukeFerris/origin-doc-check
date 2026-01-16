# Troubleshooting Guide

This guide helps you diagnose and resolve common issues with doc-check.

## Understanding Exit Codes

| Code | Meaning | Action |
|------|---------|--------|
| 0 | PASS | Documentation is complete, commit proceeds |
| 1 | FAIL | Documentation changes required, commit blocked |
| 2 | ERROR | System/config/API failure |

## Debug Mode

Enable debug logging to get detailed information about what doc-check is doing:

```bash
doc-check --debug
```

This creates a log file in `.origin-doc-check/debug-<timestamp>.log` containing:
- Configuration details
- Git context (commit message, staged files)
- Scout analysis for each documentation file
- Factory proposals for new documentation
- Judge's final verdict and reasoning

## Common Issues

### doc-check Keeps Failing

**Symptom**: doc-check consistently returns FAIL verdict.

**Diagnosis**:
1. Run with `--verbose` to see configuration
2. Run with `--debug` to see detailed analysis
3. Check the Judge's required actions in the output

**Solutions**:
- Update the documentation files mentioned in required actions
- If the FAIL seems incorrect, check your commit message clarity
- Ensure commit message accurately describes the changes

### No Documentation Found

**Symptom**: "No documentation files found" or empty Scout results.

**Diagnosis**:
```bash
doc-check --verbose --dry-run
```

**Solutions**:
- Verify `--docs-root` points to the correct directory
- Check that documentation files exist with supported extensions (.md, .mdx, .rst, .txt, .adoc)
- Ensure the docs directory is not in `.gitignore`

### API Timeout Errors

**Symptom**: "Request timeout" or similar errors.

**Solutions**:
1. Increase timeout:
   ```bash
   doc-check --timeout 300000  # 5 minutes
   ```

2. Reduce batch size to make smaller requests:
   ```bash
   doc-check --max-batch-size 10
   ```

3. Use a faster model:
   ```bash
   doc-check --model gpt-4.1-mini
   ```

### API Rate Limiting

**Symptom**: "Rate limit exceeded" errors.

**Solutions**:
1. Wait and retry
2. Use a smaller batch size: `--max-batch-size 5`
3. Switch to a provider with higher rate limits
4. Use a different API key with higher quota

### "Not in a git repository"

**Symptom**: Error message about not being in a git repository.

**Solutions**:
- Ensure you're running doc-check from within a git repository
- Check that `.git/` directory exists
- Initialize git if needed: `git init`

### Missing Commit Message

**Symptom**: doc-check fails because no commit message is available.

**Context**: doc-check reads the commit message from the file path provided via `--commit-msg-file`, falling back to `.git/COMMIT_EDITMSG`.

**Solutions**:
- Ensure doc-check is run from the **commit-msg hook** (not pre-commit) with the file path:
  ```bash
  # .husky/commit-msg
  doc-check --commit-msg-file "$1"
  ```
- When running manually for testing, provide a commit message file:
  ```bash
  echo "test: documentation check" > /tmp/test-msg
  doc-check --commit-msg-file /tmp/test-msg
  ```
- Check that `.git/COMMIT_EDITMSG` exists if not using `--commit-msg-file`

### Wrong Commit Message Being Analyzed

**Symptom**: doc-check analyzes an old/different commit message than expected.

**Cause**: Running doc-check from pre-commit hook or lint-staged, where the commit message may not be finalized yet.

**Solution**: Use the commit-msg hook instead:
```bash
# .husky/commit-msg (correct)
doc-check --commit-msg-file "$1"

# NOT .husky/pre-commit (incorrect - message not available)
```

The commit-msg hook runs after you enter your commit message and receives the message file path as `$1`.

### Staged Docs Being Analyzed

**Symptom**: Documentation files you're already updating are flagged.

**Expected behavior**: doc-check should skip documentation files that are staged.

**Diagnosis**:
```bash
doc-check --debug
# Check debug log for "Filtered staged docs" section
```

**Solution**: Ensure documentation files are properly staged with `git add`.

## Interpreting Results

### Scout Findings

Each Scout analyzes one documentation file and reports:
- `needs_update: true/false` - Whether the file needs changes
- `reason` - Explanation of why it does/doesn't need updates
- `suggested_changes` - Specific changes recommended

### Factory Proposals

The Factory suggests new documentation files when:
- A new feature has no corresponding documentation
- A new pattern or concept is introduced
- Existing documentation structure has gaps

### Judge Verdict

The Judge synthesizes all findings and has final authority. The verdict includes:
- `verdict: PASS/FAIL` - Final decision
- `reasoning` - Explanation of the decision
- `required_actions` - Specific tasks to complete (if FAIL)

## Dry Run Mode

Test what would be analyzed without making LLM calls:

```bash
doc-check --dry-run
```

This shows:
- Configuration that would be used
- Documentation files that would be scanned
- Files that would be excluded (already staged)

## Verbose Output

Get more detailed output during execution:

```bash
doc-check --verbose
```

This shows:
- Configuration details
- Progress through Scout/Factory/Judge phases
- Timing information
- Token usage (input/output tokens per agent)
- Cost breakdown (if configured)
- Per-document similarity scores from semantic pre-filtering (✓ for relevant, ✗ for filtered out)

### Understanding Token and Cost Output

Verbose mode displays token usage and costs:

```
Timing: scout=1250ms, factory=890ms, judge=720ms, total=2860ms
Tokens: 12500 in / 450 out
Cost: scout=$0.0012, factory=$0.0008, judge=$0.0004, total=$0.0024
```

If costs are not configured, you'll see:
```
Cost: not configured (add COST_INPUT_gpt_5_mini and COST_OUTPUT_gpt_5_mini to .env)
```

To enable cost tracking, add to your `.env` file:
```bash
COST_INPUT_gpt_5_mini=0.15    # Cost per million input tokens
COST_OUTPUT_gpt_5_mini=0.60   # Cost per million output tokens
```

Note: Replace dashes with underscores in model names (e.g., `gpt-5-mini` → `gpt_5_mini`).

### Cost Not Showing in Output

**Symptom**: Token counts appear but costs don't, with a hint message like:
```
Cost: not configured (add COST_INPUT_gpt_5_mini and COST_OUTPUT_gpt_5_mini to .env)
```

**Cause**: Cost configuration is missing for your model.

**Solution**:
1. Identify your model (shown in `--verbose` output as "Model: xxx")
2. Add both cost variables to `.env` (replace dashes with underscores in model name):
   ```bash
   COST_INPUT_gpt_5_mini=0.15
   COST_OUTPUT_gpt_5_mini=0.60
   ```
3. Both variables must be set - if only one is present, costs won't be calculated

**Verification**: Run `doc-check --verbose` and check for a "Cost:" line showing dollar amounts (e.g., `Cost: scout=$0.0012, ...`).

## Pre-Commit Test Failures (lint-staged)

lint-staged runs unit tests with coverage on staged TypeScript files before doc-check runs. If tests or coverage thresholds fail, the commit is blocked.

### Tests Failing in Pre-Commit

**Symptom**: Commit blocked with test failures in lint-staged output.

**Diagnosis**:
```bash
# Run tests locally to see full output
npm run test:run

# Run with coverage to see coverage report
npm run test:coverage
```

**Solutions**:
1. Fix the failing tests
2. If a test is flaky, run it multiple times to identify the issue
3. Check if the test depends on external resources (network, files)

### Coverage Thresholds Not Met

**Symptom**: Commit blocked with message about coverage not meeting thresholds.

**Diagnosis**:
```bash
npm run test:coverage
# Check the coverage summary at the end
```

**Solutions**:
1. Add more tests to increase coverage
2. Current thresholds: statements 95%, branches 90%, functions 95%, lines 95%
3. Thresholds are defined in `vitest.config.ts` and `scripts/check-staged-coverage.mjs`
4. Type-only files (`src/types.ts`, `src/semantic/types.ts`) are excluded from coverage

### Bypassing Pre-Commit Tests (Emergency)

If you need to bypass tests temporarily:

```bash
# Skip all hooks (NOT recommended for regular use)
git commit --no-verify -m "message"
```

**Warning**: This also skips doc-check. Only use for emergencies.

### Check Coverage Manually

```bash
# Run the coverage check script directly
npm run check-staged-coverage
```

## Semantic Pre-Filtering Issues

### Documents Being Excluded Unexpectedly

**Symptom**: Docs that should be analyzed are filtered out by semantic search.

**Diagnosis**:
```bash
doc-check --verbose
# Look for "Semantic filter: X/Y docs" in output
```

**Solutions**:
1. Lower the similarity threshold:
   ```bash
   doc-check --similarity-threshold 0.2
   ```
2. Increase top-K limit:
   ```bash
   doc-check --top-k 50
   ```
3. Bypass semantic filtering entirely:
   ```bash
   doc-check --skip-semantic
   ```

### Index Build Failures

**Symptom**: `doc-check index` fails with an error.

**Common causes and solutions**:

1. **Missing OpenAI API key**:
   ```bash
   export OPENAI_API_KEY=sk-...
   ```

2. **sqlite-vec load error**:
   - Ensure you're using Node.js 18+ (required for native modules)
   - Run `npm rebuild better-sqlite3` to recompile

3. **Stale/corrupt index**:
   ```bash
   rm -rf .semantic/
   doc-check index --verbose
   ```

### Index Out of Date

**Symptom**: Newly added docs aren't being found by semantic search.

**Solution**: Update the index incrementally:
```bash
doc-check index --incremental
```

Or rebuild completely:
```bash
rm -rf .semantic/ && doc-check index
```

### Embedding API Errors

**Symptom**: Errors during `doc-check index` related to OpenAI API.

**Solutions**:
1. Check API key is valid and has quota
2. Check network connectivity
3. For rate limits, wait and retry

## Getting Help

If you're still stuck:

1. Check the debug log for detailed error information
2. Run with maximum verbosity: `doc-check --verbose --debug`
3. Open an issue at [github.com/yourusername/doc-check/issues](https://github.com/yourusername/doc-check/issues)

When reporting issues, include:
- doc-check version (`doc-check --version`)
- Operating system
- Model being used
- Debug log (sanitize any sensitive information)
