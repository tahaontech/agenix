import process from "node:process";

import type { RuntimeAdapter } from "@agenix/core";

/** Identifier reported by `name`. */
export const RUNTIME_NAME = "bun" as const;

interface BunGlobal {
  readonly version: string;
  readonly argv: string[];
  readonly env: Record<string, string | undefined>;
}

function bun(): BunGlobal {
  const runtime = (globalThis as { Bun?: BunGlobal }).Bun;
  if (runtime === undefined) {
    throw new Error("@agenix/runtime-bun can only create a runtime under Bun 1.4");
  }
  return runtime;
}

/**
 * Create a Bun runtime adapter implementing {@link RuntimeAdapter}.
 *
 * Public shape is identical to `@agenix/runtime-node`. Runtime-specific
 * globals are read lazily so importing this package never throws.
 */
export function createRuntime(): RuntimeAdapter {
  const runtime = bun();
  return {
    name: RUNTIME_NAME,
    version: runtime.version,
    argv: Object.freeze(runtime.argv.slice(2)),
    env: snapshotEnv(runtime.env),
    cwd: () => process.cwd(),
  };
}

function snapshotEnv(env: Record<string, string | undefined>): Record<string, string | undefined> {
  const snapshot: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(env)) {
    snapshot[key] = value;
  }
  return snapshot;
}

/**
 * Convenience singleton adapter. Accessing runtime values requires Bun.
 * Shape is identical to `@agenix/runtime-node`'s `runtime`.
 */
export const runtime: RuntimeAdapter = {
  name: RUNTIME_NAME,
  get version() {
    return bun().version;
  },
  get argv() {
    return Object.freeze(bun().argv.slice(2));
  },
  get env() {
    return snapshotEnv(bun().env);
  },
  cwd: () => process.cwd(),
};
