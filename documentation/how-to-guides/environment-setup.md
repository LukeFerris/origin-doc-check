# Environment Setup Guide

This guide walks you through the complete environment setup for doc-check, from obtaining API keys to verifying your configuration.

## Quick Setup

1. Copy the environment template:
   ```bash
   cp .env.example .env
   ```

2. Add your API key to `.env`:
   ```bash
   OPENAI_API_KEY=sk-your-key-here
   ```

3. Verify the setup:
   ```bash
   doc-check --verbose
   ```

## Detailed Setup Steps

### Step 1: Obtain an API Key

Choose one of the supported providers:

**OpenAI** (Recommended)
1. Go to [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
2. Click "Create new secret key"
3. Copy the key (starts with `sk-`)

**Anthropic**
1. Go to [console.anthropic.com](https://console.anthropic.com)
2. Navigate to API Keys
3. Create a new key (starts with `sk-ant-`)

**Google**
1. Go to [makersuite.google.com/app/apikey](https://makersuite.google.com/app/apikey)
2. Create an API key (starts with `AI`)

### Step 2: Create Your .env File

Copy the template provided in the repository:

```bash
cp .env.example .env
```

The template includes all configuration options with documentation:

```bash
# doc-check Environment Configuration
# Copy this file to .env and fill in your values

# Required: Set ONE of these API keys
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GOOGLE_API_KEY=

# Optional: Override defaults
# LLM_MODEL=gpt-4.1-mini
# DOCS_ROOT=documentation/
# MAX_BATCH_SIZE=30
```

### Step 3: Configure Your API Key

Edit `.env` and set your API key:

```bash
# For OpenAI
OPENAI_API_KEY=sk-your-actual-key-here

# OR for Anthropic
ANTHROPIC_API_KEY=sk-ant-your-actual-key-here

# OR for Google
GOOGLE_API_KEY=AIyour-actual-key-here
```

**Important**: Only set ONE provider's key. doc-check will auto-detect which provider to use.

### Step 4: Secure Your Configuration

Ensure `.env` is in your `.gitignore`:

```bash
# Check if already ignored
grep -q "^\.env$" .gitignore || echo ".env" >> .gitignore
```

**Never commit your `.env` file** - it contains sensitive API keys.

### Step 5: Verify Your Setup

Run doc-check with verbose output to confirm everything is working:

```bash
doc-check --verbose
```

You should see:
```
Configuration:
  Model: gpt-4.1-mini
  Provider: openai
  Docs root: documentation/
  ...
```

## How .env Loading Works

doc-check uses the following precedence for configuration:

1. **CLI flags** (highest priority): `doc-check --model gpt-5.2`
2. **Environment variables**: `export LLM_MODEL=gpt-5.2`
3. **.env file**: Loaded automatically from current directory
4. **Default values**: Auto-detected based on available keys

The `.env` file is loaded at startup using standard dotenv conventions. Variables in `.env` are treated the same as shell environment variables.

## Environment Variables Reference

| Variable | Required | Example | Description |
|----------|----------|---------|-------------|
| `OPENAI_API_KEY` | One required | `sk-...` | OpenAI API key |
| `ANTHROPIC_API_KEY` | One required | `sk-ant-...` | Anthropic API key |
| `GOOGLE_API_KEY` | One required | `AI...` | Google API key |
| `LLM_MODEL` | No | `gpt-4.1-mini` | Override model selection |
| `DOCS_ROOT` | No | `docs/` | Documentation directory |
| `MAX_BATCH_SIZE` | No | `30` | Parallel processing limit |
| `OUTPUT_FORMAT` | No | `text` | Output format (text/json) |
| `TIMEOUT_MS` | No | `120000` | Request timeout |
| `COST_INPUT_<model>` | No | `0.15` | Cost per million input tokens |
| `COST_OUTPUT_<model>` | No | `0.60` | Cost per million output tokens |

**Note on cost variables**: Replace dashes with underscores in model names (e.g., `gpt-5-mini` → `COST_INPUT_gpt_5_mini`).

## Troubleshooting

### "Missing API key" Error

Verify your key is set:
```bash
# Check what's loaded
doc-check --verbose 2>&1 | head -5
```

### .env Not Being Loaded

- Ensure file is named exactly `.env` (not `.env.local`, etc.)
- Run doc-check from the directory containing `.env`
- Check file permissions: `ls -la .env`

### Wrong Provider Being Used

If you have multiple API keys set, doc-check uses this priority:
1. OpenAI → `gpt-4.1-mini`
2. Anthropic → `claude-haiku-4-5`
3. Google → `gemini-3-flash`

To force a specific provider, set only that provider's key or use `LLM_MODEL`:
```bash
LLM_MODEL=claude-haiku-4-5
```

## Semantic Pre-Filtering Setup (Required)

doc-check uses semantic vector search to pre-filter documentation files, reducing LLM costs by only analyzing docs relevant to your commit message. This is mandatory for validation.

### Dependencies

Semantic search uses SQLite with the sqlite-vec extension. These are bundled as npm dependencies and require no additional system installation.

### Building the Index

Before using semantic pre-filtering, build the vector index:

```bash
doc-check index --verbose
```

This creates a `.semantic/index.db` file containing embeddings for all documentation files.

**Note**: Building the index requires `OPENAI_API_KEY` for embeddings (even if you use a different provider for LLM analysis).

### Updating the Index

After changing documentation, update the index incrementally:

```bash
doc-check index --incremental
```

### Configuration Options

| Variable | CLI Flag | Default | Description |
|----------|----------|---------|-------------|
| `SEMANTIC_THRESHOLD` | `--similarity-threshold` | `0.3` | Minimum cosine similarity (0-1) |
| `SEMANTIC_TOP_K` | `--top-k` | `20` | Maximum docs to analyze |

**Note**: Validation will fail with ERROR if the semantic index is not built or `OPENAI_API_KEY` is missing.

**Tip**: Use `--verbose` to see per-document similarity scores with ✓/✗ markers showing which docs were deemed relevant vs filtered out.

See [Semantic Vector Pre-Filtering](semantic-vector-pre-filtering.md) for detailed setup instructions.

## Next Steps

- [Configure API Providers](configure-api-providers.md) - Detailed provider setup
- [Customize Configuration](customize-configuration.md) - All configuration options
- [Set Up Git Hooks](setup-pre-commit-hooks.md) - Automate validation
- [Semantic Vector Pre-Filtering](semantic-vector-pre-filtering.md) - Reduce costs with vector search
