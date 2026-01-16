# Configuration and Secrets Pattern

This document describes how doc-check handles configuration and secrets, including API key management, environment variable precedence, and security best practices.

## Overview

doc-check requires API credentials to communicate with LLM providers. Additionally, `OPENAI_API_KEY` is **always required** for semantic search embeddings, even when using a different provider for LLM analysis.

This pattern ensures:

1. Secrets are never committed to version control
2. Configuration is flexible across environments
3. Setup is straightforward for new developers

## Configuration Sources

doc-check loads configuration from multiple sources with defined precedence:

```
CLI flags (highest priority)
    ↓
Environment variables
    ↓
.env file
    ↓
Default values (lowest priority)
```

### Implementation

```typescript
// From src/config.ts
const model = cliOptions.model ?? process.env.LLM_MODEL ?? getDefaultModel();
const docsRoot = cliOptions.docsRoot ?? process.env.DOCS_ROOT ?? 'documentation/';
```

This pattern allows:
- Quick overrides via CLI for testing
- Persistent configuration via environment/`.env`
- Sensible defaults for common cases

## Secrets Management

### The .env Pattern

API keys are stored in a `.env` file that is:
- **Not committed**: Listed in `.gitignore`
- **Templated**: `.env.example` shows required structure
- **Auto-loaded**: Read at startup via dotenv conventions

```bash
# .env.example (committed - no secrets)
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GOOGLE_API_KEY=

# Cost tracking (optional)
# COST_INPUT_gpt_5_mini=0.15
# COST_OUTPUT_gpt_5_mini=0.60

# .env (not committed - contains secrets)
OPENAI_API_KEY=sk-actual-key-here
COST_INPUT_gpt_5_mini=0.15
COST_OUTPUT_gpt_5_mini=0.60
```

### Security Properties

| File | Committed | Contains Secrets | Purpose |
|------|-----------|------------------|---------|
| `.env.example` | Yes | No | Template/documentation |
| `.env` | No | Yes | Local configuration |
| `.gitignore` | Yes | No | Excludes `.env` |

### Why Not Config Files?

Configuration files (e.g., `doc-check.json`) are avoided for secrets because:

1. **Easy to accidentally commit**: JSON/YAML files often get committed
2. **No standard exclusion**: `.env` is universally understood
3. **Cross-tool compatibility**: `.env` works with many tools

## Environment-Specific Configuration

### Local Development

Developers use `.env` files:

```bash
# .env
OPENAI_API_KEY=sk-personal-key
LLM_MODEL=gpt-4.1-mini  # Fast for iteration
```

### CI/CD Pipelines

CI systems use environment variables directly:

```yaml
# GitHub Actions
- name: Run doc-check
  env:
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
    LLM_MODEL: claude-sonnet-4-5  # Thorough for CI
  run: doc-check
```

Benefits:
- Keys managed by CI secret store
- Different models per environment
- Audit trail for secret access

### Shared/Team Environments

For shared environments, use environment-level configuration:

```bash
# Set in shell profile or team tooling
export OPENAI_API_KEY=$(team-secret-manager get openai-key)
```

## API Key Selection

`OPENAI_API_KEY` is **always required** because semantic search uses OpenAI embeddings. For LLM analysis, doc-check auto-detects the provider based on available keys:

```typescript
function getDefaultModel(): string {
  if (process.env.OPENAI_API_KEY) return 'gpt-4.1-mini';
  if (process.env.ANTHROPIC_API_KEY) return 'claude-haiku-4-5';
  if (process.env.GOOGLE_API_KEY) return 'gemini-3-flash';
  return 'gpt-4.1-mini';  // Default
}
```

This means:
- `OPENAI_API_KEY` is always required (for semantic embeddings)
- Additional provider keys (Anthropic, Google) are optional for LLM analysis
- Explicit model selection overrides auto-detection

**Note**: Validation fails with ERROR if `OPENAI_API_KEY` is missing or the semantic index is not built. See [Semantic Vector Pre-Filtering](../how-to-guides/semantic-vector-pre-filtering.md) for setup details.

## Validation

Configuration is validated at startup:

```typescript
// Provider determined from model
const provider = getProviderForModel(model);

// API key required for provider
const apiKeyEnvVar = getApiKeyEnvVar(provider);
const apiKey = process.env[apiKeyEnvVar];

if (!apiKey) {
  throw new Error(
    `Missing API key: ${apiKeyEnvVar} is required for model ${model}`
  );
}
```

Clear error messages help users diagnose issues:
```
Missing API key: OPENAI_API_KEY environment variable is required for model gpt-4.1-mini
```

## Security Best Practices

### For Users

1. **Never commit `.env`**: Always verify `.gitignore` includes `.env`
2. **Use separate keys**: Development vs. production keys
3. **Rotate regularly**: Especially after team changes
4. **Limit permissions**: Use keys with minimal required scope

### For CI/CD

1. **Use secret managers**: GitHub Secrets, AWS Secrets Manager, etc.
2. **Audit access**: Monitor who accesses secrets
3. **Rotate on exposure**: Immediately rotate if leaked
4. **Prefer short-lived**: Use temporary credentials where possible

### What doc-check Does

1. **Never logs keys**: API keys are never written to logs or output
2. **Memory only**: Keys are held in memory, not persisted
3. **No transmission**: Keys only go to the configured provider
4. **Clear errors**: Tells users which key is missing without exposing values

## Cost Tracking Configuration

doc-check can track and report token usage costs for debugging and optimization purposes.

### Environment Variables

Cost tracking uses two environment variables per model:
- `COST_INPUT_<model>` - Cost per million input tokens
- `COST_OUTPUT_<model>` - Cost per million output tokens

**Important**: Replace dashes with underscores in model names:
- `gpt-5-mini` → `COST_INPUT_gpt_5_mini`
- `claude-haiku-4-5` → `COST_INPUT_claude_haiku_4_5`

### Example Configuration

```bash
# .env
COST_INPUT_gpt_5_mini=0.15
COST_OUTPUT_gpt_5_mini=0.60
```

### Output Behavior

When cost configuration is present:
- Debug logs show per-agent costs (scout, factory, judge) and total
- Verbose CLI output (`--verbose`) displays cost breakdown and per-document similarity scores (✓ for relevant, ✗ for filtered out)

When not configured:
- Token counts are still displayed (always available from API)
- Costs are omitted with a hint on how to configure them

```
# Verbose output when configured:
Tokens: 12500 in / 450 out
Cost: scout=$0.0012, factory=$0.0008, judge=$0.0004, total=$0.0024

# When not configured:
Tokens: 12500 in / 450 out
Cost: not configured (add COST_INPUT_gpt_5_mini and COST_OUTPUT_gpt_5_mini to .env)
```

## Related Documentation

- [Environment Setup Guide](../how-to-guides/environment-setup.md) - Step-by-step setup
- [Configure API Providers](../how-to-guides/configure-api-providers.md) - Provider-specific details
- [Configuration Hierarchy ADR](../ADRs/004-configuration-hierarchy.md) - Design decisions
