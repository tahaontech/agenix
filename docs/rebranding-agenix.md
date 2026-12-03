# Rebranding: Agenix

**Renamed entire framework to **Agenix — The Agent-First Application Framework**.** Open-source, agent-first, full-stack TypeScript. No architecture redesign; behavior preserved; no third-party renamed; no functionality removed.

## New naming

- **Name:** `Agenix` · **tagline:** `The Agent-First Application Framework`
- **npm scope:** `@agenix/*` (was `@framework/*`)
- **CLI:** `agenix` bin; `CLI_NAME="agenix"`; `@agenix/cli` (`agenix.config.ts`, `agenix ...`)
- **Framework id / MCP server name / repo:** `agenix`
- **Persisted metadata dir:** `.agenix/` (was `.framework/`; `METADATA_DIR=".agenix"`, `GRAPH_FILE`, `agent-context.json`, `@agenix/agent-context`/`@agenix/metadata`)
- **Root package:** `agenix`. **GitHub `agenix`.**

## Renamed packages (`@framework/X` → `@agenix/X`) + workspace refs + imports + tsconfig + CI/Docker + changesets

**Core:** `@agenix/core`,`@agenix/application`,`@agenix/config`,`@agenix/diagnostics`,`@agenix/di`,`@agenix/runtime-node`,`@agenix/runtime-bun`,`@agenix/cli`.
**Shared tooling** `@agenix/tsconfig`,`@agenix/eslint-config`,`@agenix/prettier-config`,`@agenix/vitest-config`.
**M3:** `@agenix/contracts`,`@agenix/backend`,`@agenix/backend-hono`,`@agenix/http-client`,`@agenix/frontend`,`@agenix/frontend-react`,`@agenix/frontend-vite`,`@agenix/frontend-tanstack`.
**M4:** `@agenix/database`,`@agenix/db-drizzle`,`@agenix/db-mongoose`,`@agenix/db-mikro-orm`,`@agenix/db-prisma`.
**M5:** `@agenix/auth`,`@agenix/authorization`,`@agenix/cache`,`@agenix/queue`,`@agenix/workers`,`@agenix/events`,`@agenix/scheduler`,`@agenix/realtime`,`@agenix/storage`,`@agenix/observability`.
**M6:** `@agenix/metadata`,`@agenix/compiler`,`@agenix/graph`,`@agenix/diagnostics`,`@agenix/agent-context`.
**M7:** `@agenix/agent-core`,`@agenix/agent-context`,`@agenix/agent-mcp`,`@agenix/agent-skills`,`@agenix/agent-validation`.
**M8:** `@agenix/security`,`@agenix/security-scanners`,`@agenix/security-remediation`,`@agenix/security-policy`.
**M9:** `@agenix/cli`,`@agenix/devtools`,`@agenix/build`,`@agenix/generators`,`@agenix/testing`,`@agenix/deployment`.
**Examples:** `@agenix/fullstack-example`,`@agenix/production-example`,`@agenix/two-modules-example`. `@agenix/smoke`.

**NOT renamed:** no major new packages (`@agenix/agents`/`@agenix/runtime`/`@agenix/skills` NOT introduced; actual packages `@agenix/agent-*`,`@agenix/runtime-*`,`@agenix/agent-skills` kept).

## Not renamed (third-party / unrelated; intentionally retained)

**Official deps unchanged:** `@modelcontextprotocol/sdk`, `@prisma/client`+`prisma`, `@mikro-orm/*`, `mongoose`, `drizzle-orm`,`drizzle-kit`, `@libsql/client`, `postgres`, `mysql2`, `better-auth`, `@casl/ability`, `bullmq`, `ioredis`, `ws`, `@aws-sdk/client-s3`, `nodemailer`, `pino`, `@opentelemetry/*`, `citty`, `hono`, `@hono/node-server`, `react`, `react-dom`, `@tanstack/*`, `@hookform/resolvers`, `react-hook-form`, `zod`, `@standard-schema/spec`, `vite`, `@vitejs/plugin-react`, `@tailwindcss/*`, `@radix-ui/*`, `@playwright/test`, `vitest`, `typescript`, `@typescript/typescript6`, `@typescript-eslint/*`, `eslint`, `tsdown`, `fast-glob`, `ts-morph`, `awilix`, `changesets`, `turbo`, `@changesets/*`, `@cyclonedx/*`, `license-checker`, `@types/node`, etc. **No third-party package renamed.**
**Kept `FrameworkError`,`FrameworkDocs`,`FrameworkCodeGenerator`,`NoReimplemented...`,`TypeScript`,`framework` generic word,`@typescript-eslint`,`@typescript/typescript6`,`Playwright`.** **`@agenix/core`.`FrameworkError`.** `@agenix/agent-mcp`.`framework_docs`.** `@agenix/agent-core`.`FrameworkDocs`.** `@agenix/generators`.`FrameworkCodeGenerator`.**

## Scanner-fixture intentional vulnerabilities retained

Intentionally vulnerable fixtures (`@agenix/security-scanners` `tests/fixtures/vuln-app`) keep `PASSWORD="hardcoded..."`/SQLi/XSS for security regression. Not secrets.

## Compatibility + migration

- **Behavior preserved; no breaking public API** beyond rename. Aliases not added for `@framework` (clean rename; update imports).
- **Migration steps**: replace `@framework/`→`@agenix/` in `package.json`+`tsconfig`+`workspace:`+source; CLI `framework`→`agenix`; `.framework/`→`.agenix/`; `@agenix/cli` `agenix`; regenerate `@agenix/db-prisma` `prisma generate`; **`pnpm install`** update lockfile; `pnpm check`. **See `docs/upgrade-guides`.**
- **`.agenix/`** persisted metadata regenerated from source (source authoritative).

## Validation (this run)

`pnpm install` (lockfile updated) · `pnpm check` **99/99** · `pnpm boundaries` no violations (58) · `pnpm package:validate` **98/98** · `pnpm smoke` Node+Bun `@agenix/runtime-*` · Prettier · `agenix doctor --json` · Playwright **4** · old-name scan **clean**.

## Remaining old-name references

**None.** `@framework` count 0. `@framework` `@agenix`. `.framework`→`.agenix`. `framework bin`→`agenix`. `CLI_NAME framework`→`agenix`. `.turbo` logs are generated (not source). `sbom.json` generated.

See `docs/rebranding-agenix.md`.
