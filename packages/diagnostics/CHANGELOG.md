# @agenix/diagnostics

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

- 4c9677e: Milestone 6: Application Intelligence Core. Machine-readable application architecture from source. **TypeScript Compiler API; ts-morph; fast-glob; native TS symbol resolution.** No custom TypeScript compiler; no regex parsing; **no executing app source**; no graph database; source authoritative; not a manually maintained duplicate.

  @agenix/metadata: `GraphNode` (stable id, type, name, sourceFile, sourceRange, metadata, contentHash), `GraphEdge` (explicit `EdgeType`), `ApplicationGraph`, `ArchitectureDiagnostic`, `stableId`, `NodeType`, `METADATA_DIR=.agenix`, `GRAPH_FILE`, `metadataDir`, `graphFile`.
  @agenix/compiler: `discoverSourceFiles`, `hashContent`/`hashFile`, `createProgram`, `analyzeSourceFile`, `compileApplication`, **module/controller/route/provider/service/contract/schema/database-model/frontend-route/component discovery**, **import + symbol resolution**, ORM model (`pgTable/mysqlTable/sqliteTable`, Mongoose `model`, `@Entity`, **registered ORM adapters `@agenix/database` `inspectSchema`** via `discoverDatabaseModels`), TS diagnostics, `@typescript/typescript6`, `ts-morph`, `fast-glob`.
  @agenix/graph: `ApplicationGraphIndex` `getNode/getNodes/dependencies/dependents/findRoutes/findServices/findContracts/analyzeChanges/detectCycles/validateBoundaries`, `transitiveDependents`, `findOrphans`, **reverse dependency index**, **`incrementalUpdate`**, `persist`/`load` `.agenix`, `DEFAULT_BOUNDARY_RULES`, **cycle + orphan + change impact + boundary**. No graph DB.
  @agenix/diagnostics: + `ArchitectureDiagnostic`, `DiagnosticCode`, `ARCHITECTURE_DIAGNOSTIC_CODES`. (M1 Pino retained.)
  @agenix/agent-context: `buildAgentContext`, `persistAgentContext`, agent-safe **no secrets** `.agenix/agent-context.json`.

  Fixtures + verification: simple · nested · cross-module · circular · missing providers · frontend/backend contract · ORM model · renamed · deleted · incremental; **full==equivalent**, **incremental==full**, **source locations**, **accurate edges**, **no app execution**, **scalable (no whole-project memory)**, **benchmark full+incremental**. `docs/application-intelligence.md` supported patterns + limitations. No `any`.
