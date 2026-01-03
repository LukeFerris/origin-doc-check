#!/bin/bash
set -e

if ! command -v semgrep &> /dev/null; then
    echo "ERROR: semgrep is not installed."
    echo "Install with: brew install semgrep"
    echo "Or run: ./scripts/security/install-security-tools.sh"
    exit 1
fi

FILES="$@"
if [ -z "$FILES" ]; then
    echo "No files to scan for SAST."
    exit 0
fi

echo "Running SAST scan on staged files..."

# Run semgrep with OWASP Top 10 and TypeScript security rules
semgrep scan \
    --config "p/owasp-top-ten" \
    --config "p/typescript" \
    --error \
    --metrics off \
    --timeout 30 \
    $FILES

RESULT=$?
if [ $RESULT -ne 0 ]; then
    echo ""
    echo "========================================="
    echo "SAST ISSUES FOUND!"
    echo "========================================="
    echo "Please review and fix the security issues above."
    echo ""
    echo "To bypass specific false positives, use:"
    echo "  // nosemgrep: rule-id-here"
    echo ""
    echo "To skip this check temporarily (not recommended):"
    echo "  git commit --no-verify"
    echo "========================================="
    exit 1
fi

echo "✓ No SAST issues found in staged files."
exit 0
