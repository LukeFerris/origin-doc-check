# How-To Guides

Practical, step-by-step guides for common doc-check tasks.

## Available Guides

### Setup & Installation

- [Set Up Git Hooks](setup-pre-commit-hooks.md) - Integrate doc-check with husky using the commit-msg hook for reliable commit message access

### Configuration

- [Configure API Providers](configure-api-providers.md) - Set up OpenAI, Anthropic, or Google as your LLM provider
- [Customize Configuration](customize-configuration.md) - Tailor doc-check settings to your project's needs
- [Environment Configuration](environment-configuration.md) - Configure doc-check using environment variables and .env files

### Performance & Optimization

- [Semantic Vector Pre-Filtering](semantic-vector-pre-filtering.md) - Use vector search to pre-filter docs and reduce LLM costs

### Development

- [Testing and Coverage](testing-and-coverage.md) - Run unit tests and understand coverage reports

### Troubleshooting

- [Troubleshooting Guide](troubleshooting.md) - Diagnose and resolve common issues

## Quick Start

1. Get an API key from your preferred provider (OpenAI, Anthropic, or Google)
2. Set the environment variable in one of two ways:
   - Add to a `.env` file in your project root (auto-loaded via `dotenv/config`):
     ```bash
     OPENAI_API_KEY=your-key
     ```
   - Or export directly: `export OPENAI_API_KEY=your-key`
3. Run `doc-check` in your git repository

Note: doc-check automatically loads `.env` files at startup, so you don't need to manually export environment variables each time.

For detailed setup instructions, start with the [Configure API Providers](configure-api-providers.md) guide.
