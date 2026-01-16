import { z } from 'zod';

/**
 * Supported LLM providers
 */
export type LLMProvider = 'google' | 'anthropic' | 'openai';

/**
 * Token usage from LLM calls
 */
export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

/**
 * Scout agent output - per-file change assessment
 */
export const ScoutOutputSchema = z.object({
  needs_change: z.boolean(),
  change_summary: z.string().max(200),
});

export type ScoutOutput = z.infer<typeof ScoutOutputSchema>;

/**
 * Factory agent output - new documentation proposals
 */
export const FactoryOutputSchema = z.object({
  new_files_required: z.boolean(),
  proposed_files: z.array(
    z.object({
      path: z.string(),
      purpose: z.string().max(150),
    })
  ).max(5),
});

export type FactoryOutput = z.infer<typeof FactoryOutputSchema>;

/**
 * Judge agent output - final verdict
 */
export const JudgeOutputSchema = z.object({
  verdict: z.enum(['PASS', 'FAIL']),
  required_actions: z.array(
    z.object({
      type: z.enum(['modify_existing', 'create_new']),
      path: z.string(),
      rationale: z.string().max(300),
    })
  ).max(10),
});

export type JudgeOutput = z.infer<typeof JudgeOutputSchema>;

/**
 * Scout finding with file path context
 */
export interface ScoutFinding {
  docFilePath: string;
  assessment: ScoutOutput;
}

/**
 * Documentation file metadata
 */
export interface DocFile {
  path: string;
  content: string;
  relativePath: string;
}

/**
 * Staged file from git
 */
export interface StagedFile {
  path: string;
  status: 'added' | 'modified' | 'deleted';
}

/**
 * Individual document score from semantic search
 */
export interface DocScore {
  path: string;
  score: number;
  relevant: boolean;
}

/**
 * Semantic search statistics
 */
export interface SemanticStats {
  enabled: boolean;
  queryTimeMs: number;
  totalDocs: number;
  filteredDocs: number;
  avgSimilarity: number;
  /** All document scores for logging (sorted by score descending) */
  docScores?: DocScore[];
}

/**
 * Validation result from orchestrator
 */
export interface ValidationResult {
  verdict: 'PASS' | 'FAIL' | 'ERROR';
  commitMessage: string;
  scoutFindings: ScoutFinding[];
  factoryOutput: FactoryOutput | null;
  judgeOutput: JudgeOutput | null;
  error?: string;
  stats: {
    docsScanned: number;
    docsSkipped: number;
    scoutDurationMs: number;
    factoryDurationMs: number;
    judgeDurationMs: number;
    totalDurationMs: number;
    scoutTokens: TokenUsage;
    factoryTokens: TokenUsage;
    judgeTokens: TokenUsage;
    scoutCost?: number;
    factoryCost?: number;
    judgeCost?: number;
    totalCost?: number;
    semanticStats?: SemanticStats;
  };
}

/**
 * Output format options
 */
export type OutputFormat = 'text' | 'json';
