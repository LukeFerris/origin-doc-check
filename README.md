# My App

React + Express TypeScript monorepo template with comprehensive pre-commit security and quality gates.

## Quick Start

### 1. Install Dependencies

```bash
yarn install
```

This will automatically:
- Install all npm dependencies
- Setup Husky git hooks (via the `prepare` script)

### 2. Install Security Tools

The pre-commit hooks require external security tools. Install them with:

```bash
./scripts/security/install-security-tools.sh
```

Or manually on macOS:
```bash
brew install semgrep osv-scanner
```

### 3. Run Development Servers

```bash
# Start both API and web in parallel
yarn dev

# Or run individually
yarn dev:api  # Express API on http://localhost:3001
yarn dev:web  # React app on http://localhost:3000
```

## Project Structure

```
my-app/
├── api/                       # Express TypeScript backend
│   ├── src/
│   │   └── index.ts          # API entry point
│   ├── package.json
│   └── tsconfig.json
├── web/                       # React TypeScript frontend
│   ├── src/
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── .husky/                    # Husky git hooks
│   └── pre-commit
├── scripts/                   # Utility scripts
│   ├── security/
│   │   ├── check-sast.sh
│   │   ├── check-dependencies.sh
│   │   └── install-security-tools.sh
│   └── check-staged-coverage.js
├── .gitignore
├── .secretlintrc.json
├── eslint.config.js
├── tsconfig.json
├── package.json
└── README.md
```

## Pre-Commit Hooks

This repository uses a comprehensive pre-commit pipeline that runs automatically on `git commit`.

### What Gets Checked

| Category | Tool | Purpose | Files |
|----------|------|---------|-------|
| **Secrets** | secretlint | Detect hardcoded credentials | All staged files |
| **SAST** | Semgrep | Static security analysis | `.ts`, `.tsx` files |
| **Linting** | ESLint | Code quality & style | `.ts`, `.tsx` files |
| **Type Checking** | TypeScript | Type safety | All TS files in project |
| **Unit Tests** | Vitest | Test execution | Related test files |
| **Coverage** | Vitest | Coverage thresholds | Staged files |
| **Build** | Vite/tsc | Build verification | Entire project |
| **Dependencies** | OSV-Scanner | Vulnerability scanning | When lockfiles change |

### Execution Flow

When you commit TypeScript files, the following happens sequentially:

```
1. secretlint     → Scan for hardcoded secrets
2. semgrep        → SAST security scan (OWASP Top 10)
3. eslint         → Code linting
4. tsc --noEmit   → Type checking
5. vitest         → Run tests with coverage
6. coverage check → Verify coverage thresholds
7. build          → Verify project builds
```

If any step fails, the commit is blocked.

## Security Tools

### Secretlint

Prevents hardcoded credentials from being committed.

**Configuration:** [.secretlintrc.json](.secretlintrc.json)

Detects:
- AWS keys, GitHub tokens, Slack tokens
- API keys and passwords
- Private keys (SSH, PGP)
- High-entropy strings

### Semgrep (SAST)

Static Application Security Testing for code vulnerabilities.

**Script:** [scripts/security/check-sast.sh](scripts/security/check-sast.sh)

**Rulesets:**
- `p/owasp-top-ten` - OWASP Top 10 vulnerabilities
- `p/typescript` - TypeScript security patterns

Detects:
- XSS, SQL/NoSQL injection
- Command injection, path traversal
- Insecure crypto usage
- Hardcoded secrets

**Bypass false positives:**
```typescript
// nosemgrep: rule-id-here
const code = somethingFlagged();
```

### OSV-Scanner (SCA)

Software Composition Analysis for dependency vulnerabilities.

**Script:** [scripts/security/check-dependencies.sh](scripts/security/check-dependencies.sh)

Runs when: `yarn.lock` or `package-lock.json` is modified

## Common Tasks

### Run All Checks Manually

```bash
# Lint
yarn lint

# Type check
yarn type-check

# Run tests
yarn test

# Run tests with coverage
yarn test:coverage

# Build
yarn build
```

### Bypass Pre-Commit (Emergency Only!)

```bash
git commit --no-verify -m "Emergency fix: reason here"
```

**Note:** Use sparingly and with good reason!

### Exclude Files from Checks

**Secretlint:** Add patterns to [.secretlintignore](.secretlintignore)

**ESLint:** Add to `ignores` in [eslint.config.js](eslint.config.js)

**TypeScript:** Add to `exclude` in [tsconfig.json](tsconfig.json)

## Troubleshooting

### "Command not found: semgrep"

```bash
brew install semgrep
```

### "Command not found: osv-scanner"

```bash
brew install osv-scanner
```

### ESLint peer dependency warnings

These are expected with ESLint 9.x and can be safely ignored. The configuration works correctly.

### Pre-commit is slow

- The first run after changes may be slow due to type checking and building
- Subsequent runs use caching and are faster
- Consider running checks manually during development: `yarn lint`, `yarn type-check`

### Coverage check fails

- Ensure your changes include tests
- Current thresholds: 80% for statements, branches, functions, and lines
- Update thresholds in [scripts/check-staged-coverage.js](scripts/check-staged-coverage.js) if needed

## Adding New Packages

When adding new TypeScript packages to the monorepo:

1. Add package directory to `workspaces` in root [package.json](package.json)
2. Ensure package has its own `tsconfig.json` extending the root config
3. Add package-specific lint-staged rules if needed

## Coverage Thresholds

Current thresholds (in [scripts/check-staged-coverage.js](scripts/check-staged-coverage.js)):

```javascript
{
  statements: 80,
  branches: 80,
  functions: 80,
  lines: 80
}
```

Adjust these based on your project's needs.

## Security Policy

- Never commit secrets, credentials, or API keys
- All dependencies are scanned for known vulnerabilities
- SAST checks run on every commit
- Coverage thresholds enforce test quality
- Use `--no-verify` only in genuine emergencies

## License

[Add your license here]
