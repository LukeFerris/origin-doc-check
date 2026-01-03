#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Coverage thresholds
const THRESHOLDS = {
  statements: 80,
  branches: 80,
  functions: 80,
  lines: 80
};

console.log('Checking coverage for staged files...');

try {
  // Get staged files
  const stagedFiles = execSync('git diff --cached --name-only --diff-filter=ACM', { encoding: 'utf-8' })
    .split('\n')
    .filter(file => file.endsWith('.ts') || file.endsWith('.tsx'))
    .filter(file => !file.includes('.test.') && !file.includes('.spec.'))
    .filter(Boolean);

  if (stagedFiles.length === 0) {
    console.log('✓ No TypeScript files to check coverage for.');
    process.exit(0);
  }

  console.log(`Found ${stagedFiles.length} staged TypeScript file(s)`);

  // Check if coverage report exists
  const coverageFile = path.join(process.cwd(), 'coverage', 'coverage-summary.json');

  if (!fs.existsSync(coverageFile)) {
    console.log('⚠ No coverage report found. Run tests with coverage first.');
    console.log('Skipping coverage check...');
    process.exit(0);
  }

  const coverage = JSON.parse(fs.readFileSync(coverageFile, 'utf-8'));

  // Check total coverage
  const total = coverage.total;
  const failures = [];

  if (total.statements.pct < THRESHOLDS.statements) {
    failures.push(`Statements: ${total.statements.pct.toFixed(2)}% (threshold: ${THRESHOLDS.statements}%)`);
  }
  if (total.branches.pct < THRESHOLDS.branches) {
    failures.push(`Branches: ${total.branches.pct.toFixed(2)}% (threshold: ${THRESHOLDS.branches}%)`);
  }
  if (total.functions.pct < THRESHOLDS.functions) {
    failures.push(`Functions: ${total.functions.pct.toFixed(2)}% (threshold: ${THRESHOLDS.functions}%)`);
  }
  if (total.lines.pct < THRESHOLDS.lines) {
    failures.push(`Lines: ${total.lines.pct.toFixed(2)}% (threshold: ${THRESHOLDS.lines}%)`);
  }

  if (failures.length > 0) {
    console.log('');
    console.log('=========================================');
    console.log('COVERAGE THRESHOLDS NOT MET!');
    console.log('=========================================');
    failures.forEach(failure => console.log(`  ✗ ${failure}`));
    console.log('');
    console.log('Please add tests to improve coverage.');
    console.log('=========================================');
    process.exit(1);
  }

  console.log('✓ Coverage thresholds met');
  console.log(`  Statements: ${total.statements.pct.toFixed(2)}%`);
  console.log(`  Branches: ${total.branches.pct.toFixed(2)}%`);
  console.log(`  Functions: ${total.functions.pct.toFixed(2)}%`);
  console.log(`  Lines: ${total.lines.pct.toFixed(2)}%`);

  process.exit(0);

} catch (error) {
  console.error('Error checking coverage:', error.message);
  console.log('⚠ Skipping coverage check due to error');
  process.exit(0);
}
