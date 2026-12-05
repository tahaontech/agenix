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

## Use case: Claude + OpenCode (MCP)

Expose any Agenix app to AI agents over **Model Context Protocol** with
[`@agenix/agent-mcp`](./packages/agent-mcp). It ships an official
`@modelcontextprotocol/sdk` server, **read-only by default** (explicit `allowWrite`
to opt in), project-rooted, no unrestricted shell, no secrets. **11 tools**
(`project_inspect`, `project_context`, `module_list`, `module_inspect`,
`graph_query`, `change_impact`, `code_generate`, `code_validate`,
`test_affected`, `diagnostics_list`, `framework_docs`) and **6 resources**
(`project://overview`, `project://architecture`, `project://modules`,
`project://conventions`, `project://contracts`, `project://diagnostics`).

Install and add a tiny stdio server entrypoint:

```sh
npm install @agenix/agent-mcp
```

```js
// agenix-mcp.mjs
import { createMcpServer, connectStdio } from "@agenix/agent-mcp";

const server = createMcpServer({
  rootDir: process.cwd(), // read-only; set allowWrite: true to opt in
});
await connectStdio(server); // stdio transport
```

### Claude use case

Give **Claude** live, read-only understanding of your Agenix project — inspect
modules, run change-impact analysis, validate generated code, surface
diagnostics, and pull framework docs — without granting write access.

Claude Code:

```sh
claude mcp add agenix node /absolute/path/to/agenix-mcp.mjs
```

Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "agenix": {
      "command": "node",
      "args": ["/absolute/path/to/agenix-mcp.mjs"]
    }
  }
}
```

Then ask Claude, e.g.: _"Use the agenix tools to inspect my project and show
the change impact of renaming the `User` module."_

### OpenCode example

Same server, registered in `opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "agenix": {
      "type": "local",
      "command": ["node", "/absolute/path/to/agenix-mcp.mjs"],
      "enabled": true
    }
  }
}
```

Restart OpenCode; the `agenix` tools are then available to the agent.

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
