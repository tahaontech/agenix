# Architecture

## Overview

This repository is an **agent-first TypeScript full-stack framework**. Milestone
1 builds only the repository foundation: workspace, tooling, shared configs,
package boundaries, runtime adapters, versioning, CI, and docs. **No application
features are implemented.**

The framework is a **pnpm monorepo** orchestrated by **Turborepo**.

```
apps → @agenix/application → @agenix/{core,di,diagnostics,config}
apps → @agenix/runtime-node | @agenix/runtime-bun → @agenix/core
apps → @agenix/cli → @agenix/application → ...
```

## Layers

1. **Runtime-neutral foundation** (no Node.js / Bun APIs):
   - `@agenix/core` — zero-dependency primitives; owns the `RuntimeAdapter`
     contract.
   - `@agenix/di` — dependency injection; independent of `core`.
   - `@agenix/diagnostics` — diagnostics model; independent.
   - `@agenix/config` — configuration model + merge; independent.
   - `@agenix/application` — application composition + lifecycle; depends on
     `core`, `di`, `diagnostics`, `config`.
2. **Runtime adapters** (the only packages allowed runtime-specific APIs):
   - `@agenix/runtime-node` — Node.js 26 LTS; uses `node:*`.
   - `@agenix/runtime-bun` — Bun 1.4; uses the `Bun` global / `bun:*`.
   - Both implement the **identical** `RuntimeAdapter` interface from
     `@agenix/core` and expose the **identical** public API
     (`createRuntime`, `runtime`, `RUNTIME_NAME`).
3. **Tooling**:
   - `@agenix/cli` — CLI shell; runs on Node.js 26 + Bun 1.4; `framework`
     bin; depends on `core`, `application`, `config`, `diagnostics`.

## Dependency graph

See [package-boundaries.md](./package-boundaries.md). Acyclic; `@agenix/core`
has no dependencies. See machine-readable rules in
[.dependency-cruiser.cjs](../.dependency-cruiser.cjs).

## Build orchestration

- Turborepo tasks: `build`, `typecheck`, `lint`, `test`, `package:*`.
- `dependsOn: ["^build", ...]` gives **dependency-aware** ordering; outputs
  (`dist/**`, `coverage/**`) are cached; `.turbo` cache.
- Packages emit **ESM** (`"type": "module"`, `format: ["esm"]`), **TypeScript
  declarations** (`.d.ts` + `.d.ts.map` + sourcemaps), explicit `exports`
  (no internal-path imports), via **tsdown**.
- `typecheck` runs strict `tsc --noEmit`; `lint` runs ESLint 10 +
  typescript-eslint type-aware; `test` runs Vitest.

## TypeScript 7 + typescript-eslint

TypeScript **7.0.2** is the compiler (`tsc`). TypeScript 7.0 does not ship a
programmatic compiler API; typescript-eslint is run against the official
`@typescript/typescript6` compatibility package (nested inside
`@agenix/eslint-config`), which re-exports the TypeScript 6 API. Building /
typechecking still uses TypeScript 7. See
https://github.com/typescript-eslint/typescript-eslint/issues/10940.

## Shared configuration

- `@agenix/tsconfig` — `base`, `library`, `node`, `bun`.
- `@agenix/eslint-config` — flat config (typescript-eslint
  recommended-type-checked + stylistic-type-checked + prettier; `no-any`;
  `no-non-null-assertion`; unused checks via tsc).
- `@agenix/prettier-config`.
- `@agenix/vitest-config` — shared Vitest base.

## Versioning

**Changesets**; independent per-package versions; `.changeset/`. See
[CONTRIBUTING.md](../CONTRIBUTING.md).

## CI

GitHub Actions: lint, typecheck, test, build, package validation
(`publint` + `arethetypeswrong`), dependency-boundary validation, formatting,
and a **Node.js + Bun shared smoke test**. See
[.github/workflows/ci.yml](../.github/workflows/ci.yml). CI runs from a clean
checkout with `pnpm install --frozen-lockfile`.

## Milestone 2 — core application engine

Built on the preserved M1 foundation + boundaries (**no custom DI**):

- **@agenix/di** = thin stable framework API over **Awilix 14**:
  Token, Constructor, oken, Lifetime = singleton|scoped|transient,
  ProviderDefinition (kind:'class'|'value'|'factory', classProvider,
  alueProvider, actoryProvider), explicit inject constructor tokens +
  registration factories, Container.register*,
  egisterProvider,
  createScope, dispose, Awilix strict (scoped cannot leak into
  singletons), MissingProviderError, AmbiguousProviderError,
  CircularDependencyError. M1 Container API preserved. Only @agenix/di
  depends on wilix.
- **@agenix/application**: defineApp, defineModule (frozen,
  statically-inspectable metadata; no app code executed on inspection),
  ModuleDefinition (imports/providers/exports/controllers),
  ApplicationDefinition<C>, Application<C>, pp.config: C,
  ModuleValidationError, AmbiguousProviderError, MissingProviderError,
  CircularDependencyError. Module-graph validation (unknown imports,
  duplicate names, duplicate provider tokens, exported-unknown tokens,
  explicit-inject missing, circular provider + module-import cycles).
  Lifecycle LifecycleHooks onInit/onStart/onStop/onDestroy,
  deterministic order, reverse on stop/destroy, createRequestScope,
  app + request scope, init/start/stop/destroy/shutdown
  (graceful, idempotent, container dispose). App providers + module providers.
- **@agenix/config**: **Zod 4** defineConfigSchema, alidateConfig,
  loadConfig, ConfigValidationError; mergeConfig,
  esolveConfig,
  ConfigSource; pp.configSchema. Only @agenix/config depends on zod.
- **@agenix/diagnostics**: **Pino 10** createLogger, Logger,
  PinoDiagnosticSink; Diagnostic/DiagnosticSink/DiagnosticCollector/

oopDiagnosticSink. Only @agenix/diagnostics depends on pino.

- Runnable two-module example: examples/two-modules (Node + Bun).
- Cross-runtime smoke test extended for M2; integration tests under
  @agenix/application/tests.
