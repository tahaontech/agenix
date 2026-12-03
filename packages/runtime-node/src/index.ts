import process from "node:process";

import type { RuntimeAdapter } from "@agenix/core";

/** Identifier reported by `name`. */
export const RUNTIME_NAME = "node" as const;

/**
 * Create a Node.js runtime adapter implementing {@link RuntimeAdapter}.
 */
export function createRuntime(): RuntimeAdapter {
  return {
    name: RUNTIME_NAME,
    version: process.versions.node,
    argv: Object.freeze(process.argv.slice(2)),
    env: snapshotEnv(process.env),
    cwd: () => process.cwd(),
  };
}

function snapshotEnv(env: NodeJS.ProcessEnv): Record<string, string | undefined> {
  const snapshot: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(env)) {
    snapshot[key] = value;
  }
  return snapshot;
}

/** Convenience singleton adapter. */
export const runtime: RuntimeAdapter = createRuntime();
