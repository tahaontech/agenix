import { describe, it, expect } from "vitest";
import {
  CLI_COMMANDS,
  emit,
  EXIT_OK,
  EXIT_ERROR,
  EXIT_SECURITY,
  EXIT_SCANNER,
  createFrameworkCli,
} from "../src/index.js";

describe("@agenix/cli unified CLI", () => {
  it("13 commands", () => {
    expect(CLI_COMMANDS.length).toBe(14);
    for (const c of [
      "new",
      "init",
      "dev",
      "build",
      "start",
      "generate",
      "inspect",
      "graph",
      "check",
      "test",
      "db",
      "agent",
      "security",
      "doctor",
    ])
      expect(CLI_COMMANDS).toContain(c);
  });
  it("citty command tree", () => {
    const cmd = createFrameworkCli();
    expect(cmd).toBeTruthy();
  });
  it("machine-readable JSON stable + parseable", () => {
    let out = "";
    const orig = process.stdout.write.bind(process.stdout);
    (process.stdout as { write: (s: string) => boolean }).write = (s: string) => {
      out += s;
      return true;
    };
    try {
      emit({ ok: true, code: "OK", data: { a: 1 } }, true);
      emit({ ok: false, code: "BUILD_FAILED", message: "x" }, true);
    } finally {
      (process.stdout as { write: typeof orig }).write = orig;
    }
    const lines = out.trim().split("\n");
    expect(JSON.parse(lines[0] ?? "{}")).toEqual({ ok: true, code: "OK", data: { a: 1 } });
    expect(JSON.parse(lines[1] ?? "{}")).toEqual({ ok: false, code: "BUILD_FAILED", message: "x" });
  });
  it("consistent diagnostic codes + process exit codes", () => {
    expect(emit({ ok: true, code: "OK" }, true)).toBe(EXIT_OK);
    expect(emit({ ok: false, code: "CHECK_FAILED" }, true)).toBe(EXIT_ERROR);
    expect(emit({ ok: false, code: "SECURITY_FINDINGS" }, true)).toBe(EXIT_SECURITY);
    expect(emit({ ok: false, code: "SCANNER_FAILURE" }, true)).toBe(EXIT_SCANNER);
  });
});
