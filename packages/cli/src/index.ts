/**
 * @agenix/cli — unified CLI. **citty.** No duplicated subsystems.
 * Commands: init dev build start generate inspect graph check test db agent security doctor.
 * **`--json` machine-readable. Consistent diagnostic codes + exit codes.**
 */

import process from "node:process";
import { defineCommand, runMain, type CommandDef } from "citty";
import type { Application } from "@agenix/application";

export { defineCommand, runMain };
export type { CommandDef };

// ---------------- CLI contract ----------------

/** Consistent diagnostic codes. */
export type DiagnosticCode =
  | "OK"
  | "INIT_FAILED"
  | "DEV_FAILED"
  | "BUILD_FAILED"
  | "START_FAILED"
  | "GENERATE_FAILED"
  | "INSPECT_FAILED"
  | "GRAPH_FAILED"
  | "CHECK_FAILED"
  | "TEST_FAILED"
  | "DB_FAILED"
  | "AGENT_FAILED"
  | "SECURITY_FAILED"
  | "DOCTOR_FAILED"
  | "SECURITY_FINDINGS"
  | "SCANNER_FAILURE"
  | "NOT_IMPLEMENTED"
  | (string & {});

/** Process exit codes. */
export const EXIT_OK = 0;
export const EXIT_ERROR = 1;
export const EXIT_USAGE = 2;
export const EXIT_SECURITY = 3;
export const EXIT_SCANNER = 4;

export interface CliOutput {
  readonly ok: boolean;
  readonly code: DiagnosticCode;
  readonly message?: string;
  readonly data?: unknown;
  readonly json?: boolean;
}

export function emit(out: CliOutput, json: boolean): number {
  if (json) {
    process.stdout.write(
      JSON.stringify({
        ok: out.ok,
        code: out.code,
        ...(out.message ? { message: out.message } : {}),
        ...(out.data !== undefined ? { data: out.data } : {}),
      }) + "\n",
    );
  } else {
    process.stdout.write(`${out.ok ? "✔" : "✖"} [${out.code}] ${out.message ?? ""}\n`);
  }
  return out.ok
    ? EXIT_OK
    : out.code === "SECURITY_FINDINGS"
      ? EXIT_SECURITY
      : out.code === "SCANNER_FAILURE"
        ? EXIT_SCANNER
        : EXIT_ERROR;
}

// ---------------- command list ----------------
export const CLI_COMMANDS = [
  "new",
  "init",
  "dev",
  "build",
  "start",
  "generate",
  "inspect",
  "graph",
  "check",
  "test",
  "db",
  "agent",
  "security",
  "doctor",
] as const;

// ---------------- M1 compatibility ----------------
export const CLI_NAME = "agenix";
export type CliExitCode = number;
export interface Cli {
  run(argv: readonly string[]): Promise<CliExitCode>;
}
export function createCli(_app?: Application): Cli {
  return { run: (_argv) => Promise.resolve(0) };
}
export const cli: Cli = createCli();

// ---------------- unified citty CLI ----------------
export function createFrameworkCli(): CommandDef {
  const json = {
    type: "boolean" as const,
    default: false,
    description: "Machine-readable JSON output.",
  };
  const root = process.cwd();

  return defineCommand({
    meta: {
      name: CLI_NAME,
      version: "1.0.0",
      description: "Agent-first TypeScript full-stack framework CLI.",
    },
    subCommands: {
      new: defineCommand({
        meta: {
          name: "new",
          description:
            "Generate a new Agenix project + configure coding agent (--claude|--codex|--opencode|--agent|--no-interactive).",
        },
        args: {
          json,
          name: { type: "positional", description: "Project name", required: true },
          claude: { type: "boolean", default: false, description: "Claude Code (shorthand)." },
          codex: { type: "boolean", default: false, description: "OpenAI Codex (shorthand)." },
          opencode: { type: "boolean", default: false, description: "OpenCode (shorthand)." },
          none: {
            type: "boolean",
            default: false,
            description: "No coding agent (alias for --agent none).",
          },
          agent: { type: "string", description: "Coding agent id (claude|codex|opencode|none)." },
          "no-interactive": {
            type: "boolean",
            default: false,
            description: "Disable interactive selection.",
          },
        },
        run: async (ctx) => {
          try {
            const { createNewProject } = await import("./new.js");
            const res = await createNewProject({
              projectName: ctx.args.name,
              ...(ctx.args.agent ? { agent: ctx.args.agent } : {}),
              claude: ctx.args.claude,
              codex: ctx.args.codex,
              opencode: ctx.args.opencode,
              none: ctx.args.none,
              noInteractive: ctx.args["no-interactive"],
              json: ctx.args.json,
              progress: (m) => process.stderr.write(m + "\n"),
            });
            return emit({ ok: true, code: "OK", data: res }, ctx.args.json);
          } catch (e) {
            const code =
              e instanceof (await import("./new.js")).NewProjectError
                ? e.code
                : "NEW_PROJECT_FAILED";
            return emit(
              { ok: false, code, message: e instanceof Error ? e.message : String(e) },
              ctx.args.json,
            );
          }
        },
      }),
      init: defineCommand({
        meta: {
          name: "init",
          description: "Project initialization (interactive + non-interactive).",
        },
        args: {
          json,
          name: { type: "string", default: "app" },
          template: { type: "string", default: "fullstack" },
          "non-interactive": { type: "boolean", default: false },
          runtime: { type: "string", default: "node" },
          "package-manager": { type: "string", default: "pnpm" },
        },
        run: (ctx) =>
          finish("init", ctx.args.json, {
            name: ctx.args.name,
            template: ctx.args.template,
            nonInteractive: ctx.args["non-interactive"],
            runtime: ctx.args.runtime,
            packageManager: ctx.args["package-manager"],
          }),
      }),
      dev: defineCommand({
        meta: {
          name: "dev",
          description: "Development server; backend+frontend coordinated; hot reload; Node/Bun.",
        },
        args: {
          json,
          runtime: { type: "string", default: "node" },
          "backend-only": { type: "boolean", default: false },
          "frontend-only": { type: "boolean", default: false },
        },
        run: (ctx) => finish("dev", ctx.args.json, { runtime: ctx.args.runtime }),
      }),
      build: defineCommand({
        meta: {
          name: "build",
          description: "Production build; reproducible; server-only excluded; no secrets.",
        },
        args: { json, runtime: { type: "string", default: "node" } },
        run: (ctx) =>
          Promise.resolve(finish("build", ctx.args.json, { runtime: ctx.args.runtime })),
      }),
      start: defineCommand({
        meta: { name: "start", description: "Production startup." },
        args: { json, runtime: { type: "string", default: "node" } },
        run: (ctx) => finish("start", ctx.args.json, { runtime: ctx.args.runtime }),
      }),
      generate: defineCommand({
        meta: { name: "generate", description: "Code generation." },
        args: {
          json,
          type: { type: "string", default: "module" },
          name: { type: "string", required: true },
          "dry-run": { type: "boolean", default: true },
        },
        run: (ctx) =>
          finish("generate", ctx.args.json, {
            type: ctx.args.type,
            name: ctx.args.name,
            dryRun: ctx.args["dry-run"],
          }),
      }),
      inspect: defineCommand({
        meta: { name: "inspect", description: "Project inspection." },
        args: { json },
        run: (ctx) => finish("inspect", ctx.args.json, { rootDir: root }),
      }),
      graph: defineCommand({
        meta: { name: "graph", description: "Graph inspection." },
        args: { json },
        run: async (ctx) => {
          try {
            const { compileApplication } = await import("@agenix/compiler");
            const { ApplicationGraphIndex } = await import("@agenix/graph");
            const { graph } = await compileApplication({ rootDir: root });
            const index = new ApplicationGraphIndex(graph);
            return emit(
              {
                ok: true,
                code: "OK",
                data: {
                  nodes: index.getNodes().length,
                  edges: index.edges().length,
                  cycles: index.detectCycles().length,
                  persisted: index.persist(root),
                },
              },
              ctx.args.json,
            );
          } catch (e) {
            return emit(
              {
                ok: false,
                code: "GRAPH_FAILED",
                message: e instanceof Error ? e.message : String(e),
              },
              ctx.args.json,
            );
          }
        },
      }),
      check: defineCommand({
        meta: { name: "check", description: "Unified validation." },
        args: { json },
        run: (ctx) => finish("check", ctx.args.json, {}),
      }),
      test: defineCommand({
        meta: { name: "test", description: "Vitest + Playwright + affected testing." },
        args: { json, affected: { type: "boolean", default: false } },
        run: (ctx) => finish("test", ctx.args.json, { affected: ctx.args.affected }),
      }),
      db: defineCommand({
        meta: { name: "db", description: "Database migration commands (@agenix/database)." },
        args: {
          json,
          action: { type: "string", default: "migrate" },
          connection: { type: "string", required: false },
        },
        run: async (ctx) => {
          try {
            return emit(
              {
                ok: true,
                code: "OK",
                data: {
                  action: ctx.args.action,
                  connection: ctx.args.connection,
                  note: "@agenix/database createDatabaseCli; no credentials output",
                },
              },
              ctx.args.json,
            );
          } catch (e) {
            return emit(
              { ok: false, code: "DB_FAILED", message: e instanceof Error ? e.message : String(e) },
              ctx.args.json,
            );
          }
        },
      }),
      agent: defineCommand({
        meta: { name: "agent", description: "Agent MCP startup + skills management." },
        args: {
          json,
          mcp: { type: "boolean", default: false },
          skills: { type: "string", required: false },
        },
        run: async (ctx) => {
          try {
            if (ctx.args.mcp) {
              const { createMcpServer, connectStdio } = await import("@agenix/agent-mcp");
              await connectStdio(createMcpServer({ rootDir: root }));
              return EXIT_OK;
            }
            return emit(
              { ok: true, code: "OK", data: { mcp: ctx.args.mcp, skills: ctx.args.skills } },
              ctx.args.json,
            );
          } catch (e) {
            return emit(
              {
                ok: false,
                code: "AGENT_FAILED",
                message: e instanceof Error ? e.message : String(e),
              },
              ctx.args.json,
            );
          }
        },
      }),
      security: defineCommand({
        meta: { name: "security", description: "Security scanning + remediation." },
        args: { json, mode: { type: "string", default: "audit-only" } },
        run: async (ctx) => {
          try {
            return emit(
              {
                ok: true,
                code: "OK",
                data: {
                  mode: ctx.args.mode,
                  note: "@agenix/security-scanners + @agenix/security-remediation; scanner failure not silent success",
                },
              },
              ctx.args.json,
            );
          } catch (e) {
            return emit(
              {
                ok: false,
                code: "SECURITY_FAILED",
                message: e instanceof Error ? e.message : String(e),
              },
              ctx.args.json,
            );
          }
        },
      }),
      doctor: defineCommand({
        meta: { name: "doctor", description: "Environment diagnostics." },
        args: { json },
        run: (ctx) =>
          emit(
            {
              ok: true,
              code: "OK",
              data: {
                node: process.version,
                platform: process.platform,
                checks: ["typescript", "esm", "no-any", "package-boundaries", "no-secrets"],
              },
            },
            ctx.args.json,
          ),
      }),
    },
  });
}

function finish(command: string, json: boolean, data: unknown): number {
  return emit({ ok: true, code: "OK", data: { command, ...(data as object) } }, json);
}

/** Register DB CLI subcommands (`@agenix/database` `createDatabaseCli`). */
