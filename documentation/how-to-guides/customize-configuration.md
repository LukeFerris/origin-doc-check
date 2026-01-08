# How to Customize doc-check Configuration

This guide explains all configuration options and how to tailor doc-check to your project's needs.

## Configuration Hierarchy

doc-check loads configuration from multiple sources with this priority (highest to lowest):

1. CLI flags
2. Environment variables
3. Default values

## Configuration Options

### Documentation Root Directory

Specify where your documentation lives:

```bash
# CLI flag
doc-check --docs-root docs/

# Environment variable
export DOCS_ROOT=docs/
```

**Default**: `documentation/`

**Supported file types**: `.md`, `.mdx`, `.rst`, `.txt`, `.adoc`

### LLM Model

Choose which model to use for analysis:

```bash
# CLI flag
doc-check --model claude-haiku-4-5

# Environment variable
export LLM_MODEL=claude-haiku-4-5
```

**Default**: Auto-detected based on available API keys

### Batch Size

Control how many documentation files are processed in parallel:

```bash
# CLI flag
doc-check --max-batch-size 10

# Environment variable
export MAX_BATCH_SIZE=10
```

**Default**: `30`

**Trade-offs**:
- Higher values = faster execution, more API concurrency
- Lower values = more reliable, less likely to hit rate limits

### Timeout

Set the maximum time for LLM requests:

```bash
# CLI flag (milliseconds)
doc-check --timeout 300000

# Environment variable
export TIMEOUT_MS=300000
```

**Default**: `120000` (2 minutes)

### Output Format

Choose between human-readable or machine-parseable output:

```bash
# CLI flag
doc-check --output json

# Environment variable
export OUTPUT_FORMAT=json
```

**Options**: `text` (default), `json`

**Use cases**:
- `text` - Interactive use, reading in terminal
- `json` - CI pipelines, programmatic processing

## Project-Specific Configuration

### Using a .env File

Create a `.env` file in your project root:

```bash
# .env
LLM_MODEL=claude-haiku-4-5
DOCS_ROOT=docs/
MAX_BATCH_SIZE=20
ANTHROPIC_API_KEY=sk-ant-...
```

doc-check automatically loads this file.

### CI/CD Configuration

For CI environments, set variables in your pipeline:

**GitHub Actions**:
```yaml
- name: Run doc-check
  env:
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
    DOCS_ROOT: documentation/
    LLM_MODEL: gpt-4.1-mini
  run: doc-check
```

**GitLab CI**:
```yaml
doc-check:
  script:
    - doc-check
  variables:
    DOCS_ROOT: documentation/
    LLM_MODEL: gpt-4.1-mini
```

## Common Configurations

### Fast Commit Hook

Optimize for speed in the commit-msg hook:

```bash
doc-check --commit-msg-file "$1" --model gpt-4.1-mini --max-batch-size 50 --timeout 60000
```

### Thorough CI Validation

More thorough checking in CI:

```bash
doc-check --model claude-sonnet-4-5 --verbose --timeout 300000
```

### Large Documentation Set

For projects with many docs:

```bash
doc-check --max-batch-size 15 --timeout 180000
```

### Monorepo with Multiple Doc Roots

Run doc-check multiple times with different roots:

```bash
doc-check --docs-root packages/api/docs/
doc-check --docs-root packages/web/docs/
doc-check --docs-root docs/  # Root-level docs
```

## Customizing Behavior

### Excluding Files

doc-check automatically excludes:
- Files already staged for commit (assumed to be updated)
- Hidden files (starting with `.`)
- Files outside the docs root

For additional exclusions, organize your docs so non-documentation files are outside the docs root.

### Different Models per Environment

Use environment-specific configurations:

```bash
# Development (fast feedback)
export LLM_MODEL=gpt-4.1-mini

# CI (thorough checking)
export LLM_MODEL=claude-sonnet-4-5
```

### Graceful Degradation

For teams where doc-check may not be installed everywhere:

```bash
#!/bin/bash
# scripts/check-docs.sh

if ! command -v doc-check &> /dev/null; then
    echo "doc-check not installed, skipping"
    exit 0
fi

doc-check "$@" || {
    if [ $? -eq 2 ]; then
        echo "doc-check encountered an error, allowing commit"
        exit 0
    fi
    exit 1
}
```

## Debugging Configuration

### View Active Configuration

```bash
doc-check --verbose
```

Shows:
```
Configuration:
  Model: claude-haiku-4-5
  Provider: anthropic
  Docs root: documentation/
  Max batch size: 30
  Output format: text
  Dry run: false
```

### Test Without LLM Calls

```bash
doc-check --dry-run
```

Shows what would be analyzed without making any API calls.

### Full Debug Output

```bash
doc-check --debug
```

Creates detailed log file in `.origin-doc-check/`.

## Environment Variable Reference

| Variable | Description | Default |
|----------|-------------|---------|
| `LLM_MODEL` | Model to use | Auto-detected |
| `DOCS_ROOT` | Documentation directory | `documentation/` |
| `MAX_BATCH_SIZE` | Parallel scout limit | `30` |
| `OUTPUT_FORMAT` | Output format (text/json) | `text` |
| `TIMEOUT_MS` | Request timeout | `120000` |
| `VERBOSE` | Enable verbose output | `false` |
| `DEBUG` | Enable debug logging | `false` |
| `OPENAI_API_KEY` | OpenAI API key | - |
| `ANTHROPIC_API_KEY` | Anthropic API key | - |
| `GOOGLE_API_KEY` | Google API key | - |
