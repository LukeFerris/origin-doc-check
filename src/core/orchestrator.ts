import { getCommitMessage, getStagedFilePaths } from './git.js';
import { scanDocsRoot, filterStagedDocs, isDocFile, getDocsFolderStructure } from './scanner.js';
import { runScouts } from '../agents/scout.js';
import { runFactory } from '../agents/factory.js';
import { runJudge } from '../agents/judge.js';
import { debugLogger } from '../debug/logger.js';
import type { Config, CostConfig } from '../config.js';
import { getCostConfig } from '../config.js';
import type { ValidationResult, TokenUsage, SemanticStats, DocFile, DocScore } from '../types.js';
import { isDatabaseInitialized, initDatabase, getDefaultDBPath } from '../semantic/db.js';
import { filterRelevantDocs } from '../semantic/search.js';
import { hasEmbeddingApiKey, getEmbeddingDimensions } from '../semantic/embeddings.js';

/**
 * Calculate cost from token usage and cost config
 */
function calculateCost(usage: TokenUsage, costConfig: CostConfig): number | undefined {
  if (costConfig.input === undefined || costConfig.output === undefined) {
    return undefined;
  }
  return (usage.inputTokens * costConfig.input + usage.outputTokens * costConfig.output) / 1_000_000;
}

/**
 * Run the full documentation validation flow
 */
export async function runValidation(config: Config): Promise<ValidationResult> {
  const startTime = Date.now();

  // Step 1: Get commit message
  debugLogger.event('Getting commit message', { commitMsgFile: config.commitMsgFile });
  const commitMessage = getCommitMessage(config.commitMsgFile);

  if (!commitMessage) {
    debugLogger.event('No commit message found');
    return {
      verdict: 'ERROR',
      commitMessage: '',
      scoutFindings: [],
      factoryOutput: null,
      judgeOutput: null,
      error: 'No commit message found. Run this during a git commit or provide a commit message.',
      stats: {
        docsScanned: 0,
        docsSkipped: 0,
        scoutDurationMs: 0,
        factoryDurationMs: 0,
        judgeDurationMs: 0,
        totalDurationMs: Date.now() - startTime,
        scoutTokens: { inputTokens: 0, outputTokens: 0 },
        factoryTokens: { inputTokens: 0, outputTokens: 0 },
        judgeTokens: { inputTokens: 0, outputTokens: 0 },
      },
    };
  }

  debugLogger.event('Commit message found', { message: commitMessage.slice(0, 200) });

  if (config.verbose) {
    console.log(`Commit message: ${commitMessage.slice(0, 100)}...`);
  }

  // Step 2: Scan docs root for documentation files
  debugLogger.event('Scanning docs root', { docsRoot: config.docsRoot });
  const allDocs = await scanDocsRoot(config.docsRoot);

  debugLogger.event('Docs scanned', { count: allDocs.length, files: allDocs.map(d => d.relativePath) });

  if (config.verbose) {
    console.log(`Found ${allDocs.length} documentation files in ${config.docsRoot}`);
  }

  // Step 3: Get staged files and filter out staged docs
  debugLogger.event('Getting staged files');
  const stagedPaths = getStagedFilePaths();
  const stagedDocPaths = stagedPaths.filter(isDocFile);
  const docsToAnalyze = filterStagedDocs(allDocs, stagedDocPaths);

  debugLogger.event('Staged files filtered', {
    totalStaged: stagedPaths.length,
    stagedDocs: stagedDocPaths.length,
    docsToAnalyze: docsToAnalyze.length,
  });

  if (config.verbose) {
    console.log(`Staged files: ${stagedPaths.length} (${stagedDocPaths.length} docs)`);
    console.log(`Docs to analyze: ${docsToAnalyze.length}`);
  }

  // Step 3.5: Semantic pre-filtering (required)
  let semanticStats: SemanticStats | undefined;
  let docsForScouts: DocFile[] = docsToAnalyze;

  if (config.semantic.enabled) {
    const dbPath = getDefaultDBPath();

    // Check prerequisites - fail if not met
    if (!isDatabaseInitialized(dbPath)) {
      debugLogger.event('Semantic index not found - failing');
      return {
        verdict: 'ERROR',
        commitMessage,
        scoutFindings: [],
        factoryOutput: null,
        judgeOutput: null,
        error: 'Semantic index not found. Run "doc-check index" to build it.',
        stats: {
          docsScanned: allDocs.length,
          docsSkipped: stagedDocPaths.length,
          scoutDurationMs: 0,
          factoryDurationMs: 0,
          judgeDurationMs: 0,
          totalDurationMs: Date.now() - startTime,
          scoutTokens: { inputTokens: 0, outputTokens: 0 },
          factoryTokens: { inputTokens: 0, outputTokens: 0 },
          judgeTokens: { inputTokens: 0, outputTokens: 0 },
        },
      };
    }

    if (!hasEmbeddingApiKey()) {
      debugLogger.event('Embedding API key not found - failing');
      return {
        verdict: 'ERROR',
        commitMessage,
        scoutFindings: [],
        factoryOutput: null,
        judgeOutput: null,
        error: 'OPENAI_API_KEY environment variable is required for semantic search.',
        stats: {
          docsScanned: allDocs.length,
          docsSkipped: stagedDocPaths.length,
          scoutDurationMs: 0,
          factoryDurationMs: 0,
          judgeDurationMs: 0,
          totalDurationMs: Date.now() - startTime,
          scoutTokens: { inputTokens: 0, outputTokens: 0 },
          factoryTokens: { inputTokens: 0, outputTokens: 0 },
          judgeTokens: { inputTokens: 0, outputTokens: 0 },
        },
      };
    }

    debugLogger.event('Starting semantic search', {
      threshold: config.semantic.threshold,
      topK: config.semantic.topK,
    });

    const semanticStart = Date.now();
    const db = initDatabase({ dbPath, dimensions: getEmbeddingDimensions() });

    try {
      const { relevant, scores, allScores } = await filterRelevantDocs(
        commitMessage,
        docsToAnalyze,
        db,
        {
          threshold: config.semantic.threshold,
          topK: config.semantic.topK,
        }
      );

      docsForScouts = relevant;

      const scoreValues = [...scores.values()];

      // Build docScores array from allScores, sorted by score descending
      const docScores: DocScore[] = Array.from(allScores.entries())
        .map(([path, score]) => ({
          path,
          score,
          relevant: scores.has(path),
        }))
        .sort((a, b) => b.score - a.score);

      semanticStats = {
        enabled: true,
        queryTimeMs: Date.now() - semanticStart,
        totalDocs: docsToAnalyze.length,
        filteredDocs: relevant.length,
        avgSimilarity: scoreValues.length > 0
          ? scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length
          : 0,
        docScores,
      };

      debugLogger.event('Semantic search completed', {
        filtered: relevant.length,
        fromTotal: docsToAnalyze.length,
        avgSimilarity: semanticStats.avgSimilarity,
      });

      if (config.verbose) {
        console.log(`Semantic filter: ${relevant.length}/${docsToAnalyze.length} docs relevant (avg similarity: ${semanticStats.avgSimilarity.toFixed(3)})`);
      }
    } finally {
      db.close();
    }
  }

  // If dry run, return early
  if (config.dryRun) {
    debugLogger.event('Dry run mode - skipping LLM calls');
    return {
      verdict: 'PASS',
      commitMessage,
      scoutFindings: [],
      factoryOutput: null,
      judgeOutput: null,
      stats: {
        docsScanned: allDocs.length,
        docsSkipped: stagedDocPaths.length,
        scoutDurationMs: 0,
        factoryDurationMs: 0,
        judgeDurationMs: 0,
        totalDurationMs: Date.now() - startTime,
        scoutTokens: { inputTokens: 0, outputTokens: 0 },
        factoryTokens: { inputTokens: 0, outputTokens: 0 },
        judgeTokens: { inputTokens: 0, outputTokens: 0 },
      },
    };
  }

  // Step 4: Run Scouts + Factory in parallel
  debugLogger.event('Starting Scouts + Factory in parallel', {
    docsForScouts: docsForScouts.length,
  });
  const scoutStart = Date.now();
  const factoryStart = Date.now();
  const folderStructure = getDocsFolderStructure(allDocs, config.docsRoot);

  debugLogger.event('Folder structure generated', { structure: folderStructure });

  const [scoutResult, factoryResult] = await Promise.all([
    runScouts(commitMessage, docsForScouts, config),
    runFactory(commitMessage, allDocs, folderStructure, config),
  ]);

  const scoutFindings = scoutResult.findings;
  const scoutTokens = scoutResult.usage;
  const factoryOutput = factoryResult.output;
  const factoryTokens = factoryResult.usage;

  const scoutDuration = Date.now() - scoutStart;
  const factoryDuration = Date.now() - factoryStart;

  debugLogger.event('Scouts + Factory completed', {
    scoutFindings: scoutFindings.length,
    factoryProposals: factoryOutput.new_files_required ? factoryOutput.proposed_files.length : 0,
    scoutDurationMs: scoutDuration,
    factoryDurationMs: factoryDuration,
  });

  if (config.verbose) {
    console.log(`Scout findings: ${scoutFindings.length} files need changes`);
    console.log(`Factory proposal: ${factoryOutput.new_files_required ? factoryOutput.proposed_files.length : 0} new files`);
  }

  // Step 5: Judge synthesizes final verdict
  debugLogger.event('Starting Judge synthesis');
  const judgeStart = Date.now();
  const judgeResult = await runJudge(commitMessage, scoutFindings, factoryOutput, folderStructure, stagedDocPaths, config);
  const judgeOutput = judgeResult.output;
  const judgeTokens = judgeResult.usage;
  const judgeDuration = Date.now() - judgeStart;

  debugLogger.event('Judge completed', {
    verdict: judgeOutput.verdict,
    requiredActions: judgeOutput.required_actions.length,
    durationMs: judgeDuration,
  });

  if (config.verbose) {
    console.log(`Judge verdict: ${judgeOutput.verdict}`);
  }

  // Calculate costs if configured
  const costConfig = getCostConfig(config.model);
  const scoutCost = calculateCost(scoutTokens, costConfig);
  const factoryCost = calculateCost(factoryTokens, costConfig);
  const judgeCost = calculateCost(judgeTokens, costConfig);
  const totalCost = (scoutCost !== undefined && factoryCost !== undefined && judgeCost !== undefined)
    ? scoutCost + factoryCost + judgeCost
    : undefined;

  return {
    verdict: judgeOutput.verdict,
    commitMessage,
    scoutFindings,
    factoryOutput,
    judgeOutput,
    stats: {
      docsScanned: allDocs.length,
      docsSkipped: stagedDocPaths.length,
      scoutDurationMs: scoutDuration,
      factoryDurationMs: factoryDuration,
      judgeDurationMs: judgeDuration,
      totalDurationMs: Date.now() - startTime,
      scoutTokens,
      factoryTokens,
      judgeTokens,
      scoutCost,
      factoryCost,
      judgeCost,
      totalCost,
      semanticStats,
    },
  };
}
