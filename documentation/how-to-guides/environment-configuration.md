# Environment Configuration

This guide explains how to configure doc-check using environment variables and `.env` files.

## Using a .env File

doc-check automatically loads environment variables from a `.env` file in your project root.

### Step 1: Create Your .env File

Copy the provided template:

```bash
cp .env.example .env
```

### Step 2: Add Your API Key

Edit `.env` and add your API key:

```bash
# Choose ONE provider and set its API key:

# OpenAI (recommended for speed)
OPENAI_API_KEY=sk-...

# Anthropic Claude
# ANTHROPIC_API_KEY=sk-ant-...

# Google Gemini
# GOOGLE_API_KEY=AI...
```

### Step 3: (Optional) Customize Settings

Add any additional configuration:

```bash
# Override the default model
LLM_MODEL=gpt-4.1-mini

# Change documentation directory
DOCS_ROOT=docs/

# Adjust batch size
MAX_BATCH_SIZE=20
```

## Template Reference

The `.env.example` file provides a template with all available options:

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
# OUTPUT_FORMAT=text
# TIMEOUT_MS=120000
```

## Environment Variables Reference

| Variable | Required | Description | Default |
|----------|----------|-------------|---------|
| `OPENAI_API_KEY` | One of three | OpenAI API key | - |
| `ANTHROPIC_API_KEY` | One of three | Anthropic API key | - |
| `GOOGLE_API_KEY` | One of three | Google API key | - |
| `LLM_MODEL` | No | Model to use | Auto-detected |
| `DOCS_ROOT` | No | Documentation directory | `documentation/` |
| `MAX_BATCH_SIZE` | No | Parallel scout limit | `30` |
| `OUTPUT_FORMAT` | No | Output format | `text` |
| `TIMEOUT_MS` | No | Request timeout (ms) | `120000` |
| `VERBOSE` | No | Enable verbose output | `false` |
| `DEBUG` | No | Enable debug logging | `false` |

## Auto-Detection

When no model is specified via `LLM_MODEL`, doc-check automatically selects a model based on which API keys are present:

1. `OPENAI_API_KEY` present → uses `gpt-4.1-mini`
2. `ANTHROPIC_API_KEY` present → uses `claude-haiku-4-5`
3. `GOOGLE_API_KEY` present → uses `gemini-3-flash`

This means you only need to set one API key and doc-check will use an appropriate model automatically.

## Security Best Practices

### Keep .env Out of Version Control

Add `.env` to your `.gitignore`:

```bash
echo ".env" >> .gitignore
```

The `.env.example` template should be committed, but never commit actual API keys.

### Use Different Keys per Environment

- **Development**: Personal API key with lower limits
- **CI/CD**: Team/organization key stored as a secret
- **Production**: Dedicated key with appropriate rate limits

### Rotate Keys Periodically

Regularly rotate API keys, especially if:
- Team members leave
- Keys may have been exposed
- As part of security policy

## CI/CD Configuration

For CI environments, set variables directly rather than using `.env` files.

### GitHub Actions

```yaml
- name: Run doc-check
  env:
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
  run: doc-check
```

### GitLab CI

```yaml
variables:
  OPENAI_API_KEY: $OPENAI_API_KEY  # from CI/CD settings

doc-check:
  script:
    - doc-check
```

### Other CI Systems

Set `OPENAI_API_KEY` (or your preferred provider's key) as a secret/environment variable in your CI configuration.

## Troubleshooting

### "Missing API key" Error

Ensure at least one API key is set:

```bash
# Check if any key is set
echo $OPENAI_API_KEY
echo $ANTHROPIC_API_KEY
echo $GOOGLE_API_KEY
```

### .env File Not Loading

- Verify the file is named exactly `.env` (not `.env.txt`)
- Check file permissions: `chmod 600 .env`
- Ensure you're running doc-check from the directory containing `.env`

### Wrong Model Being Used

Check the model selection with verbose mode:

```bash
doc-check --verbose
```

To override, set `LLM_MODEL` explicitly:

```bash
export LLM_MODEL=claude-haiku-4-5
doc-check
```

## Related Guides

- [Set Up Git Hooks](setup-pre-commit-hooks.md) - Configure the commit-msg hook
- [Configure API Providers](configure-api-providers.md) - Provider-specific setup
