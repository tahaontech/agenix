# @agenix/agent-mcp

## 1.0.0

### Major Changes

- Release 1.0.0.

### Minor Changes

- 4c9677e: Milestone 7: Agentic Development Platform. External autonomous coding agents; **no built-in LLM.** Official `@modelcontextprotocol/sdk`, Agent Skills open standard, Zod, `@agenix/agent-context`/`@agenix/graph`. No `any`. No secret exposure. Read-only default. M1–M6 preserved.

  @agenix/agent-core: agent development API; `ProjectRoot` (project-root restriction, escape blocked); `AgentPermission` read-only default + explicit write; `filterSecrets`,`isSecretKey`; `OperationLogger`; `CodeGenerator`,`CodeGenerationRequest/Result`,`TestRunner`,`AffectedTests`,`FrameworkDocs`,`ToolDefinition`/`ToolSchema`; Zod.
  @agenix/agent-context: + `assembleTaskContext` task-aware (relevant modules/services/contracts/dependencies/tests/conventions; token budget; deterministic; redacted; no unrelated source); `relevantSource`; `FRAMEWORK_CONVENTIONS`. (M6 `buildAgentContext` retained.)
  @agenix/agent-mcp: **MCP server** `createMcpServer`,`connectStdio`,`McpServer`, `MCP_TOOLS`, `MCP_RESOURCES`. **Tools (11)**: project_inspect, project_context, module_list, module_inspect, graph_query, change_impact, code_generate (dry-run + conflict + write-perm), code_validate, test_affected, diagnostics_list, framework_docs. **Resources (6)**: project://overview/architecture/modules/conventions/contracts/diagnostics. **Read-only default; explicit write; project-root; no unrestricted shell; no secrets; operation logging; dry-run; conflict detection.** Official MCP SDK; Node + Bun.
  @agenix/agent-skills: **Agent Skills open standard** `SkillRegistry`, `SKILL.md`, `SkillFrontmatterSchema`, discover/install/versioning/validation/dependencies/references/scripts, `renderSkillMd`/`writeSkill`, portable, **12 built-ins** (frontend-design, frontend-architecture, backend-architecture, database-design, security-audit, vulnerability-remediation, api-security, test-engineering, debugging, code-review, performance-audit, documentation).
  @agenix/agent-validation: `validateGraph` (cycles/orphans/boundaries/missing providers), `diagnosticsList`, `validateToolInput`, `CodeValidator`. No app execution.

  Verification: MCP client + simulated external agent (`InMemoryTransport`); every tool explicit schema; read-only can't modify source; context relevant; open-format skills; discover+install; secret filtering; Node+Bun; large apps not entire tree. `docs/agentic-development.md`, `docs/agent-integration.md` (real Codex/Claude Code/OpenCode). No `any`.

### Patch Changes

- Updated dependencies [4c9677e]
- Updated dependencies [4c9677e]
- Updated dependencies
  - @agenix/metadata@1.0.0
  - @agenix/compiler@1.0.0
  - @agenix/graph@1.0.0
  - @agenix/agent-context@1.0.0
  - @agenix/agent-core@1.0.0
  - @agenix/agent-skills@1.0.0
  - @agenix/agent-validation@1.0.0
