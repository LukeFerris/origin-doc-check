import type { ValidationResult } from '../types.js';
import type { Config } from '../config.js';
import { getProviderDisplayName } from '../llm/provider.js';

/**
 * Format validation result for output
 */
export function formatOutput(result: ValidationResult, config: Config): string {
  if (config.outputFormat === 'json') {
    return formatJSON(result);
  }
  return formatText(result, config);
}

/**
 * Format as JSON
 */
function formatJSON(result: ValidationResult): string {
  return JSON.stringify({
    verdict: result.verdict,
    commitMessage: result.commitMessage,
    requiredActions: result.judgeOutput?.required_actions ?? [],
    stats: result.stats,
    error: result.error,
  }, null, 2);
}

/**
 * Format as human-readable text
 */
function formatText(result: ValidationResult, config: Config): string {
  const lines: string[] = [];

  lines.push('');
  lines.push('╔══════════════════════════════════════════════════════════════╗');
  lines.push('║           Documentation Change Validator                     ║');
  lines.push('╚══════════════════════════════════════════════════════════════╝');
  lines.push('');

  // Model info
  lines.push(`Model: ${config.model} (${getProviderDisplayName(config.provider)})`);
  lines.push('');

  // Commit message
  const truncatedMsg = result.commitMessage.length > 80
    ? result.commitMessage.slice(0, 77) + '...'
    : result.commitMessage;
  lines.push(`Commit: ${truncatedMsg}`);
  lines.push('');

  // Stats
  lines.push('─── Analysis Summary ───────────────────────────────────────────');
  lines.push(`  Documentation files scanned: ${result.stats.docsScanned}`);
  lines.push(`  Documentation files skipped (staged): ${result.stats.docsSkipped}`);
  if (result.stats.semanticStats?.enabled) {
    const ss = result.stats.semanticStats;
    lines.push(`  Semantic filter: ${ss.filteredDocs}/${ss.totalDocs} docs (${ss.queryTimeMs}ms, avg similarity: ${ss.avgSimilarity.toFixed(3)})`);
  }
  lines.push(`  Scout findings: ${result.scoutFindings.length}`);
  if (result.factoryOutput) {
    lines.push(`  Factory proposals: ${result.factoryOutput.proposed_files.length}`);
  }
  lines.push('');

  // Scout findings
  if (result.scoutFindings.length > 0) {
    lines.push('─── Scout Findings ─────────────────────────────────────────────');
    for (const finding of result.scoutFindings) {
      lines.push(`  [NEEDS UPDATE] ${finding.docFilePath}`);
      lines.push(`    └─ ${finding.assessment.change_summary}`);
    }
    lines.push('');
  }

  // Factory proposals
  if (result.factoryOutput?.new_files_required && result.factoryOutput.proposed_files.length > 0) {
    lines.push('─── Factory Proposals ──────────────────────────────────────────');
    for (const proposal of result.factoryOutput.proposed_files) {
      lines.push(`  [NEW DOC] ${proposal.path}`);
      lines.push(`    └─ ${proposal.purpose}`);
    }
    lines.push('');
  }

  // Judge verdict
  lines.push('═══════════════════════════════════════════════════════════════');

  if (result.verdict === 'ERROR') {
    lines.push(`  VERDICT: ERROR`);
    lines.push('');
    lines.push(`  ${result.error}`);
  } else if (result.verdict === 'PASS') {
    lines.push(`  VERDICT: ✓ PASS`);
    lines.push('');
    lines.push('  Documentation is complete. No changes required.');
  } else {
    lines.push(`  VERDICT: ✗ FAIL`);
    lines.push('');
    lines.push('  Required actions before commit:');
    lines.push('');

    if (result.judgeOutput) {
      for (let i = 0; i < result.judgeOutput.required_actions.length; i++) {
        const action = result.judgeOutput.required_actions[i];
        const icon = action.type === 'create_new' ? '📄' : '✏️';
        const verb = action.type === 'create_new' ? 'Create' : 'Update';
        lines.push(`  ${i + 1}. ${icon} ${verb}: ${action.path}`);
        lines.push(`     └─ ${action.rationale}`);
      }
    }
  }

  lines.push('');
  lines.push('═══════════════════════════════════════════════════════════════');

  // Verbose output: timing, tokens, costs, and semantic scores
  if (config.verbose) {
    lines.push('');
    lines.push(`Timing: scout=${result.stats.scoutDurationMs}ms, factory=${result.stats.factoryDurationMs}ms, judge=${result.stats.judgeDurationMs}ms, total=${result.stats.totalDurationMs}ms`);

    // Token usage
    const { scoutTokens, factoryTokens, judgeTokens } = result.stats;
    const totalIn = scoutTokens.inputTokens + factoryTokens.inputTokens + judgeTokens.inputTokens;
    const totalOut = scoutTokens.outputTokens + factoryTokens.outputTokens + judgeTokens.outputTokens;
    lines.push(`Tokens: ${totalIn} in / ${totalOut} out`);

    // Costs
    if (result.stats.totalCost !== undefined) {
      lines.push(`Cost: scout=$${result.stats.scoutCost!.toFixed(4)}, factory=$${result.stats.factoryCost!.toFixed(4)}, judge=$${result.stats.judgeCost!.toFixed(4)}, total=$${result.stats.totalCost.toFixed(4)}`);
    } else {
      const normalizedModel = config.model.replaceAll('-', '_');
      lines.push(`Cost: not configured (add COST_INPUT_${normalizedModel} and COST_OUTPUT_${normalizedModel} to .env)`);
    }

    // Semantic similarity scores for all documents
    if (result.stats.semanticStats?.docScores && result.stats.semanticStats.docScores.length > 0) {
      lines.push('');
      lines.push('─── Semantic Similarity Scores ─────────────────────────────────');
      for (const doc of result.stats.semanticStats.docScores) {
        const indicator = doc.relevant ? '✓' : '✗';
        lines.push(`  ${indicator} ${doc.score.toFixed(3)} ${doc.path}`);
      }
    }
  }

  lines.push('');

  return lines.join('\n');
}

/**
 * Get exit code from verdict
 */
export function getExitCode(verdict: ValidationResult['verdict']): number {
  switch (verdict) {
    case 'PASS': return 0;
    case 'FAIL': return 1;
    case 'ERROR': return 2;
  }
}
