import { execSync } from 'child_process';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import type { StagedFile } from '../types.js';

/**
 * Get the commit message from git
 * Reads from .git/COMMIT_EDITMSG if available, otherwise returns empty
 */
export function getCommitMessage(): string {
  const gitDir = findGitDir();
  if (!gitDir) {
    throw new Error('Not in a git repository');
  }

  const commitMsgPath = join(gitDir, 'COMMIT_EDITMSG');

  if (existsSync(commitMsgPath)) {
    return readFileSync(commitMsgPath, 'utf-8').trim();
  }

  // Try to get from last commit if no staged commit message
  try {
    const lastCommitMsg = execSync('git log -1 --format=%B', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    }).trim();
    return lastCommitMsg;
  } catch {
    return '';
  }
}

/**
 * Get list of staged files from git index
 */
export function getStagedFiles(): StagedFile[] {
  try {
    const output = execSync('git diff --cached --name-status', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });

    return output
      .split('\n')
      .filter(Boolean)
      .map(line => {
        const [status, ...pathParts] = line.split('\t');
        const path = pathParts.join('\t'); // Handle paths with tabs
        return {
          path,
          status: parseGitStatus(status),
        };
      });
  } catch {
    return [];
  }
}

/**
 * Get staged file paths only (convenience function)
 */
export function getStagedFilePaths(): string[] {
  return getStagedFiles().map(f => f.path);
}

/**
 * Check if a specific file is staged
 */
export function isFileStaged(filePath: string): boolean {
  const stagedFiles = getStagedFilePaths();
  return stagedFiles.some(f => f === filePath || filePath.endsWith(f) || f.endsWith(filePath));
}

/**
 * Get the diff content for staged files
 */
export function getStagedDiff(): string {
  try {
    return execSync('git diff --cached', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
  } catch {
    return '';
  }
}

/**
 * Find the .git directory
 */
function findGitDir(): string | null {
  try {
    const gitDir = execSync('git rev-parse --git-dir', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    }).trim();
    return gitDir;
  } catch {
    return null;
  }
}

/**
 * Check if we're in a git repository
 */
export function isGitRepository(): boolean {
  return findGitDir() !== null;
}

/**
 * Parse git status letter to status type
 */
function parseGitStatus(status: string): StagedFile['status'] {
  switch (status.charAt(0)) {
    case 'A': return 'added';
    case 'M': return 'modified';
    case 'D': return 'deleted';
    case 'R': return 'modified'; // Renamed
    case 'C': return 'added'; // Copied
    default: return 'modified';
  }
}
