import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runValidation } from './orchestrator.js';
import { getCommitMessage, getStagedFilePaths } from './git.js';
import { scanDocsRoot, filterStagedDocs, isDocFile, getDocsFolderStructure } from './scanner.js';
import { runScouts } from '../agents/scout.js';
import { runFactory } from '../agents/factory.js';
import { runJudge } from '../agents/judge.js';
import { isDatabaseInitialized, initDatabase, getDefaultDBPath } from '../semantic/db.js';
import { filterRelevantDocs } from '../semantic/search.js';
import { hasEmbeddingApiKey, getEmbeddingDimensions } from '../semantic/embeddings.js';
import { getCostConfig } from '../config.js';
import type { Config } from '../config.js';
import type { DocFile } from '../types.js';

vi.mock('./git.js');
vi.mock('./scanner.js');
vi.mock('../agents/scout.js');
vi.mock('../agents/factory.js');
vi.mock('../agents/judge.js');
vi.mock('../semantic/db.js');
vi.mock('../semantic/search.js');
vi.mock('../semantic/embeddings.js');
vi.mock('../config.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../config.js')>();
  return {
    ...original,
    getCostConfig: vi.fn(),
  };
});
vi.mock('../debug/logger.js', () => ({
  debugLogger: {
    event: vi.fn(),
    llmCall: vi.fn(),
    error: vi.fn(),
    summary: vi.fn(),
  },
}));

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
  ...overrides,
});

const mockDocs: DocFile[] = [
  { path: '/p/docs/guide.md', relativePath: 'docs/guide.md', content: '# Guide' },
  { path: '/p/docs/api.md', relativePath: 'docs/api.md', content: '# API' },
];

describe('runValidation', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default mocks
    vi.mocked(getCommitMessage).mockReturnValue('feat: Add new feature');
    vi.mocked(getStagedFilePaths).mockReturnValue(['src/test.ts']);
    vi.mocked(scanDocsRoot).mockResolvedValue(mockDocs);
    vi.mocked(filterStagedDocs).mockReturnValue(mockDocs);
    vi.mocked(isDocFile).mockReturnValue(false);
    vi.mocked(getDocsFolderStructure).mockReturnValue('docs/');
    vi.mocked(getCostConfig).mockReturnValue({});

    vi.mocked(runScouts).mockResolvedValue({
      findings: [],
      usage: { inputTokens: 100, outputTokens: 20 },
    });
    vi.mocked(runFactory).mockResolvedValue({
      output: { new_files_required: false, proposed_files: [] },
      usage: { inputTokens: 50, outputTokens: 10 },
    });
    vi.mocked(runJudge).mockResolvedValue({
      output: { verdict: 'PASS', required_actions: [] },
      usage: { inputTokens: 80, outputTokens: 15 },
    });

    // Semantic search mocks - default to enabled (required for validation)
    vi.mocked(isDatabaseInitialized).mockReturnValue(true);
    vi.mocked(hasEmbeddingApiKey).mockReturnValue(true);
    vi.mocked(getEmbeddingDimensions).mockReturnValue(512);
    vi.mocked(getDefaultDBPath).mockReturnValue('.semantic/index.db');

    const mockDb = { db: {}, close: vi.fn() };
    vi.mocked(initDatabase).mockReturnValue(mockDb as never);
    vi.mocked(filterRelevantDocs).mockResolvedValue({
      relevant: mockDocs,
      scores: new Map([['docs/guide.md', 0.8], ['docs/api.md', 0.7]]),
      allScores: new Map([['docs/guide.md', 0.8], ['docs/api.md', 0.7]]),
    });
  });

  it('should return ERROR when no commit message', async () => {
    vi.mocked(getCommitMessage).mockReturnValue('');

    const config = createMockConfig();
    const result = await runValidation(config);

    expect(result.verdict).toBe('ERROR');
    expect(result.error).toContain('No commit message');
  });

  it('should scan docs root', async () => {
    const config = createMockConfig();
    await runValidation(config);

    expect(scanDocsRoot).toHaveBeenCalledWith('documentation/');
  });

  it('should filter staged docs', async () => {
    vi.mocked(getStagedFilePaths).mockReturnValue(['src/test.ts', 'docs/readme.md']);
    vi.mocked(isDocFile).mockImplementation((path) => path.endsWith('.md'));

    const config = createMockConfig();
    await runValidation(config);

    expect(filterStagedDocs).toHaveBeenCalled();
  });

  it('should run scouts, factory, and judge', async () => {
    const config = createMockConfig();
    await runValidation(config);

    expect(runScouts).toHaveBeenCalled();
    expect(runFactory).toHaveBeenCalled();
    expect(runJudge).toHaveBeenCalled();
  });

  it('should return PASS verdict', async () => {
    const config = createMockConfig();
    const result = await runValidation(config);

    expect(result.verdict).toBe('PASS');
    expect(result.commitMessage).toBe('feat: Add new feature');
  });

  it('should return FAIL verdict with actions', async () => {
    vi.mocked(runJudge).mockResolvedValue({
      output: {
        verdict: 'FAIL',
        required_actions: [
          { type: 'modify_existing', path: 'docs/api.md', rationale: 'Update API docs' },
        ],
      },
      usage: { inputTokens: 80, outputTokens: 30 },
    });

    const config = createMockConfig();
    const result = await runValidation(config);

    expect(result.verdict).toBe('FAIL');
    expect(result.judgeOutput?.required_actions).toHaveLength(1);
  });

  it('should include scout findings', async () => {
    vi.mocked(runScouts).mockResolvedValue({
      findings: [
        {
          docFilePath: 'docs/api.md',
          assessment: { needs_change: true, change_summary: 'Update needed' },
        },
      ],
      usage: { inputTokens: 100, outputTokens: 25 },
    });

    const config = createMockConfig();
    const result = await runValidation(config);

    expect(result.scoutFindings).toHaveLength(1);
    expect(result.scoutFindings[0].docFilePath).toBe('docs/api.md');
  });

  it('should include factory output', async () => {
    vi.mocked(runFactory).mockResolvedValue({
      output: {
        new_files_required: true,
        proposed_files: [{ path: 'docs/new.md', purpose: 'New doc' }],
      },
      usage: { inputTokens: 60, outputTokens: 20 },
    });

    const config = createMockConfig();
    const result = await runValidation(config);

    expect(result.factoryOutput?.new_files_required).toBe(true);
    expect(result.factoryOutput?.proposed_files).toHaveLength(1);
  });

  it('should track stats', async () => {
    const config = createMockConfig();
    const result = await runValidation(config);

    expect(result.stats.docsScanned).toBe(2);
    expect(result.stats.scoutTokens).toEqual({ inputTokens: 100, outputTokens: 20 });
    expect(result.stats.factoryTokens).toEqual({ inputTokens: 50, outputTokens: 10 });
    expect(result.stats.judgeTokens).toEqual({ inputTokens: 80, outputTokens: 15 });
    expect(result.stats.totalDurationMs).toBeGreaterThanOrEqual(0);
  });

  describe('dry run mode', () => {
    it('should skip LLM calls in dry run', async () => {
      const config = createMockConfig({ dryRun: true });
      const result = await runValidation(config);

      expect(result.verdict).toBe('PASS');
      expect(runScouts).not.toHaveBeenCalled();
      expect(runFactory).not.toHaveBeenCalled();
      expect(runJudge).not.toHaveBeenCalled();
    });

    it('should still scan docs in dry run', async () => {
      const config = createMockConfig({ dryRun: true });
      await runValidation(config);

      expect(scanDocsRoot).toHaveBeenCalled();
    });
  });

  describe('semantic search', () => {
    it('should use semantic filtering when enabled and available', async () => {
      vi.mocked(isDatabaseInitialized).mockReturnValue(true);
      vi.mocked(hasEmbeddingApiKey).mockReturnValue(true);
      vi.mocked(getEmbeddingDimensions).mockReturnValue(512);
      vi.mocked(getDefaultDBPath).mockReturnValue('.semantic/index.db');

      const mockDb = { db: {}, close: vi.fn() };
      vi.mocked(initDatabase).mockReturnValue(mockDb as never);

      vi.mocked(filterRelevantDocs).mockResolvedValue({
        relevant: [mockDocs[0]],
        scores: new Map([['docs/guide.md', 0.8]]),
        allScores: new Map([['docs/guide.md', 0.8], ['docs/api.md', 0.5]]),
      });

      const config = createMockConfig();
      const result = await runValidation(config);

      expect(filterRelevantDocs).toHaveBeenCalled();
      expect(result.stats.semanticStats).toBeDefined();
      expect(result.stats.semanticStats?.enabled).toBe(true);
      expect(mockDb.close).toHaveBeenCalled();
    });

    it('should return ERROR when DB not initialized', async () => {
      vi.mocked(isDatabaseInitialized).mockReturnValue(false);
      vi.mocked(hasEmbeddingApiKey).mockReturnValue(true);

      const config = createMockConfig();
      const result = await runValidation(config);

      expect(result.verdict).toBe('ERROR');
      expect(result.error).toContain('Semantic index not found');
      expect(filterRelevantDocs).not.toHaveBeenCalled();
    });

    it('should return ERROR when no API key', async () => {
      vi.mocked(isDatabaseInitialized).mockReturnValue(true);
      vi.mocked(hasEmbeddingApiKey).mockReturnValue(false);

      const config = createMockConfig();
      const result = await runValidation(config);

      expect(result.verdict).toBe('ERROR');
      expect(result.error).toContain('OPENAI_API_KEY');
      expect(filterRelevantDocs).not.toHaveBeenCalled();
    });
  });

  describe('cost calculation', () => {
    it('should calculate costs when config available', async () => {
      vi.mocked(getCostConfig).mockReturnValue({
        input: 0.15,
        output: 0.60,
      });

      const config = createMockConfig();
      const result = await runValidation(config);

      expect(result.stats.scoutCost).toBeDefined();
      expect(result.stats.factoryCost).toBeDefined();
      expect(result.stats.judgeCost).toBeDefined();
      expect(result.stats.totalCost).toBeDefined();
    });

    it('should leave costs undefined when not configured', async () => {
      vi.mocked(getCostConfig).mockReturnValue({});

      const config = createMockConfig();
      const result = await runValidation(config);

      expect(result.stats.scoutCost).toBeUndefined();
      expect(result.stats.totalCost).toBeUndefined();
    });
  });

  describe('verbose mode', () => {
    it('should log in verbose mode', async () => {
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      const config = createMockConfig({ verbose: true });
      await runValidation(config);

      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe('staged doc filtering', () => {
    it('should pass staged doc paths to judge', async () => {
      vi.mocked(getStagedFilePaths).mockReturnValue(['src/test.ts', 'docs/staged.md']);
      vi.mocked(isDocFile).mockImplementation((path) => path.endsWith('.md'));

      const config = createMockConfig();
      await runValidation(config);

      expect(runJudge).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        expect.anything(),
        expect.anything(),
        ['docs/staged.md'],
        expect.anything()
      );
    });
  });
});
