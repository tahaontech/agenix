/**
 * @agenix/agent-skills — Agent Skills open standard. Portable `SKILL.md`. Registry: discovery/install/versioning/validation/deps/references/scripts.
 * **No built-in LLM.** No secrets.
 */

import {
  readFileSync,
  existsSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
  cpSync,
  statSync,
} from "node:fs";
import { join } from "node:path";
import { z } from "zod";

/** Agent Skills standard frontmatter. */
export const SkillFrontmatterSchema = z.object({
  name: z
    .string()
    .min(1)
    .regex(/^[a-z0-9-]+$/),
  description: z.string().min(1),
  version: z.string().default("0.1.0"),
  /** Skill dependencies. */
  dependencies: z.array(z.string()).default([]),
  /** Bundled references. */
  references: z.array(z.string()).default([]),
  /** Bundled scripts. */
  scripts: z.array(z.string()).default([]),
  /** Agent-specific configuration. */
  metadata: z.record(z.string(), z.unknown()).default({}),
});
export type SkillFrontmatter = z.infer<typeof SkillFrontmatterSchema>;

export interface Skill {
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly dependencies: readonly string[];
  readonly references: readonly string[];
  readonly scripts: readonly string[];
  readonly body: string;
  readonly dir: string;
  readonly skillFile: string;
  readonly metadata: Readonly<Record<string, unknown>>;
}

/** Parse `SKILL.md`. */
export function parseSkill(skillFile: string): Skill {
  const raw = readFileSync(skillFile, "utf8");
  const { frontmatter, body } = splitFrontmatter(raw);
  const fm = SkillFrontmatterSchema.parse(frontmatter);
  return {
    name: fm.name,
    description: fm.description,
    version: fm.version,
    dependencies: fm.dependencies,
    references: fm.references,
    scripts: fm.scripts,
    body,
    dir: skillFile.replace(/[/\\]SKILL\.md$/i, ""),
    skillFile,
    metadata: fm.metadata,
  };
}

function splitFrontmatter(raw: string): { frontmatter: Record<string, unknown>; body: string } {
  if (!raw.startsWith("---")) return { frontmatter: {}, body: raw };
  const end = raw.indexOf("\n---", 3);
  if (end < 0) return { frontmatter: {}, body: raw };
  const fmText = raw.slice(3, end).trim();
  const body = raw.slice(end + 4).trim();
  return { frontmatter: parseYamlLite(fmText), body };
}

/** Minimal YAML frontmatter (name/description/version/lists). **No full YAML lib requirement.** */
function parseYamlLite(text: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  let currentKey: string | null = null;
  let currentList: string[] | null = null;
  for (const line of text.split("\n")) {
    const listItem = /^\s*-\s+(.*)$/.exec(line);
    if (listItem && currentKey && currentList) {
      currentList.push(unquote(listItem[1] ?? ""));
      continue;
    }
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (kv) {
      const key = kv[1] ?? "";
      const val = kv[2] ?? "";
      currentKey = key;
      if (val === "") {
        currentList = [];
        out[key] = currentList;
      } else {
        currentList = null;
        out[key] = unquote(val);
      }
    }
  }
  return out;
}
function unquote(s: string): string {
  const t = s.trim();
  return (t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))
    ? t.slice(1, -1)
    : t;
}

/** Skills registry. */
export class SkillRegistry {
  readonly #skills = new Map<string, Skill>();
  /** Discover skills in a directory (nested `SKILL.md` + `SKILL.md`). */
  discover(dir: string): readonly Skill[] {
    const found: Skill[] = [];
    if (!existsSync(dir)) return found;
    const walk = (d: string): void => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) {
          if (existsSync(join(p, "SKILL.md"))) {
            const s = parseSkill(join(p, "SKILL.md"));
            found.push(s);
            this.#skills.set(s.name, s);
          } else walk(p);
        } else if (e.name === "SKILL.md") {
          const s = parseSkill(p);
          found.push(s);
          this.#skills.set(s.name, s);
        }
      }
    };
    walk(dir);
    return found;
  }
  /** Install a skill (copy `SKILL.md` + references/scripts) into target skills dir. */
  install(skill: Skill, targetDir: string): string {
    const dest = join(targetDir, skill.name);
    mkdirSync(dest, { recursive: true });
    cpSync(skill.skillFile, join(dest, "SKILL.md"));
    for (const r of [...skill.references, ...skill.scripts]) {
      const src = join(skill.dir, r);
      if (existsSync(src) && statSync(src).isFile()) {
        mkdirSync(join(dest, r.includes("/") ? r.slice(0, r.lastIndexOf("/")) : "."), {
          recursive: true,
        });
        cpSync(src, join(dest, r));
      }
    }
    this.#skills.set(skill.name, { ...skill, dir: dest, skillFile: join(dest, "SKILL.md") });
    return dest;
  }
  list(): readonly Skill[] {
    return [...this.#skills.values()];
  }
  get(name: string): Skill | undefined {
    return this.#skills.get(name);
  }
  has(name: string): boolean {
    return this.#skills.has(name);
  }
  /** Validate skill (open standard + versioning + dependency declarations + refs/scripts present). */
  validate(skill: Skill): { ok: boolean; issues: readonly string[] } {
    const issues: string[] = [];
    try {
      SkillFrontmatterSchema.parse({
        name: skill.name,
        description: skill.description,
        version: skill.version,
        dependencies: skill.dependencies,
        references: skill.references,
        scripts: skill.scripts,
        metadata: skill.metadata,
      });
    } catch (e) {
      issues.push(`frontmatter: ${e instanceof Error ? e.message : String(e)}`);
    }
    for (const r of skill.references)
      if (!existsSync(join(skill.dir, r))) issues.push(`missing reference: ${r}`);
    for (const s of skill.scripts)
      if (!existsSync(join(skill.dir, s))) issues.push(`missing script: ${s}`);
    for (const d of skill.dependencies)
      if (!this.#skills.has(d) && d !== skill.name) issues.push(`unresolved dependency: ${d}`);
    return { ok: issues.length === 0, issues };
  }
  /** Semver-ish version check. */
  checkVersion(name: string, min: string): boolean {
    const s = this.#skills.get(name);
    return s ? compareSemver(s.version, min) >= 0 : false;
  }
}

function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Generate portable SKILL.md. */
export function renderSkillMd(fm: SkillFrontmatter, body: string): string {
  const lists = (key: string, vals: readonly string[]): string =>
    vals.length ? `${key}:\n${vals.map((v) => `  - ${v}`).join("\n")}\n` : "";
  return `---\nname: ${fm.name}\ndescription: ${fm.description}\nversion: ${fm.version}\n${lists("dependencies", fm.dependencies)}${lists("references", fm.references)}${lists("scripts", fm.scripts)}---\n\n${body}\n`;
}

export function writeSkill(dir: string, fm: SkillFrontmatter, body: string): string {
  const d = join(dir, fm.name);
  mkdirSync(d, { recursive: true });
  const file = join(d, "SKILL.md");
  writeFileSync(file, renderSkillMd(fm, body));
  return file;
}

// ---- 12 built-in skills (portable SKILL.md) ----
export const BUILTIN_SKILL_NAMES = [
  "frontend-design",
  "frontend-architecture",
  "backend-architecture",
  "database-design",
  "security-audit",
  "vulnerability-remediation",
  "api-security",
  "test-engineering",
  "debugging",
  "code-review",
  "performance-audit",
  "documentation",
  "token-efficient-coding",
  "context-compaction",
  "relevant-context",
  "progressive-disclosure",
  "diff-focused-edits",
] as const;
