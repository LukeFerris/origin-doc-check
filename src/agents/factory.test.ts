import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runFactory } from './factory.js';
import { generate } from '../llm/provider.js';
import type { Config } from '../config.js';
import type { DocFile } from '../types.js';

vi.mock('../llm/provider.js', () => ({
  generate: vi.fn(),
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

const createMockDocs = (): DocFile[] => [
  { path: '/p/docs/guide.md', relativePath: 'docs/guide.md', content: '# Getting Started\n\nContent' },
  { path: '/p/docs/api.md', relativePath: 'docs/api.md', content: '# API Reference\n\nContent' },
];

describe('runFactory', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should call generate with correct prompt structure', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: { new_files_required: false, proposed_files: [] },
      usage: { inputTokens: 100, outputTokens: 20 },
    });

    const config = createMockConfig();
    const docs = createMockDocs();

    await runFactory('feat: Add new feature', docs, 'docs/', config);

    expect(generate).toHaveBeenCalledWith(
      expect.objectContaining({
        config,
        role: 'Factory',
      })
    );

    const call = vi.mocked(generate).mock.calls[0][0];
    expect(call.prompt).toContain('COMMIT MESSAGE:');
    expect(call.prompt).toContain('feat: Add new feature');
    expect(call.prompt).toContain('EXISTING DOCUMENTATION FOLDER STRUCTURE:');
    expect(call.prompt).toContain('docs/');
    expect(call.prompt).toContain('EXISTING DOCUMENTATION FILES:');
    expect(call.prompt).toContain('docs/guide.md');
    expect(call.prompt).toContain('Getting Started');
  });

  it('should return factory output and usage', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: {
        new_files_required: true,
        proposed_files: [
          { path: 'docs/new-feature.md', purpose: 'Document the new feature' },
        ],
      },
      usage: { inputTokens: 150, outputTokens: 50 },
    });

    const config = createMockConfig();
    const docs = createMockDocs();

    const result = await runFactory('feat: Add feature', docs, 'docs/', config);

    expect(result.output.new_files_required).toBe(true);
    expect(result.output.proposed_files).toHaveLength(1);
    expect(result.output.proposed_files[0].path).toBe('docs/new-feature.md');
    expect(result.usage.inputTokens).toBe(150);
    expect(result.usage.outputTokens).toBe(50);
  });

  it('should return no files required when LLM says so', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: { new_files_required: false, proposed_files: [] },
      usage: { inputTokens: 100, outputTokens: 20 },
    });

    const config = createMockConfig();
    const docs = createMockDocs();

    const result = await runFactory('fix: minor bug', docs, 'docs/', config);

    expect(result.output.new_files_required).toBe(false);
    expect(result.output.proposed_files).toHaveLength(0);
  });

  it('should return conservative default on error', async () => {
    vi.mocked(generate).mockRejectedValue(new Error('API error'));

    const config = createMockConfig();
    const docs = createMockDocs();

    const result = await runFactory('test', docs, 'docs/', config);

    expect(result.output.new_files_required).toBe(false);
    expect(result.output.proposed_files).toEqual([]);
    expect(result.usage).toEqual({ inputTokens: 0, outputTokens: 0 });
  });

  it('should log errors in verbose mode', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(generate).mockRejectedValue(new Error('API error'));

    const config = createMockConfig({ verbose: true });
    const docs = createMockDocs();

    await runFactory('test', docs, 'docs/', config);

    expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('Factory error'));
    consoleSpy.mockRestore();
  });

  it('should handle empty docs list', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: { new_files_required: true, proposed_files: [{ path: 'docs/readme.md', purpose: 'Initial docs' }] },
      usage: { inputTokens: 50, outputTokens: 20 },
    });

    const config = createMockConfig();

    await runFactory('feat: initial', [], 'docs/', config);

    const call = vi.mocked(generate).mock.calls[0][0];
    expect(call.prompt).toContain('No documentation files found');
  });
});
