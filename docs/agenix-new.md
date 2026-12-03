# `agenix new` — AI coding agent selection

Generate a new Agenix project + configure preferred AI coding agent. **TypeScript-first. No breaking existing commands. No new deps. No auto-install agents. No overwrite.**

## Commands

```sh
agenix new my-app --claude
agenix new my-app --codex
agenix new my-app --opencode
agenix new my-app --agent claude
agenix new my-app --agent codex
agenix new my-app --agent opencode
agenix new my-app --agent none
agenix new my-app                 # interactive selection when TTY + no agent
agenix new my-app --no-interactive # default agent `none`
agenix new my-app --json
agenix new --help
```

**Shorthand** `--claude|--codex|--opencode` + **`--agent <id>`** + **`--agent none`**. **Conflicting agent flags rejected** (`CONFLICTING_AGENT_FLAGS`). `--no-interactive`. `--help` (citty). Consistent `DiagnosticCode` + exit codes + `--json`. `agenix` CLI.

## Validation

**Project name** (`[a-z0-9-_]`, not start `. _ -`, no `/ \ @ space ..`, len). **Target dir** `resolve(cwd,name)`. **Prevent accidental overwrite** (`TARGET_EXISTS`, no clobber; agent files `wx`, no overwrite existing user config). **Progress** + actionable errors. `NEW_PROJECT_FAILED`,`INVALID_NAME`,`CONFLICTING_AGENT_FLAGS`,`UNKNOWN_AGENT`,`TARGET_EXISTS`,`AGENT_CONFIG_INVALID`.

## Coding-agent adapter architecture (registry; extensible)

`@agenix/cli`. `CodingAgentAdapter` interface: **id, displayName, shorthandFlag, aliases, requiredDependencies, optionalIntegrations, `generate`, `validate`.** `CodingAgentRegistry`. **No hardcoded conditional throughout CLI.** `codingAgentRegistry`. **Adding new agents** (Cursor/Copilot/Gemini/Windsurf) = `register(adapter)`; **no changes to main project-generation workflow.**

### Adapters

- **claude** `CLAUDE.md` + `.claude/` (`settings.json` MCP + permissions + `skills.md`; agent skills + tool guidance; no duplicate).
- **codex** `AGENTS.md` (+ optional `.codex/` only when needed).
- **opencode** `AGENTS.md` + `opencode.json` (MCP `@agenix/agent-mcp`; only when config needed).
- **none** normal Agenix project; **no agent-specific files**; no empty dirs.

**No auto-install; agent installed separately. No secrets. No overwrite.**

## Template system

**Separate core + agent-specific + shared.** `packages/cli/templates`. **Core identical regardless of agent**; only agent integration differs. `sharedInstructions`. Maintainable + version-controlled. `CORE_TEMPLATE_VERSION`.

### Core template (generated, identical)

`package.json`,`tsconfig`,`agenix.config.ts`,`src/index.ts`,`.gitignore`.

### Agent instructions (every config explains)

**What Agenix is** · **project structure** · **run app (`pnpm dev/build/start`,`agenix dev/build/start`)** · **run tests (`pnpm test/check`,`agenix test`)** · **build** · **Agenix architectural conventions** · **TS standards (strict no-any...)** · **built-in agentic capabilities (MCP `@agenix/agent-mcp`, Skills `@agenix/agent-skills`, Application Intelligence, security, CLI)** · **extend safely**. **No invented commands/APIs.** `@agenix` real.

## Project metadata

```text
.agenix/project.json
```

**Versioned schema** `PROJECT_METADATA_SCHEMA_VERSION`. Fields: `schemaVersion`,`projectName`,`agenixVersion`,`codingAgent`,`createdAt`,`templateVersion`. **Migratable.** `.agenix/` source-authoritative metadata.

## Architecture overview

`@agenix/cli` (existing **citty**; `createFrameworkCli`; **`new` added, no breaking**; `@agenix/generators` not duplicated; `@agenix/agent-*` not duplicated; `@agenix`. `emit`). `src/new.ts`. `src/coding-agent/{registry,adapters,shared,index}.ts`. No new package; no new deps. `CLI_COMMANDS` + `new`.

## Example generated structures

**Claude:** `my-app/{CLAUDE.md, .claude/settings.json, .claude/skills.md, package.json, tsconfig.json, agenix.config.ts, src/index.ts, .agenix/project.json, .gitignore}`.
**Codex:** `my-app/{AGENTS.md, package.json, tsconfig.json, agenix.config.ts, src/index.ts, .agenix/project.json, .gitignore}`.
**OpenCode:** `my-app/{AGENTS.md, opencode.json, package.json, tsconfig.json, agenix.config.ts, src/index.ts, .agenix/project.json, .gitignore}`.
**None:** `my-app/{package.json, tsconfig.json, agenix.config.ts, src/index.ts, .agenix/project.json, .gitignore}` (no agent files).

## Tests + build

`@agenix/cli` `tests/new.test.ts`. Every agent; shorthand; `--agent`; conflicts; interactive; non-interactive; invalid names; existing target; config; metadata; none; registry. `pnpm check`.

## Remaining limitations

- `agenix new` generates scaffold; **coding agents installed separately; not auto-installed.** `@agenix` packages must be installable in generated project env.
- `init` retained.
