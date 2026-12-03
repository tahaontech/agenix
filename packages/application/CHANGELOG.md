# @agenix/application

## 1.0.0

### Major Changes

- Release 1.0.0.

### Minor Changes

- 4c9677e: Milestone 1: establish the repository foundation. Add the runtime-neutral core,
  application, config, diagnostics, and DI packages; identical Node.js and Bun
  runtime adapters; and a CLI shell. No application features yet.
- 4c9677e: Milestone 2: core application engine.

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

### Patch Changes

- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies
  - @agenix/core@1.0.0
  - @agenix/config@1.0.0
  - @agenix/diagnostics@1.0.0
  - @agenix/di@1.0.0
