/** @agenix/devtools — inspection + graph + doctor. Reuses `@agenix/agent-mcp`, `@agenix/compiler`, `@agenix/graph`. No duplication. */
export interface DoctorCheck {
  readonly name: string;
  readonly ok: boolean;
  readonly message?: string;
}
export interface DoctorReport {
  readonly ok: boolean;
  readonly checks: readonly DoctorCheck[];
}
export function renderJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
}
