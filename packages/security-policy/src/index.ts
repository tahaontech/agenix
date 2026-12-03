/**
 * @agenix/security-policy — configurable security policies. **OWASP ASVS 5.0 reference.**
 */

/** OWASP ASVS 5.0 reference (levels L1/L2/L3). Not a reimplementation; reference. */
export const OWASP_ASVS_5_0 = {
  version: "5.0",
  name: "OWASP Application Security Verification Standard",
  url: "https://owasp.org/www-project-application-security-verification-standard/",
  levels: ["L1", "L2", "L3"] as const,
  chapters: [
    "V1 Architecture",
    "V2 Authentication",
    "V3 Session Management",
    "V4 Access Control",
    "V5 Input Validation",
    "V6 Cryptography",
    "V7 Error/Logging",
    "V8 Data Protection",
    "V9 Communications",
    "V10 Malicious Code",
    "V11 Business Logic",
    "V12 Files",
    "V13 API",
    "V14 Configuration",
    "V15 Secure Coding",
  ] as const,
} as const;

/** Security policy. */
export interface SecurityPolicy {
  /** Block on severities. */
  readonly blockOn: readonly string[];
  /** Fail scan on scanner failure. */
  readonly failOnScannerFailure: boolean;
  /** Allowed automatic safe-fix operations. */
  readonly allowedAutoFixes: readonly AutoFixOperation[];
  /** Require human approval for. */
  readonly requireApproval: readonly string[];
  /** ASVS level. */
  readonly asvsLevel?: "L1" | "L2" | "L3";
  /** Audit-only default. */
  readonly mode?: RemediationMode;
}

export type RemediationMode = "audit-only" | "assisted" | "automatic-safe-fix";

/** Approved automatic safe-fix operations ONLY. */
export const APPROVED_AUTO_FIX_OPERATIONS = [
  "upgrade-patch-version",
  "upgrade-minor-version-safe",
  "update-lockfile",
  "add-security-header",
  "harden-cookie",
  "add-input-validation",
  "parameterize-query",
  "escape-output",
  "add-csrf-token",
  "fix-insecure-config-nonsecurity",
  "remove-hardcoded-secret-reference",
  "add-test",
] as const;
export type AutoFixOperation = (typeof APPROVED_AUTO_FIX_OPERATIONS)[number];

/** NEVER automatically. */
export const NEVER_AUTO = [
  "disable-security-control",
  "weaken-authorization",
  "expose-secret",
  "destructive-database-change",
  "major-dependency-upgrade-without-approval",
  "modify-production-infrastructure-without-approval",
  "disable-csrf",
  "disable-auth",
  "make-public",
  "remove-encryption",
  "weaken-session",
  "expose-source",
  "delete-data",
] as const;

export const DEFAULT_POLICY: SecurityPolicy = {
  blockOn: ["critical", "high"],
  failOnScannerFailure: true,
  allowedAutoFixes: [...APPROVED_AUTO_FIX_OPERATIONS],
  requireApproval: [...NEVER_AUTO],
  asvsLevel: "L1",
  mode: "audit-only",
};

/** Is operation an approved automatic safe-fix? */
export function isApprovedAutoFix(op: string): boolean {
  return (
    (APPROVED_AUTO_FIX_OPERATIONS as readonly string[]).includes(op) &&
    !(NEVER_AUTO as readonly string[]).includes(op)
  );
}
/** Is blocked automatic operation? */
export function isNeverAuto(op: string): boolean {
  return (NEVER_AUTO as readonly string[]).includes(op);
}

/** Evaluate policy on findings + scanner failures. */
export function evaluatePolicy(
  policy: SecurityPolicy,
  findings: readonly { severity: string }[],
  scannerFailures: readonly unknown[] = [],
): { pass: boolean; blocked: readonly string[]; scannerFailures: number } {
  const blocked = findings
    .filter((f) => policy.blockOn.includes(f.severity))
    .map((f) => f.severity);
  const scannerFailed = policy.failOnScannerFailure && scannerFailures.length > 0;
  return {
    pass: blocked.length === 0 && !scannerFailed,
    blocked: [...new Set(blocked)],
    scannerFailures: scannerFailures.length,
  };
}
