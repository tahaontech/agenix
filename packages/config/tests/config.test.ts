import { describe, expect, it } from "vitest";

import { defineConfig, mergeConfig, resolveConfig } from "@agenix/config";

describe("mergeConfig", () => {
  it("deep merges objects, replaces arrays and scalars, later wins", () => {
    const merged = mergeConfig(
      { a: 1, nested: { x: 1, y: 2 }, list: [1, 2], keep: true },
      { nested: { y: 3, z: 4 }, list: [9], b: "x" },
    );
    expect(merged).toEqual({ a: 1, nested: { x: 1, y: 3, z: 4 }, list: [9], keep: true, b: "x" });
  });
});

describe("resolveConfig", () => {
  it("loads sources in order", async () => {
    const merged = await resolveConfig([
      { name: "defaults", load: () => ({ a: 1, b: 1 }) },
      { name: "env", load: () => Promise.resolve({ b: 2 }) },
    ]);
    expect(merged).toEqual({ a: 1, b: 2 });
  });
});

describe("defineConfig", () => {
  it("is an identity helper", () => {
    expect(defineConfig({ a: 1 })).toEqual({ a: 1 });
  });
});
