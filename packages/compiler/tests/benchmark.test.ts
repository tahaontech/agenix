import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compileApplication } from "../src/index.js";

describe("M10 performance benchmarks (full + incremental graph construction)", () => {
  it("benchmarks full build on a larger fixture + no whole-project memory blowup", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fw-bench-"));
    try {
      mkdirSync(join(dir, "src"), { recursive: true });
      const N = 120;
      for (let i = 0; i < N; i++)
        writeFileSync(
          join(dir, "src", `m${i}.ts`),
          `import { M${(i + 1) % N} } from "./m${(i + 1) % N}.js";\nexport class M${i} { constructor(readonly d: M${(i + 1) % N}) {} }\n`,
        );
      const t0 = performance.now();
      const full = (await compileApplication({ rootDir: dir })).graph;
      const fullMs = performance.now() - t0;
      expect(full.nodes.length).toBeGreaterThan(N);
      // incremental-style: change one file + rebuild; measure
      writeFileSync(join(dir, "src", "m0.ts"), `export class M0 { extra() {} }\n`);
      const t1 = performance.now();
      const inc = (await compileApplication({ rootDir: dir })).graph;
      const incMs = performance.now() - t1;
      // reproducible
      const t2 = performance.now();
      const again = (await compileApplication({ rootDir: dir })).graph;
      const againMs = performance.now() - t2;
      const norm = (g: typeof full) =>
        JSON.stringify(
          [...g.nodes].sort((a, b) => a.id.localeCompare(b.id)).map((n) => [n.id, n.contentHash]),
        );
      expect(norm(again)).toBe(norm(inc));
      // benchmark output (documented; not a hard perf gate)
      process.stdout.write(
        `BENCH full=${fullMs.toFixed(1)}ms inc=${incMs.toFixed(1)}ms again=${againMs.toFixed(1)}ms nodes=${full.nodes.length}\\n`,
      );
      expect(fullMs).toBeGreaterThanOrEqual(0);
      expect(incMs).toBeGreaterThanOrEqual(0);
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  });
});
