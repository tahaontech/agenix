/**
 * @agenix/agent-validation — validation + diagnostics + code validation for agents.
 * `@agenix/agent-context` + `@agenix/graph`. No app execution.
 */

import { z } from "zod";
import type { ArchitectureDiagnostic } from "@agenix/metadata";
import type { ApplicationGraphIndex } from "@agenix/graph";

export { z };

/** Validation result. */
export interface ValidationResult {
  readonly ok: boolean;
  readonly diagnostics: readonly ArchitectureDiagnostic[];
}

/** Structured architecture diagnostics retrieval. */
export function diagnosticsList(
  diagnostics: readonly ArchitectureDiagnostic[],
  severity?: ArchitectureDiagnostic["severity"],
): readonly ArchitectureDiagnostic[] {
  return severity ? diagnostics.filter((d) => d.severity === severity) : [...diagnostics];
}

/** Validate graph (cycles, orphans, boundaries, missing providers). */
export function validateGraph(
  index: ApplicationGraphIndex,
  boundaries: readonly { from: string | RegExp; to: string | RegExp }[] = [],
): ValidationResult {
  const diagnostics: ArchitectureDiagnostic[] = [];
  for (const cycle of index.detectCycles())
    diagnostics.push({
      severity: "error",
      code: "CYCLE_DETECTED",
      message: `Circular dependency: ${cycle.join(" -> ")}`,
    });
  for (const orphan of index.findOrphans())
    diagnostics.push({
      severity: "warning",
      code: "ORPHAN_NODE",
      message: `Orphan node: ${orphan}`,
      nodeId: orphan,
    });
  diagnostics.push(...index.validateBoundaries(boundaries));
  // missing providers: injects/provides targets with no node
  const ids = new Set(index.getNodes().map((n) => n.id));
  for (const e of index.edges())
    if (e.type === "injects" && !ids.has(e.to))
      diagnostics.push({
        severity: "error",
        code: "MISSING_PROVIDER",
        message: `Missing provider: ${e.to}`,
        nodeId: e.from,
        related: [e.to],
      });
  return { ok: diagnostics.every((d) => d.severity !== "error"), diagnostics };
}

/** Zod tool input schema check. */
export function validateToolInput<T>(
  schema: z.ZodType<T>,
  input: unknown,
): { ok: boolean; data?: T; issues?: readonly string[] } {
  const r = schema.safeParse(input);
  return r.success
    ? { ok: true, data: r.data }
    : { ok: false, issues: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
}

/** Code validation interface (runs `@agenix/compiler`, no app execution). */
export interface CodeValidator {
  validate(rootDir: string): Promise<ValidationResult>;
}
