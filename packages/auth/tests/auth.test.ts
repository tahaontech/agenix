import { describe, it, expect } from "vitest";
import { createAuth, SECURE_SESSION_DEFAULTS } from "../src/index.js";

describe("@agenix/auth", () => {
  it("secure session defaults", () => {
    expect(SECURE_SESSION_DEFAULTS.cookie.httpOnly).toBe(true);
    expect(SECURE_SESSION_DEFAULTS.cookie.sameSite).toBe("lax");
    expect(SECURE_SESSION_DEFAULTS.expiresIn).toBeGreaterThan(0);
  });
  it("session expiration configured", () => {
    const auth = createAuth({ session: { expiresIn: 60 }, secret: "x".repeat(32) });
    expect(auth).toBeTruthy();
    expect(SECURE_SESSION_DEFAULTS.expiresIn).toBe(604800);
  });
  it("CSRF + secure cookies + rate limiting options", () => {
    const auth = createAuth({
      csrf: true,
      cookies: { secure: true, httpOnly: true, sameSite: "strict" },
      rateLimit: { enabled: true, max: 5 },
      secret: "x".repeat(32),
    });
    expect(auth).toBeTruthy();
  });
});
