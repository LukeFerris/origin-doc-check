# doc-check

AI-powered documentation change validator CLI tool.

## Primary rules (do not remove)

- Always commit your changes as the last thing you do
- Post commit you must finish with a summary of the pre-commit hooks status that ran during the commit and their outcomes.
- Never use --no-verify to skip pre-commit checks

## Project Structure

```
src/
├── index.ts              # CLI entry point
├── config.ts             # Configuration loading
├── types.ts              # TypeScript type definitions
├── core/
│   ├── orchestrator.ts   # Main validation flow
│   ├── git.ts            # Git operations
│   └── scanner.ts        # Documentation file scanning
├── agents/
│   ├── scout.ts          # Per-file analysis agent
│   ├── factory.ts        # New doc speculation agent
│   └── judge.ts          # Final verdict synthesis
├── llm/
│   └── provider.ts       # Vercel AI SDK wrapper
└── output/
    └── formatter.ts      # Output formatting (text/json)
```

## Development

```bash
npm install     # Install dependencies
npm run dev     # Run in development mode
npm run build   # Build TypeScript
npm run build:binary  # Build standalone binaries
```

## Architecture

Uses a three-role LLM system:

1. **Scouts** - Parallel per-file analysis
2. **Factory** - New documentation speculation
3. **Judge** - Final synthesis and verdict

All roles use the Vercel AI SDK for multi-provider support (Google, Anthropic, OpenAI).
