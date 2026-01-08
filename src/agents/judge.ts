import { generate } from '../llm/provider.js';
import {
  JudgeOutputSchema,
  type JudgeOutput,
  type ScoutFinding,
  type FactoryOutput,
  type TokenUsage
} from '../types.js';
import type { Config } from '../config.js';

/**
 * Result from Judge synthesis including usage stats
 */
export interface JudgeResult {
  output: JudgeOutput;
  usage: TokenUsage;
}

/**
 * Build the Judge prompt for final synthesis and verdict
 */
function buildJudgePrompt(
  commitMessage: string,
  scoutFindings: ScoutFinding[],
  factoryOutput: FactoryOutput,
  folderStructure: string,
  stagedDocPaths: string[]
): string {
  const scoutSection = scoutFindings.length > 0
    ? scoutFindings
        .map(f => `- ${f.docFilePath}: "${f.assessment.change_summary}"`)
        .join('\n')
    : 'None - no existing documentation files were flagged for changes.';

  const factorySection = factoryOutput.new_files_required
    ? factoryOutput.proposed_files
        .map(p => `- ${p.path}: "${p.purpose}"`)
        .join('\n')
    : 'None - no new documentation files proposed.';

  const stagedDocsSection = stagedDocPaths.length > 0
    ? stagedDocPaths.map(p => `- ${p}`).join('\n')
    : 'None';

  return `You are the FINAL AUTHORITY on documentation completeness. Review suggestions from analysis agents and deliver a binding verdict.

COMMIT MESSAGE:
${commitMessage}

DOCUMENTATION FOLDER STRUCTURE:
${folderStructure}

SCOUT FINDINGS (existing files flagged for changes):
${scoutSection}

FACTORY PROPOSALS (new files suggested):
${factorySection}

STAGED DOCUMENTATION FILES (already being updated in this commit):
${stagedDocsSection}

YOUR ROLE:
You have FULL AUTHORITY to accept, reject, or modify any suggestion from Scouts or Factory. You are not bound by their recommendations.

EVALUATION CRITERIA:
1. Is the commit significant enough to require documentation changes?
2. Are the Scout findings legitimate or false positives?
3. Are the Factory proposals necessary or over-engineering?
4. What is the minimum set of changes needed for complete documentation?

DECISION FRAMEWORK:
- PASS: Documentation is already complete OR the commit does not warrant doc updates
- FAIL: Specific documentation changes are required

When issuing FAIL:
- List ONLY the truly necessary actions
- Discard redundant or low-value suggestions
- Consolidate overlapping recommendations
- Each action must have clear, actionable rationale
- Use type "modify_existing" for updates to existing files
- Use type "create_new" for new files that should be created

RULES:
- Be conservative: prefer PASS when changes are marginal or the commit is minor
- Reject Scout findings if the doc update would be trivial or redundant
- Reject Factory proposals if existing docs can be extended instead
- IMPORTANT: If a staged doc file already covers a topic, do NOT request new files for the same topic
- New file paths must fit within the existing folder structure shown above
- Maximum 10 required_actions
- Empty required_actions array for PASS verdict
- rationale should explain WHY the action is needed, not just WHAT

CRITICAL PATH REQUIREMENTS:
- The "path" field MUST be a specific file path, NEVER a directory
- WRONG: "documentation/how-to-guides/" (directory)
- CORRECT: "documentation/how-to-guides/setup-guide.md" (specific file)
- For modify_existing: path must be an existing file from the folder structure
- For create_new: path must be a complete file path with extension (e.g., .md)
- If you cannot identify a specific file that needs changes, issue PASS instead

Output JSON only.`;
}

/**
 * Run Judge synthesis to produce final verdict
 */
export async function runJudge(
  commitMessage: string,
  scoutFindings: ScoutFinding[],
  factoryOutput: FactoryOutput,
  folderStructure: string,
  stagedDocPaths: string[],
  config: Config
): Promise<JudgeResult> {
  const prompt = buildJudgePrompt(commitMessage, scoutFindings, factoryOutput, folderStructure, stagedDocPaths);

  try {
    const { object, usage } = await generate({ prompt, schema: JudgeOutputSchema, config, role: 'Judge' });
    return { output: object, usage };
  } catch (error) {
    if (config.verbose) {
      console.error(`Judge error: ${(error as Error).message}`);
    }
    // On error, default to PASS to avoid blocking CI
    // This is conservative but prevents false failures
    return {
      output: {
        verdict: 'PASS',
        required_actions: [],
      },
      usage: { inputTokens: 0, outputTokens: 0 },
    };
  }
}
