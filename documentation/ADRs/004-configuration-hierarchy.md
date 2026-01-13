# ADR-004: Configuration Hierarchy (CLI > Environment > Defaults)

## Status

Accepted

## Context

The doc-check tool needs to be configurable for different environments:

- **Local development**: Developers may want verbose output and specific models
- **CI/CD pipelines**: Automated runs need consistent, non-interactive behavior
- **Different projects**: Various documentation roots and output formats

Configuration needs to be flexible but predictable. Users should understand which setting takes precedence when multiple sources specify the same option.

## Decision

We implement a three-tier configuration hierarchy with clear precedence:

```
CLI Options (highest) > Environment Variables > .env file > Defaults (lowest)
```

**Automatic .env loading**: doc-check uses `dotenv/config` to automatically load environment variables from a `.env` file in the project root at startup. This means:
- API keys and cost settings can be stored in `.env` instead of requiring manual export
- No need to source the `.env` file manually before running doc-check
- Environment variables set in the shell take precedence over `.env` values
- The `.env` file should be added to `.gitignore` to prevent committing secrets

Configuration loading in `loadConfig()`:
```typescript
const rawConfig = {
  model: cliOptions.model ?? process.env.LLM_MODEL ?? 'gemini-3-flash',
  docsRoot: cliOptions.docsRoot ?? process.env.DOCS_ROOT ?? 'documentation/',
  // ... etc
};
```

**Supported configuration:**

| Setting | CLI Flag | Environment Variable | Default |
|---------|----------|---------------------|---------|
| Model | `--model` | `LLM_MODEL` | `gemini-3-flash` |
| Docs root | `--docs-root` | `DOCS_ROOT` | `documentation/` |
| Batch size | `--max-batch-size` | `MAX_BATCH_SIZE` | `30` |
| Output format | `--output` | `OUTPUT_FORMAT` | `text` |
| Timeout | `--timeout` | `TIMEOUT_MS` | `120000` |
| Verbose | `--verbose` | `VERBOSE` | `false` |
| Debug | `--debug` | `DEBUG` | `false` |
| Similarity threshold | `--similarity-threshold` | `SEMANTIC_THRESHOLD` | `0.3` |
| Top-K docs | `--top-k` | `SEMANTIC_TOP_K` | `20` |

**Note**: Semantic pre-filtering is mandatory. Validation fails with ERROR if the semantic index is not built or `OPENAI_API_KEY` is missing.

**API key handling:**
- API keys are environment-variable only (not CLI) for security
- Key variable is determined by model prefix: `GOOGLE_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`
- Missing API key is a fatal error with clear message

**Cost tracking configuration:**
- `COST_INPUT_<model>` and `COST_OUTPUT_<model>` - Cost per million tokens
- These follow the same precedence as other env vars: `.env` file < environment variables
- Model names must have dashes replaced with underscores (e.g., `gpt-5-mini` → `gpt_5_mini`)
- Both input and output costs must be set for cost calculation to work
- No CLI flag equivalent - environment-only configuration
- Optional: If not configured, token counts are still shown but costs are omitted
- Used at runtime for debug/verbose output, not affecting validation behavior

## Consequences

### Positive

- **Predictable behavior**: Clear precedence rules eliminate ambiguity
- **CI-friendly**: Environment variables work naturally in CI/CD pipelines
- **Developer ergonomics**: CLI flags allow quick overrides during development
- **Secure by default**: API keys cannot be accidentally exposed in CLI arguments
- **Sensible defaults**: Tool works out-of-the-box for common setups

### Negative

- **Configuration spread**: Settings may exist in multiple places, requiring documentation
- **No config file**: No `.doc-checkrc` file support means longer CLI commands for complex setups

### Neutral

- Zod schema validation ensures type safety for all configuration values
- Integer environment variables are parsed with fallback to defaults on parse failure
- Model-to-provider mapping is handled automatically based on model name prefixes
