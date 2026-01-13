# Testing and Coverage

This guide explains how to run unit tests and interpret coverage reports in the doc-check project.

## Running Tests

### Watch Mode (Development)

During development, run tests in watch mode for continuous feedback:

```bash
npm test
```

This starts Vitest in watch mode, automatically re-running tests when files change.

### Single Run

Run all tests once:

```bash
npm run test:run
```

### With Coverage

Generate a coverage report:

```bash
npm run test:coverage
```

This runs all tests and outputs a coverage summary to the terminal, plus detailed reports in the `coverage/` directory.

## Coverage Thresholds

The project enforces minimum coverage thresholds via `vitest.config.ts`:

| Metric | Threshold |
|--------|-----------|
| Statements | 95% |
| Branches | 90% |
| Functions | 95% |
| Lines | 95% |

If coverage drops below these thresholds, the test run fails.

### Pre-Commit Enforcement

lint-staged runs coverage checks on every commit. If your changes reduce coverage below thresholds, the commit is blocked.

To check coverage manually before committing:

```bash
npm run check-staged-coverage
```

## Coverage Exclusions

Certain files are excluded from coverage as they contain no executable code:

- `src/types.ts` - TypeScript interfaces only
- `src/semantic/types.ts` - TypeScript interfaces only
- `src/index.ts` - CLI entry point
- All `*.test.ts` files
- All `*.d.ts` files

These exclusions are configured in `vitest.config.ts`:

```typescript
coverage: {
  exclude: [
    'src/**/*.test.ts',
    'src/**/*.d.ts',
    'src/index.ts',
    'src/types.ts',
    'src/semantic/types.ts',
  ],
}
```

## Understanding Coverage Reports

### Terminal Output

After running `npm run test:coverage`, you'll see a summary like:

```
 % Coverage report from v8
-----------------------|---------|----------|---------|---------|
File                   | % Stmts | % Branch | % Funcs | % Lines |
-----------------------|---------|----------|---------|---------|
All files              |   98.12 |   92.64  |   97.5  |   98.12 |
 src/agents            |   100   |   100    |   100   |   100   |
 src/config.ts         |   97.5  |   90.91  |   100   |   97.5  |
 ...                   |   ...   |   ...    |   ...   |   ...   |
-----------------------|---------|----------|---------|---------|
```

### HTML Report

For a detailed interactive report:

```bash
npm run test:coverage
open coverage/index.html
```

The HTML report shows:
- Line-by-line coverage highlighting
- Uncovered branches and statements
- Function-level coverage details

## Writing Tests

### Test File Location

Test files are co-located with their source files:

```
src/
├── config.ts
├── config.test.ts
├── core/
│   ├── git.ts
│   ├── git.test.ts
│   └── ...
```

### Test Structure

Tests use Vitest with a BDD-style structure:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('functionName', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should handle normal case', () => {
    const result = functionName('input');
    expect(result).toBe('expected');
  });

  it('should handle edge case', () => {
    expect(() => functionName(null)).toThrow();
  });
});
```

### Mocking

Use `vi.mock()` for module-level mocks:

```typescript
vi.mock('fs', () => ({
  existsSync: vi.fn(),
  readFileSync: vi.fn(),
}));

// In tests
vi.mocked(existsSync).mockReturnValue(true);
```

### Testing LLM Calls

LLM-related functions should be mocked to avoid actual API calls:

```typescript
vi.mock('./embeddings.js', () => ({
  embedText: vi.fn().mockResolvedValue({
    embedding: new Array(512).fill(0.5),
    tokenCount: 10,
  }),
}));
```

## Troubleshooting

### Coverage Not Meeting Thresholds

1. Run `npm run test:coverage` to see current coverage
2. Check the HTML report for uncovered lines
3. Add tests for uncovered code paths
4. Focus on branch coverage (often the hardest to achieve)

### Tests Failing in Pre-Commit

If tests pass locally but fail in pre-commit:

1. Ensure all files are saved
2. Check for any uncommitted changes that tests depend on
3. Run `npm run test:run` to see full error output

### Flaky Tests

If tests intermittently fail:

1. Check for race conditions in async code
2. Ensure mocks are reset in `beforeEach`
3. Avoid depending on test order
4. Check for shared state between tests

## Related Guides

- [Set Up Git Hooks](setup-pre-commit-hooks.md) - Configure pre-commit test runs
- [Troubleshooting](troubleshooting.md) - Common issues and solutions
