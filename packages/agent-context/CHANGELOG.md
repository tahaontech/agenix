# @agenix/agent-context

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

- 4c9677e: Milestone 7: Agentic Development Platform. External autonomous coding agents; **no built-in LLM.** Official `@modelcontextprotocol/sdk`, Agent Skills open standard, Zod, `@agenix/agent-context`/`@agenix/graph`. No `any`. No secret exposure. Read-only default. M1–M6 preserved.

  @agenix/agent-core: agent development API; `ProjectRoot` (project-root restriction, escape blocked); `AgentPermission` read-only default + explicit write; `filterSecrets`,`isSecretKey`; `OperationLogger`; `CodeGenerator`,`CodeGenerationRequest/Result`,`TestRunner`,`AffectedTests`,`FrameworkDocs`,`ToolDefinition`/`ToolSchema`; Zod.
  @agenix/agent-context: + `assembleTaskContext` task-aware (relevant modules/services/contracts/dependencies/tests/conventions; token budget; deterministic; redacted; no unrelated source); `relevantSource`; `FRAMEWORK_CONVENTIONS`. (M6 `buildAgentContext` retained.)
  @agenix/agent-mcp: **MCP server** `createMcpServer`,`connectStdio`,`McpServer`, `MCP_TOOLS`, `MCP_RESOURCES`. **Tools (11)**: project_inspect, project_context, module_list, module_inspect, graph_query, change_impact, code_generate (dry-run + conflict + write-perm), code_validate, test_affected, diagnostics_list, framework_docs. **Resources (6)**: project://overview/architecture/modules/conventions/contracts/diagnostics. **Read-only default; explicit write; project-root; no unrestricted shell; no secrets; operation logging; dry-run; conflict detection.** Official MCP SDK; Node + Bun.
  @agenix/agent-skills: **Agent Skills open standard** `SkillRegistry`, `SKILL.md`, `SkillFrontmatterSchema`, discover/install/versioning/validation/dependencies/references/scripts, `renderSkillMd`/`writeSkill`, portable, **12 built-ins** (frontend-design, frontend-architecture, backend-architecture, database-design, security-audit, vulnerability-remediation, api-security, test-engineering, debugging, code-review, performance-audit, documentation).
  @agenix/agent-validation: `validateGraph` (cycles/orphans/boundaries/missing providers), `diagnosticsList`, `validateToolInput`, `CodeValidator`. No app execution.

  Verification: MCP client + simulated external agent (`InMemoryTransport`); every tool explicit schema; read-only can't modify source; context relevant; open-format skills; discover+install; secret filtering; Node+Bun; large apps not entire tree. `docs/agentic-development.md`, `docs/agent-integration.md` (real Codex/Claude Code/OpenCode). No `any`.

### Patch Changes

- Updated dependencies [4c9677e]
- Updated dependencies
  - @agenix/metadata@1.0.0
  - @agenix/graph@1.0.0
