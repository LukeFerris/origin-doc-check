import { generate, generateBatch } from '../llm/provider.js';
import { ScoutOutputSchema, type ScoutOutput, type ScoutFinding, type DocFile } from '../types.js';
import type { Config } from '../config.js';

/**
 * Build the Scout prompt for analyzing a single documentation file
 */
function buildScoutPrompt(commitMessage: string, doc: DocFile): string {
  return `You are a documentation change detector. Analyze if a documentation file needs updates based on a code commit.

COMMIT MESSAGE:
${commitMessage}

DOCUMENTATION FILE: ${doc.relativePath}
---
${doc.content.slice(0, 8000)}${doc.content.length > 8000 ? '\n... (truncated)' : ''}
---

TASK: Determine if this documentation file needs changes to remain accurate and complete after the commit described above.

RULES:
- Output needs_change=true ONLY if the commit directly affects content in this file
- Ignore cosmetic changes, typos, or style improvements
- Focus on: API changes, behavior changes, new features, removed features, configuration changes
- If unsure, output needs_change=false (be conservative)
- change_summary must be a single line under 200 characters
- If needs_change=false, set change_summary to empty string

Output JSON only.`;
}

/**
 * Run Scout analysis on a single doc file
 */
export async function runScout(
  commitMessage: string,
  doc: DocFile,
  config: Config
): Promise<ScoutOutput> {
  const prompt = buildScoutPrompt(commitMessage, doc);
  return generate({ prompt, schema: ScoutOutputSchema, config, role: 'Scout' });
}

/**
 * Run Scout analysis on multiple doc files in parallel batches
 */
export async function runScouts(
  commitMessage: string,
  docs: DocFile[],
  config: Config
): Promise<ScoutFinding[]> {
  if (docs.length === 0) {
    return [];
  }

  const prompts = docs.map(doc => buildScoutPrompt(commitMessage, doc));
  const results = await generateBatch(prompts, ScoutOutputSchema, config, 'Scout');

  // Collect positive findings (where needs_change is true)
  const findings: ScoutFinding[] = [];

  for (const { result, error, index } of results) {
    if (error) {
      if (config.verbose) {
        console.error(`Scout error for ${docs[index].relativePath}: ${error.message}`);
      }
      continue;
    }

    if (result && result.needs_change) {
      findings.push({
        docFilePath: docs[index].relativePath,
        assessment: result,
      });
    }
  }

  return findings;
}
