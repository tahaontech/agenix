# Agentic Development Platform (Milestone 7)

Supports **external autonomous coding agents**. **No built-in LLM.** No reimplemented MCP. **Official `@modelcontextprotocol/sdk`.** **Agent Skills open standard.** Zod. Reuses `@agenix/agent-context` + `@agenix/graph` + `@agenix/compiler` + `@agenix/metadata`.

## Packages

- `@agenix/agent-core`: agent development API + `ProjectRoot` + `AgentPermission` (read-only default) + `filterSecrets` + `OperationLogger` + `CodeGenerator` + `TestRunner` + `FrameworkDocs`. **No built-in LLM.**
- `@agenix/agent-context` (M6 + M7): `buildAgentContext` + `persistAgentContext` + **`assembleTaskContext`** + `relevantSource` + `FRAMEWORK_CONVENTIONS`. **No secrets/unrelated source.**
- `@agenix/agent-mcp`: **MCP server** `createMcpServer`, `connectStdio`, **official `@modelcontextprotocol/sdk`**. `MCP_TOOLS`, `MCP_RESOURCES`.
- `@agenix/agent-skills`: **Agent Skills** `SkillRegistry`, `SKILL.md`, `SkillFrontmatterSchema`, discover/install/versioning/validation/deps/references/scripts, `renderSkillMd`/`writeSkill`, **17 built-ins**.
- `@agenix/agent-validation`: `validateGraph`, `diagnosticsList`, `validateToolInput`, `CodeValidator`.

## Agent development API

Project inspection · application architecture inspection · **module listing + inspection** · **service + route discovery** · **contract discovery** · **graph dependency queries** · **change impact analysis** · **relevant source context retrieval** · **framework documentation retrieval** · **validation + diagnostics** · **code generation interface** · **affected test execution interface**.

## MCP tools (11; explicit Zod schema)

`project_inspect` · `project_context` · `module_list` · `module_inspect` · `graph_query` · `change_impact` · `code_generate` · `code_validate` · `test_affected` · `diagnostics_list` · `framework_docs`.

## MCP resources (6)

`project://overview` · `project://architecture` · `project://modules` · `project://conventions` · `project://contracts` · `project://diagnostics`.

## Task-aware context

Prioritize **relevant modules · related services · contracts · dependencies · tests · applicable conventions**. **Token budgets** (`tokenBudget`). **Deterministic retrieval** (`deterministic`, sorted). **No secrets/credentials/private env/unrelated source.** **Large apps don't require sending entire source tree.**

## Agent Skills (open standard)

`SKILL.md` (YAML frontmatter `name`,`description`,`version`,`dependencies`,`references`,`scripts`,`metadata` + body). **Discovery · installation · versioning · validation · dependency declarations · references · bundled scripts.** Portable. **17 built-ins**: `frontend-design`, `frontend-architecture`, `backend-architecture`, `database-design`, `security-audit`, `vulnerability-remediation`, `api-security`, `test-engineering`, `debugging`, `code-review`, `performance-audit`, `documentation`. Agent-specific config generated where necessary. `packages/agent-skills/builtin`.

## Security

**MCP read-only by default**; explicit permissions (`write`/`apply-changes`/`execute-tests`...); **project-root path restriction**; **no unrestricted shell execution**; **no secret exposure** (`filterSecrets`; no creds/env/source); **operation logging**; **dry-run**; **conflict detection**. Protect boundaries.

## Verification

MCP client + simulated external agent (`InMemoryTransport`). Every tool explicit schema; read-only can't modify source; context relevant; **Agent Skills open format**; discovered + installed; **secret filtering**; **Node + Bun**; **large apps not entire source**; `pnpm check` + `pnpm boundaries`. `docs/agent-integration.md`. No `any`.
