import { mkdirSync, appendFileSync, existsSync } from 'fs';
import { join } from 'path';
import type { TokenUsage } from '../types.js';

/**
 * Debug logger that writes timestamped entries to a file
 */
class DebugLogger {
  private enabled = false;
  private logFilePath: string | null = null;
  private startTime: number = Date.now();

  /**
   * Initialize the logger with a timestamped file
   */
  init(): void {
    this.enabled = true;
    this.startTime = Date.now();

    // Create .origin-doc-check directory if it doesn't exist
    const logDir = join(process.cwd(), '.origin-doc-check');
    if (!existsSync(logDir)) {
      mkdirSync(logDir, { recursive: true });
    }

    // Create timestamped log file
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    this.logFilePath = join(logDir, `debug-${timestamp}.log`);

    this.write('='.repeat(80));
    this.write(`DOC-CHECK DEBUG LOG`);
    this.write(`Started: ${new Date().toISOString()}`);
    this.write('='.repeat(80));
    this.write('');
  }

  /**
   * Check if logging is enabled
   */
  isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Get the log file path
   */
  getLogFilePath(): string | null {
    return this.logFilePath;
  }

  /**
   * Log a timeline event
   */
  event(eventName: string, details?: Record<string, unknown>): void {
    if (!this.enabled) return;

    const elapsed = Date.now() - this.startTime;
    this.write(`[${this.formatElapsed(elapsed)}] EVENT: ${eventName}`);

    if (details) {
      for (const [key, value] of Object.entries(details)) {
        const valueStr = typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
        this.write(`  ${key}: ${valueStr}`);
      }
    }
    this.write('');
  }

  /**
   * Log an LLM call with prompt and response
   */
  llmCall(
    role: string,
    prompt: string,
    response: unknown,
    durationMs: number,
    usage?: TokenUsage
  ): void {
    if (!this.enabled) return;

    const elapsed = Date.now() - this.startTime;
    this.write('-'.repeat(80));
    const tokenInfo = usage ? ` | ${usage.inputTokens} in / ${usage.outputTokens} out tokens` : '';
    this.write(`[${this.formatElapsed(elapsed)}] LLM CALL: ${role} (${durationMs}ms${tokenInfo})`);
    this.write('-'.repeat(80));
    this.write('');
    this.write('PROMPT:');
    this.write(prompt);
    this.write('');
    this.write('RESPONSE:');
    this.write(JSON.stringify(response, null, 2));
    this.write('');
  }

  /**
   * Log an error
   */
  error(context: string, error: Error): void {
    if (!this.enabled) return;

    const elapsed = Date.now() - this.startTime;
    this.write(`[${this.formatElapsed(elapsed)}] ERROR in ${context}: ${error.message}`);
    if (error.stack) {
      this.write(error.stack);
    }
    this.write('');
  }

  /**
   * Log the final summary
   */
  summary(verdict: string, stats: Record<string, unknown>, model?: string): void {
    if (!this.enabled) return;

    this.write('='.repeat(80));
    this.write('FINAL SUMMARY');
    this.write('='.repeat(80));
    this.write(`Verdict: ${verdict}`);
    this.write('');

    // Timing
    this.write('Timing:');
    this.write(`  Scout:   ${stats.scoutDurationMs}ms`);
    this.write(`  Factory: ${stats.factoryDurationMs}ms`);
    this.write(`  Judge:   ${stats.judgeDurationMs}ms`);
    this.write(`  Total:   ${stats.totalDurationMs}ms`);
    this.write('');

    // Token usage
    const scoutTokens = stats.scoutTokens as TokenUsage | undefined;
    const factoryTokens = stats.factoryTokens as TokenUsage | undefined;
    const judgeTokens = stats.judgeTokens as TokenUsage | undefined;
    if (scoutTokens && factoryTokens && judgeTokens) {
      this.write('Token Usage:');
      this.write(`  Scout:   ${scoutTokens.inputTokens} in / ${scoutTokens.outputTokens} out`);
      this.write(`  Factory: ${factoryTokens.inputTokens} in / ${factoryTokens.outputTokens} out`);
      this.write(`  Judge:   ${judgeTokens.inputTokens} in / ${judgeTokens.outputTokens} out`);
      const totalIn = scoutTokens.inputTokens + factoryTokens.inputTokens + judgeTokens.inputTokens;
      const totalOut = scoutTokens.outputTokens + factoryTokens.outputTokens + judgeTokens.outputTokens;
      this.write(`  Total:   ${totalIn} in / ${totalOut} out`);
      this.write('');
    }

    // Costs
    const hasCosts = stats.totalCost !== undefined;
    if (hasCosts) {
      this.write('Costs:');
      this.write(`  Scout:   $${(stats.scoutCost as number).toFixed(6)}`);
      this.write(`  Factory: $${(stats.factoryCost as number).toFixed(6)}`);
      this.write(`  Judge:   $${(stats.judgeCost as number).toFixed(6)}`);
      this.write(`  Total:   $${(stats.totalCost as number).toFixed(6)}`);
    } else if (model) {
      const normalizedModel = model.replaceAll('-', '_');
      this.write('Cost tracking not configured.');
      this.write(`To enable, add to .env: COST_INPUT_${normalizedModel}=<cost> COST_OUTPUT_${normalizedModel}=<cost>`);
    }
    this.write('');
    this.write(`Finished: ${new Date().toISOString()}`);
    this.write(`Log file: ${this.logFilePath}`);
  }

  /**
   * Format elapsed time as MM:SS.mmm
   */
  private formatElapsed(ms: number): string {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const millis = ms % 1000;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${millis.toString().padStart(3, '0')}`;
  }

  /**
   * Write a line to the log file
   */
  private write(line: string): void {
    if (!this.logFilePath) return;
    appendFileSync(this.logFilePath, line + '\n');
  }
}

// Singleton instance
export const debugLogger = new DebugLogger();
