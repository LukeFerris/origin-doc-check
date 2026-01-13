import { describe, it, expect } from 'vitest';
import {
  ScoutOutputSchema,
  FactoryOutputSchema,
  JudgeOutputSchema,
} from './types.js';

describe('ScoutOutputSchema', () => {
  it('should validate valid scout output with needs_change true', () => {
    const result = ScoutOutputSchema.safeParse({
      needs_change: true,
      change_summary: 'API endpoint documentation needs updating',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.needs_change).toBe(true);
      expect(result.data.change_summary).toBe('API endpoint documentation needs updating');
    }
  });

  it('should validate valid scout output with needs_change false', () => {
    const result = ScoutOutputSchema.safeParse({
      needs_change: false,
      change_summary: '',
    });
    expect(result.success).toBe(true);
  });

  it('should reject change_summary over 200 characters', () => {
    const result = ScoutOutputSchema.safeParse({
      needs_change: true,
      change_summary: 'a'.repeat(201),
    });
    expect(result.success).toBe(false);
  });

  it('should reject missing required fields', () => {
    expect(ScoutOutputSchema.safeParse({}).success).toBe(false);
    expect(ScoutOutputSchema.safeParse({ needs_change: true }).success).toBe(false);
    expect(ScoutOutputSchema.safeParse({ change_summary: 'test' }).success).toBe(false);
  });

  it('should reject invalid types', () => {
    expect(ScoutOutputSchema.safeParse({
      needs_change: 'yes',
      change_summary: 'test',
    }).success).toBe(false);
  });
});

describe('FactoryOutputSchema', () => {
  it('should validate valid factory output with no new files', () => {
    const result = FactoryOutputSchema.safeParse({
      new_files_required: false,
      proposed_files: [],
    });
    expect(result.success).toBe(true);
  });

  it('should validate valid factory output with proposed files', () => {
    const result = FactoryOutputSchema.safeParse({
      new_files_required: true,
      proposed_files: [
        { path: 'docs/api/new-endpoint.md', purpose: 'Document the new API endpoint' },
        { path: 'docs/guides/setup.md', purpose: 'Setup guide for new feature' },
      ],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.proposed_files).toHaveLength(2);
    }
  });

  it('should reject purpose over 150 characters', () => {
    const result = FactoryOutputSchema.safeParse({
      new_files_required: true,
      proposed_files: [
        { path: 'docs/test.md', purpose: 'a'.repeat(151) },
      ],
    });
    expect(result.success).toBe(false);
  });

  it('should reject more than 5 proposed files', () => {
    const result = FactoryOutputSchema.safeParse({
      new_files_required: true,
      proposed_files: Array.from({ length: 6 }, (_, i) => ({
        path: `docs/file${i}.md`,
        purpose: 'Test purpose',
      })),
    });
    expect(result.success).toBe(false);
  });

  it('should accept exactly 5 proposed files', () => {
    const result = FactoryOutputSchema.safeParse({
      new_files_required: true,
      proposed_files: Array.from({ length: 5 }, (_, i) => ({
        path: `docs/file${i}.md`,
        purpose: 'Test purpose',
      })),
    });
    expect(result.success).toBe(true);
  });
});

describe('JudgeOutputSchema', () => {
  it('should validate PASS verdict with empty actions', () => {
    const result = JudgeOutputSchema.safeParse({
      verdict: 'PASS',
      required_actions: [],
    });
    expect(result.success).toBe(true);
  });

  it('should validate FAIL verdict with actions', () => {
    const result = JudgeOutputSchema.safeParse({
      verdict: 'FAIL',
      required_actions: [
        {
          type: 'modify_existing',
          path: 'docs/api/endpoints.md',
          rationale: 'Needs to document the new authentication flow',
        },
        {
          type: 'create_new',
          path: 'docs/guides/auth.md',
          rationale: 'New authentication guide needed',
        },
      ],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.required_actions).toHaveLength(2);
      expect(result.data.required_actions[0].type).toBe('modify_existing');
      expect(result.data.required_actions[1].type).toBe('create_new');
    }
  });

  it('should reject invalid verdict values', () => {
    const result = JudgeOutputSchema.safeParse({
      verdict: 'MAYBE',
      required_actions: [],
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid action type', () => {
    const result = JudgeOutputSchema.safeParse({
      verdict: 'FAIL',
      required_actions: [
        {
          type: 'delete',
          path: 'docs/test.md',
          rationale: 'test',
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it('should reject rationale over 300 characters', () => {
    const result = JudgeOutputSchema.safeParse({
      verdict: 'FAIL',
      required_actions: [
        {
          type: 'modify_existing',
          path: 'docs/test.md',
          rationale: 'a'.repeat(301),
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it('should reject more than 10 required actions', () => {
    const result = JudgeOutputSchema.safeParse({
      verdict: 'FAIL',
      required_actions: Array.from({ length: 11 }, (_, i) => ({
        type: 'modify_existing',
        path: `docs/file${i}.md`,
        rationale: 'Test rationale',
      })),
    });
    expect(result.success).toBe(false);
  });

  it('should accept exactly 10 required actions', () => {
    const result = JudgeOutputSchema.safeParse({
      verdict: 'FAIL',
      required_actions: Array.from({ length: 10 }, (_, i) => ({
        type: 'modify_existing',
        path: `docs/file${i}.md`,
        rationale: 'Test rationale',
      })),
    });
    expect(result.success).toBe(true);
  });
});
