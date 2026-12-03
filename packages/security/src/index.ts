/**
 * @agenix/security — normalized security finding model + severity + dedup + policy hooks.
 * **No custom replacements for established scanners.** No secret exposure. Scanner failures NOT silently successful.
 */

/** Severity classification. */
export type SecuritySeverity = "critical" | "high" | "medium" | "low" | "info" | "unknown";
/** Confidence. */
export type SecurityConfidence = "high" | "medium" | "low" | "unknown";
/** Scanner source. */
export type ScannerSource =
  | "semgrep"
  | "osv-scanner"
  | "trivy"
  | "pnpm-audit"
  | "codeql"
  | "owasp-zap"
  | "axe-core"
  | "asvs"
  | "custom-rule"
  | (string & {});
/** Verification status. */
export type VerificationStatus =
  | "unverified"
  | "open"
  | "remediated"
  | "verified-fixed"
  | "false-positive"
  | "accepted-risk"
  | "needs-review"
  | (string & {});

/** Normalized finding. */
export interface SecurityFinding {
  /** Unique identifier (stable; dedup key). */
  readonly id: string;
  /** Scanner source. */
  readonly source: ScannerSource;
  /** Vulnerability identifier when available (CVE/GHSA/CWE/...). */
  readonly vulnerabilityId?: string | undefined;
  readonly severity: SecuritySeverity;
  readonly confidence: SecurityConfidence;
  /** Affected file OR dependency. */
  readonly affectedFile?: string | undefined;
  readonly affectedDependency?: string | undefined;
  readonly affectedVersion?: string | undefined;
  /** Fixed version where known. */
  readonly fixedVersion?: string | undefined;
  /** Evidence. */
  readonly evidence?: string | undefined;
  /** Remediation recommendation. */
  readonly remediation?: string | undefined;
  readonly verificationStatus: VerificationStatus;
  /** Category (SQLi/XSS/CSRF/broken-access-control/IDOR/insecure-upload/hardcoded-secret/weak-session/vulnerable-dep/insecure-headers/...). */
  readonly category?: string | undefined;
  /** ASVS requirement reference. */
  readonly asvs?: readonly string[] | undefined;
  readonly message?: string | undefined;
  readonly location?:
    | {
        readonly line?: number | undefined;
        readonly column?: number | undefined;
        readonly endLine?: number | undefined;
        readonly endColumn?: number | undefined;
      }
    | undefined;
  readonly raw?: unknown;
}

/** Scanner run result. **`ok:false` on scanner failure; never silently treat failed scan as success.** */
export interface ScanResult {
  readonly scanner: ScannerSource;
  /** Scanner ran successfully. If `ok:false`, NOT a clean scan. */
  readonly ok: boolean;
  readonly findings: readonly SecurityFinding[];
  /** Scanner failure reason (not silently successful). */
  readonly error?: string;
  readonly scannedAt: string;
}

export class ScannerError extends Error {
  constructor(
    readonly scanner: string,
    message: string,
  ) {
    super(`[${scanner}] ${message}`);
    this.name = "ScannerError";
  }
}

/** Scanner adapter interface. */
export interface Scanner {
  readonly name: ScannerSource;
  scan(target: string, options?: Record<string, unknown>): Promise<ScanResult>;
}

const SEVERITY_ORDER: readonly SecuritySeverity[] = [
  "critical",
  "high",
  "medium",
  "low",
  "info",
  "unknown",
];
export function severityRank(s: SecuritySeverity): number {
  const i = SEVERITY_ORDER.indexOf(s);
  return i < 0 ? SEVERITY_ORDER.length : i;
}
export function classifySeverity(
  raw: string | undefined,
  fallback: SecuritySeverity = "unknown",
): SecuritySeverity {
  const s = (raw ?? "").toLowerCase();
  if (/critical|cvss\s*9|cvss\s*10/.test(s) || s === "critical") return "critical";
  if (/high|cvss\s*[78]/.test(s) || s === "high") return "high";
  if (/medium|moderate|cvss\s*[456]/.test(s) || s === "medium" || s === "moderate") return "medium";
  if (/low|cvss\s*[123]/.test(s) || s === "low") return "low";
  if (/info|note|none/.test(s) || s === "info") return "info";
  return fallback;
}

/** Stable finding id. */
export function findingId(
  source: string,
  vulnerabilityId: string | undefined,
  affectedFile: string | undefined,
  affectedDependency: string | undefined,
  extra = "",
): string {
  return `${source}:${vulnerabilityId ?? "novuln"}:${(affectedFile ?? affectedDependency ?? "n/a").replace(/\\/g, "/")}:${extra}`
    .toLowerCase()
    .replace(/[^a-z0-9:/.-]/g, "_");
}

/** Vulnerability deduplication (stable id + key). Keep highest severity. */
export function dedupeFindings(findings: readonly SecurityFinding[]): SecurityFinding[] {
  const map = new Map<string, SecurityFinding>();
  for (const f of findings) {
    const key = f.vulnerabilityId
      ? `${f.source}:${f.vulnerabilityId}:${f.affectedDependency ?? f.affectedFile ?? ""}`
      : f.id;
    const existing = map.get(key);
    if (!existing || severityRank(f.severity) < severityRank(existing.severity)) map.set(key, f);
  }
  return [...map.values()].sort(
    (a, b) => severityRank(a.severity) - severityRank(b.severity) || a.id.localeCompare(b.id),
  );
}

/** Security report. */
export interface SecurityReport {
  readonly generatedAt: string;
  readonly scanners: readonly string[];
  readonly total: number;
  readonly bySeverity: Readonly<Record<SecuritySeverity, number>>;
  readonly findings: readonly SecurityFinding[];
  /** Scanner failures. **Not silently successful.** */
  readonly scannerFailures: readonly { readonly scanner: string; readonly error: string }[];
  readonly ok: boolean;
  readonly audit?: readonly string[];
}
export function buildReport(results: readonly ScanResult[]): SecurityReport {
  const findings = dedupeFindings(results.flatMap((r) => r.findings));
  const scannerFailures = results
    .filter((r) => !r.ok)
    .map((r) => ({ scanner: r.scanner, error: r.error ?? "scanner failed" }));
  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0, info: 0, unknown: 0 } as Record<
    SecuritySeverity,
    number
  >;
  for (const f of findings) bySeverity[f.severity]++;
  return {
    generatedAt: new Date().toISOString(),
    scanners: [...new Set(results.map((r) => r.scanner))],
    total: findings.length,
    bySeverity,
    findings,
    scannerFailures,
    ok: scannerFailures.length === 0,
  };
}

// ---- Secret-safe ----
export const SECRET_PATTERNS: readonly RegExp[] = [
  /\b(password|secret|token|api[_-]?key|authorization|credentials?|private[_-]?key)\b\s*[:=]\s*\S+/gi,
  /\bBearer\s+[A-Za-z0-9._-]+/gi,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gi,
];
export function filterSecrets(text: string): string {
  let out = text;
  for (const re of SECRET_PATTERNS) out = out.replace(re, "[redacted]");
  return out;
}
