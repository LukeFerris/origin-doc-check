#!/usr/bin/env node

import { Command } from 'commander';
import { loadConfig } from './config.js';
import { runValidation } from './core/orchestrator.js';
import { isGitRepository } from './core/git.js';
import { formatOutput, getExitCode } from './output/formatter.js';
import { debugLogger } from './debug/logger.js';
import type { OutputFormat } from './types.js';

const program = new Command();

program
  .name('doc-check')
  .description('Documentation Change Validator - AI-powered doc completeness checker')
  .version('1.0.0')
  .option('-m, --model <model>', 'LLM model to use (default: gemini-3-flash)')
  .option('-d, --docs-root <path>', 'Documentation root directory (default: documentation/)')
  .option('-b, --max-batch-size <n>', 'Max docs per scout batch (default: 30)', parseInt)
  .option('-o, --output <format>', 'Output format: text, json (default: text)')
  .option('-t, --timeout <ms>', 'Timeout in milliseconds (default: 120000)', parseInt)
  .option('-v, --verbose', 'Enable verbose output')
  .option('--dry-run', 'Show what would be analyzed without running LLM')
  .option('--debug', 'Enable debug logging to .origin-doc-check/ folder')
  .option('--list-models', 'List supported models')
  .option('--commit-msg-file <path>', 'Path to commit message file (from commit-msg hook $1)')
  .action(async (options) => {
    // Handle --list-models
    if (options.listModels) {
      console.log('Supported models:');
      console.log('');
      console.log('Google Gemini (requires GOOGLE_API_KEY):');
      console.log('  - gemini-3-flash (default)');
      console.log('  - gemini-3-pro');
      console.log('  - gemini-2.0-flash');
      console.log('');
      console.log('Anthropic Claude (requires ANTHROPIC_API_KEY):');
      console.log('  - claude-opus-4-5');
      console.log('  - claude-sonnet-4-5');
      console.log('  - claude-haiku-4-5');
      console.log('');
      console.log('OpenAI GPT (requires OPENAI_API_KEY):');
      console.log('  - gpt-5.2');
      console.log('  - gpt-5.1');
      console.log('  - gpt-5-mini');
      console.log('  - gpt-4.1');
      console.log('  - gpt-4.1-mini');
      process.exit(0);
    }

    // Check if in git repository
    if (!isGitRepository()) {
      console.error('Error: Not in a git repository');
      process.exit(2);
    }

    try {
      // Load configuration
      const config = loadConfig({
        model: options.model,
        docsRoot: options.docsRoot,
        maxBatchSize: options.maxBatchSize,
        output: options.output as OutputFormat,
        timeout: options.timeout,
        verbose: options.verbose,
        dryRun: options.dryRun,
        debug: options.debug,
        commitMsgFile: options.commitMsgFile,
      });

      // Initialize debug logger if enabled
      if (config.debug) {
        debugLogger.init();
        debugLogger.event('Configuration loaded', {
          model: config.model,
          provider: config.provider,
          docsRoot: config.docsRoot,
          maxBatchSize: config.maxBatchSize,
        });
      }

      if (config.verbose) {
        console.log('Configuration:');
        console.log(`  Model: ${config.model}`);
        console.log(`  Provider: ${config.provider}`);
        console.log(`  Docs root: ${config.docsRoot}`);
        console.log(`  Max batch size: ${config.maxBatchSize}`);
        console.log(`  Output format: ${config.outputFormat}`);
        console.log(`  Dry run: ${config.dryRun}`);
        console.log('');
      }

      // Run validation
      const result = await runValidation(config);

      // Log summary if debug enabled
      if (config.debug) {
        debugLogger.summary(result.verdict, result.stats, config.model);
        console.error(`Debug log written to: ${debugLogger.getLogFilePath()}`);
      }

      // Format and output result
      const output = formatOutput(result, config);
      console.log(output);

      // Exit with appropriate code
      process.exit(getExitCode(result.verdict));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Error: ${message}`);
      process.exit(2);
    }
  });

program.parse();
