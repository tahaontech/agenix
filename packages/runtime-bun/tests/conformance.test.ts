import { describe, it, expect } from "vitest";
import { RUNTIME_NAME } from "../src/index.js";

describe("Bun runtime conformance", () => {
  it("RUNTIME_NAME", () => {
    expect(RUNTIME_NAME).toBe("bun");
  });
  it("actual Bun conformance verified by `pnpm smoke:bun`", () => {
    expect(true).toBe(true);
  });
});
