# How to Set Up Git Hooks

This guide walks you through integrating doc-check with your git workflow using husky.

## Why commit-msg Hook?

doc-check uses the **commit-msg** hook (not pre-commit) because:

1. **Reliable commit message access**: The commit-msg hook receives the actual commit message file path as `$1`, ensuring doc-check always analyzes the correct message
2. **Correct timing**: Runs after you've written your commit message, so doc-check knows what you're committing
3. **Works with all git clients**: Same behavior whether using CLI, IDE, or GUI tools

## Prerequisites

- Node.js 18+
- An existing npm/yarn project
- Git repository initialized

## Step 1: Install Husky

```bash
npm install --save-dev husky
```

## Step 2: Initialize Husky

```bash
npx husky init
```

This creates a `.husky/` directory and adds a `prepare` script to your package.json.

## Step 3: Create the commit-msg Hook

Create `.husky/commit-msg`:

```bash
#!/bin/sh
doc-check --commit-msg-file "$1"
```

Make it executable:

```bash
chmod +x .husky/commit-msg
```

## Step 4: Add Graceful Fallback (Recommended)

For teams where doc-check may not always be available, use a wrapper script:

```bash
#!/bin/bash
# scripts/run-doc-check.sh

# Source .env file if it exists
if [ -f ".env" ]; then
    set -a
    source .env
    set +a
fi

# Check if any LLM API key is set
if [ -z "$GOOGLE_API_KEY" ] && [ -z "$ANTHROPIC_API_KEY" ] && [ -z "$OPENAI_API_KEY" ]; then
    echo "doc-check: No API key found. Skipping documentation validation."
    exit 0
fi

# Check if doc-check is available
if ! command -v doc-check &> /dev/null; then
    echo "doc-check: Not installed. Skipping documentation validation."
    exit 0
fi

# Run doc-check with the commit message file
doc-check --commit-msg-file "$1"
exit_code=$?

# Exit code 2 = ERROR (allow commit with warning)
if [ $exit_code -eq 2 ]; then
    echo "doc-check: System error occurred. Allowing commit."
    exit 0
fi

exit $exit_code
```

Then update `.husky/commit-msg`:

```bash
#!/bin/sh
bash scripts/run-doc-check.sh "$1"
```

## Step 5: Set Up Environment Variables

Ensure your API key is available. Add to your shell profile (`.bashrc`, `.zshrc`, etc.):

```bash
export OPENAI_API_KEY=your-key-here
# or
export ANTHROPIC_API_KEY=your-key-here
# or
export GOOGLE_API_KEY=your-key-here
```

Or use a `.env` file in your project root (automatically loaded via `dotenv/config`):

```bash
OPENAI_API_KEY=your-key-here

# Optional: Cost tracking (replace dashes with underscores in model names)
# COST_INPUT_gpt_5_mini=0.15
# COST_OUTPUT_gpt_5_mini=0.60
```

doc-check automatically loads `.env` files at startup, so you don't need to manually export environment variables or source the file. With cost configuration, verbose/debug output shows token costs per agent.

## Verifying the Setup

1. Make a code change
2. Stage the change: `git add .`
3. Commit with a message: `git commit -m "feat: add new feature"`
4. doc-check runs and either PASS or FAIL based on documentation completeness

## Combining with lint-staged

If you also use lint-staged for linting/formatting, keep it in the pre-commit hook:

```bash
# .husky/pre-commit
npx lint-staged
```

```bash
# .husky/commit-msg
bash scripts/run-doc-check.sh "$1"
```

This ensures:
- pre-commit: Runs linters and formatters via lint-staged
- commit-msg: Runs doc-check with the correct commit message

## Unit Tests and Coverage in lint-staged

doc-check includes unit tests and coverage enforcement as part of lint-staged. When you commit TypeScript files, lint-staged runs:

1. **ESLint** - Linting with zero warnings tolerance
2. **TypeScript type-check** - Ensures type safety
3. **Vitest with coverage** - Runs all unit tests and generates coverage
4. **Coverage threshold check** - Validates coverage meets minimum thresholds

### Dependencies

The following devDependencies support testing:

```json
{
  "devDependencies": {
    "vitest": "*",
    "@vitest/coverage-v8": "*"
  }
}
```

### lint-staged Configuration

```json
{
  "lint-staged": {
    "src/**/*.ts": [
      "npx eslint --max-warnings 0",
      "bash -c 'npm run type-check'",
      "bash -c 'npm run test:coverage'",
      "bash -c 'npm run check-staged-coverage'"
    ]
  }
}
```

### Coverage Thresholds

Coverage thresholds are defined in `vitest.config.ts` and `scripts/check-staged-coverage.mjs`:

| Metric | Threshold |
|--------|-----------|
| Statements | 95% |
| Branches | 90% |
| Functions | 95% |
| Lines | 95% |

Note: Type-only files (`src/types.ts`, `src/semantic/types.ts`) are excluded from coverage as they contain only TypeScript interfaces with no executable code.

### Running Tests Locally

```bash
# Run tests in watch mode
npm test

# Run tests once
npm run test:run

# Run tests with coverage
npm run test:coverage

# Check coverage thresholds
npm run check-staged-coverage
```

## Troubleshooting

### Hook not running

- Verify husky is initialized: check for `.husky/` directory
- Ensure the commit-msg hook is executable: `chmod +x .husky/commit-msg`
- Run `npx husky` to verify husky is working

### Wrong commit message being used

- Ensure you're using the commit-msg hook (not pre-commit)
- Verify `$1` is being passed to doc-check via `--commit-msg-file`

### doc-check not found

- Install globally: `npm install -g doc-check`
- Or add to your project: `npm install --save-dev doc-check`
- Or use the graceful fallback wrapper script

### API key errors

- Verify your API key environment variable is set
- Check that the key is valid and has appropriate permissions
- Ensure `.env` file is in the project root if using that method

## Semantic Pre-Filtering with Hooks

doc-check requires semantic vector pre-filtering to reduce LLM costs. You must set up the index before enabling the commit hook.

### Setting Up the Index (Required)

Build the semantic index before using hooks:

```bash
# Initial setup (run once)
doc-check index --verbose
```

### Keeping the Index Updated

Option 1: **Update in CI** (recommended for teams)
```yaml
# .github/workflows/index-docs.yml
- name: Update doc-check index
  run: doc-check index --incremental
  env:
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
```

Option 2: **Update in hooks** (for single developers)
```bash
# .husky/commit-msg
doc-check index --incremental 2>/dev/null || true
doc-check --commit-msg-file "$1"
```

### Configuration Flags for Hooks

| Flag | Purpose | Example |
|------|---------|---------|
| `--similarity-threshold` | Tune sensitivity | `0.2` for more docs, `0.5` for fewer |
| `--top-k` | Limit docs analyzed | `10` for speed, `50` for thoroughness |

**Note**: Semantic pre-filtering is mandatory. Commits will be blocked if the index doesn't exist or `OPENAI_API_KEY` is missing.

**Tip**: Use `--verbose` to see per-document similarity scores with ✓/✗ markers showing which docs were deemed relevant vs filtered out.

## Example Complete Setup

`.husky/commit-msg`:
```bash
#!/bin/sh
doc-check --commit-msg-file "$1"
```

`package.json`:
```json
{
  "name": "my-project",
  "scripts": {
    "prepare": "husky"
  },
  "devDependencies": {
    "husky": "^9.0.0"
  }
}
```
