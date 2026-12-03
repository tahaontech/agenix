/**
 * @agenix/security-remediation — controlled remediation. **Never disable security / weaken authz / expose secrets / destructive DB / major upgrade / prod infra without approval.**
 * Modes: audit-only, assisted, automatic-safe-fix (approved ops only). Full pipeline + audit report.
 */

import type { SecurityFinding } from "@agenix/security";
import {
  type RemediationMode,
  type AutoFixOperation,
  isApprovedAutoFix,
  isNeverAuto,
  DEFAULT_POLICY,
  type SecurityPolicy,
} from "@agenix/security-policy";

export type { RemediationMode, AutoFixOperation };

/** Remediation plan. */
export interface RemediationPlan {
  readonly findingId: string;
  readonly mode: RemediationMode;
  readonly operation?: AutoFixOperation;
  readonly patch?: {
    readonly path: string;
    readonly original: string;
    readonly replacement: string;
  };
  readonly approved: boolean;
  readonly requiresApproval: boolean;
  readonly dryRun: boolean;
  readonly steps: readonly string[];
  readonly blockedReason?: string;
}

/** Remediation audit record (original state → patch → tests → rescan → regressions → report). */
export interface RemediationAudit {
  readonly findingId: string;
  readonly originalState: string;
  readonly plan: RemediationPlan;
  readonly applied: boolean;
  readonly original?: { readonly path: string; readonly content: string };
  readonly patchApplied?: { readonly path: string; readonly content: string };
  readonly testsRun?: readonly string[];
  readonly testsPassed?: boolean;
  readonly rescanned?: boolean;
  readonly rescanFindings?: readonly SecurityFinding[];
  readonly regressions?: readonly string[];
  readonly status: "audit-only" | "assisted" | "applied" | "verified" | "blocked" | "failed";
  readonly generatedAt: string;
}

/** Controlled remediation engine. */
export class RemediationEngine {
  readonly #policy: SecurityPolicy;
  constructor(policy: SecurityPolicy = DEFAULT_POLICY) {
    this.#policy = policy;
  }

  /** Plan remediation. audit-only never applies; automatic-safe-fix only approved ops + no NEVER_AUTO. */
  plan(
    finding: SecurityFinding,
    mode: RemediationMode = this.#policy.mode ?? "audit-only",
    operation?: AutoFixOperation,
    patch?: RemediationPlan["patch"],
  ): RemediationPlan {
    const blocked = operation ? isNeverAuto(operation) || !isApprovedAutoFix(operation) : false;
    const auto = mode === "automatic-safe-fix" && !blocked && operation !== undefined;
    return {
      findingId: finding.id,
      mode,
      ...(operation ? { operation } : {}),
      ...(patch ? { patch } : {}),
      approved: mode === "automatic-safe-fix" ? auto : false,
      requiresApproval:
        mode !== "automatic-safe-fix" ||
        blocked ||
        this.#policy.requireApproval.includes(operation ?? ""),
      dryRun: mode !== "automatic-safe-fix" || blocked,
      steps: [
        "Record original state",
        "Create remediation plan",
        "Apply patch (approved op only)",
        "Run relevant tests",
        "Run security scans again",
        "Check for regressions",
        "Generate audit report",
      ],
      ...(blocked
        ? {
            blockedReason: `Operation "${operation}" is not an approved automatic safe-fix; human approval required / never auto.`,
          }
        : {}),
    };
  }

  /** Guard: never auto-disable controls / weaken authz / expose secrets / destructive DB / major upgrade / prod infra. */
  assertSafe(operation: string): void {
    if (isNeverAuto(operation))
      throw new SecurityRemediationError(`Forbidden automatic operation: ${operation}`);
  }

  /**
   * Full pipeline. `applyPatch` controlled source modification (approved op + not dryRun + not audit-only).
   * Records original state; runs tests; rescans; checks regressions; audit report. **No destructive/prod/secret actions.**
   */
  async remediate(args: {
    finding: SecurityFinding;
    mode?: RemediationMode;
    operation?: AutoFixOperation;
    patch?: { path: string; original: string; replacement: string };
    applyPatch?: (patch: {
      path: string;
      original: string;
      replacement: string;
    }) => Promise<{ path: string; content: string }>;
    readOriginal?: (path: string) => Promise<string>;
    runTests?: (
      paths: readonly string[],
    ) => Promise<{ passed: boolean; output?: string; run: readonly string[] }>;
    rescan?: () => Promise<readonly SecurityFinding[]>;
  }): Promise<RemediationAudit> {
    const mode = args.mode ?? this.#policy.mode ?? "audit-only";
    const plan = this.plan(args.finding, mode, args.operation, args.patch);
    const originalState = args.patch ? args.patch.original : "";
    let original: { path: string; content: string } | undefined;
    if (args.patch && args.readOriginal) {
      try {
        original = { path: args.patch.path, content: await args.readOriginal(args.patch.path) };
      } catch {
        original = undefined;
      }
    }
    const base: RemediationAudit = {
      findingId: args.finding.id,
      originalState,
      plan,
      applied: false,
      ...(original ? { original } : {}),
      generatedAt: new Date().toISOString(),
      status: mode === "audit-only" ? "audit-only" : "assisted",
    };

    if (mode === "audit-only" || plan.dryRun || !plan.approved)
      return { ...base, status: mode === "audit-only" ? "audit-only" : "blocked" };

    // controlled source modification
    let patchApplied: { path: string; content: string } | undefined;
    if (args.patch && args.applyPatch) {
      this.assertSafe(args.operation ?? "");
      patchApplied = await args.applyPatch(args.patch);
    }
    // run relevant tests
    const tests = args.runTests
      ? await args.runTests(args.patch ? [args.patch.path] : [])
      : { passed: true, run: [] };
    // run security scans again
    const rescanFindings = args.rescan ? await args.rescan() : [];
    const rescanned = args.rescan ? true : false;
    const stillPresent = rescanFindings.some((f) => f.id === args.finding.id);
    // check for regressions
    const regressions = tests.passed ? [] : ["tests failed after patch"];
    return {
      ...base,
      applied: true,
      ...(patchApplied ? { patchApplied } : {}),
      testsRun: tests.run,
      testsPassed: tests.passed,
      rescanned,
      rescanFindings,
      regressions,
      status: tests.passed && !stillPresent ? "verified" : "failed",
    };
  }
}

export class SecurityRemediationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SecurityRemediationError";
  }
}

/** Post-fix verification. */
export function verifyFixed(
  before: SecurityFinding,
  afterRescan: readonly SecurityFinding[],
): boolean {
  return !afterRescan.some(
    (f) =>
      f.id === before.id || (f.vulnerabilityId && f.vulnerabilityId === before.vulnerabilityId),
  );
}
