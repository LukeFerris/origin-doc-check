import { describe, it, expect, vi, beforeEach } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { execSync } from 'child_process';
import {
  getCommitMessage,
  getStagedFiles,
  getStagedFilePaths,
  isFileStaged,
  getStagedDiff,
  isGitRepository,
} from './git.js';

vi.mock('fs', () => ({
  existsSync: vi.fn(),
  readFileSync: vi.fn(),
}));

vi.mock('child_process', () => ({
  execSync: vi.fn(),
}));

describe('getCommitMessage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should read from explicit file path when provided', () => {
    vi.mocked(existsSync).mockReturnValue(true);
    vi.mocked(readFileSync).mockReturnValue('feat: Add new feature\n');

    const result = getCommitMessage('/path/to/commit-msg');

    expect(existsSync).toHaveBeenCalledWith('/path/to/commit-msg');
    expect(readFileSync).toHaveBeenCalledWith('/path/to/commit-msg', 'utf-8');
    expect(result).toBe('feat: Add new feature');
  });

  it('should fall back to COMMIT_EDITMSG when explicit file does not exist', () => {
    vi.mocked(existsSync)
      .mockReturnValueOnce(false) // explicit file doesn't exist
      .mockReturnValueOnce(true); // COMMIT_EDITMSG exists
    vi.mocked(execSync).mockReturnValue('.git\n');
    vi.mocked(readFileSync).mockReturnValue('fix: Bug fix\n');

    const result = getCommitMessage('/nonexistent/path');

    expect(result).toBe('fix: Bug fix');
  });

  it('should return empty string when no commit message available', () => {
    vi.mocked(existsSync).mockReturnValue(false);
    vi.mocked(execSync).mockReturnValue('.git\n');

    const result = getCommitMessage();

    expect(result).toBe('');
  });

  it('should throw when not in a git repository', () => {
    vi.mocked(existsSync).mockReturnValue(false);
    vi.mocked(execSync).mockImplementation(() => {
      throw new Error('Not a git repository');
    });

    expect(() => getCommitMessage()).toThrow('Not in a git repository');
  });

  it('should trim whitespace from commit message', () => {
    vi.mocked(existsSync).mockReturnValue(true);
    vi.mocked(readFileSync).mockReturnValue('  chore: Trim test  \n\n');

    const result = getCommitMessage('/path/to/msg');
    expect(result).toBe('chore: Trim test');
  });
});

describe('getStagedFiles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should parse git diff --cached output correctly', () => {
    vi.mocked(execSync).mockReturnValue('A\tsrc/new-file.ts\nM\tsrc/modified.ts\nD\tsrc/deleted.ts\n');

    const result = getStagedFiles();

    expect(result).toEqual([
      { path: 'src/new-file.ts', status: 'added' },
      { path: 'src/modified.ts', status: 'modified' },
      { path: 'src/deleted.ts', status: 'deleted' },
    ]);
  });

  it('should handle renamed files as modified', () => {
    vi.mocked(execSync).mockReturnValue('R100\told-name.ts\tnew-name.ts\n');

    const result = getStagedFiles();

    expect(result[0].status).toBe('modified');
  });

  it('should handle copied files as added', () => {
    vi.mocked(execSync).mockReturnValue('C100\toriginal.ts\tcopy.ts\n');

    const result = getStagedFiles();

    expect(result[0].status).toBe('added');
  });

  it('should return empty array on error', () => {
    vi.mocked(execSync).mockImplementation(() => {
      throw new Error('git error');
    });

    const result = getStagedFiles();
    expect(result).toEqual([]);
  });

  it('should handle empty output', () => {
    vi.mocked(execSync).mockReturnValue('');

    const result = getStagedFiles();
    expect(result).toEqual([]);
  });

  it('should handle paths with tabs', () => {
    vi.mocked(execSync).mockReturnValue('A\tpath\twith\ttabs.ts\n');

    const result = getStagedFiles();
    expect(result[0].path).toBe('path\twith\ttabs.ts');
  });
});

describe('getStagedFilePaths', () => {
  it('should return array of just paths', () => {
    vi.mocked(execSync).mockReturnValue('A\tfile1.ts\nM\tfile2.ts\n');

    const result = getStagedFilePaths();

    expect(result).toEqual(['file1.ts', 'file2.ts']);
  });
});

describe('isFileStaged', () => {
  it('should return true for exact match', () => {
    vi.mocked(execSync).mockReturnValue('M\tsrc/test.ts\n');

    expect(isFileStaged('src/test.ts')).toBe(true);
  });

  it('should return true for path suffix match', () => {
    vi.mocked(execSync).mockReturnValue('M\tsrc/test.ts\n');

    expect(isFileStaged('full/path/src/test.ts')).toBe(true);
  });

  it('should return true for staged path suffix match', () => {
    vi.mocked(execSync).mockReturnValue('M\tfull/path/src/test.ts\n');

    expect(isFileStaged('src/test.ts')).toBe(true);
  });

  it('should return false when not staged', () => {
    vi.mocked(execSync).mockReturnValue('M\tsrc/other.ts\n');

    expect(isFileStaged('src/test.ts')).toBe(false);
  });
});

describe('getStagedDiff', () => {
  it('should return diff output', () => {
    const diffOutput = 'diff --git a/file.ts b/file.ts\n+added line\n';
    vi.mocked(execSync).mockReturnValue(diffOutput);

    const result = getStagedDiff();

    expect(result).toBe(diffOutput);
    expect(execSync).toHaveBeenCalledWith('git diff --cached', expect.any(Object));
  });

  it('should return empty string on error', () => {
    vi.mocked(execSync).mockImplementation(() => {
      throw new Error('git error');
    });

    expect(getStagedDiff()).toBe('');
  });
});

describe('isGitRepository', () => {
  it('should return true when git dir found', () => {
    vi.mocked(execSync).mockReturnValue('.git\n');

    expect(isGitRepository()).toBe(true);
  });

  it('should return false when not in git repo', () => {
    vi.mocked(execSync).mockImplementation(() => {
      throw new Error('Not a git repository');
    });

    expect(isGitRepository()).toBe(false);
  });
});
