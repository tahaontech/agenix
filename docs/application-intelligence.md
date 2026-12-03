# Application Intelligence Core (Milestone 6)

Machine-readable application architecture from **TypeScript Compiler API**. **Source code remains authoritative.** **No custom TypeScript compiler. No regex parsing of TypeScript. No executing application source. No graph database.** Metadata registry is **not** a manually maintained duplicate.

## Packages

- **`@agenix/metadata`**: `GraphNode`, `GraphEdge`, `ApplicationGraph`, `NodeType`, `EdgeType`, `SourceRange`, `ArchitectureDiagnostic`, stable `stableId`, `normalizePath`, `METADATA_DIR` (`.agenix/`), `GRAPH_FILE`, `metadataDir`, `graphFile`, `METADATA_VERSION`. `@agenix/diagnostics` adds `ArchitectureDiagnostic` + `DiagnosticCode`.
- **`@agenix/compiler`**: `discoverSourceFiles` (**fast-glob**), `hashContent`/`hashFile`, `createProgram`, `analyzeSourceFile`, `compileApplication`, `metadataDir`/`graphFile`, ORM model discovery, `discoverDatabaseModels` (**registered ORM adapters** via `@agenix/database` `DatabaseAdapter.inspectSchema`), TS diagnostics. **TypeScript `@typescript/typescript6` Compiler API; `ts-morph` where useful.** No app execution.
- **`@agenix/graph`**: `ApplicationGraphIndex`, **`getNode`, `getNodes`, `dependencies`, `dependents`, `findRoutes`, `findServices`, `findContracts`, `analyzeChanges`, `detectCycles`, `validateBoundaries`**, `transitiveDependents`/`transitiveDependencies`, `findOrphans`, `edgesOf`, `persist`, `load`, `persisted`, `incrementalUpdate`, `DEFAULT_BOUNDARY_RULES`, `BoundaryRule`. **Reverse dependency index.** No graph DB.
- **`@agenix/agent-context`**: agent-safe `AgentContext`, `buildAgentContext`, `persistAgentContext`. **No secrets/credentials.** `.agenix/agent-context.json`.
- **`@agenix/diagnostics`**: M1 Pino + **structured architecture diagnostics**.

## Discovered (static)

Source file discovery · TypeScript AST · framework declarations (`defineApp/defineModule/defineController/defineRoute/defineContract/defineFrontendApp/defineFrontendRoute/defineReactRoute/defineTanstackRoute/defineEvent/defineAbilitiesFor`) · **module metadata** · **controller + route** · **provider + service** · **contract + schema** · **database model** (Drizzle `pgTable/mysqlTable/sqliteTable`, Mongoose `model`, `@Entity`, **registered ORM adapters `inspectSchema`**) · **frontend route + component** · **import + native TS symbol resolution** · constructor injection · `extends`/`implements` · graph node/edge · **stable logical ids** · **content hash** · explicit **edge types**.

## Edge types

`contains, imports, exports, depends-on, provides, injects, uses, implements, extends, registered-in, route-handler, uses-contract, returns-contract, accepts-contract, model-relation, frontend-backend-contract, emits, subscribes, reads, writes, middleware, calls`. Every edge explicit.

## Analysis

**Cycle detection** (`detectCycles`) · **orphan detection** (`findOrphans`) · **change impact** (`analyzeChanges`, `transitiveDependents`) · **boundary validation** (`validateBoundaries`, no frontend→backend) · **structured architecture diagnostics** · **incremental file hashing** · **incremental graph updates** (`incrementalUpdate`, reuse unchanged) · **reverse dependency index**.

## `.agenix/`

`persist` writes reproducible `.agenix/graph.json`; `load`. `@agenix/agent-context`. Source authoritative; rebuild reproduces equivalent content. **Not manually maintained.** (`METADATA_DIR=".agenix"`.)

## Verification (M6)

Fixtures: **simple app · nested modules · cross-module deps · circular deps · missing providers · frontend/backend contract · ORM model · renamed files · deleted files · incremental source changes**. Verified:

1. **full rebuild == equivalent graph**;
2. **incremental updates == full rebuild**;
3. **source locations correct**;
4. **accurate dependency relationships**;
5. **no application code executed** (`evil.ts` `throw` never runs; no globals set);
6. **large projects analyzed without loading every file unnecessarily** (streaming per-file `analyzeSourceFile`; discovery lists paths; per-file cache; **not** reading whole project into one string);
7. **benchmark full + incremental construction** (`@agenix/compiler` test + `docs`).

## Supported static-analysis patterns + limitations

**Supported**: `defineX` calls; classes + heritage; constructor injection; imports incl. resolved module paths; ORM table/model creation + `@Entity`; frontend `defineFrontendRoute`/`defineReactRoute`; contracts; standard `tsconfig`. **Not**: arbitrary dynamic registration computed at runtime; `eval`; generated code not on disk; decorators' runtime effects; complex conditional provider factories (only injection edges where statically resolvable); `.d.ts`-only; framework code execution. Native TS symbol resolution used where available. **ts-morph** only for AST convenience. No regex TS parsing. No app execution. No graph DB.
