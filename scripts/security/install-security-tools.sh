#!/bin/bash

echo "========================================="
echo "Installing Security Tools"
echo "========================================="
echo ""

# Check if running on macOS
if [[ "$OSTYPE" != "darwin"* ]]; then
    echo "WARNING: This script is optimized for macOS."
    echo "For Linux, please install manually:"
    echo "  - Semgrep: pip install semgrep"
    echo "  - OSV-Scanner: go install github.com/google/osv-scanner/cmd/osv-scanner@latest"
    exit 1
fi

# Check if Homebrew is installed
if ! command -v brew &> /dev/null; then
    echo "ERROR: Homebrew is not installed."
    echo "Install Homebrew from: https://brew.sh"
    exit 1
fi

echo "Homebrew found. Installing security tools..."
echo ""

# Install Semgrep
if command -v semgrep &> /dev/null; then
    echo "✓ Semgrep is already installed"
    semgrep --version
else
    echo "Installing Semgrep..."
    brew install semgrep
    echo "✓ Semgrep installed successfully"
fi

echo ""

# Install OSV-Scanner
if command -v osv-scanner &> /dev/null; then
    echo "✓ OSV-Scanner is already installed"
    osv-scanner --version
else
    echo "Installing OSV-Scanner..."
    brew install osv-scanner
    echo "✓ OSV-Scanner installed successfully"
fi

echo ""
echo "========================================="
echo "Security Tools Installation Complete"
echo "========================================="
echo ""
echo "Installed tools:"
echo "  - Semgrep (SAST)"
echo "  - OSV-Scanner (SCA)"
echo ""
echo "Next steps:"
echo "  1. Run 'yarn install' to install npm dependencies"
echo "  2. Run 'yarn prepare' to setup Husky git hooks"
echo ""
