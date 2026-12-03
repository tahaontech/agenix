import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, rmSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createNewProject,
  resolveAgent,
  validateProjectName,
  NewProjectError,
} from "../src/new.js";
import {
  codingAgentRegistry,
  claudeAdapter,
  codexAdapter,
  opencodeAdapter,
  noneAdapter,
  CodingAgentRegistry,
  type CodingAgentAdapter,
} from "../src/coding-agent/index.js";

const dirs: string[] = [];
function tmp(): string {
  const d = mkdtempSync(join(tmpdir(), "agenix-new-"));
  dirs.push(d);
  return d;
}
afterEach(() => {
  for (const d of dirs.splice(0)) {
    try {
      rmSync(d, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch {
      /* win */
    }
  }
});

describe("agenix new", () => {
  it("registry: extensible + shorthand flags + aliases", () => {
    expect(codingAgentRegistry.ids()).toEqual(
      expect.arrayContaining(["claude", "codex", "opencode", "none"]),
    );
    expect(codingAgentRegistry.shorthandFlags()).toEqual(
      expect.arrayContaining(["--claude", "--codex", "--opencode"]),
    );
    expect(codingAgentRegistry.get("claude-code")?.id).toBe("claude");
    const reg = new CodingAgentRegistry();
    const fake: CodingAgentAdapter = {
      id: "cursor",
      displayName: "Cursor",
      async generate() {
        return [];
      },
      async validate() {
        return { ok: true, issues: [] };
      },
    };
    reg.register(fake);
    expect(reg.has("cursor")).toBe(true);
  });

  it.each([
    ["claude", claudeAdapter],
    ["codex", codexAdapter],
    ["opencode", opencodeAdapter],
    ["none", noneAdapter],
  ])("agent %s generates correct files + identical core", async (id, adapter) => {
    const cwd = tmp();
    const res = await createNewProject({
      projectName: `app-${id}`,
      agent: id,
      noInteractive: true,
      cwd,
    });
    expect(res.agent).toBe(id);
    // identical core regardless of agent
    expect(existsSync(join(res.projectDir, "package.json"))).toBe(true);
    expect(existsSync(join(res.projectDir, "tsconfig.json"))).toBe(true);
    expect(existsSync(join(res.projectDir, "agenix.config.ts"))).toBe(true);
    expect(existsSync(join(res.projectDir, "src", "index.ts"))).toBe(true);
    // metadata
    const meta = JSON.parse(
      readFileSync(join(res.projectDir, ".agenix", "project.json"), "utf8"),
    ) as { schemaVersion: string; codingAgent: string; projectName: string };
    expect(meta.schemaVersion).toBe("1.0.0");
    expect(meta.codingAgent).toBe(id);
    expect(meta.projectName).toBe(`app-${id}`);
    // agent-specific
    if (id === "claude") {
      expect(existsSync(join(res.projectDir, "CLAUDE.md"))).toBe(true);
      expect(existsSync(join(res.projectDir, ".claude", "settings.json"))).toBe(true);
    }
    if (id === "codex") {
      expect(existsSync(join(res.projectDir, "AGENTS.md"))).toBe(true);
    }
    if (id === "opencode") {
      expect(existsSync(join(res.projectDir, "AGENTS.md"))).toBe(true);
      expect(existsSync(join(res.projectDir, "opencode.json"))).toBe(true);
      JSON.parse(readFileSync(join(res.projectDir, "opencode.json"), "utf8"));
    }
    if (id === "none") {
      expect(existsSync(join(res.projectDir, "CLAUDE.md"))).toBe(false);
      expect(existsSync(join(res.projectDir, "AGENTS.md"))).toBe(false);
      expect(existsSync(join(res.projectDir, "opencode.json"))).toBe(false);
      expect(existsSync(join(res.projectDir, ".claude"))).toBe(false);
    }
    expect(adapter.id).toBe(id);
  });

  it("shorthand + --agent resolution", () => {
    expect(resolveAgent({ claude: true })).toBe("claude");
    expect(resolveAgent({ agentFlag: "codex" })).toBe("codex");
    expect(resolveAgent({ agentFlag: "opencode" })).toBe("opencode");
    expect(resolveAgent({ agentFlag: "none" })).toBe("none");
    expect(resolveAgent({ none: true })).toBe("none");
    expect(resolveAgent({})).toBeUndefined();
  });
  it("rejects conflicting agent flags", () => {
    expect(() => resolveAgent({ claude: true, codex: true })).toThrow(NewProjectError);
    expect(() => resolveAgent({ claude: true, agentFlag: "codex" })).toThrow(/Conflicting/);
  });
  it("interactive selection when no agent + interactive", async () => {
    const cwd = tmp();
    const res = await createNewProject({
      projectName: "app",
      noInteractive: false,
      cwd,
      promptSelect: async () => "opencode",
    });
    expect(res.agent).toBe("opencode");
  });
  it("non-interactive defaults to none", async () => {
    const cwd = tmp();
    const res = await createNewProject({ projectName: "app", noInteractive: true, cwd });
    expect(res.agent).toBe("none");
  });
  it("invalid project names", () => {
    for (const n of ["", ".x", "-x", "_x", "a b", "a/b", "a..b", "@x", "a\\b"])
      expect(() => validateProjectName(n)).toThrow(NewProjectError);
    validateProjectName("my-app");
    validateProjectName("my_app");
  });
  it("prevents accidental overwriting of existing projects", async () => {
    const cwd = tmp();
    await createNewProject({ projectName: "app", noInteractive: true, cwd });
    await expect(
      createNewProject({ projectName: "app", noInteractive: true, cwd }),
    ).rejects.toMatchObject({ code: "TARGET_EXISTS" });
  });
  it("unknown agent", async () => {
    const cwd = tmp();
    await expect(
      createNewProject({ projectName: "app", agent: "nope", noInteractive: true, cwd }),
    ).rejects.toMatchObject({ code: "UNKNOWN_AGENT" });
  });
});
