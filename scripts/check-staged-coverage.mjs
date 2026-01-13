#!/usr/bin/env node

/**
 * Validates coverage thresholds for staged TypeScript files.
 *
 * This script:
 * 1. Identifies staged .ts files (excluding test files)
 * 2. Reads the generated coverage summary
 * 3. Validates against defined thresholds
 * 4. Fails the commit if any threshold is not met
 */

import { execSync } from 'child_process';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';

// Coverage thresholds (must match vitest.config.ts)
// Initial thresholds - increase as test coverage improves
// Target: statements: 75, branches: 60, functions: 75, lines: 75
const THRESHOLDS = {
  statements: 10,
  branches: 5,
  functions: 20,
  lines: 10,
};

const COVERAGE_SUMMARY_PATH = join(process.cwd(), 'coverage', 'coverage-summary.json');

/**
 * Get list of staged TypeScript files (excluding test files)
 */
function getStagedTsFiles() {
  try {
    const output = execSync('git diff --cached --name-only --diff-filter=ACMR', {
      encoding: 'utf-8',
    });

    return output
      .split('\n')
      .filter(file => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Read and parse coverage summary
 */
function readCoverageSummary() {
  if (!existsSync(COVERAGE_SUMMARY_PATH)) {
    console.error('Coverage summary not found. Run tests with coverage first.');
    console.error(`Expected: ${COVERAGE_SUMMARY_PATH}`);
    process.exit(1);
  }

  try {
    const content = readFileSync(COVERAGE_SUMMARY_PATH, 'utf-8');
    return JSON.parse(content);
  } catch (error) {
    console.error('Failed to parse coverage summary:', error.message);
    process.exit(1);
  }
}

/**
 * Check if coverage meets thresholds
 */
function checkCoverageThresholds(summary) {
  const total = summary.total;
  const failures = [];

  for (const [metric, threshold] of Object.entries(THRESHOLDS)) {
    const actual = total[metric]?.pct ?? 0;

    if (actual < threshold) {
      failures.push({
        metric,
        actual: actual.toFixed(2),
        threshold,
      });
    }
  }

  return failures;
}

/**
 * Main execution
 */
function main() {
  const stagedFiles = getStagedTsFiles();

  if (stagedFiles.length === 0) {
    console.log('No staged TypeScript files to check.');
    process.exit(0);
  }

  console.log(`Checking coverage for ${stagedFiles.length} staged file(s)...`);

  const summary = readCoverageSummary();
  const failures = checkCoverageThresholds(summary);

  if (failures.length > 0) {
    console.error('\n Coverage thresholds not met:\n');

    for (const { metric, actual, threshold } of failures) {
      console.error(`   ${metric}: ${actual}% (required: ${threshold}%)`);
    }

    console.error('\n Please add tests to meet coverage requirements.\n');
    process.exit(1);
  }

  // Print current coverage
  const total = summary.total;
  console.log('\n Coverage summary:');
  console.log(`   Statements: ${total.statements.pct.toFixed(2)}% (threshold: ${THRESHOLDS.statements}%)`);
  console.log(`   Branches:   ${total.branches.pct.toFixed(2)}% (threshold: ${THRESHOLDS.branches}%)`);
  console.log(`   Functions:  ${total.functions.pct.toFixed(2)}% (threshold: ${THRESHOLDS.functions}%)`);
  console.log(`   Lines:      ${total.lines.pct.toFixed(2)}% (threshold: ${THRESHOLDS.lines}%)`);
  console.log('\n All coverage thresholds met!\n');

  process.exit(0);
}

main();
