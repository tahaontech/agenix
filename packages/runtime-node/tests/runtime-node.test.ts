import { describe, expect, it } from "vitest";

import { createRuntime, RUNTIME_NAME, runtime } from "@agenix/runtime-node";

describe("@agenix/runtime-node", () => {
  it("reports node identity", () => {
    expect(RUNTIME_NAME).toBe("node");
    expect(createRuntime().name).toBe("node");
    expect(runtime.name).toBe("node");
  });

  it("exposes version, argv, env, cwd", () => {
    const adapter = createRuntime();
    expect(typeof adapter.version).toBe("string");
    expect(Array.isArray(adapter.argv)).toBe(true);
    expect(typeof adapter.env).toBe("object");
    expect(typeof adapter.cwd()).toBe("string");
  });
});
