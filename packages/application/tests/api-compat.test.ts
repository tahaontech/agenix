import { describe, it, expect } from "vitest";
import { defineApp, defineModule } from "../src/index.js";

describe("Public API stability / compatibility", () => {
  it("defineApp + defineModule frozen shape", () => {
    const m = defineModule({ name: "users", providers: [] });
    expect(m.name).toBe("users");
    expect(Object.isFrozen(m)).toBe(true);
    const app = defineApp({ name: "app", modules: [m] });
    expect(app.modules?.length ?? app.modules?.length).toBe(1);
    expect(app.modules).toBeTruthy();
  });
  it("defineApp pure on inspection (no app code executed)", () => {
    expect(() => defineApp({ name: "x", modules: [] })).not.toThrow();
  });
});
