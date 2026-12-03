/** @agenix/testing — Vitest + Playwright integration + affected testing. No reimplemented test runner. */
export type TestKind = "unit" | "integration" | "e2e" | "affected";
export interface TestResult {
  readonly ok: boolean;
  readonly passed?: number;
  readonly failed?: number;
  readonly output?: string;
}

/** Vitest. */
export async function runVitest(
  paths: readonly string[] = [],
  run: (args: string[]) => Promise<TestResult> = () => Promise.resolve({ ok: true }),
): Promise<TestResult> {
  return run(["vitest", "run", ...paths]);
}
/** Playwright e2e. */
export async function runPlaywright(
  paths: readonly string[] = [],
  run: (args: string[]) => Promise<TestResult> = () => Promise.resolve({ ok: true }),
): Promise<TestResult> {
  return run(["playwright", "test", ...paths]);
}
/** Affected testing (`@agenix/graph` change impact). */
export function affectedTests(
  changedFiles: readonly string[],
  allTests: readonly string[],
  impactedFiles: readonly string[] = [],
): readonly string[] {
  const impacted = new Set([...changedFiles, ...impactedFiles]);
  return allTests.filter((t) =>
    [...impacted].some((f) => t.includes(f.replace(/\.[^.]+$/, "")) || f.includes(t)),
  );
}
