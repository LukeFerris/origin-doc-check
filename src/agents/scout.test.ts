import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runScout, runScouts } from './scout.js';
import { generate, generateBatch } from '../llm/provider.js';
import type { Config } from '../config.js';
import type { DocFile } from '../types.js';

vi.mock('../llm/provider.js', () => ({
  generate: vi.fn(),
  generateBatch: vi.fn(),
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
  skipSemantic: false,
  ...overrides,
});

const createMockDoc = (overrides: Partial<DocFile> = {}): DocFile => ({
  path: '/project/docs/test.md',
  relativePath: 'docs/test.md',
  content: '# Test Doc\n\nContent here',
  ...overrides,
});

describe('runScout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should call generate with correct prompt structure', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: { needs_change: false, change_summary: '' },
      usage: { inputTokens: 100, outputTokens: 20 },
    });

    const config = createMockConfig();
    const doc = createMockDoc();

    await runScout('feat: Add new feature', doc, config);

    expect(generate).toHaveBeenCalledWith(
      expect.objectContaining({
        config,
        role: 'Scout',
      })
    );

    const call = vi.mocked(generate).mock.calls[0][0];
    expect(call.prompt).toContain('COMMIT MESSAGE:');
    expect(call.prompt).toContain('feat: Add new feature');
    expect(call.prompt).toContain('DOCUMENTATION FILE: docs/test.md');
    expect(call.prompt).toContain('# Test Doc');
  });

  it('should return scout output and usage', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: { needs_change: true, change_summary: 'Update needed' },
      usage: { inputTokens: 150, outputTokens: 30 },
    });

    const config = createMockConfig();
    const doc = createMockDoc();

    const result = await runScout('feat: test', doc, config);

    expect(result.output.needs_change).toBe(true);
    expect(result.output.change_summary).toBe('Update needed');
    expect(result.usage.inputTokens).toBe(150);
    expect(result.usage.outputTokens).toBe(30);
  });

  it('should truncate long document content', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: { needs_change: false, change_summary: '' },
      usage: { inputTokens: 100, outputTokens: 20 },
    });

    const config = createMockConfig();
    const doc = createMockDoc({
      content: 'A'.repeat(10000),
    });

    await runScout('test', doc, config);

    const call = vi.mocked(generate).mock.calls[0][0];
    expect(call.prompt).toContain('(truncated)');
    expect(call.prompt.length).toBeLessThan(12000);
  });
});

describe('runScouts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return empty findings when no docs', async () => {
    const config = createMockConfig();

    const result = await runScouts('test commit', [], config);

    expect(result.findings).toEqual([]);
    expect(result.usage).toEqual({ inputTokens: 0, outputTokens: 0 });
    expect(generateBatch).not.toHaveBeenCalled();
  });

  it('should call generateBatch with all prompts', async () => {
    vi.mocked(generateBatch).mockResolvedValue({
      results: [
        { result: { needs_change: false, change_summary: '' }, error: null, index: 0 },
        { result: { needs_change: false, change_summary: '' }, error: null, index: 1 },
      ],
      totalUsage: { inputTokens: 200, outputTokens: 40 },
    });

    const config = createMockConfig();
    const docs = [createMockDoc({ relativePath: 'docs/a.md' }), createMockDoc({ relativePath: 'docs/b.md' })];

    await runScouts('test commit', docs, config);

    expect(generateBatch).toHaveBeenCalledWith(
      expect.any(Array),
      expect.any(Object),
      config,
      'Scout'
    );

    const prompts = vi.mocked(generateBatch).mock.calls[0][0] as string[];
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toContain('docs/a.md');
    expect(prompts[1]).toContain('docs/b.md');
  });

  it('should collect only positive findings', async () => {
    vi.mocked(generateBatch).mockResolvedValue({
      results: [
        { result: { needs_change: false, change_summary: '' }, error: null, index: 0 },
        { result: { needs_change: true, change_summary: 'Needs update' }, error: null, index: 1 },
        { result: { needs_change: false, change_summary: '' }, error: null, index: 2 },
      ],
      totalUsage: { inputTokens: 300, outputTokens: 60 },
    });

    const config = createMockConfig();
    const docs = [
      createMockDoc({ relativePath: 'docs/a.md' }),
      createMockDoc({ relativePath: 'docs/b.md' }),
      createMockDoc({ relativePath: 'docs/c.md' }),
    ];

    const result = await runScouts('test', docs, config);

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].docFilePath).toBe('docs/b.md');
    expect(result.findings[0].assessment.change_summary).toBe('Needs update');
  });

  it('should skip errors and continue', async () => {
    vi.mocked(generateBatch).mockResolvedValue({
      results: [
        { result: { needs_change: true, change_summary: 'Update A' }, error: null, index: 0 },
        { result: null, error: new Error('API error'), index: 1 },
        { result: { needs_change: true, change_summary: 'Update C' }, error: null, index: 2 },
      ],
      totalUsage: { inputTokens: 200, outputTokens: 40 },
    });

    const config = createMockConfig();
    const docs = [
      createMockDoc({ relativePath: 'docs/a.md' }),
      createMockDoc({ relativePath: 'docs/b.md' }),
      createMockDoc({ relativePath: 'docs/c.md' }),
    ];

    const result = await runScouts('test', docs, config);

    expect(result.findings).toHaveLength(2);
    expect(result.findings[0].docFilePath).toBe('docs/a.md');
    expect(result.findings[1].docFilePath).toBe('docs/c.md');
  });

  it('should log errors in verbose mode', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    vi.mocked(generateBatch).mockResolvedValue({
      results: [{ result: null, error: new Error('API error'), index: 0 }],
      totalUsage: { inputTokens: 0, outputTokens: 0 },
    });

    const config = createMockConfig({ verbose: true });
    const docs = [createMockDoc()];

    await runScouts('test', docs, config);

    expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('Scout error'));
    consoleSpy.mockRestore();
  });

  it('should return total usage from batch', async () => {
    vi.mocked(generateBatch).mockResolvedValue({
      results: [
        { result: { needs_change: false, change_summary: '' }, error: null, index: 0 },
      ],
      totalUsage: { inputTokens: 500, outputTokens: 100 },
    });

    const config = createMockConfig();
    const docs = [createMockDoc()];

    const result = await runScouts('test', docs, config);

    expect(result.usage).toEqual({ inputTokens: 500, outputTokens: 100 });
  });
});
