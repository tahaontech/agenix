import { describe, expect, it } from "vitest";
import {
  assertNoServerEnvExposed,
  defineFrontendApp,
  defineFrontendRoute,
  splitPublicEnv,
} from "@agenix/frontend";

describe("@agenix/frontend", () => {
  it("registers app + typed routes", () => {
    const app = defineFrontendApp({
      name: "web",
      routes: [defineFrontendRoute({ path: "/users" })],
    });
    expect(app.name).toBe("web");
    expect(app.routes[0]?.path).toBe("/users");
  });
  it("separates server-only env from public", () => {
    const { public: pub, serverOnlyKeys } = splitPublicEnv({
      VITE_API_URL: "x",
      DATABASE_URL: "secret",
      PUBLIC_X: "1",
    });
    expect(pub).toEqual({ VITE_API_URL: "x", PUBLIC_X: "1" });
    expect(serverOnlyKeys).toEqual(["DATABASE_URL"]);
    expect(() => assertNoServerEnvExposed(["DATABASE_URL"])).toThrow();
    expect(() => assertNoServerEnvExposed(["VITE_API_URL"])).not.toThrow();
  });
});
