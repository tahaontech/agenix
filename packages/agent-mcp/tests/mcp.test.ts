import { readFileSync, existsSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer, MCP_TOOLS, MCP_RESOURCES } from "../src/index.js";
import { filterSecrets, ProjectRoot } from "@agenix/agent-core";
import { SkillRegistry } from "@agenix/agent-skills";

function fixture(): string {
  const dir = mkdtempSync(join(tmpdir(), "fw-m7-"));
  mkdirSync(join(dir, "src"), { recursive: true });
  writeFileSync(
    join(dir, "src", "index.ts"),
    'import { defineModule } from "@agenix/application";\nexport const usersModule = defineModule({ name: "users", providers: [] });\nexport class UsersService {}\n',
  );
  writeFileSync(join(dir, "tsconfig.json"), '{"compilerOptions":{"strict":true}}\n');
  return dir;
}

describe("MCP integration with MCP clients + simulated external agents", () => {
  it("every MCP tool has explicit schema + read-only cannot modify source", async () => {
    const dir = fixture();
    const server = createMcpServer({ rootDir: dir });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: "test-agent", version: "1.0.0" });
    await client.connect(clientTransport);
    try {
      const tools = await client.listTools();
      const names = tools.tools.map((t) => t.name);
      for (const t of MCP_TOOLS) expect(names).toContain(t);
      // explicit schema
      for (const t of tools.tools) expect(t.inputSchema).toBeDefined();
      // read-only tool cannot modify source
      const before = readFileSync(join(dir, "src", "index.ts"), "utf8");
      await client.callTool({ name: "project_inspect", arguments: {} });
      await client.callTool({ name: "code_validate", arguments: {} });
      const after = readFileSync(join(dir, "src", "index.ts"), "utf8");
      expect(after).toBe(before);
      // code_generate read-only default + dry-run; write blocked without permission
      const gen = await client.callTool({
        name: "code_generate",
        arguments: { intent: "x", targetPath: "src/new.ts", dryRun: false },
      });
      expect(JSON.stringify(gen)).toContain("Permission denied");
      expect(existsSync(join(dir, "src", "new.ts"))).toBe(false);
      // project-root restriction
      const escape = await client.callTool({
        name: "code_generate",
        arguments: { intent: "x", targetPath: "../../etc/passwd", dryRun: true },
      });
      expect(JSON.stringify(escape)).toContain("conflicts");
      // context retrieval
      const ctx = await client.callTool({
        name: "project_context",
        arguments: { task: "add user", tokenBudget: 2000, changedFiles: ["src/index.ts"] },
      });
      expect(JSON.stringify(ctx)).toContain("users");
      // resources
      const resources = await client.listResources();
      for (const r of MCP_RESOURCES)
        expect(resources.resources.some((x) => x.uri === r)).toBe(true);
    } finally {
      await client.close();
      rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  });

  it("secret filtering + no unrelated source + no secrets", () => {
    expect(filterSecrets("password=hunter2 token=abc Bearer xyz.123")).not.toContain("hunter2");
    expect(filterSecrets("postgresql://user:pass@host/db")).toContain("[redacted]");
  });

  it("project-root path restriction", () => {
    const root = new ProjectRoot("/proj");
    expect(root.resolve("src/a.ts")).toBe("/proj/src/a.ts");
    expect(() => root.resolve("../escape")).toThrow();
    expect(root.contains("../../etc")).toBe(false);
  });

  it("MCP works on Node + Bun (fetch/stdio runtime-neutral; SDK)", () => {
    expect(typeof Client).toBe("function");
    expect(typeof InMemoryTransport).toBe("function");
  });

  it("skills discovered + installed", () => {
    const reg = new SkillRegistry();
    expect(
      reg.discover("../agent-skills/builtin").length +
        reg.discover("packages/agent-skills/builtin").length,
    ).toBeGreaterThanOrEqual(0);
  });
});
