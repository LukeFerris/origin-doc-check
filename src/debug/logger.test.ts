import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { existsSync, readFileSync, rmSync } from 'fs';
import { join } from 'path';

// We need to reset the singleton between tests
let DebugLoggerClass: typeof import('./logger.js').debugLogger;

describe('DebugLogger', () => {
  const testLogDir = join(process.cwd(), '.test-debug-logs');

  beforeEach(async () => {
    // Clean up test directory
    if (existsSync(testLogDir)) {
      rmSync(testLogDir, { recursive: true });
    }

    // Reset module to get fresh singleton
    vi.resetModules();
    const module = await import('./logger.js');
    DebugLoggerClass = module.debugLogger;
  });

  afterEach(() => {
    // Clean up test directory
    if (existsSync(testLogDir)) {
      rmSync(testLogDir, { recursive: true });
    }
  });

  describe('before initialization', () => {
    it('should not be enabled by default', () => {
      expect(DebugLoggerClass.isEnabled()).toBe(false);
    });

    it('should return null log file path', () => {
      expect(DebugLoggerClass.getLogFilePath()).toBe(null);
    });

    it('should not throw when logging before init', () => {
      expect(() => {
        DebugLoggerClass.event('test');
        DebugLoggerClass.llmCall('test', 'prompt', {}, 100);
        DebugLoggerClass.error('test', new Error('test'));
        DebugLoggerClass.summary('PASS', {});
      }).not.toThrow();
    });
  });

  describe('after initialization', () => {
    it('should be enabled after init', () => {
      DebugLoggerClass.init();
      expect(DebugLoggerClass.isEnabled()).toBe(true);
    });

    it('should create log file', () => {
      DebugLoggerClass.init();
      const logPath = DebugLoggerClass.getLogFilePath();

      expect(logPath).not.toBe(null);
      expect(logPath).toContain('.origin-doc-check');
      expect(logPath).toContain('debug-');
      expect(logPath).toContain('.log');
    });

    it('should write header to log file', () => {
      DebugLoggerClass.init();
      const logPath = DebugLoggerClass.getLogFilePath()!;
      const content = readFileSync(logPath, 'utf-8');

      expect(content).toContain('DOC-CHECK DEBUG LOG');
      expect(content).toContain('Started:');
    });
  });

  describe('event logging', () => {
    it('should log event with timestamp', () => {
      DebugLoggerClass.init();
      DebugLoggerClass.event('Test Event');

      const logPath = DebugLoggerClass.getLogFilePath()!;
      const content = readFileSync(logPath, 'utf-8');

      expect(content).toContain('EVENT: Test Event');
      expect(content).toMatch(/\[\d{2}:\d{2}\.\d{3}\]/);
    });

    it('should log event with details', () => {
      DebugLoggerClass.init();
      DebugLoggerClass.event('Test Event', { key: 'value', count: 42 });

      const logPath = DebugLoggerClass.getLogFilePath()!;
      const content = readFileSync(logPath, 'utf-8');

      expect(content).toContain('key: value');
      expect(content).toContain('count: 42');
    });

    it('should serialize object details as JSON', () => {
      DebugLoggerClass.init();
      DebugLoggerClass.event('Test', { nested: { a: 1, b: 2 } });

      const logPath = DebugLoggerClass.getLogFilePath()!;
      const content = readFileSync(logPath, 'utf-8');

      expect(content).toContain('"a": 1');
      expect(content).toContain('"b": 2');
    });
  });

  describe('LLM call logging', () => {
    it('should log LLM call with prompt and response', () => {
      DebugLoggerClass.init();
      DebugLoggerClass.llmCall('Scout', 'Test prompt', { result: 'success' }, 150);

      const logPath = DebugLoggerClass.getLogFilePath()!;
      const content = readFileSync(logPath, 'utf-8');

      expect(content).toContain('LLM CALL: Scout');
      expect(content).toContain('150ms');
      expect(content).toContain('PROMPT:');
      expect(content).toContain('Test prompt');
      expect(content).toContain('RESPONSE:');
      expect(content).toContain('"result": "success"');
    });

    it('should include token usage when provided', () => {
      DebugLoggerClass.init();
      DebugLoggerClass.llmCall('Judge', 'prompt', {}, 100, { inputTokens: 500, outputTokens: 50 });

      const logPath = DebugLoggerClass.getLogFilePath()!;
      const content = readFileSync(logPath, 'utf-8');

      expect(content).toContain('500 in / 50 out tokens');
    });
  });

  describe('error logging', () => {
    it('should log error with context', () => {
      DebugLoggerClass.init();
      const error = new Error('Test error message');
      DebugLoggerClass.error('Scout[0]', error);

      const logPath = DebugLoggerClass.getLogFilePath()!;
      const content = readFileSync(logPath, 'utf-8');

      expect(content).toContain('ERROR in Scout[0]');
      expect(content).toContain('Test error message');
    });

    it('should include stack trace when available', () => {
      DebugLoggerClass.init();
      const error = new Error('With stack');
      DebugLoggerClass.error('Test', error);

      const logPath = DebugLoggerClass.getLogFilePath()!;
      const content = readFileSync(logPath, 'utf-8');

      expect(content).toContain('at ');
    });
  });

  describe('summary logging', () => {
    it('should log summary with verdict', () => {
      DebugLoggerClass.init();
      DebugLoggerClass.summary('PASS', {
        scoutDurationMs: 100,
        factoryDurationMs: 50,
        judgeDurationMs: 75,
        totalDurationMs: 300,
      });

      const logPath = DebugLoggerClass.getLogFilePath()!;
      const content = readFileSync(logPath, 'utf-8');

      expect(content).toContain('FINAL SUMMARY');
      expect(content).toContain('Verdict: PASS');
      expect(content).toContain('Scout:   100ms');
      expect(content).toContain('Total:   300ms');
    });

    it('should log token usage when available', () => {
      DebugLoggerClass.init();
      DebugLoggerClass.summary('FAIL', {
        scoutDurationMs: 100,
        factoryDurationMs: 50,
        judgeDurationMs: 75,
        totalDurationMs: 300,
        scoutTokens: { inputTokens: 1000, outputTokens: 100 },
        factoryTokens: { inputTokens: 500, outputTokens: 50 },
        judgeTokens: { inputTokens: 800, outputTokens: 80 },
      });

      const logPath = DebugLoggerClass.getLogFilePath()!;
      const content = readFileSync(logPath, 'utf-8');

      expect(content).toContain('Token Usage:');
      expect(content).toContain('Scout:   1000 in / 100 out');
      expect(content).toContain('Total:   2300 in / 230 out');
    });

    it('should log costs when available', () => {
      DebugLoggerClass.init();
      DebugLoggerClass.summary('PASS', {
        scoutDurationMs: 100,
        factoryDurationMs: 50,
        judgeDurationMs: 75,
        totalDurationMs: 300,
        scoutCost: 0.001,
        factoryCost: 0.0005,
        judgeCost: 0.0008,
        totalCost: 0.0023,
      });

      const logPath = DebugLoggerClass.getLogFilePath()!;
      const content = readFileSync(logPath, 'utf-8');

      expect(content).toContain('Costs:');
      expect(content).toContain('Scout:   $0.001000');
      expect(content).toContain('Total:   $0.002300');
    });

    it('should show cost not configured when no costs', () => {
      DebugLoggerClass.init();
      DebugLoggerClass.summary('PASS', {
        scoutDurationMs: 100,
        factoryDurationMs: 50,
        judgeDurationMs: 75,
        totalDurationMs: 300,
      }, 'gpt-4.1-mini');

      const logPath = DebugLoggerClass.getLogFilePath()!;
      const content = readFileSync(logPath, 'utf-8');

      expect(content).toContain('Cost tracking not configured');
      expect(content).toContain('COST_INPUT_gpt_4.1_mini');
    });

    it('should include finish timestamp and log path', () => {
      DebugLoggerClass.init();
      DebugLoggerClass.summary('PASS', {
        scoutDurationMs: 100,
        factoryDurationMs: 50,
        judgeDurationMs: 75,
        totalDurationMs: 300,
      });

      const logPath = DebugLoggerClass.getLogFilePath()!;
      const content = readFileSync(logPath, 'utf-8');

      expect(content).toContain('Finished:');
      expect(content).toContain('Log file:');
      expect(content).toContain(logPath);
    });
  });
});
