# CLI command reference

Unified `@agenix/cli` (**citty**). **`--json` machine-readable. Consistent diagnostic codes + process exit codes.** No duplicated subsystems.

## Exit codes

`0 OK · 1 ERROR · 2 USAGE · 3 SECURITY_FINDINGS · 4 SCANNER_FAILURE`. `@agenix/security` scanner failure not silent success.

## Commands

| Command    | Purpose                                                                                                                                                                 |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `init`     | Project init; **interactive + non-interactive**; `--name --template --runtime --package-manager --json`. Clean directory.                                               |
| `dev`      | Dev server; **backend+frontend coordinated; hot reload; Node/Bun**; `--runtime`.                                                                                        |
| `build`    | **Reproducible production**; server-only excluded; **no secrets**; ESM; sourcemaps; prod deps; Node+Bun tested; actionable diagnostics. Vite + tsdown. `@agenix/build`. |
| `start`    | Production startup.                                                                                                                                                     |
| `generate` | Code generation; `@agenix/generators`; dry-run; conflict.                                                                                                               |
| `inspect`  | Project inspection.                                                                                                                                                     |
| `graph`    | Graph inspection; `@agenix/compiler`+`@agenix/graph`; persists `.agenix/`.                                                                                              |
| `check`    | **Unified validation**.                                                                                                                                                 |
| `test`     | **Vitest + Playwright**; **affected testing**.                                                                                                                          |
| `db`       | **`@agenix/database` migrations** `migrate/rollback/status/seed/health/inspect`; **no credentials output**. `@agenix/cli` `db`.                                         |
| `agent`    | **MCP startup** `@agenix/agent-mcp`; **skills management** `@agenix/agent-skills`; `--mcp`.                                                                             |
| `security` | **Security scanning + remediation** `@agenix/security-scanners`+`@agenix/security-remediation`; modes.                                                                  |
| `doctor`   | Environment diagnostics.                                                                                                                                                |

## Build (`@agenix/build`)

Reproducible artifacts; **server-only deps excluded from browser** (`isServerOnly`); **env secrets not bundled** (`publicEnv` `VITE_*`/`PUBLIC_*`, no secret-named); **source maps**; **proper ESM**; **production dependency resolution**; **Node + Bun tested**; actionable diagnostics.

## Deployment (`@agenix/deployment`)

Docker templates: **single-process monolith · API+separate worker · SQLite local · PostgreSQL production · Redis-backed jobs**. Production startup; health `/health`. **OpenTelemetry** `@agenix/observability`.

## Agent (`@agenix/agent-*`)

MCP read-only default; no secrets; `@agenix/agent-skills`. `docs/agent-integration.md`.
