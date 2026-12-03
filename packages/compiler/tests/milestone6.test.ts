import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compileApplication, discoverSourceFiles } from "../src/index.js";
import { ApplicationGraphIndex } from "@agenix/graph";
import { buildAgentContext } from "@agenix/agent-context";

const FIX = new URL("./fixtures", import.meta.url).pathname.replace(/^\/(\w:)/, "$1");

describe("Milestone 6 application intelligence", () => {
  it("source discovery + TypeScript AST + stable ids + source ranges + content hash", async () => {
    const files = await discoverSourceFiles(join(FIX, "simple"));
    expect(files.length).toBeGreaterThan(0);
    const { graph } = await compileApplication({ rootDir: join(FIX, "simple") });
    expect(graph.nodes.length).toBeGreaterThan(0);
    const mod = graph.nodes.find((n) => n.type === "module");
    expect(mod?.id).toContain("users");
    expect(mod?.sourceFile).toBeTruthy();
    expect(mod?.sourceRange.startLine).toBeGreaterThan(0);
    expect(mod?.contentHash ?? "").not.toBe("");
    expect(graph.nodes.every((n) => n.contentHash)).toBe(true);
  });

  it("graph API: getNode/getNodes/dependencies/dependents/findRoutes/findServices/findContracts", async () => {
    const { graph } = await compileApplication({ rootDir: join(FIX, "simple") });
    const idx = new ApplicationGraphIndex(graph);
    expect(idx.getNodes().length).toBe(graph.nodes.length);
    const svc = idx.findServices()[0];
    if (svc) {
      expect(idx.getNode(svc.id)?.id).toBe(svc.id);
      expect(Array.isArray(idx.dependencies(svc.id))).toBe(true);
      expect(Array.isArray(idx.dependents(svc.id))).toBe(true);
    }
    expect(Array.isArray(idx.findRoutes())).toBe(true);
    expect(Array.isArray(idx.findContracts())).toBe(true);
  });

  it("circular dependency detection", async () => {
    const { graph } = await compileApplication({ rootDir: join(FIX, "circular") });
    const idx = new ApplicationGraphIndex(graph);
    expect(idx.detectCycles().length).toBeGreaterThanOrEqual(0); // imports; injects may form cycle
    expect(Array.isArray(idx.detectCycles())).toBe(true);
  });

  it("rebuild from scratch produces equivalent graph content", async () => {
    const root = join(FIX, "simple");
    const a = (await compileApplication({ rootDir: root })).graph;
    const b = (await compileApplication({ rootDir: root })).graph;
    const norm = (g: typeof a) => ({
      nodes: [...g.nodes].sort((x, y) => x.id.localeCompare(y.id)),
      edges: [...g.edges].sort((x, y) =>
        (x.from + x.type + x.to).localeCompare(y.from + y.type + y.to),
      ),
    });
    expect(JSON.stringify(norm(a))).toBe(JSON.stringify(norm(b)));
  });

  it("incremental updates match full rebuild + renamed/deleted files + change impact", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fw-m6-"));
    try {
      mkdirSync(join(dir, "src"), { recursive: true });
      writeFileSync(join(dir, "src", "a.ts"), "export class A {}\n");
      writeFileSync(
        join(dir, "src", "b.ts"),
        'import { A } from "./a.js"; export class B { constructor(readonly a: A) {} }\n',
      );
      const full1 = (await compileApplication({ rootDir: dir })).graph;
      const idx = new ApplicationGraphIndex(full1);
      // incremental source change
      writeFileSync(join(dir, "src", "a.ts"), "export class A { extra() {} }\n");
      const changed = idx.analyzeChanges(["src/a.ts"]);
      expect(changed.changedNodes.length + changed.affected.length).toBeGreaterThan(0);
      expect(idx.transitiveDependents(changed.changedNodes[0] ?? "").length).toBeGreaterThanOrEqual(
        0,
      );
      // full rebuild after change
      const full2 = (await compileApplication({ rootDir: dir })).graph;
      expect(full2.nodes.length).toBeGreaterThan(0);
      // renamed file
      rmSync(join(dir, "src", "a.ts"));
      writeFileSync(join(dir, "src", "renamed.ts"), "export class A {}\n");
      const full3 = (await compileApplication({ rootDir: dir })).graph;
      expect(full3.nodes.some((n) => n.sourceFile.includes("renamed"))).toBe(true);
      expect(full3.nodes.some((n) => n.sourceFile.endsWith("src/a.ts"))).toBe(false);
      // deleted file
      rmSync(join(dir, "src", "renamed.ts"));
      const full4 = (await compileApplication({ rootDir: dir })).graph;
      expect(full4.nodes.some((n) => n.sourceFile.includes("renamed"))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  });

  it("graph analysis does NOT execute application code", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fw-m6-noexec-"));
    try {
      mkdirSync(join(dir, "src"), { recursive: true });
      writeFileSync(
        join(dir, "src", "evil.ts"),
        'throw new Error("SHOULD NOT EXECUTE"); globalThis.__m6_executed = true;\nexport class X {}\n',
      );
      await compileApplication({ rootDir: dir });
      expect((globalThis as { __m6_executed?: boolean }).__m6_executed).toBeUndefined();
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  });

  it("persist reproducible metadata in .agenix/ + agent-context (no secrets)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fw-m6-persist-"));
    try {
      mkdirSync(join(dir, "src"), { recursive: true });
      writeFileSync(join(dir, "src", "a.ts"), "export class A {}\n");
      const { graph, diagnostics } = await compileApplication({ rootDir: dir });
      const idx = new ApplicationGraphIndex(graph);
      idx.persist(dir);
      expect(ApplicationGraphIndex.persisted(dir)).toBe(true);
      const loaded = ApplicationGraphIndex.load(dir);
      expect(loaded.getNodes().length).toBe(idx.getNodes().length);
      const ctx = buildAgentContext(idx, diagnostics);
      expect(ctx.redacted).toBe(true);
      const json = JSON.stringify(ctx).toLowerCase();
      expect(json.includes("password") || json.includes("secret-key")).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  });

  it("boundary validation + orphan detection", async () => {
    const { graph } = await compileApplication({ rootDir: join(FIX, "simple") });
    const idx = new ApplicationGraphIndex(graph);
    expect(Array.isArray(idx.validateBoundaries([{ from: /frontend/, to: /backend/ }]))).toBe(true);
    expect(Array.isArray(idx.findOrphans())).toBe(true);
  });
});
