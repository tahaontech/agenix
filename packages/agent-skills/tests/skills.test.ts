import { describe, it, expect } from "vitest";
import {
  SkillRegistry,
  renderSkillMd,
  BUILTIN_SKILL_NAMES,
  SkillFrontmatterSchema,
} from "../src/index.js";

describe("@agenix/agent-skills", () => {
  it("17 built-in skills + open standard SKILL.md", () => {
    expect(BUILTIN_SKILL_NAMES.length).toBe(17);
    expect(BUILTIN_SKILL_NAMES).toContain("code-review");
  });
  it("discover built-in skills", () => {
    const reg = new SkillRegistry();
    const found = reg.discover("builtin");
    expect(found.length).toBe(17);
    expect(reg.has("debugging")).toBe(true);
  });
  it("validate + versioning + dependency declarations", () => {
    const reg = new SkillRegistry();
    reg.discover("builtin");
    const s = reg.get("code-review");
    expect(s).toBeDefined();
    if (!s) return;
    expect(reg.validate(s).ok).toBe(true);
    expect(reg.checkVersion("code-review", "1.0.0")).toBe(true);
    expect(SkillFrontmatterSchema.safeParse({ name: "x", description: "y" }).success).toBe(true);
  });
  it("render portable SKILL.md", () => {
    const md = renderSkillMd(
      {
        name: "x",
        description: "d",
        version: "1.0.0",
        dependencies: [],
        references: [],
        scripts: [],
        metadata: {},
      },
      "body",
    );
    expect(md).toContain("name: x");
    expect(md).toContain("---");
  });
});
