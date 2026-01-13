import { describe, it, expect, vi, beforeEach } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { glob } from 'glob';
import {
  scanDocsRoot,
  filterStagedDocs,
  isDocFile,
  getDocsSummary,
  getDocsFolderStructure,
} from './scanner.js';
import type { DocFile } from '../types.js';

vi.mock('fs', () => ({
  existsSync: vi.fn(),
  readFileSync: vi.fn(),
}));

vi.mock('glob', () => ({
  glob: vi.fn(),
}));

describe('scanDocsRoot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return empty array when docs root does not exist', async () => {
    vi.mocked(existsSync).mockReturnValue(false);

    const result = await scanDocsRoot('documentation/');

    expect(result).toEqual([]);
  });

  it('should scan and return doc files', async () => {
    vi.mocked(existsSync).mockReturnValue(true);
    vi.mocked(glob).mockResolvedValue([
      '/project/documentation/guide.md',
      '/project/documentation/api/endpoints.md',
    ]);
    vi.mocked(readFileSync)
      .mockReturnValueOnce('# Guide\n\nContent here')
      .mockReturnValueOnce('# API Endpoints\n\nAPI docs');

    const result = await scanDocsRoot('documentation/');

    expect(result).toHaveLength(2);
    expect(result[0].path).toContain('guide.md');
    expect(result[0].content).toBe('# Guide\n\nContent here');
  });
});

describe('filterStagedDocs', () => {
  const mockDocs: DocFile[] = [
    { path: '/project/docs/a.md', relativePath: 'docs/a.md', content: 'A' },
    { path: '/project/docs/b.md', relativePath: 'docs/b.md', content: 'B' },
    { path: '/project/docs/c.md', relativePath: 'docs/c.md', content: 'C' },
  ];

  it('should filter out staged docs by relative path', () => {
    const result = filterStagedDocs(mockDocs, ['docs/a.md']);

    expect(result).toHaveLength(2);
    expect(result.map(d => d.relativePath)).toEqual(['docs/b.md', 'docs/c.md']);
  });

  it('should filter out staged docs by path suffix', () => {
    const result = filterStagedDocs(mockDocs, ['b.md']);

    expect(result).toHaveLength(2);
    expect(result.map(d => d.relativePath)).not.toContain('docs/b.md');
  });

  it('should return all docs when none are staged', () => {
    const result = filterStagedDocs(mockDocs, []);

    expect(result).toHaveLength(3);
  });

  it('should return empty when all are staged', () => {
    const result = filterStagedDocs(mockDocs, ['docs/a.md', 'docs/b.md', 'docs/c.md']);

    expect(result).toHaveLength(0);
  });
});

describe('isDocFile', () => {
  it('should return true for markdown files', () => {
    expect(isDocFile('readme.md')).toBe(true);
    expect(isDocFile('README.MD')).toBe(true);
    expect(isDocFile('path/to/file.md')).toBe(true);
  });

  it('should return true for mdx files', () => {
    expect(isDocFile('component.mdx')).toBe(true);
  });

  it('should return true for rst files', () => {
    expect(isDocFile('docs.rst')).toBe(true);
  });

  it('should return true for txt files', () => {
    expect(isDocFile('notes.txt')).toBe(true);
  });

  it('should return true for adoc files', () => {
    expect(isDocFile('guide.adoc')).toBe(true);
  });

  it('should return false for non-doc files', () => {
    expect(isDocFile('script.ts')).toBe(false);
    expect(isDocFile('style.css')).toBe(false);
    expect(isDocFile('config.json')).toBe(false);
    expect(isDocFile('image.png')).toBe(false);
  });
});

describe('getDocsSummary', () => {
  it('should return message when no docs', () => {
    const result = getDocsSummary([]);
    expect(result).toBe('No documentation files found.');
  });

  it('should list docs with titles', () => {
    const docs: DocFile[] = [
      { path: '/p/docs/guide.md', relativePath: 'docs/guide.md', content: '# Getting Started\n\nContent' },
      { path: '/p/docs/api.md', relativePath: 'docs/api.md', content: '# API Reference\n\nContent' },
    ];

    const result = getDocsSummary(docs);

    expect(result).toContain('docs/guide.md');
    expect(result).toContain('Getting Started');
    expect(result).toContain('docs/api.md');
    expect(result).toContain('API Reference');
  });

  it('should truncate long titles', () => {
    const docs: DocFile[] = [
      {
        path: '/p/docs/long.md',
        relativePath: 'docs/long.md',
        content: '# ' + 'A'.repeat(100) + '\n\nContent',
      },
    ];

    const result = getDocsSummary(docs);

    expect(result).toContain('...');
    expect(result.length).toBeLessThan(200);
  });

  it('should handle files without headers', () => {
    const docs: DocFile[] = [
      { path: '/p/docs/plain.md', relativePath: 'docs/plain.md', content: 'Just plain text content' },
    ];

    const result = getDocsSummary(docs);

    expect(result).toContain('Just plain text');
  });

  it('should handle empty files', () => {
    const docs: DocFile[] = [
      { path: '/p/docs/empty.md', relativePath: 'docs/empty.md', content: '' },
    ];

    const result = getDocsSummary(docs);

    expect(result).toContain('(empty)');
  });
});

describe('getDocsFolderStructure', () => {
  it('should return empty message when no docs', () => {
    const result = getDocsFolderStructure([], 'documentation');
    expect(result).toBe('documentation/\n  (empty)');
  });

  it('should build tree structure from docs', () => {
    const docs: DocFile[] = [
      { path: '/p/docs/guide.md', relativePath: 'docs/guide.md', content: '' },
      { path: '/p/docs/api/endpoints.md', relativePath: 'docs/api/endpoints.md', content: '' },
      { path: '/p/docs/api/auth.md', relativePath: 'docs/api/auth.md', content: '' },
    ];

    const result = getDocsFolderStructure(docs, 'docs');

    expect(result).toContain('docs/');
    expect(result).toContain('api/');
  });

  it('should sort directories alphabetically', () => {
    const docs: DocFile[] = [
      { path: '/p/docs/zebra/file.md', relativePath: 'docs/zebra/file.md', content: '' },
      { path: '/p/docs/alpha/file.md', relativePath: 'docs/alpha/file.md', content: '' },
    ];

    const result = getDocsFolderStructure(docs, 'docs');
    const lines = result.split('\n');

    const alphaIndex = lines.findIndex(l => l.includes('alpha'));
    const zebraIndex = lines.findIndex(l => l.includes('zebra'));

    expect(alphaIndex).toBeLessThan(zebraIndex);
  });

  it('should indent nested directories', () => {
    const docs: DocFile[] = [
      { path: '/p/docs/a/b/c/file.md', relativePath: 'docs/a/b/c/file.md', content: '' },
    ];

    const result = getDocsFolderStructure(docs, 'docs');

    expect(result).toContain('  a/');
    expect(result).toContain('    b/');
  });
});
