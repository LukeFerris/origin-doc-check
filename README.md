# Agentic Base Template

A monorepo template designed to maximise LLM coding agent output quality through pre-wired tooling that integrates with standard developer workflows.

## Design Philosophy

**Goal:** Maximise LLM coding agent output quality without coupling to any specific agent or framework.

This template deliberately avoids agent-specific integrations (e.g., Claude Code hooks, Cursor rules) in favour of emerging global standards that work across all coding agents:

- **agents.md** - Agent-readable project context files
- **MCP (Model Context Protocol)** - Standardised tool integration
- **Standard Git Pre-commit hooks** - Immediate feedback loops that catch errors before they compound

Teams can layer agent-specific optimisations on top as needed, but the base remains portable.

## Why Pre-Commit Hooks Matter for Agents

LLM coding agents produce higher quality output when they receive fast, specific feedback. Pre-commit hooks create a tight feedback loop:

1. Agent writes code
2. Commit attempt triggers validation
3. Failures provide specific, actionable error messages
4. Agent iterates with clear context

This prevents error accumulation and gives agents the same guardrails human developers rely on.

## Pre-Commit Flow

Each category addresses a specific class of error.

The current setup is for React Typescript/Node.js. The tools used depend on your tech stack (see below notes for how to update to your stack):

| Category             | Purpose                                       | Current Tool (TypeScript/Node.js) |
| -------------------- | --------------------------------------------- | --------------------------------- |
| **Secret Detection** | Block credentials before anything else        | Secretlint                        |
| **Security (SAST)**  | Catch vulnerabilities and anti-patterns early | Semgrep                           |
| **Linting**          | Code quality, style and structure             | ESLint                            |
| **Type Safety**      | Static type verification                      | TypeScript (`tsc --noEmit`)       |
| **Unit Tests**       | Verify behaviour with coverage                | Vitest                            |
| **Build**            | Confirm project compiles                      | Vite / tsc                        |
| **Dependency Scan**  | Block vulnerable packages                     | OSV-Scanner                       |

If any step fails, the commit is blocked with specific error output which the agent can immediately use.

## Current Tech Stack

This template is currently configured for a **TypeScript React + Node.js/Express** stack. The pre-commit tooling uses JavaScript/TypeScript-specific tools.

The categories above are universal, but the tools will differ by language. For example:

| Category    | TypeScript/Node.js | Python             |
| ----------- | ------------------ | ------------------ |
| Linting     | ESLint             | Ruff / Flake8      |
| Type Safety | TypeScript         | mypy / Pyright     |
| Unit Tests  | Vitest             | pytest             |
| Build       | Vite / tsc         | N/A or PyInstaller |

### Changing the Tech Stack

To adapt this template to a different stack, use your coding agent with a prompt like:

```
Update this repository to use Python/FastAPI instead of TypeScript/Express
for the backend. Replace the pre-commit tooling as follows:
- ESLint → Ruff
- TypeScript → mypy
- Vitest → pytest
- Update lint-staged configuration in package.json (or migrate to pre-commit framework)
- Update the agent.md files to reflect the new stack
- Keep Secretlint, Semgrep, and OSV-Scanner as they are language-agnostic
```

The agent will update the tooling while preserving the feedback loop structure.

## Integrated Tools

Each tool is wired into the pre-commit flow via [lint-staged](https://github.com/lint-staged/lint-staged) and [Husky](https://typicode.github.io/husky/).

### TypeScript Compiler (`tsc --noEmit`)

**What it does:** Static type checking without emitting files.

**Pre-commit integration:** Runs on all staged `.ts` and `.tsx` files.

**Why it helps agents:** Type errors are caught immediately with precise file/line locations. Agents receive structured feedback about type mismatches, missing properties, and incorrect function signatures rather than runtime failures.

### ESLint

**What it does:** Code quality and style enforcement with security-focused plugins.

**Pre-commit integration:** Runs with `--max-warnings 0` on staged TypeScript files.

**Why it helps agents:** Enforces consistent patterns the agent can learn from. Security plugins (`eslint-plugin-security`, `eslint-plugin-sonarjs`) catch common vulnerabilities before they're committed.

### Vitest (Unit Tests + Coverage)

**What it does:** Fast test runner with coverage reporting.

**Pre-commit integration:** Runs tests with coverage thresholds (80% default).

**Why it helps agents:** Failed tests provide concrete examples of expected vs actual behaviour. Coverage requirements ensure agents write tests alongside implementation, improving code correctness.

### Secretlint

**What it does:** Scans for hardcoded credentials, API keys, and secrets.

**Pre-commit integration:** Runs on all staged files before any other checks.

**Why it helps agents:** Prevents agents from accidentally committing placeholder credentials or example API keys. Catches AWS keys, GitHub tokens, private keys, and high-entropy strings.

**Configuration:** [.secretlintrc.json](.secretlintrc.json)

### Semgrep (SAST)

**What it does:** Static Application Security Testing using pattern matching.

**Pre-commit integration:** Runs OWASP Top 10 and TypeScript-specific security rules.

**Why it helps agents:** Catches security anti-patterns (XSS, injection, path traversal) with explanations. Agents learn to avoid these patterns in future generations.

**Script:** [scripts/security/check-sast.sh](scripts/security/check-sast.sh)

### OSV-Scanner (Dependency Scanning)

**What it does:** Checks dependencies against the Open Source Vulnerabilities database.

**Pre-commit integration:** Runs when `yarn.lock` or `package-lock.json` is modified.

**Why it helps agents:** Prevents introduction of known-vulnerable dependencies. Forces agents to find patched versions or alternatives.

**Script:** [scripts/security/check-dependencies.sh](scripts/security/check-dependencies.sh)

## Agent Context Files

### CLAUDE.md / agents.md

Located at root and in each workspace (`api/`, `web/`).

Deliberately short and simple - only directs the agent to the documentation folder.
