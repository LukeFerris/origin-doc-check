# Structured Output Pattern

This document describes how doc-check uses Zod schemas with the Vercel AI SDK to ensure type-safe, validated LLM responses.

## Overview

LLM responses are inherently unstructured text. doc-check uses the **structured output pattern** to:
1. Define expected response shapes as Zod schemas
2. Use the AI SDK's `generateObject()` to enforce schema compliance
3. Get fully typed TypeScript objects from LLM calls

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Prompt    │────▶│     LLM     │────▶│   Schema    │
│   (text)    │     │  Response   │     │ Validation  │
└─────────────┘     └─────────────┘     └─────────────┘
                                               │
                                               ▼
                                        ┌─────────────┐
                                        │   Typed     │
                                        │   Object    │
                                        └─────────────┘
```

## Schema Definitions

All schemas are defined in `src/types.ts` using Zod:

### Scout Output Schema

```typescript
export const ScoutOutputSchema = z.object({
  needs_change: z.boolean(),
  change_summary: z.string().max(200),
});
```

### Factory Output Schema

```typescript
export const FactoryOutputSchema = z.object({
  new_files_required: z.boolean(),
  proposed_files: z.array(
    z.object({
      path: z.string(),
      purpose: z.string().max(150),
    })
  ).max(5),
});
```

### Judge Output Schema

```typescript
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
```

## Using generateObject()

The Vercel AI SDK's `generateObject()` function handles schema enforcement:

```typescript
import { generateObject } from 'ai';

const result = await generateObject({
  model,
  schema: ScoutOutputSchema,
  prompt,
  temperature: 0,
  maxRetries: 2,
});

// result.object is fully typed as ScoutOutput
```

### How It Works

1. **Schema is sent to LLM** - The SDK converts the Zod schema to a format the LLM understands (JSON Schema or function calling format depending on provider)

2. **LLM generates conforming JSON** - The LLM is instructed to output JSON matching the schema

3. **Response is validated** - The SDK validates the response against the Zod schema

4. **Typed object returned** - If valid, a fully typed object is returned; if invalid, retries occur

## Benefits

### 1. Type Safety

TypeScript knows the exact shape of LLM responses:

```typescript
const scoutResult = await generate({
  prompt,
  schema: ScoutOutputSchema,
  config,
});

// TypeScript knows these properties exist and their types
if (scoutResult.needs_change) {
  console.log(scoutResult.change_summary);
}
```

### 2. Validation Constraints

Schemas enforce business rules:

```typescript
// String length limits
change_summary: z.string().max(200)

// Array size limits
proposed_files: z.array(...).max(5)

// Enum constraints
verdict: z.enum(['PASS', 'FAIL'])
```

### 3. Automatic Retries

If the LLM returns malformed JSON, the SDK automatically retries:

```typescript
generateObject({
  // ...
  maxRetries: 2,  // Up to 2 retries on validation failure
});
```

### 4. Provider Agnostic

The same schema works across Google, Anthropic, and OpenAI models:

```typescript
// Works with any provider
const model = createGoogleGenerativeAI({ apiKey })('gemini-3-flash');
const model = createAnthropic({ apiKey })('claude-opus-4-5');
const model = createOpenAI({ apiKey })('gpt-4.1');

await generateObject({ model, schema, prompt });
```

## Schema Design Guidelines

### Keep Schemas Minimal

Only include fields that are strictly necessary:

```typescript
// Good: Minimal, focused
const ScoutOutputSchema = z.object({
  needs_change: z.boolean(),
  change_summary: z.string().max(200),
});

// Avoid: Over-specified
const ScoutOutputSchema = z.object({
  needs_change: z.boolean(),
  change_summary: z.string(),
  confidence: z.number(),
  affected_sections: z.array(z.string()),
  suggested_edits: z.array(z.object({...})),
});
```

### Use Constraints Liberally

Constraints prevent runaway outputs:

```typescript
z.string().max(200)      // Prevent essay-length responses
z.array(...).max(5)      // Prevent unbounded lists
z.enum(['A', 'B'])       // Restrict to valid options
```

### Prefer Enums Over Strings

Enums are more robust than freeform strings:

```typescript
// Good: Constrained values
type: z.enum(['modify_existing', 'create_new'])

// Avoid: Freeform string
type: z.string()  // LLM might return "update", "change", "edit", etc.
```

## Error Handling

When schema validation fails after retries:

```typescript
try {
  return await generate({ prompt, schema, config });
} catch (error) {
  // Log error for debugging
  debugLogger.error(role, error as Error);

  // Return conservative default
  return {
    needs_change: false,
    change_summary: '',
  };
}
```

The pattern is to:
1. Catch validation errors
2. Log for debugging
3. Return a safe default that doesn't block the commit

## Type Inference

Zod enables deriving TypeScript types from schemas:

```typescript
// Define schema
export const ScoutOutputSchema = z.object({
  needs_change: z.boolean(),
  change_summary: z.string().max(200),
});

// Derive type (no duplication!)
export type ScoutOutput = z.infer<typeof ScoutOutputSchema>;

// Type is automatically:
// {
//   needs_change: boolean;
//   change_summary: string;
// }
```

This single-source-of-truth approach prevents schema/type drift.
