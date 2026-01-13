import { describe, it, expect } from 'vitest';
import { formatOutput, getExitCode } from './formatter.js';
import type { ValidationResult } from '../types.js';
import type { Config } from '../config.js';

const createMockConfig = (overrides: Partial<Config> = {}): Config => ({
  model: 'gpt-4.1-mini',
  provider: 'openai',
  apiKey: 'test-key',
  docsRoot: 'documentation/',
  maxBatchSize: 30,
  outputFormat: 'text',
  timeoutMs: 120000,
  verbose: false,
  dryRun: false,
  debug: false,
  semantic: { enabled: true, threshold: 0.3, topK: 20, dbPath: '.semantic/index.db' },
  skipSemantic: false,
  ...overrides,
});

const createMockResult = (overrides: Partial<ValidationResult> = {}): ValidationResult => ({
  verdict: 'PASS',
  commitMessage: 'feat: Add new feature',
  scoutFindings: [],
  factoryOutput: null,
  judgeOutput: null,
  stats: {
    docsScanned: 10,
    docsSkipped: 2,
    scoutDurationMs: 100,
    factoryDurationMs: 50,
    judgeDurationMs: 75,
    totalDurationMs: 300,
    scoutTokens: { inputTokens: 1000, outputTokens: 100 },
    factoryTokens: { inputTokens: 500, outputTokens: 50 },
    judgeTokens: { inputTokens: 800, outputTokens: 80 },
  },
  ...overrides,
});

describe('formatOutput', () => {
  describe('JSON output', () => {
    it('should format result as JSON', () => {
      const config = createMockConfig({ outputFormat: 'json' });
      const result = createMockResult();

      const output = formatOutput(result, config);
      const parsed = JSON.parse(output);

      expect(parsed.verdict).toBe('PASS');
      expect(parsed.commitMessage).toBe('feat: Add new feature');
      expect(parsed.stats).toBeDefined();
    });

    it('should include required actions in JSON', () => {
      const config = createMockConfig({ outputFormat: 'json' });
      const result = createMockResult({
        verdict: 'FAIL',
        judgeOutput: {
          verdict: 'FAIL',
          required_actions: [
            { type: 'modify_existing', path: 'docs/api.md', rationale: 'Needs update' },
          ],
        },
      });

      const output = formatOutput(result, config);
      const parsed = JSON.parse(output);

      expect(parsed.requiredActions).toHaveLength(1);
      expect(parsed.requiredActions[0].path).toBe('docs/api.md');
    });

    it('should include error in JSON', () => {
      const config = createMockConfig({ outputFormat: 'json' });
      const result = createMockResult({
        verdict: 'ERROR',
        error: 'Something went wrong',
      });

      const output = formatOutput(result, config);
      const parsed = JSON.parse(output);

      expect(parsed.error).toBe('Something went wrong');
    });
  });

  describe('Text output', () => {
    it('should include header', () => {
      const config = createMockConfig();
      const result = createMockResult();

      const output = formatOutput(result, config);

      expect(output).toContain('Documentation Change Validator');
    });

    it('should include model info', () => {
      const config = createMockConfig();
      const result = createMockResult();

      const output = formatOutput(result, config);

      expect(output).toContain('gpt-4.1-mini');
      expect(output).toContain('OpenAI GPT');
    });

    it('should truncate long commit messages', () => {
      const config = createMockConfig();
      const result = createMockResult({
        commitMessage: 'feat: ' + 'A'.repeat(100),
      });

      const output = formatOutput(result, config);

      expect(output).toContain('...');
    });

    it('should show PASS verdict', () => {
      const config = createMockConfig();
      const result = createMockResult({ verdict: 'PASS' });

      const output = formatOutput(result, config);

      expect(output).toContain('VERDICT: ✓ PASS');
      expect(output).toContain('Documentation is complete');
    });

    it('should show FAIL verdict with actions', () => {
      const config = createMockConfig();
      const result = createMockResult({
        verdict: 'FAIL',
        judgeOutput: {
          verdict: 'FAIL',
          required_actions: [
            { type: 'modify_existing', path: 'docs/api.md', rationale: 'Update API docs' },
            { type: 'create_new', path: 'docs/guide.md', rationale: 'New guide needed' },
          ],
        },
      });

      const output = formatOutput(result, config);

      expect(output).toContain('VERDICT: ✗ FAIL');
      expect(output).toContain('Update: docs/api.md');
      expect(output).toContain('Create: docs/guide.md');
    });

    it('should show ERROR verdict', () => {
      const config = createMockConfig();
      const result = createMockResult({
        verdict: 'ERROR',
        error: 'API call failed',
      });

      const output = formatOutput(result, config);

      expect(output).toContain('VERDICT: ERROR');
      expect(output).toContain('API call failed');
    });

    it('should show scout findings', () => {
      const config = createMockConfig();
      const result = createMockResult({
        scoutFindings: [
          {
            docFilePath: 'docs/api.md',
            assessment: { needs_change: true, change_summary: 'Needs update for new endpoint' },
          },
        ],
      });

      const output = formatOutput(result, config);

      expect(output).toContain('Scout Findings');
      expect(output).toContain('[NEEDS UPDATE] docs/api.md');
      expect(output).toContain('Needs update for new endpoint');
    });

    it('should show factory proposals', () => {
      const config = createMockConfig();
      const result = createMockResult({
        factoryOutput: {
          new_files_required: true,
          proposed_files: [
            { path: 'docs/new-feature.md', purpose: 'Document new feature' },
          ],
        },
      });

      const output = formatOutput(result, config);

      expect(output).toContain('Factory Proposals');
      expect(output).toContain('[NEW DOC] docs/new-feature.md');
    });

    it('should show semantic stats when enabled', () => {
      const config = createMockConfig();
      const result = createMockResult({
        stats: {
          ...createMockResult().stats,
          semanticStats: {
            enabled: true,
            queryTimeMs: 50,
            totalDocs: 100,
            filteredDocs: 20,
            avgSimilarity: 0.456,
          },
        },
      });

      const output = formatOutput(result, config);

      expect(output).toContain('Semantic filter: 20/100 docs');
      expect(output).toContain('0.456');
    });

    it('should show timing and tokens in verbose mode', () => {
      const config = createMockConfig({ verbose: true });
      const result = createMockResult();

      const output = formatOutput(result, config);

      expect(output).toContain('Timing:');
      expect(output).toContain('scout=100ms');
      expect(output).toContain('Tokens:');
      expect(output).toContain('2300 in');
    });

    it('should show costs in verbose mode when configured', () => {
      const config = createMockConfig({ verbose: true });
      const result = createMockResult({
        stats: {
          ...createMockResult().stats,
          scoutCost: 0.001,
          factoryCost: 0.0005,
          judgeCost: 0.0008,
          totalCost: 0.0023,
        },
      });

      const output = formatOutput(result, config);

      expect(output).toContain('Cost:');
      expect(output).toContain('total=$0.0023');
    });

    it('should show cost not configured message in verbose mode', () => {
      const config = createMockConfig({ verbose: true });
      const result = createMockResult();

      const output = formatOutput(result, config);

      expect(output).toContain('Cost: not configured');
      expect(output).toContain('COST_INPUT_gpt_4.1_mini');
    });
  });
});

describe('getExitCode', () => {
  it('should return 0 for PASS', () => {
    expect(getExitCode('PASS')).toBe(0);
  });

  it('should return 1 for FAIL', () => {
    expect(getExitCode('FAIL')).toBe(1);
  });

  it('should return 2 for ERROR', () => {
    expect(getExitCode('ERROR')).toBe(2);
  });
});
