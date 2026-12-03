# @agenix/generators

## 1.0.0

### Major Changes

- Release 1.0.0.

### Minor Changes

- 4c9677e: Milestone 9: Unified CLI + DevEx + Build + Deployment. Integrates all subsystems; **no duplicated functionality.** No `any`.

  @agenix/cli: **citty**; `createFrameworkCli`. **13 commands**: `init dev build start generate inspect graph check test db agent security doctor`. **Interactive + non-interactive init; dev server; Node/Bun; hot reload; backend+frontend coordinated; code generation; inspection; graph; affected testing; unified validation; security scanning; MCP startup; skills; DB migrations; production builds; production startup; Docker templates; health.** **`--json`.** **Consistent diagnostic codes + process exit codes** (`EXIT_OK/ERROR/USAGE/SECURITY/SCANNER`, `DiagnosticCode`). `emit`. `@agenix/database`,`@agenix/agent-mcp`,`@agenix/agent-skills`,`@agenix/security-scanners`,`@agenix/security`,`@agenix/compiler`,`@agenix/graph`,`@agenix/build`,`@agenix/generators`,`@agenix/devtools`,`@agenix/testing`,`@agenix/deployment`. M1 `createCli` retained.
  @agenix/devtools: inspection + graph + doctor; `DoctorReport`; reuses `@agenix/agent-mcp`.
  @agenix/build: **reproducible production artifacts; Vite + tsdown; server-only excluded from browser; env secrets NOT bundled (`publicEnv` `VITE_*`/`PUBLIC_*`); sourcemaps; proper ESM; production dependency resolution; Node+Bun; actionable diagnostics.** `@agenix/build`. `@agenix/frontend-vite`.
  @agenix/generators: `FrameworkCodeGenerator`, `CodeGenerator`, `GENERATOR_TEMPLATES`, dry-run/conflict.
  @agenix/testing: **Vitest + Playwright**; affected testing.
  @agenix/deployment: **Docker templates** `single-process-monolith`,`api-plus-worker`,`sqlite-local`,`postgresql-production`,`redis-jobs`; production startup; health `/health`; OpenTelemetry.

  External: **citty, Vite, tsdown, Vitest, Playwright, Docker, OpenTelemetry.**

  Verification: project creation from clean dir; per-template install/dev/sample module/migration/tests/security/build/start/HTTP+browser smoke; **pnpm + Bun package managers**; **stable parseable JSON**. `docs/getting-started.md`,`docs/cli-reference.md`,`docs/deployment-templates.md`. No `any`.

### Patch Changes

- Updated dependencies [4c9677e]
- Updated dependencies
  - @agenix/agent-core@1.0.0
