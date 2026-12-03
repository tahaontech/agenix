# Real Codex / Claude Code / OpenCode integration guide

The `@agenix/agent-mcp` server speaks **official Model Context Protocol** over stdio. **No built-in LLM**; your agent uses it. **Read-only default.**

## Run the MCP server

```sh
# Node 26
npx tsx node_modules/@agenix/agent-mcp/...   # or:
node --experimental-strip-types server.ts
# Bun 1.4
bun server.ts
```

`server.ts`:

```ts
import { createMcpServer, connectStdio } from "@agenix/agent-mcp";
const server = createMcpServer({
  rootDir: process.cwd(),
  permissions: ["read", "docs"],
  allowWrite: false,
});
await connectStdio(server); // stdio transport
```

## Claude Code (`.mcp.json` in project root)

```json
{
  "mcpServers": {
    "framework": {
      "command": "npx",
      "args": ["tsx", "server.ts"],
      "env": {}
    }
  }
}
```

(or `claude mcp add framework -- npx tsx server.ts`). Tools `project_inspect`, `project_context`, `module_list`, `module_inspect`, `graph_query`, `change_impact`, `code_generate`, `code_validate`, `test_affected`, `diagnostics_list`, `framework_docs`; resources `project://overview|architecture|modules|conventions|contracts|diagnostics`. Read-only default; no secrets; project-root restricted.

## OpenCode (`opencode.json`)

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "framework": { "type": "local", "command": ["npx", "tsx", "server.ts"], "enabled": true }
  }
}
```

## Codex (`~/.codex/config.toml` or `.codex/config.toml`)

```toml
[mcp_servers.agenix]
command = "npx"
args = ["tsx", "server.ts"]
```

## Agent Skills

Point your agent at `packages/agent-skills/builtin` (or `.agents/skills`); `SKILL.md` open standard. `SkillRegistry.discover(...).install(...)`. Built-in skills available.

## Security notes

Read-only by default; explicit `allowWrite` + `write` permission for any write; no unrestricted shell; no secret exposure; operation logging; dry-run; conflict detection; project-root restriction; **verify on Node 26 + Bun 1.4**.
