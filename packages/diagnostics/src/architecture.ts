/** Milestone 6 structured architecture diagnostics. */
export interface ArchitectureDiagnostic {
  readonly severity: "error" | "warning" | "info" | "hint";
  readonly code: string;
  readonly message: string;
  readonly nodeId?: string;
  readonly sourceFile?: string;
  readonly related?: readonly string[];
}
export type DiagnosticCode =
  | "CYCLE_DETECTED"
  | "ORPHAN_NODE"
  | "MISSING_PROVIDER"
  | "BOUNDARY_VIOLATION"
  | "BROKEN_CONTRACT"
  | "UNUSED_CONTRACT"
  | "UNKNOWN_MODEL_RELATION"
  | "FRONTEND_BACKEND_MISMATCH"
  | "SOURCE_NOT_FOUND"
  | "INCREMENTAL_STALE";
export const ARCHITECTURE_DIAGNOSTIC_CODES: readonly DiagnosticCode[] = [
  "CYCLE_DETECTED",
  "ORPHAN_NODE",
  "MISSING_PROVIDER",
  "BOUNDARY_VIOLATION",
  "BROKEN_CONTRACT",
  "UNUSED_CONTRACT",
  "UNKNOWN_MODEL_RELATION",
  "FRONTEND_BACKEND_MISMATCH",
  "SOURCE_NOT_FOUND",
  "INCREMENTAL_STALE",
];
