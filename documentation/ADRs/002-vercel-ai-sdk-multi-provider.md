# ADR-002: Vercel AI SDK for Multi-Provider LLM Support

## Status

Accepted

## Context

The doc-check tool needs to call LLM APIs to perform documentation analysis. Different teams and organizations have different LLM provider preferences based on:

- Cost considerations
- Existing API key availability
- Model performance preferences
- Compliance and data residency requirements

Building direct integrations with each provider (Google, Anthropic, OpenAI) would require maintaining three separate API clients with different interfaces, error handling, and response formats.

## Decision

We use the [Vercel AI SDK](https://sdk.vercel.ai/) as a unified abstraction layer for LLM providers. Specifically:

- **Core package**: `ai` for the `generateObject()` function that handles structured output
- **Provider packages**: `@ai-sdk/google`, `@ai-sdk/anthropic`, `@ai-sdk/openai`

The SDK provides:
- Consistent interface across providers via `createGoogleGenerativeAI()`, `createAnthropic()`, `createOpenAI()`
- Built-in Zod schema validation for structured JSON output
- Automatic retries and error handling
- Type-safe responses matching our defined schemas

Provider selection is determined by model name prefix (e.g., `gemini-` → Google, `claude-` → Anthropic, `gpt-` → OpenAI).

API keys are loaded from environment variables (`GOOGLE_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`), which can be set directly in the shell or via `.env` files (auto-loaded via `dotenv/config` at application startup).

## Consequences

### Positive

- **Single API surface**: One `generate()` function works with all providers
- **Structured output**: Native Zod schema support ensures type-safe responses
- **Provider flexibility**: Users can switch providers by changing the model name
- **Reduced maintenance**: Vercel maintains provider compatibility
- **Future-proof**: New providers can be added without architectural changes

### Negative

- **Dependency risk**: Reliance on Vercel's SDK maintenance schedule
- **Feature lag**: Provider-specific features may not be immediately available
- **Abstraction cost**: Some provider-specific optimizations may not be possible

### Neutral

- The SDK is MIT licensed and widely adopted in the JavaScript ecosystem
- Default temperature is set to 0 for deterministic output
- Max retries is set to 2 to handle transient failures
