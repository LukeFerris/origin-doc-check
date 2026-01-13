import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['node_modules', 'dist'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      reportsDirectory: './coverage',
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/**/*.d.ts',
        'src/index.ts', // CLI entry point
      ],
      // Initial thresholds - increase as test coverage improves
      // Target: statements: 75, branches: 60, functions: 75, lines: 75
      thresholds: {
        statements: 10,
        branches: 5,
        functions: 20,
        lines: 10,
      },
    },
  },
});
