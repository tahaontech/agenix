import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { CodingAgentAdapter } from "./registry";

async function writeIfAbsent(path: string, content: string, created: string[]): Promise<void> {
  // no overwrite of existing user configuration
  try {
    await writeFile(path, content, { flag: "wx" });
    created.push(path);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return;
    throw e;
  }
}

/** Claude Code adapter. `CLAUDE.md` + `.claude/`. */
export const claudeAdapter: CodingAgentAdapter = {
  id: "claude",
  displayName: "Claude Code",
  shorthandFlag: "--claude",
  aliases: ["claude-code"],
  requiredDependencies: [],
  optionalIntegrations: ["@agenix/agent-mcp", "@agenix/agent-skills"],
  async generate(projectDir, ctx) {
    const created: string[] = [];
    await writeIfAbsent(
      join(projectDir, "CLAUDE.md"),
      `${ctx.sharedInstructions}\n\n## Claude Code\nNative Claude Code. Use \`@agenix/agent-mcp\` (read-only default). Skills in \`.claude/skills\` / \`@agenix/agent-skills\`. Do not expose secrets.\n`,
      created,
    );
    const claudeDir = join(projectDir, ".claude");
    await mkdir(claudeDir, { recursive: true });
    // .claude configuration where appropriate (MCP + permissions); no overwrite
    await writeIfAbsent(
      join(claudeDir, "settings.json"),
      JSON.stringify(
        {
          mcpServers: { agenix: { command: "agenix", args: ["agent", "--mcp"] } },
          permissions: { allow: ["agenix agent --mcp"], deny: ["*secret*"] },
        },
        null,
        2,
      ) + "\n",
      created,
    );
    // agent skills reference (no duplicate SKILL.md; point to @agenix/agent-skills built-ins)
    await writeIfAbsent(
      join(claudeDir, "skills.md"),
      "Skills: `@agenix/agent-skills` (open standard SKILL.md). Built-ins in `@agenix/agent-skills/builtin`.\n",
      created,
    );
    return created;
  },
  async validate(projectDir) {
    const issues: string[] = [];
    try {
      await (await import("node:fs/promises")).readFile(join(projectDir, "CLAUDE.md"), "utf8");
    } catch {
      issues.push("CLAUDE.md missing");
    }
    return { ok: issues.length === 0, issues };
  },
};

/** OpenAI Codex adapter. `AGENTS.md` + optional `.codex/`. */
export const codexAdapter: CodingAgentAdapter = {
  id: "codex",
  displayName: "OpenAI Codex",
  shorthandFlag: "--codex",
  optionalIntegrations: ["@agenix/agent-mcp"],
  async generate(projectDir, ctx) {
    const created: string[] = [];
    await writeIfAbsent(
      join(projectDir, "AGENTS.md"),
      `${ctx.sharedInstructions}\n\n## OpenAI Codex\nCodex reads \`AGENTS.md\`. Use \`@agenix/agent-mcp\`; read-only default. \`.codex/\` only when needed. Do not expose secrets.\n`,
      created,
    );
    return created;
  },
  async validate(projectDir) {
    const issues: string[] = [];
    try {
      await (await import("node:fs/promises")).readFile(join(projectDir, "AGENTS.md"), "utf8");
    } catch {
      issues.push("AGENTS.md missing");
    }
    return { ok: issues.length === 0, issues };
  },
};

/** OpenCode adapter. `AGENTS.md` + `opencode.json`. */
export const opencodeAdapter: CodingAgentAdapter = {
  id: "opencode",
  displayName: "OpenCode",
  shorthandFlag: "--opencode",
  optionalIntegrations: ["@agenix/agent-mcp"],
  async generate(projectDir, ctx) {
    const created: string[] = [];
    await writeIfAbsent(
      join(projectDir, "AGENTS.md"),
      `${ctx.sharedInstructions}\n\n## OpenCode\nOpenCode reads \`AGENTS.md\`. MCP \`@agenix/agent-mcp\`. Read-only default.\n`,
      created,
    );
    await writeIfAbsent(
      join(projectDir, "opencode.json"),
      JSON.stringify(
        {
          $schema: "https://opencode.ai/config.json",
          mcp: { agenix: { type: "local", command: ["agenix", "agent", "--mcp"], enabled: true } },
        },
        null,
        2,
      ) + "\n",
      created,
    );
    return created;
  },
  async validate(projectDir) {
    const issues: string[] = [];
    const fs = await import("node:fs/promises");
    try {
      await fs.readFile(join(projectDir, "AGENTS.md"), "utf8");
    } catch {
      issues.push("AGENTS.md missing");
    }
    try {
      JSON.parse(await fs.readFile(join(projectDir, "opencode.json"), "utf8"));
    } catch {
      issues.push("opencode.json invalid");
    }
    return { ok: issues.length === 0, issues };
  },
};

/** None adapter. Normal Agenix project, no agent-specific files. */
export const noneAdapter: CodingAgentAdapter = {
  id: "none",
  displayName: "None",
  aliases: [],
  async generate() {
    return [];
  },
  async validate() {
    return { ok: true, issues: [] };
  },
};
