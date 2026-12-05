# Agenix — The Agent-First Application Framework — Milestone 1

Open-source, **agent-first TypeScript full-stack framework**. Milestone 1
establishes the complete repository foundation; **no application features are
implemented yet**.

- **pnpm** monorepo with **Turborepo** (dependency-aware, cached builds).
- **TypeScript 7 stable**, `strict`, `exactOptionalPropertyTypes`,
  `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`.
- **ESM-first** packages with **explicit package exports**; no internal
  cross-package imports; **no circular dependencies**.
- **Node.js 26 LTS** and **Bun 1.4** support through **separate, identical
  runtime adapters**.
- Shared **TypeScript / ESLint / Prettier / Vitest** configs.
- **Changesets** for independent package versioning.
- **Apache-2.0** licensing.

## Packages

| Package                | Scope                   | Purpose                                                                                   | Runtime              |
| ---------------------- | ----------------------- | ----------------------------------------------------------------------------------------- | -------------------- |
| `@agenix/core`         | `packages/core`         | Runtime-neutral core primitives (`RuntimeAdapter`, `FrameworkError`, `RuntimeName`)       | neutral              |
| `@agenix/application`  | `packages/application`  | Application composition + lifecycle shell                                                 | neutral              |
| `@agenix/config`       | `packages/config`       | Configuration model + merge (`ConfigMap`, `ConfigSource`, `mergeConfig`, `resolveConfig`) | neutral              |
| `@agenix/diagnostics`  | `packages/diagnostics`  | Diagnostics model (`Diagnostic`, `DiagnosticSink`, `DiagnosticCollector`)                 | neutral              |
| `@agenix/di`           | `packages/di`           | Dependency injection (`Container`, `Token`, `token`, `Lifetime`)                          | neutral              |
| `@agenix/runtime-node` | `packages/runtime-node` | Node.js 26 adapter (`createRuntime`, `runtime`, `RUNTIME_NAME`)                           | Node.js 26           |
| `@agenix/runtime-bun`  | `packages/runtime-bun`  | Bun 1.4 adapter (identical interface)                                                     | Bun 1.4              |
| `@agenix/cli`          | `packages/cli`          | CLI shell + `agenix` bin                                                                  | Node.js 26 + Bun 1.4 |

See [docs/architecture.md](./docs/architecture.md),
[docs/package-boundaries.md](./docs/package-boundaries.md), and
[CONTRIBUTING.md](./CONTRIBUTING.md).

## Install

The CLI is published to the public **npmjs** registry as
**`@agenix/cli`** (binary `agenix`).

Install it with **npm** (no pnpm needed):

```sh
npm install -g @agenix/cli   # global install
agenix --help
```

Or run it once without installing:

```sh
npx @agenix/cli --help
```

Or add it as a project dependency:

```sh
npm install @agenix/cli
npx agenix --help
```

Requires **Node.js 26 LTS** (Bun 1.4 also supported).

## Usage: generate a project + open in Claude or OpenCode

Scaffold a new agent-first project with `agenix new`, then open it in your
coding agent. Core project is identical; only agent integration differs.

```sh
# OpenCode (writes AGENTS.md + opencode.json)
npx @agenix/cli new my-app --opencode

# Claude Code (writes CLAUDE.md + .claude/)
npx @agenix/cli new my-app --claude

# or --codex | --agent <id> | --agent none | --no-interactive
```

```sh
cd my-app
npm install
```

Generated project: `package.json` (`@agenix/core`, `@agenix/application`,
`@agenix/cli` + `agenix dev/build/start/test` scripts), `src/index.ts`
(`defineApp`/`defineModule`), `agenix.config.ts`, `tsconfig.json`, `.gitignore`,
agent instructions, `.agenix/project.json` metadata. It refuses to overwrite an
existing directory.

**OpenCode:** `opencode my-app` — `opencode.json` already registers read-only
MCP server `agenix` (`agenix agent --mcp`, `@agenix/agent-mcp`).
**Claude:** `cd my-app && claude` — `CLAUDE.md` + `.claude/settings.json` wire
the same `agenix agent --mcp` MCP server.

## Build & test

```sh
corepack enable
pnpm install
pnpm check            # build + typecheck + lint + test
pnpm boundaries       # dependency boundary validation
pnpm package:validate # publint + arethetypeswrong
pnpm smoke            # identical smoke test on Node.js and Bun
```

## Layout

```
.
├── packages/                 # published @agenix/* packages
│   ├── core/
│   ├── application/
│   ├── config/
│   ├── diagnostics/
│   ├── di/
│   ├── runtime-node/
│   ├── runtime-bun/
│   └── cli/
├── tools/                    # shared private config packages
│   ├── tsconfig/
│   ├── eslint-config/
│   ├── prettier-config/
│   └── vitest-config/
├── tests/smoke/              # shared Node + Bun runtime smoke test
├── docs/                     # architecture documentation
├── .changeset/               # Changesets
└── .github/workflows/        # CI
```

## License

Apache-2.0. See [LICENSE](./LICENSE).
