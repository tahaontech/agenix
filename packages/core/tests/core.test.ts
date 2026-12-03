import { describe, expect, it } from "vitest";

import { FrameworkError } from "@agenix/core";

describe("FrameworkError", () => {
  it("defaults to a stable code and preserves cause", () => {
    const cause = new Error("root");
    const error = new FrameworkError("boom", { cause });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("FrameworkError");
    expect(error.code).toBe("FRAMEWORK_ERROR");
    expect(error.cause).toBe(cause);
  });

  it("accepts a custom code", () => {
    expect(new FrameworkError("x", { code: "E_X" }).code).toBe("E_X");
  });
});
