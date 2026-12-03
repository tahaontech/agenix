import { readdirSync, readFileSync, existsSync } from "node:fs";
/**
 * @agenix/agent-mcp — Model Context Protocol server. **Official `@modelcontextprotocol/sdk`.** No built-in LLM.
 * MCP read-only default; explicit write perms; project-root; no unrestricted shell; no secrets; operation logging; dry-run; conflict detection.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  ProjectRoot,
  filterSecrets,
  OperationLogger,
  type AgentPermission,
} from "@agenix/agent-core";
import { ApplicationGraphIndex } from "@agenix/graph";
import { compileApplication } from "@agenix/compiler";
import { validateGraph } from "@agenix/agent-validation";
import { assembleTaskContext } from "@agenix/agent-context";
import { SkillRegistry } from "@agenix/agent-skills";

export interface McpServerOptions {
  readonly rootDir: string;
  readonly name?: string;
  readonly version?: string;
  /** Read-only default. */
  readonly permissions?: readonly AgentPermission[];
  /** Explicit write. */
  readonly allowWrite?: boolean;
  /** Framework docs directory. */
  readonly docsDir?: string;
  /** Skills directory. */
  readonly skillsDir?: string;
  readonly logger?: OperationLogger;
}

/** The 11 MCP tools. */
export const MCP_TOOLS = [
  "project_inspect",
  "project_context",
  "module_list",
  "module_inspect",
  "graph_query",
  "change_impact",
  "code_generate",
  "code_validate",
  "test_affected",
  "diagnostics_list",
  "framework_docs",
] as const;

/** The 6 MCP resources. */
export const MCP_RESOURCES = [
  "project://overview",
  "project://architecture",
  "project://modules",
  "project://conventions",
  "project://contracts",
  "project://diagnostics",
] as const;

async function buildIndex(rootDir: string): Promise<ApplicationGraphIndex> {
  const { graph } = await compileApplication({ rootDir });
  return new ApplicationGraphIndex(graph);
}

/** Create + configure MCP server with tools + resources. */
export function createMcpServer(options: McpServerOptions): McpServer {
  const root = new ProjectRoot(options.rootDir);
  const perms = new Set<AgentPermission>(options.permissions ?? ["read", "docs"]);
  const logger = options.logger ?? new OperationLogger();
  const server = new McpServer({
    name: options.name ?? "agenix",
    version: options.version ?? "1.0.0",
  });
  const docsDir = options.docsDir ?? `${root.root}/docs`;

  const can = (p: AgentPermission): boolean => perms.has(p);
  const writeGuard = (
    op: string,
  ): { content: { type: "text"; text: string }[]; isError?: boolean } | null =>
    can("write") && options.allowWrite
      ? null
      : {
          content: [
            {
              type: "text",
              text: `Permission denied: ${op} (read-only default; explicit write permission required)`,
            },
          ],
          isError: true,
        };

  // ---------------- TOOLS ----------------
  server.registerTool(
    "project_inspect",
    {
      description: "Project inspection (overview, counts).",
      inputSchema: { rootDir: z.string().optional() },
    },
    async () => {
      logger.log({ op: "project_inspect", permission: "read", dryRun: false, ok: true });
      const index = await buildIndex(root.root);
      const summary = {
        rootDir: root.root,
        modules: index.getNodes("module").length,
        routes: index.findRoutes().length,
        services: index.findServices().length,
        contracts: index.findContracts().length,
        models: index.getNodes("model").length,
        frontendRoutes: index.getNodes("frontend-route").length,
        nodes: index.getNodes().length,
        edges: index.edges().length,
      };
      return { content: [{ type: "text", text: filterSecrets(JSON.stringify(summary, null, 2)) }] };
    },
  );

  server.registerTool(
    "project_context",
    {
      description:
        "Task-aware context assembly (relevant modules/services/contracts/deps/tests/conventions; token budget; deterministic; no secrets/unrelated source).",
      inputSchema: {
        task: z.string().optional(),
        changedFiles: z.array(z.string()).optional(),
        modules: z.array(z.string()).optional(),
        tokenBudget: z.number().optional(),
        deterministic: z.boolean().optional(),
      },
    },
    async (input) => {
      logger.log({ op: "project_context", permission: "read", dryRun: false, ok: true });
      const index = await buildIndex(root.root);
      const ctx = assembleTaskContext(index, {
        ...(input.task ? { task: input.task } : {}),
        ...(input.changedFiles ? { changedFiles: input.changedFiles } : {}),
        ...(input.modules ? { modules: input.modules } : {}),
        ...(input.tokenBudget ? { tokenBudget: input.tokenBudget } : {}),
        ...(input.deterministic !== undefined ? { deterministic: input.deterministic } : {}),
      });
      return { content: [{ type: "text", text: filterSecrets(JSON.stringify(ctx, null, 2)) }] };
    },
  );

  server.registerTool(
    "module_list",
    { description: "List modules.", inputSchema: {} },
    async () => {
      const index = await buildIndex(root.root);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              index
                .getNodes("module")
                .map((n) => ({ id: n.id, name: n.name, sourceFile: n.sourceFile })),
            ),
          },
        ],
      };
    },
  );
  server.registerTool(
    "module_inspect",
    { description: "Inspect a module.", inputSchema: { name: z.string() } },
    async ({ name }) => {
      const index = await buildIndex(root.root);
      const mod = index.getNodes("module").find((n) => n.name === name);
      return { content: [{ type: "text", text: JSON.stringify(mod ?? null, null, 2) }] };
    },
  );

  server.registerTool(
    "graph_query",
    {
      description: "Graph dependency queries (getNode/getNodes/dependencies/dependents).",
      inputSchema: {
        id: z.string().optional(),
        type: z.string().optional(),
        query: z.enum([
          "getNode",
          "getNodes",
          "dependencies",
          "dependents",
          "findRoutes",
          "findServices",
          "findContracts",
          "detectCycles",
        ]),
      },
    },
    async (input) => {
      const index = await buildIndex(root.root);
      let result: unknown;
      switch (input.query) {
        case "getNode":
          result = input.id ? index.getNode(input.id) : null;
          break;
        case "getNodes":
          result = index.getNodes(input.type);
          break;
        case "dependencies":
          result = input.id ? index.dependencies(input.id) : [];
          break;
        case "dependents":
          result = input.id ? index.dependents(input.id) : [];
          break;
        case "findRoutes":
          result = index.findRoutes();
          break;
        case "findServices":
          result = index.findServices();
          break;
        case "findContracts":
          result = index.findContracts();
          break;
        case "detectCycles":
          result = index.detectCycles();
          break;
      }
      return { content: [{ type: "text", text: filterSecrets(JSON.stringify(result, null, 2)) }] };
    },
  );

  server.registerTool(
    "change_impact",
    {
      description: "Change impact analysis for changed files.",
      inputSchema: { changedFiles: z.array(z.string()) },
    },
    async ({ changedFiles }) => {
      const index = await buildIndex(root.root);
      return {
        content: [
          { type: "text", text: JSON.stringify(index.analyzeChanges(changedFiles), null, 2) },
        ],
      };
    },
  );

  server.registerTool(
    "code_generate",
    {
      description:
        "Code generation interface (no built-in LLM). Dry-run + conflict detection. **Write requires explicit permission.**",
      inputSchema: {
        intent: z.string(),
        targetPath: z.string().optional(),
        dryRun: z.boolean().default(true),
      },
    },
    (input) => {
      const dryRun = input.dryRun;
      if (!dryRun) {
        const blocked = writeGuard("code_generate");
        if (blocked) return blocked;
      }
      // conflict detection
      let conflicts: string[] = [];
      if (input.targetPath) {
        try {
          root.resolve(input.targetPath);
        } catch {
          conflicts = [`path outside project root: ${input.targetPath}`];
        }
      }
      logger.log({
        op: "code_generate",
        permission: dryRun ? "dry-run" : "write",
        dryRun,
        ok: true,
      });
      return Promise.resolve({
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                intent: input.intent,
                targetPath: input.targetPath,
                dryRun,
                applied: false,
                conflicts,
                note: "Interface only; no built-in LLM. Provide files externally; apply requires explicit write + no conflicts.",
              },
              null,
              2,
            ),
          },
        ],
      });
    },
  );

  server.registerTool(
    "code_validate",
    {
      description: "Validate + diagnostics (no app execution).",
      inputSchema: { rootDir: z.string().optional() },
    },
    async () => {
      const index = await buildIndex(root.root);
      const v = validateGraph(index);
      return { content: [{ type: "text", text: JSON.stringify(v, null, 2) }] };
    },
  );
  server.registerTool(
    "test_affected",
    {
      description: "Affected test execution interface.",
      inputSchema: { changedFiles: z.array(z.string()) },
    },
    async ({ changedFiles }) => {
      const index = await buildIndex(root.root);
      const impacted = index.analyzeChanges(changedFiles).impactedFiles;
      const tests = index
        .getNodes()
        .filter((n) => /\.(test|spec)\.tsx?$/.test(n.sourceFile))
        .map((n) => n.sourceFile);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              { changedFiles, impacted, affectedTests: tests, interface: "test_affected" },
              null,
              2,
            ),
          },
        ],
      };
    },
  );
  server.registerTool(
    "diagnostics_list",
    {
      description: "Validation + diagnostics retrieval.",
      inputSchema: { severity: z.enum(["error", "warning", "info", "hint"]).optional() },
    },
    async (input) => {
      const index = await buildIndex(root.root);
      const v = validateGraph(index);
      const diags = input.severity
        ? v.diagnostics.filter((d) => d.severity === input.severity)
        : v.diagnostics;
      return { content: [{ type: "text", text: JSON.stringify(diags, null, 2) }] };
    },
  );

  server.registerTool(
    "framework_docs",
    { description: "Framework documentation retrieval.", inputSchema: { query: z.string() } },
    ({ query }) => {
      const docs: { title: string; content: string; source: string }[] = [];
      try {
        if (existsSync(docsDir)) {
          for (const f of readdirSync(docsDir)) {
            if (f.endsWith(".md")) {
              const content = readFileSync(`${docsDir}/${f}`, "utf8");
              if (
                !query ||
                content.toLowerCase().includes(query.toLowerCase()) ||
                f.toLowerCase().includes(query.toLowerCase())
              )
                docs.push({
                  title: f,
                  content: filterSecrets(content.slice(0, 4000)),
                  source: `docs/${f}`,
                });
            }
          }
        }
      } catch {
        /* docs unavailable */
      }
      return Promise.resolve({
        content: [{ type: "text", text: JSON.stringify(docs.slice(0, 10), null, 2) }],
      });
    },
  );

  // ---------------- RESOURCES ----------------
  server.registerResource(
    "project-overview",
    "project://overview",
    { description: "Project overview.", mimeType: "application/json" },
    (uri) =>
      Promise.resolve({
        contents: [
          {
            uri: uri.href,
            text: JSON.stringify({ rootDir: root.root, name: options.name ?? "agenix" }),
          },
        ],
      }),
  );
  server.registerResource(
    "project-architecture",
    "project://architecture",
    { description: "Application architecture graph.", mimeType: "application/json" },
    async (uri) => {
      const index = await buildIndex(root.root);
      return { contents: [{ uri: uri.href, text: filterSecrets(JSON.stringify(index.toJSON())) }] };
    },
  );
  server.registerResource(
    "project-modules",
    "project://modules",
    { description: "Module definitions.", mimeType: "application/json" },
    async (uri) => {
      const index = await buildIndex(root.root);
      return { contents: [{ uri: uri.href, text: JSON.stringify(index.getNodes("module")) }] };
    },
  );
  server.registerResource(
    "project-conventions",
    "project://conventions",
    { description: "Framework conventions.", mimeType: "text/plain" },
    (uri) =>
      Promise.resolve({
        contents: [
          {
            uri: uri.href,
            text: "TypeScript strict no-any; ESM; package boundaries; source authoritative; no secrets; DI injectable.",
          },
        ],
      }),
  );
  server.registerResource(
    "project-contracts",
    "project://contracts",
    { description: "Contracts.", mimeType: "application/json" },
    async (uri) => {
      const index = await buildIndex(root.root);
      return { contents: [{ uri: uri.href, text: JSON.stringify(index.findContracts()) }] };
    },
  );
  server.registerResource(
    "project-diagnostics",
    "project://diagnostics",
    { description: "Diagnostics.", mimeType: "application/json" },
    async (uri) => {
      const index = await buildIndex(root.root);
      return { contents: [{ uri: uri.href, text: JSON.stringify(validateGraph(index)) }] };
    },
  );

  return server;
}

/** Connect stdio transport. Node + Bun. */
export async function connectStdio(server: McpServer): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

/** Skills registry integration. */
export function skillsRegistry(skillsDir: string): SkillRegistry {
  const r = new SkillRegistry();
  r.discover(skillsDir);
  return r;
}

export { McpServer };
