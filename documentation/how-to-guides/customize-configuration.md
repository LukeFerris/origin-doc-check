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

## Semantic Pre-Filtering Configuration

doc-check can pre-filter documentation files using semantic vector search. This requires building an index first with `doc-check index`.

### CLI Flags

```bash
# Tune similarity threshold (0-1, default 0.3)
doc-check --similarity-threshold 0.4

# Limit max docs from search (default 20)
doc-check --top-k 30
```

**Note**: Semantic pre-filtering is mandatory. Validation will fail with ERROR if the semantic index is not built or `OPENAI_API_KEY` is missing.

### Environment Variables

```bash
# .env
SEMANTIC_THRESHOLD=0.3   # Minimum cosine similarity
SEMANTIC_TOP_K=20        # Maximum docs to analyze
```

### Building and Updating the Index

```bash
# Initial build
doc-check index --verbose

# Incremental updates (only changed docs)
doc-check index --incremental

# Show index statistics
doc-check index --stats
```

### When to Use Each Setting

| Scenario | Configuration |
|----------|--------------|
| Large doc base (100+ files) | Lower threshold (0.2), higher top-k (50) |
| Fast commit hooks | Higher threshold (0.4), lower top-k (10) |
| Thorough CI checks | Lower threshold (0.1), high top-k (100) |

## Environment Variable Reference

| Variable | Description | Default |
|----------|-------------|---------|
| `LLM_MODEL` | Model to use | Auto-detected |
| `DOCS_ROOT` | Documentation directory | `documentation/` |
| `MAX_BATCH_SIZE` | Parallel scout limit | `30` |
| `OUTPUT_FORMAT` | Output format (text/json) | `text` |
| `TIMEOUT_MS` | Request timeout | `120000` |
| `VERBOSE` | Enable verbose output (includes per-document similarity scores) | `false` |
| `DEBUG` | Enable debug logging | `false` |
| `OPENAI_API_KEY` | OpenAI API key | - |
| `ANTHROPIC_API_KEY` | Anthropic API key | - |
| `GOOGLE_API_KEY` | Google API key | - |
| `SEMANTIC_THRESHOLD` | Similarity threshold (0-1) | `0.3` |
| `SEMANTIC_TOP_K` | Max docs from semantic search | `20` |
| `COST_INPUT_<model>` | Cost per million input tokens | - |
| `COST_OUTPUT_<model>` | Cost per million output tokens | - |

## Cost Tracking Configuration

doc-check tracks token usage per agent (scout, factory, judge) and can calculate costs when configured.

### Setting Up Cost Tracking

Add cost configuration in your `.env` file or environment. Replace dashes with underscores in model names:

```bash
# .env - OpenAI
COST_INPUT_gpt_5_mini=0.15   # Cost per million input tokens (dollars)
COST_OUTPUT_gpt_5_mini=0.60  # Cost per million output tokens (dollars)

# Anthropic
COST_INPUT_claude_haiku_4_5=0.25
COST_OUTPUT_claude_haiku_4_5=1.25

# Google
COST_INPUT_gemini_3_flash=0.075
COST_OUTPUT_gemini_3_flash=0.30
```

### Viewing Cost Information

With `--verbose`, you'll see per-agent costs:
```
Tokens: 12500 in / 450 out
Cost: scout=$0.0012, factory=$0.0008, judge=$0.0004, total=$0.0024
```

Debug logs (`--debug`) show detailed breakdowns:
```
Costs:
  Scout:   $0.001200
  Factory: $0.000800
  Judge:   $0.000400
  Total:   $0.002400
```

### Disabling Cost Display

To show only token counts without costs, simply don't set the `COST_INPUT_<model>` and `COST_OUTPUT_<model>` variables. Token counts are always displayed.
