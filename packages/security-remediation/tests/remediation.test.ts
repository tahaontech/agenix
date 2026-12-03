import { describe, it, expect } from "vitest";
import { RemediationEngine, verifyFixed } from "../src/index.js";
import type { SecurityFinding } from "@agenix/security";

const finding: SecurityFinding = {
  id: "semgrep:sql-injection:src/db.ts",
  source: "semgrep",
  vulnerabilityId: "CWE-89",
  severity: "high",
  confidence: "high",
  affectedFile: "src/db.ts",
  verificationStatus: "open",
  category: "sql-injection",
};

describe("@agenix/security-remediation", () => {
  it("audit-only mode does not apply", async () => {
    const a = await new RemediationEngine().remediate({ finding, mode: "audit-only" });
    expect(a.applied).toBe(false);
    expect(a.status).toBe("audit-only");
    expect(a.plan.steps.length).toBe(7);
  });
  it("assisted mode requires approval", async () => {
    const a = await new RemediationEngine().remediate({ finding, mode: "assisted" });
    expect(a.applied).toBe(false);
    expect(a.plan.requiresApproval).toBe(true);
  });
  it("automatic-safe-fix only approved ops; full pipeline + audit", async () => {
    const engine = new RemediationEngine();
    let applied = false;
    const a = await engine.remediate({
      finding,
      mode: "automatic-safe-fix",
      operation: "parameterize-query",
      patch: {
        path: "src/db.ts",
        original: '"SELECT * FROM users WHERE id = " + req.params.id',
        replacement: "db.query('SELECT * FROM users WHERE id = ?', [req.params.id])",
      },
      readOriginal: () => Promise.resolve('"SELECT * FROM users WHERE id = " + req.params.id'),
      applyPatch: (p) => {
        applied = true;
        return Promise.resolve({ path: p.path, content: p.replacement });
      },
      runTests: () => Promise.resolve({ passed: true, run: ["tests/db.test.ts"] }),
      rescan: () => Promise.resolve([]),
    });
    expect(applied).toBe(true);
    expect(a.applied).toBe(true);
    expect(a.testsPassed).toBe(true);
    expect(a.rescanned).toBe(true);
    expect(a.status).toBe("verified");
    expect(a.original).toBeTruthy();
    expect(a.patchApplied).toBeTruthy();
    expect(a.originalState).toBeTruthy();
    expect(a.regressions).toEqual([]);
    expect(a.generatedAt).toBeTruthy();
  });
  it("NEVER automatically disable controls / weaken authz / expose secrets / destructive DB / major upgrade / prod infra", async () => {
    const engine = new RemediationEngine();
    expect(() => engine.assertSafe("disable-security-control")).toThrow();
    expect(() => engine.assertSafe("weaken-authorization")).toThrow();
    expect(() => engine.assertSafe("expose-secret")).toThrow();
    expect(() => engine.assertSafe("destructive-database-change")).toThrow();
    expect(() => engine.assertSafe("major-dependency-upgrade-without-approval")).toThrow();
    expect(() => engine.assertSafe("modify-production-infrastructure-without-approval")).toThrow();
    // unapproved op in automatic mode -> blocked
    const a = await engine.remediate({
      finding,
      mode: "automatic-safe-fix",
      operation: "disable-security-control" as never,
    });
    expect(a.applied).toBe(false);
    expect(a.status).toBe("blocked");
    expect(a.plan.blockedReason).toBeTruthy();
  });
  it("post-fix verification + regression testing", () => {
    expect(verifyFixed(finding, [])).toBe(true);
    expect(verifyFixed(finding, [finding])).toBe(false);
  });
});
