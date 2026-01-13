# How to Configure API Providers

doc-check supports multiple LLM providers. This guide explains how to set up each provider and choose the right model for your needs.

## Supported Providers

| Provider | Models | API Key Variable |
|----------|--------|------------------|
| OpenAI | gpt-5.2, gpt-5.1, gpt-5-mini, gpt-4.1, gpt-4.1-mini | `OPENAI_API_KEY` |
| Anthropic | claude-opus-4-5, claude-sonnet-4-5, claude-haiku-4-5 | `ANTHROPIC_API_KEY` |
| Google | gemini-3-flash, gemini-3-pro, gemini-2.0-flash | `GOOGLE_API_KEY` |

## Auto-Detection Behavior

When no model is specified, doc-check auto-detects the best available option based on which API keys are present:

1. If `OPENAI_API_KEY` is set → uses `gpt-4.1-mini`
2. If `ANTHROPIC_API_KEY` is set → uses `claude-haiku-4-5`
3. If `GOOGLE_API_KEY` is set → uses `gemini-3-flash`

## Setting Up OpenAI

### 1. Get your API key

Visit [platform.openai.com/api-keys](https://platform.openai.com/api-keys) to create an API key.

### 2. Set the environment variable

```bash
export OPENAI_API_KEY=sk-...
```

### 3. Run doc-check

```bash
# Uses auto-detected model (gpt-4.1-mini)
doc-check

# Or specify a model
doc-check --model gpt-5.2
```

## Setting Up Anthropic (Claude)

### 1. Get your API key

Visit [console.anthropic.com](https://console.anthropic.com) to create an API key.

### 2. Set the environment variable

```bash
export ANTHROPIC_API_KEY=sk-ant-...
```

### 3. Run doc-check

```bash
# Uses auto-detected model (claude-haiku-4-5)
doc-check

# Or specify a model
doc-check --model claude-sonnet-4-5
```

## Setting Up Google (Gemini)

### 1. Get your API key

Visit [makersuite.google.com/app/apikey](https://makersuite.google.com/app/apikey) to create an API key.

### 2. Set the environment variable

```bash
export GOOGLE_API_KEY=AI...
```

### 3. Run doc-check

```bash
# Uses auto-detected model (gemini-3-flash)
doc-check

# Or specify a model
doc-check --model gemini-3-pro
```

## Using a .env File

For local development, you can use a `.env` file:

```bash
# .env
OPENAI_API_KEY=sk-...
# or
ANTHROPIC_API_KEY=sk-ant-...
# or
GOOGLE_API_KEY=AI...
```

doc-check will automatically load environment variables from a `.env` file in the current directory.

See `.env.example` for a template.

## Choosing the Right Model

### For Speed (Recommended for Pre-Commit)

- `gpt-4.1-mini` - Fast, cost-effective
- `claude-haiku-4-5` - Fast, excellent reasoning
- `gemini-3-flash` - Fast, good for general use

### For Accuracy (Complex Codebases)

- `gpt-5.2` - Most capable OpenAI model
- `claude-opus-4-5` - Most capable Anthropic model
- `gemini-3-pro` - Enhanced reasoning

### Cost Considerations

Faster/smaller models are significantly cheaper:
- Mini/Haiku/Flash models: Best for frequent commit checks
- Pro/Opus/5.x models: Use for final validation or complex changes

### Cost Tracking

doc-check can display token costs in verbose/debug output. Configure costs per model:

```bash
# .env - replace dashes with underscores in model names
COST_INPUT_gpt_5_mini=0.15   # Cost per million input tokens
COST_OUTPUT_gpt_5_mini=0.60  # Cost per million output tokens
```

With costs configured, `--verbose` shows per-agent and total costs. Token counts are always shown even without cost configuration.

## Overriding the Default Model

### Via CLI flag (highest priority)

```bash
doc-check --model claude-sonnet-4-5
```

### Via environment variable

```bash
export LLM_MODEL=claude-sonnet-4-5
doc-check
```

## Listing Available Models

To see all supported models:

```bash
doc-check --list-models
```

## Verifying Your Setup

Run with verbose mode to confirm your configuration:

```bash
doc-check --verbose
```

Output will show:
```
Configuration:
  Model: claude-haiku-4-5
  Provider: anthropic
  Docs root: documentation/
  ...
```

## Troubleshooting

### "Missing API key" error

Ensure the correct environment variable is set for your chosen model:
- OpenAI models need `OPENAI_API_KEY`
- Claude models need `ANTHROPIC_API_KEY`
- Gemini models need `GOOGLE_API_KEY`

### "Unknown model" error

Check model name spelling. Use `doc-check --list-models` to see valid options.

### Rate limiting

If you hit rate limits:
1. Use a smaller model (mini/haiku/flash)
2. Reduce `--max-batch-size` to process fewer docs in parallel
3. Increase `--timeout` to allow more time between retries

## Embedding Provider for Semantic Search

When using semantic pre-filtering (`doc-check index`), doc-check uses **OpenAI's `text-embedding-3-small` model** for embeddings. This requires `OPENAI_API_KEY` even if you use a different provider (Anthropic, Google) for LLM analysis.

### Why OpenAI for Embeddings?

- `text-embedding-3-small` offers excellent quality at low cost
- Consistent embedding dimensions (512) for efficient storage
- The Vercel AI SDK provides seamless integration

### Setting Up Embeddings

```bash
# Required for doc-check index (regardless of LLM provider)
OPENAI_API_KEY=sk-...
```

If you use Anthropic or Google for LLM analysis, you'll need both keys:
```bash
# For embeddings (semantic search)
OPENAI_API_KEY=sk-...

# For LLM analysis (Scout/Factory/Judge)
ANTHROPIC_API_KEY=sk-ant-...
```

**Note**: Semantic pre-filtering is mandatory. `OPENAI_API_KEY` is always required for embeddings, even when using a different provider for LLM analysis. Validation will fail with ERROR if the semantic index is not built or the API key is missing.
