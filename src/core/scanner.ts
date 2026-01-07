import { readFileSync, existsSync } from 'fs';
import { join, relative } from 'path';
import { glob } from 'glob';
import type { DocFile } from '../types.js';

/**
 * Supported documentation file extensions
 */
const DOC_EXTENSIONS = ['.md', '.mdx', '.rst', '.txt', '.adoc'];

/**
 * Scan a directory recursively for documentation files
 */
export async function scanDocsRoot(docsRoot: string): Promise<DocFile[]> {
  const cwd = process.cwd();
  const absoluteRoot = join(cwd, docsRoot);

  if (!existsSync(absoluteRoot)) {
    return [];
  }

  // Build glob pattern for doc extensions
  const extensionPattern = `**/*{${DOC_EXTENSIONS.join(',')}}`;

  const files = await glob(extensionPattern, {
    cwd: absoluteRoot,
    nodir: true,
    absolute: true,
  });

  return files.map(absolutePath => ({
    path: absolutePath,
    relativePath: relative(cwd, absolutePath),
    content: readFileSync(absolutePath, 'utf-8'),
  }));
}

/**
 * Filter doc files to exclude those already staged
 */
export function filterStagedDocs(docs: DocFile[], stagedPaths: string[]): DocFile[] {
  return docs.filter(doc => {
    // Check if doc path matches any staged path
    return !stagedPaths.some(staged =>
      doc.relativePath === staged ||
      doc.path.endsWith(staged) ||
      staged.endsWith(doc.relativePath)
    );
  });
}

/**
 * Check if a file path is a documentation file
 */
export function isDocFile(filePath: string): boolean {
  return DOC_EXTENSIONS.some(ext => filePath.toLowerCase().endsWith(ext));
}

/**
 * Get summary of doc files for Factory agent
 */
export function getDocsSummary(docs: DocFile[]): string {
  if (docs.length === 0) {
    return 'No documentation files found.';
  }

  return docs
    .map(doc => {
      const firstLine = doc.content.split('\n')[0]?.trim() || '(empty)';
      const title = firstLine.startsWith('#') ? firstLine.replace(/^#+\s*/, '') : firstLine;
      return `- ${doc.relativePath}: ${title.slice(0, 60)}${title.length > 60 ? '...' : ''}`;
    })
    .join('\n');
}

/**
 * Get folder structure of documentation directory as a tree
 */
export function getDocsFolderStructure(docs: DocFile[], docsRoot: string): string {
  if (docs.length === 0) {
    return `${docsRoot}/\n  (empty)`;
  }

  // Build a set of all directories from doc paths
  const directories = new Set<string>();
  directories.add(docsRoot);

  for (const doc of docs) {
    const parts = doc.relativePath.split('/');
    // Build all parent directories
    for (let i = 1; i < parts.length; i++) {
      directories.add(parts.slice(0, i).join('/'));
    }
  }

  // Sort directories and build tree structure
  const sortedDirs = Array.from(directories).sort((a, b) => a.localeCompare(b));

  const lines: string[] = [];

  for (const dir of sortedDirs) {
    const depth = dir.split('/').length - 1;
    const indent = '  '.repeat(depth);
    const dirName = dir.split('/').pop() || dir;
    lines.push(`${indent}${dirName}/`);
  }

  return lines.join('\n');
}
