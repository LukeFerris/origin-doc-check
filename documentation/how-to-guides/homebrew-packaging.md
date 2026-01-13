# Homebrew Packaging Guide

This guide explains how to compile doc-check into standalone binaries and distribute them via Homebrew.

## Overview

Homebrew distribution involves three steps:
1. Build standalone binaries for macOS (ARM64 and x64)
2. Create a GitHub release with the binaries
3. Set up a Homebrew tap with a formula

## Prerequisites

- Node.js 18+ installed
- GitHub repository for releases
- (Optional) A separate repository for your Homebrew tap

## Step 1: Build Standalone Binaries

doc-check uses [pkg](https://github.com/vercel/pkg) to compile Node.js into standalone executables.

### Build All Platforms

```bash
npm run build:binary
```

This creates binaries in the `binaries/` directory:
- `index-macos-arm64` - Apple Silicon Macs
- `index-macos-x64` - Intel Macs
- `index-linux-x64` - Linux (x64)

### How It Works

The build process:
1. Bundles TypeScript with esbuild into a single JS file
2. pkg compiles the bundle with Node.js runtime into a standalone binary

Configuration in `package.json`:
```json
{
  "scripts": {
    "build:bundle": "esbuild src/index.ts --bundle --platform=node --target=node18 --outfile=dist/index.js --format=esm",
    "build:binary": "npm run build:bundle && pkg dist/index.js --targets node18-macos-arm64,node18-macos-x64,node18-linux-x64 --out-path binaries/"
  },
  "pkg": {
    "scripts": "dist/**/*.js",
    "targets": ["node18-macos-arm64", "node18-macos-x64", "node18-linux-x64"]
  }
}
```

## Step 2: Create a GitHub Release

### Prepare Release Assets

Rename and compress binaries for distribution:

```bash
VERSION="1.0.0"

# Create release directory
mkdir -p release

# Package macOS ARM64
cp binaries/index-macos-arm64 release/doc-check
chmod +x release/doc-check
tar -czvf release/doc-check-${VERSION}-macos-arm64.tar.gz -C release doc-check

# Package macOS x64
cp binaries/index-macos-x64 release/doc-check
chmod +x release/doc-check
tar -czvf release/doc-check-${VERSION}-macos-x64.tar.gz -C release doc-check

# Package Linux x64
cp binaries/index-linux-x64 release/doc-check
chmod +x release/doc-check
tar -czvf release/doc-check-${VERSION}-linux-x64.tar.gz -C release doc-check

# Clean up
rm release/doc-check
```

### Generate SHA256 Checksums

Homebrew requires SHA256 checksums for verification:

```bash
cd release
shasum -a 256 *.tar.gz > checksums.txt
cat checksums.txt
```

Output:
```
abc123...  doc-check-1.0.0-macos-arm64.tar.gz
def456...  doc-check-1.0.0-macos-x64.tar.gz
ghi789...  doc-check-1.0.0-linux-x64.tar.gz
```

### Create GitHub Release

```bash
gh release create v${VERSION} \
  release/doc-check-${VERSION}-macos-arm64.tar.gz \
  release/doc-check-${VERSION}-macos-x64.tar.gz \
  release/doc-check-${VERSION}-linux-x64.tar.gz \
  --title "doc-check v${VERSION}" \
  --notes "Release notes here"
```

## Step 3: Create a Homebrew Tap

A "tap" is a third-party Homebrew repository containing formulas.

### Option A: Create Your Own Tap (Recommended for Private/New Projects)

#### 1. Create the Tap Repository

Create a new GitHub repository named `homebrew-tap` (or `homebrew-<name>`).

```bash
# Clone your new tap repo
git clone https://github.com/YOUR_USERNAME/homebrew-tap.git
cd homebrew-tap

# Create Formula directory
mkdir -p Formula
```

#### 2. Create the Formula

Create `Formula/doc-check.rb`:

```ruby
class DocCheck < Formula
  desc "AI-powered documentation change validator"
  homepage "https://github.com/YOUR_USERNAME/doc-check"
  version "1.0.0"
  license "MIT"

  on_macos do
    on_arm do
      url "https://github.com/YOUR_USERNAME/doc-check/releases/download/v1.0.0/doc-check-1.0.0-macos-arm64.tar.gz"
      sha256 "REPLACE_WITH_ARM64_SHA256"
    end
    on_intel do
      url "https://github.com/YOUR_USERNAME/doc-check/releases/download/v1.0.0/doc-check-1.0.0-macos-x64.tar.gz"
      sha256 "REPLACE_WITH_X64_SHA256"
    end
  end

  on_linux do
    url "https://github.com/YOUR_USERNAME/doc-check/releases/download/v1.0.0/doc-check-1.0.0-linux-x64.tar.gz"
    sha256 "REPLACE_WITH_LINUX_SHA256"
  end

  def install
    bin.install "doc-check"
  end

  test do
    assert_match "doc-check", shell_output("#{bin}/doc-check --version")
  end
end
```

#### 3. Push and Test

```bash
git add Formula/doc-check.rb
git commit -m "Add doc-check formula v1.0.0"
git push origin main

# Test installation
brew tap YOUR_USERNAME/tap
brew install doc-check
```

### Option B: Submit to Homebrew Core (For Popular Public Projects)

For widely-used projects, you can submit to `homebrew-core`:

1. Fork [homebrew-core](https://github.com/Homebrew/homebrew-core)
2. Create a formula in `Formula/d/doc-check.rb`
3. Submit a pull request

Requirements for homebrew-core:
- Project must be notable (GitHub stars, users)
- Must have a stable release
- No binaries - must build from source (use Node.js formula dependency)

## Step 4: Automate Releases (Optional)

Create `.github/workflows/release.yml`:

```yaml
name: Release

on:
  push:
    tags:
      - 'v*'

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '18'

      - name: Install dependencies
        run: npm ci

      - name: Build binaries
        run: npm run build:binary

      - name: Package releases
        run: |
          VERSION=${GITHUB_REF#refs/tags/v}
          mkdir -p release

          for arch in macos-arm64 macos-x64 linux-x64; do
            cp binaries/index-${arch} release/doc-check
            chmod +x release/doc-check
            tar -czvf release/doc-check-${VERSION}-${arch}.tar.gz -C release doc-check
            rm release/doc-check
          done

          cd release && shasum -a 256 *.tar.gz > checksums.txt

      - name: Create Release
        uses: softprops/action-gh-release@v1
        with:
          files: |
            release/*.tar.gz
            release/checksums.txt

  update-formula:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - name: Update Homebrew formula
        run: |
          # Clone tap repo
          git clone https://x-access-token:${{ secrets.TAP_REPO_TOKEN }}@github.com/YOUR_USERNAME/homebrew-tap.git
          cd homebrew-tap

          VERSION=${GITHUB_REF#refs/tags/v}

          # Download checksums
          curl -sL https://github.com/YOUR_USERNAME/doc-check/releases/download/v${VERSION}/checksums.txt -o checksums.txt

          # Update formula (use sed or a script)
          # ... update version and sha256 values

          git add Formula/doc-check.rb
          git commit -m "Update doc-check to ${VERSION}"
          git push
```

## Usage After Installation

Once published, users can install with:

```bash
# Add your tap (one-time)
brew tap YOUR_USERNAME/tap

# Install
brew install doc-check

# Verify
doc-check --version
```

## Updating Your Formula

When releasing a new version:

1. Build new binaries: `npm run build:binary`
2. Create a new GitHub release with the binaries
3. Calculate new SHA256 checksums
4. Update the formula with new version and checksums
5. Push to your tap repository

## Troubleshooting

### Binary Won't Run: "cannot be opened because the developer cannot be verified"

macOS Gatekeeper blocks unsigned binaries. Users can bypass with:

```bash
xattr -d com.apple.quarantine $(which doc-check)
```

Or right-click the binary and select "Open" to approve it.

### Binary Too Large

pkg bundles the entire Node.js runtime (~50-80MB). To reduce size:

1. Use compression in the tarball (already done with gzip)
2. Consider using a lighter runtime target
3. For homebrew-core, build from source instead

### Formula Audit Failures

Run the Homebrew linter before submitting:

```bash
brew audit --strict --new-formula Formula/doc-check.rb
```

## Next Steps

- [Environment Setup](environment-setup.md) - Configure API keys after installation
- [Set Up Git Hooks](setup-pre-commit-hooks.md) - Automate validation in your workflow
