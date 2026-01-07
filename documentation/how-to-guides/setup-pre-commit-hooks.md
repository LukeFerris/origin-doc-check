# How to Set Up Pre-Commit Hooks

This guide walks you through integrating doc-check with your git pre-commit workflow using husky and lint-staged.

## Prerequisites

- Node.js 18+
- An existing npm/yarn project
- Git repository initialized

## Step 1: Install Required Dependencies

```bash
npm install --save-dev husky lint-staged
```

## Step 2: Initialize Husky

```bash
npx husky init
```

This creates a `.husky/` directory and adds a `prepare` script to your package.json.

## Step 3: Configure lint-staged

Add a `lint-staged` configuration to your `package.json`:

```json
{
  "lint-staged": {
    "**/*.{ts,tsx,js,jsx,py,go,rs}": [
      "doc-check"
    ]
  }
}
```

This runs doc-check whenever code files are staged for commit.

## Step 4: Create the Pre-Commit Hook

Create or edit `.husky/pre-commit`:

```bash
#!/bin/sh
npx lint-staged
```

Make it executable:

```bash
chmod +x .husky/pre-commit
```

## Step 5: Add Graceful Fallback (Optional)

For teams where not everyone has doc-check installed, use a wrapper script:

```bash
#!/bin/bash
# scripts/doc-check-wrapper.sh

if command -v doc-check &> /dev/null; then
    doc-check "$@"
else
    echo "Warning: doc-check not installed, skipping documentation validation"
    exit 0
fi
```

Then reference this script in your lint-staged config:

```json
{
  "lint-staged": {
    "**/*.{ts,tsx,js,jsx}": [
      "./scripts/doc-check-wrapper.sh"
    ]
  }
}
```

## Step 6: Set Up Environment Variables

Ensure your API key is available. Add to your shell profile (`.bashrc`, `.zshrc`, etc.):

```bash
export OPENAI_API_KEY=your-key-here
# or
export ANTHROPIC_API_KEY=your-key-here
# or
export GOOGLE_API_KEY=your-key-here
```

Alternatively, use a `.env` file with [dotenv](https://github.com/motdotla/dotenv) or similar.

## Verifying the Setup

1. Make a code change
2. Stage the change: `git add .`
3. Attempt to commit: `git commit -m "test: verify doc-check hook"`
4. doc-check should run and either PASS or FAIL based on documentation completeness

## Troubleshooting

### Hook not running

- Verify husky is initialized: check for `.husky/` directory
- Ensure the pre-commit hook is executable
- Run `npx husky` to verify husky is working

### doc-check not found

- Install globally: `npm install -g doc-check`
- Or use the graceful fallback wrapper script

### API key errors

- Verify your API key environment variable is set
- Check that the key is valid and has appropriate permissions

## Example Complete Setup

Here's a minimal `package.json` with everything configured:

```json
{
  "name": "my-project",
  "scripts": {
    "prepare": "husky"
  },
  "devDependencies": {
    "husky": "^9.0.0",
    "lint-staged": "^15.0.0"
  },
  "lint-staged": {
    "**/*.{ts,tsx,js,jsx}": [
      "doc-check"
    ]
  }
}
```
