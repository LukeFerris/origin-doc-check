# doc-check

AI-powered documentation change validator for agent-authored repositories.

## Overview

`doc-check` ensures documentation remains a commit-time invariant by using a multi-role LLM reasoning loop to determine if documentation changes are required.

**The Three Roles:**

1. **Scouts** - Analyze each existing documentation file to determine if it needs updates based on the commit
2. **Factory** - Speculates on whether new documentation files should be created
3. **Judge** - Synthesizes all findings and delivers a final authoritative verdict

## Installation

### Via Homebrew (macOS/Linux)

```bash
brew tap yourusername/doc-check
brew install doc-check
```

### Via npm

```bash
npm install -g doc-check
```

### From GitHub Releases

Download the binary for your platform from [Releases](https://github.com/yourusername/doc-check/releases).

## Usage

```bash
# Run validation with Google Gemini (default)
export GOOGLE_API_KEY=your-key
doc-check

# Use Claude
export ANTHROPIC_API_KEY=your-key
doc-check --model claude-haiku-4-5

# Use GPT
export OPENAI_API_KEY=your-key
doc-check --model gpt-5.2

# With options
doc-check --docs-root docs/ --output json --verbose
```

### Options

| Option | Description | Default |
|--------|-------------|---------|
| `-m, --model <model>` | LLM model to use | `gemini-3-flash` |
| `-d, --docs-root <path>` | Documentation directory | `documentation/` |
| `-b, --max-batch-size <n>` | Max docs per scout batch | `30` |
| `-o, --output <format>` | Output format: text, json | `text` |
| `-t, --timeout <ms>` | Timeout in milliseconds | `120000` |
| `-v, --verbose` | Enable verbose output | - |
| `--dry-run` | Show what would be analyzed | - |
| `--debug` | Enable debug logging | - |
| `--commit-msg-file <path>` | Path to commit message file | - |
| `--list-models` | List supported models | - |

### Exit Codes

| Code | Meaning |
|------|---------|
| 0 | PASS - documentation is complete |
| 1 | FAIL - documentation changes required |
| 2 | ERROR - system/config/API failure |

## Supported Models

### Google Gemini (requires `GOOGLE_API_KEY`)
- `gemini-3-flash` (default) - Fast and capable
- `gemini-3-pro` - Pro tier with enhanced reasoning
- `gemini-2.0-flash` - Previous generation

### Anthropic Claude (requires `ANTHROPIC_API_KEY`)
- `claude-opus-4-5` - Most capable
- `claude-sonnet-4-5` - Balanced
- `claude-haiku-4-5` - Fast and efficient

### OpenAI GPT (requires `OPENAI_API_KEY`)
- `gpt-5.2` - Latest flagship
- `gpt-5.1` - Previous flagship
- `gpt-5-mini` - Smaller variant
- `gpt-4.1` - GPT-4.1 family
- `gpt-4.1-mini` - Smaller GPT-4.1

## Git Hook Integration

doc-check uses the `commit-msg` hook to reliably access the commit message. Create `.husky/commit-msg`:

```bash
#!/bin/sh
doc-check --commit-msg-file "$1"
```

The `--commit-msg-file` flag accepts the commit message file path that git passes to the hook as `$1`.

For graceful fallback when doc-check isn't installed:

```bash
#!/bin/bash
if command -v doc-check &> /dev/null; then
    doc-check --commit-msg-file "$1"
else
    echo "Warning: doc-check not installed, skipping documentation validation"
    exit 0
fi
```

See [How to Set Up Git Hooks](documentation/how-to-guides/setup-pre-commit-hooks.md) for detailed instructions.

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `LLM_MODEL` | No | `gemini-3-flash` | Model to use |
| `GOOGLE_API_KEY` | If using Gemini | - | Google API key |
| `ANTHROPIC_API_KEY` | If using Claude | - | Anthropic API key |
| `OPENAI_API_KEY` | If using GPT | - | OpenAI API key |
| `DOCS_ROOT` | No | `documentation/` | Docs directory |
| `MAX_BATCH_SIZE` | No | `30` | Scout batch size |
| `OUTPUT_FORMAT` | No | `text` | Output format |
| `TIMEOUT_MS` | No | `120000` | Request timeout |

## How It Works

1. **Read commit message** - Used as the authoritative intent summary
2. **Scan documentation** - Find all docs in `DOCS_ROOT`
3. **Filter staged docs** - Skip docs already being committed (assumed correct)
4. **Run Scouts + Factory** - Parallel analysis of existing and potential new docs
5. **Judge synthesizes** - Final verdict with required actions

The Judge has full authority to accept, reject, or modify Scout and Factory suggestions. Only the Judge's verdict matters.

## Development

```bash
# Install dependencies
npm install

# Run in development
npm run dev

# Build
npm run build

# Build binaries
npm run build:binary
```

## License

MIT
