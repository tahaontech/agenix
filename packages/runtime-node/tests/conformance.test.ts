import { describe, it, expect } from "vitest";
import { RUNTIME_NAME, createRuntime, runtime } from "../src/index.js";

describe("Node runtime conformance", () => {
  it("adapter shape + name + version", () => {
    const r = createRuntime();
    expect(r.name).toBe("node");
    expect(RUNTIME_NAME).toBe("node");
    expect(typeof r.version).toBe("string");
    expect(r.version.length).toBeGreaterThan(0);
    expect(runtime.name).toBe("node");
  });
});
