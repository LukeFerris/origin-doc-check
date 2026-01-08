import { generate } from '../llm/provider.js';
import { FactoryOutputSchema, type FactoryOutput, type DocFile, type TokenUsage } from '../types.js';
import { getDocsSummary } from '../core/scanner.js';
import type { Config } from '../config.js';

/**
 * Result from Factory analysis including usage stats
 */
export interface FactoryResult {
  output: FactoryOutput;
  usage: TokenUsage;
}

/**
 * Build the Factory prompt for speculating on new documentation needs
 */
function buildFactoryPrompt(commitMessage: string, docs: DocFile[], folderStructure: string): string {
  const docsSummary = getDocsSummary(docs);

  return `You are a documentation structure analyst. Determine if a code commit requires NEW documentation files that do not currently exist.

COMMIT MESSAGE:
${commitMessage}

EXISTING DOCUMENTATION FOLDER STRUCTURE:
${folderStructure}

EXISTING DOCUMENTATION FILES:
${docsSummary}

TASK: Based on the commit, determine if any NEW documentation files should be created.

RULES:
- Only propose new files for significant new features, APIs, or concepts
- Do NOT propose files if existing docs can be updated to cover the change
- Do NOT propose duplicates of existing documentation
- Proposed paths MUST follow the existing folder structure shown above
- If suggesting a new folder, it should fit logically within the existing hierarchy
- Maximum 5 proposed files
- Each proposed file must have a clear, distinct purpose
- Be conservative: only propose files that are clearly necessary
- If no new files are needed, set new_files_required=false and proposed_files to empty array

Output JSON only.`;
}

/**
 * Run Factory analysis to determine if new docs are needed
 */
export async function runFactory(
  commitMessage: string,
  docs: DocFile[],
  folderStructure: string,
  config: Config
): Promise<FactoryResult> {
  const prompt = buildFactoryPrompt(commitMessage, docs, folderStructure);

  try {
    const { object, usage } = await generate({ prompt, schema: FactoryOutputSchema, config, role: 'Factory' });
    return { output: object, usage };
  } catch (error) {
    if (config.verbose) {
      console.error(`Factory error: ${(error as Error).message}`);
    }
    // Return conservative default on error
    return {
      output: {
        new_files_required: false,
        proposed_files: [],
      },
      usage: { inputTokens: 0, outputTokens: 0 },
    };
  }
}
