import { describe, expect, it } from "vitest";

import { createRuntime, RUNTIME_NAME, runtime } from "@agenix/runtime-bun";

// This package is only executable under Bun; under Node (plain `vitest run`)
// the tests are skipped. Runtime correctness is also covered by the shared
// smoke test executed with `bun`.
const hasBun = typeof Bun !== "undefined";

describe.runIf(hasBun)("@agenix/runtime-bun", () => {
  it("reports bun identity", () => {
    expect(RUNTIME_NAME).toBe("bun");
    expect(createRuntime().name).toBe("bun");
    expect(runtime.name).toBe("bun");
  });

  it("exposes version, argv, env, cwd", () => {
    const adapter = createRuntime();
    expect(typeof adapter.version).toBe("string");
    expect(Array.isArray(adapter.argv)).toBe(true);
    expect(typeof adapter.env).toBe("object");
    expect(typeof adapter.cwd()).toBe("string");
  });
});

it("RUNTIME_NAME is bun", () => {
  expect(RUNTIME_NAME).toBe("bun");
});
