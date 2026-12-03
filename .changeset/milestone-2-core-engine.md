---
"@agenix/core": minor
"@agenix/application": minor
"@agenix/di": minor
"@agenix/config": minor
"@agenix/diagnostics": minor
---

Milestone 2: core application engine.

- `@agenix/di`: rebuilt on **Awilix** — stable framework-level API; provider
  tokens; class/value/factory providers; `singleton`/`scoped`/`transient`;
  explicit-token constructor injection + registration factories; app + request
  scopes; strict mode (scoped cannot leak into singletons); `dispose`;
  `MissingProviderError`/`AmbiguousProviderError`/`CircularDependencyError`.
  Milestone 1 `Container` API preserved. No custom DI container.
- `@agenix/application`: `defineApp`, `defineModule`; statically-inspectable
  module metadata (imports/providers/exports/controllers); module dependency
  validation; ambiguous/missing provider errors; circular dep + module-import
  cycle detection; lifecycle `onInit`/`onStart`/`onStop`/`onDestroy`;
  deterministic order; request scopes; graceful `stop`/`destroy`/`shutdown`.
- `@agenix/config`: **Zod** config schema validation (`defineConfigSchema`,
  `validateConfig`, `loadConfig`, `ConfigValidationError`); merge + sources;
  typed `app.config`.
- `@agenix/diagnostics`: **Pino** structured logging (`createLogger`,
  `Logger`, `PinoDiagnosticSink`); keep `Diagnostic`/`DiagnosticSink`.
