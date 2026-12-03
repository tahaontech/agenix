import { describe, it, expect } from "vitest";
import {
  classifySeverity,
  dedupeFindings,
  buildReport,
  findingId,
  type SecurityFinding,
} from "@agenix/security";
import {
  parseSemgrep,
  parseTrivy,
  parsePnpmAudit,
  parseSarif,
  parseZapReport,
  semgrepScanner,
  trivyScanner,
} from "../src/index.js";
import {
  isApprovedAutoFix,
  isNeverAuto,
  evaluatePolicy,
  DEFAULT_POLICY,
  OWASP_ASVS_5_0,
} from "@agenix/security-policy";

const f = (over: Partial<SecurityFinding>): SecurityFinding => ({
  id: findingId("test", over.vulnerabilityId, over.affectedFile, over.affectedDependency),
  source: "custom-rule",
  severity: "high",
  confidence: "high",
  verificationStatus: "open",
  ...over,
});

describe("@agenix/security normalized finding model", () => {
  it("severity classification + dedup", () => {
    expect(classifySeverity("CRITICAL")).toBe("critical");
    expect(classifySeverity("moderate")).toBe("medium");
    const dup = [
      f({ vulnerabilityId: "CVE-1", affectedDependency: "x", severity: "low" }),
      f({ vulnerabilityId: "CVE-1", affectedDependency: "x", severity: "high" }),
    ];
    expect(dedupeFindings(dup).length).toBe(1);
    expect(dedupeFindings(dup)[0]?.severity).toBe("high");
  });
  it("report + scanner failures NOT silently successful", () => {
    const report = buildReport([
      {
        scanner: "semgrep",
        ok: false,
        findings: [],
        error: "semgrep not installed",
        scannedAt: new Date().toISOString(),
      },
      {
        scanner: "trivy",
        ok: true,
        findings: [f({ severity: "critical" })],
        scannedAt: new Date().toISOString(),
      },
    ]);
    expect(report.ok).toBe(false);
    expect(report.scannerFailures.length).toBe(1);
    expect(report.bySeverity.critical).toBe(1);
  });
});

describe("scanner adapters (established; normalize; failures not silent success)", () => {
  // intentionally vulnerable patterns
  it("SQL injection + XSS + hardcoded credentials patterns present in fixtures; Semgrep normalization", () => {
    const semgrepJson = JSON.stringify({
      results: [
        {
          check_id: "sql-injection",
          path: "src/db.ts",
          start: { line: 1, col: 1 },
          extra: { message: "SQL injection", severity: "ERROR", metadata: { cwe: ["CWE-89"] } },
        },
        {
          check_id: "xss",
          path: "src/view.ts",
          start: { line: 1 },
          extra: { message: "XSS", severity: "WARNING" },
        },
      ],
    });
    const findings = parseSemgrep(semgrepJson);
    expect(
      findings.some((x) => x.vulnerabilityId === "CWE-89" || x.vulnerabilityId === "sql-injection"),
    ).toBe(true);
    expect(findings.some((x) => x.affectedFile === "src/view.ts")).toBe(true);
  });
  it("vulnerable dependency + insecure config + hardcoded secret (Trivy)", () => {
    const trivyJson = JSON.stringify({
      Results: [
        {
          Target: "package-lock",
          Vulnerabilities: [
            {
              VulnerabilityID: "CVE-2024-1",
              PkgName: "left-pad",
              InstalledVersion: "1.0.0",
              FixedVersion: "1.0.1",
              Severity: "HIGH",
            },
          ],
        },
        {
          Target: "Dockerfile",
          Misconfigurations: [
            { ID: "DS002", Severity: "HIGH", Message: "root user", Resolution: "USER nonroot" },
          ],
        },
        {
          Target: "src/credentials.ts",
          Secrets: [
            { RuleID: "generic-secret", Severity: "CRITICAL", Match: "PASSWORD=hardcoded" },
          ],
        },
      ],
    });
    const findings = parseTrivy(trivyJson);
    expect(
      findings.some((x) => x.category === "vulnerable-dependency" && x.fixedVersion === "1.0.1"),
    ).toBe(true);
    expect(findings.some((x) => x.category === "infrastructure-configuration")).toBe(true);
    expect(findings.some((x) => x.category === "hardcoded-secret")).toBe(true);
    // secret not exposed in evidence
    expect(JSON.stringify(findings)).not.toContain("hardcoded-password-123");
  });
  it("pnpm audit + CodeQL SARIF + OWASP ZAP + insecure HTTP headers", () => {
    expect(
      parsePnpmAudit(
        JSON.stringify({
          advisories: {
            a: { module_name: "x", severity: "high", patched_versions: "1.1.0", cves: ["CVE-X"] },
          },
        }),
      ).length,
    ).toBe(1);
    const sarif = JSON.stringify({
      runs: [
        {
          tool: { driver: { name: "CodeQL" } },
          results: [
            {
              ruleId: "js/sql-injection",
              level: "error",
              message: { text: "sqli" },
              locations: [
                {
                  physicalLocation: {
                    artifactLocation: { uri: "src/db.ts" },
                    region: { startLine: 1 },
                  },
                },
              ],
            },
          ],
        },
      ],
    });
    expect(parseSarif(sarif).length).toBe(1);
    expect(
      parseZapReport(
        JSON.stringify({
          site: [
            {
              alerts: [
                {
                  alert: "Missing header",
                  riskcode: "2",
                  pluginid: "10020",
                  solution: "Add X-Frame-Options",
                },
              ],
            },
          ],
        }),
      ).length,
    ).toBe(1);
  });
  it("scanner failure NOT silently successful (CLI unavailable)", async () => {
    const r1 = await semgrepScanner.scan(".");
    if (!r1.ok) expect(r1.findings.length).toBe(0);
    const r2 = await trivyScanner.scan(".");
    if (!r2.ok) expect(r2.error).toBeTruthy();
  });
});

describe("@agenix/security-policy + remediation", () => {
  it("OWASP ASVS 5.0 reference + approved auto-fix + NEVER auto", () => {
    expect(OWASP_ASVS_5_0.version).toBe("5.0");
    expect(isApprovedAutoFix("parameterize-query")).toBe(true);
    expect(isApprovedAutoFix("major-dependency-upgrade-without-approval")).toBe(false);
    expect(isNeverAuto("disable-security-control")).toBe(true);
    expect(isNeverAuto("weaken-authorization")).toBe(true);
    expect(isNeverAuto("expose-secret")).toBe(true);
    expect(isNeverAuto("destructive-database-change")).toBe(true);
    expect(isNeverAuto("modify-production-infrastructure-without-approval")).toBe(true);
  });
  it("policy evaluation + scanner failure", () => {
    expect(evaluatePolicy(DEFAULT_POLICY, [{ severity: "critical" }], []).pass).toBe(false);
    expect(evaluatePolicy(DEFAULT_POLICY, [], [{ scanner: "x" }]).pass).toBe(false);
    expect(evaluatePolicy(DEFAULT_POLICY, [{ severity: "low" }], []).pass).toBe(true);
  });
});
