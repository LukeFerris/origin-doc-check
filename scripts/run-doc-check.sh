#!/bin/bash
# Wrapper script for running doc-check in commit-msg hooks
# Usage: Add to .husky/commit-msg: ./scripts/run-doc-check.sh "$1"
#
# - Runs doc-check if an API key is configured
# - Skips gracefully if no API key is set (with warning)
# - Blocks commit if doc-check fails with exit code 1 (docs incomplete)
# - Allows commit if doc-check passes or if API key is missing
#
# The commit-msg hook receives the path to the commit message file as $1,
# which we pass to doc-check via --commit-msg-file for reliable message reading.

# Source .env file if it exists (for local API key configuration)
if [ -f ".env" ]; then
    set -a  # Export all variables
    source .env
    set +a
fi

# Check if any LLM API key is set
if [ -z "$GOOGLE_API_KEY" ] && [ -z "$ANTHROPIC_API_KEY" ] && [ -z "$OPENAI_API_KEY" ]; then
    echo "⚠️  doc-check: No LLM API key found. Skipping documentation validation."
    echo "   Set GOOGLE_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY to enable."
    exit 0
fi

# Check if dist/index.js exists (doc-check has been built)
if [ ! -f "dist/index.js" ]; then
    echo "⚠️  doc-check: Not built yet. Run 'npm run build' first."
    exit 0
fi

# Run doc-check with the commit message file path
# $1 is the path to the commit message file (provided by git commit-msg hook)
COMMIT_MSG_FILE="$1"
shift  # Remove $1 so "$@" contains any additional args

if [ -n "$COMMIT_MSG_FILE" ]; then
    node dist/index.js --debug --commit-msg-file "$COMMIT_MSG_FILE" "$@"
else
    node dist/index.js --debug "$@"
fi
exit_code=$?

# Exit code 0 = PASS, 1 = FAIL (block commit), 2 = ERROR (allow commit with warning)
if [ $exit_code -eq 2 ]; then
    echo "⚠️  doc-check: System error occurred. Allowing commit, but please investigate."
    exit 0
fi

exit $exit_code
