# @agenix/compiler

## 1.0.0

### Major Changes

- Release 1.0.0.

### Minor Changes

- 4c9677e: Milestone 6: Application Intelligence Core. Machine-readable application architecture from source. **TypeScript Compiler API; ts-morph; fast-glob; native TS symbol resolution.** No custom TypeScript compiler; no regex parsing; **no executing app source**; no graph database; source authoritative; not a manually maintained duplicate.

  @agenix/metadata: `GraphNode` (stable id, type, name, sourceFile, sourceRange, metadata, contentHash), `GraphEdge` (explicit `EdgeType`), `ApplicationGraph`, `ArchitectureDiagnostic`, `stableId`, `NodeType`, `METADATA_DIR=.agenix`, `GRAPH_FILE`, `metadataDir`, `graphFile`.
  @agenix/compiler: `discoverSourceFiles`, `hashContent`/`hashFile`, `createProgram`, `analyzeSourceFile`, `compileApplication`, **module/controller/route/provider/service/contract/schema/database-model/frontend-route/component discovery**, **import + symbol resolution**, ORM model (`pgTable/mysqlTable/sqliteTable`, Mongoose `model`, `@Entity`, **registered ORM adapters `@agenix/database` `inspectSchema`** via `discoverDatabaseModels`), TS diagnostics, `@typescript/typescript6`, `ts-morph`, `fast-glob`.
  @agenix/graph: `ApplicationGraphIndex` `getNode/getNodes/dependencies/dependents/findRoutes/findServices/findContracts/analyzeChanges/detectCycles/validateBoundaries`, `transitiveDependents`, `findOrphans`, **reverse dependency index**, **`incrementalUpdate`**, `persist`/`load` `.agenix`, `DEFAULT_BOUNDARY_RULES`, **cycle + orphan + change impact + boundary**. No graph DB.
  @agenix/diagnostics: + `ArchitectureDiagnostic`, `DiagnosticCode`, `ARCHITECTURE_DIAGNOSTIC_CODES`. (M1 Pino retained.)
  @agenix/agent-context: `buildAgentContext`, `persistAgentContext`, agent-safe **no secrets** `.agenix/agent-context.json`.

  Fixtures + verification: simple · nested · cross-module · circular · missing providers · frontend/backend contract · ORM model · renamed · deleted · incremental; **full==equivalent**, **incremental==full**, **source locations**, **accurate edges**, **no app execution**, **scalable (no whole-project memory)**, **benchmark full+incremental**. `docs/application-intelligence.md` supported patterns + limitations. No `any`.

### Patch Changes

- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies
  - @agenix/diagnostics@1.0.0
  - @agenix/database@1.0.0
  - @agenix/metadata@1.0.0
