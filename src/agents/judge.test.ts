import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runJudge } from './judge.js';
import { generate } from '../llm/provider.js';
import type { Config } from '../config.js';
import type { ScoutFinding, FactoryOutput } from '../types.js';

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

const mockScoutFindings: ScoutFinding[] = [
  {
    docFilePath: 'docs/api.md',
    assessment: { needs_change: true, change_summary: 'Update API docs for new endpoint' },
  },
];

const mockFactoryOutput: FactoryOutput = {
  new_files_required: true,
  proposed_files: [
    { path: 'docs/auth.md', purpose: 'Document authentication flow' },
  ],
};

describe('runJudge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should call generate with correct prompt structure', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: { verdict: 'PASS', required_actions: [] },
      usage: { inputTokens: 200, outputTokens: 50 },
    });

    const config = createMockConfig();

    await runJudge(
      'feat: Add auth',
      mockScoutFindings,
      mockFactoryOutput,
      'docs/',
      ['docs/readme.md'],
      config
    );

    expect(generate).toHaveBeenCalledWith(
      expect.objectContaining({
        config,
        role: 'Judge',
      })
    );

    const call = vi.mocked(generate).mock.calls[0][0];
    expect(call.prompt).toContain('COMMIT MESSAGE:');
    expect(call.prompt).toContain('feat: Add auth');
    expect(call.prompt).toContain('SCOUT FINDINGS');
    expect(call.prompt).toContain('docs/api.md');
    expect(call.prompt).toContain('Update API docs for new endpoint');
    expect(call.prompt).toContain('FACTORY PROPOSALS');
    expect(call.prompt).toContain('docs/auth.md');
    expect(call.prompt).toContain('Document authentication flow');
    expect(call.prompt).toContain('STAGED DOCUMENTATION FILES');
    expect(call.prompt).toContain('docs/readme.md');
  });

  it('should return PASS verdict when no changes needed', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: { verdict: 'PASS', required_actions: [] },
      usage: { inputTokens: 200, outputTokens: 30 },
    });

    const config = createMockConfig();
    const result = await runJudge('test', [], { new_files_required: false, proposed_files: [] }, 'docs/', [], config);

    expect(result.output.verdict).toBe('PASS');
    expect(result.output.required_actions).toHaveLength(0);
    expect(result.usage.inputTokens).toBe(200);
  });

  it('should return FAIL verdict with actions', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: {
        verdict: 'FAIL',
        required_actions: [
          { type: 'modify_existing', path: 'docs/api.md', rationale: 'Needs API update' },
          { type: 'create_new', path: 'docs/auth.md', rationale: 'Auth docs needed' },
        ],
      },
      usage: { inputTokens: 300, outputTokens: 80 },
    });

    const config = createMockConfig();
    const result = await runJudge('feat: Add auth', mockScoutFindings, mockFactoryOutput, 'docs/', [], config);

    expect(result.output.verdict).toBe('FAIL');
    expect(result.output.required_actions).toHaveLength(2);
    expect(result.output.required_actions[0].type).toBe('modify_existing');
    expect(result.output.required_actions[1].type).toBe('create_new');
  });

  it('should handle empty scout findings', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: { verdict: 'PASS', required_actions: [] },
      usage: { inputTokens: 150, outputTokens: 20 },
    });

    const config = createMockConfig();
    await runJudge('test', [], mockFactoryOutput, 'docs/', [], config);

    const call = vi.mocked(generate).mock.calls[0][0];
    expect(call.prompt).toContain('None - no existing documentation files were flagged');
  });

  it('should handle no factory proposals', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: { verdict: 'PASS', required_actions: [] },
      usage: { inputTokens: 150, outputTokens: 20 },
    });

    const config = createMockConfig();
    await runJudge('test', mockScoutFindings, { new_files_required: false, proposed_files: [] }, 'docs/', [], config);

    const call = vi.mocked(generate).mock.calls[0][0];
    expect(call.prompt).toContain('None - no new documentation files proposed');
  });

  it('should handle no staged docs', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: { verdict: 'PASS', required_actions: [] },
      usage: { inputTokens: 150, outputTokens: 20 },
    });

    const config = createMockConfig();
    await runJudge('test', mockScoutFindings, mockFactoryOutput, 'docs/', [], config);

    const call = vi.mocked(generate).mock.calls[0][0];
    expect(call.prompt).toContain('STAGED DOCUMENTATION FILES');
    expect(call.prompt).toContain('None');
  });

  it('should return PASS on error (conservative default)', async () => {
    vi.mocked(generate).mockRejectedValue(new Error('API error'));

    const config = createMockConfig();
    const result = await runJudge('test', mockScoutFindings, mockFactoryOutput, 'docs/', [], config);

    expect(result.output.verdict).toBe('PASS');
    expect(result.output.required_actions).toEqual([]);
    expect(result.usage).toEqual({ inputTokens: 0, outputTokens: 0 });
  });

  it('should log errors in verbose mode', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(generate).mockRejectedValue(new Error('API error'));

    const config = createMockConfig({ verbose: true });
    await runJudge('test', [], { new_files_required: false, proposed_files: [] }, 'docs/', [], config);

    expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('Judge error'));
    consoleSpy.mockRestore();
  });

  it('should include folder structure in prompt', async () => {
    vi.mocked(generate).mockResolvedValue({
      object: { verdict: 'PASS', required_actions: [] },
      usage: { inputTokens: 150, outputTokens: 20 },
    });

    const config = createMockConfig();
    const folderStructure = 'docs/\n  api/\n  guides/';

    await runJudge('test', [], { new_files_required: false, proposed_files: [] }, folderStructure, [], config);

    const call = vi.mocked(generate).mock.calls[0][0];
    expect(call.prompt).toContain('DOCUMENTATION FOLDER STRUCTURE:');
    expect(call.prompt).toContain('docs/');
    expect(call.prompt).toContain('api/');
    expect(call.prompt).toContain('guides/');
  });
});
