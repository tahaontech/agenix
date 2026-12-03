import { describe, expect, it } from "vitest";

import { DiagnosticCollector, noopDiagnosticSink } from "@agenix/diagnostics";

describe("DiagnosticCollector", () => {
  it("collects diagnostics and exposes errors", () => {
    const collector = new DiagnosticCollector();
    collector.report({ severity: "warning", message: "w" });
    collector.report({ severity: "error", message: "e", code: "E", source: "test" });
    expect(collector.diagnostics).toHaveLength(2);
    expect(collector.errors).toHaveLength(1);
    expect(collector.errors[0]?.message).toBe("e");
    collector.clear();
    expect(collector.diagnostics).toHaveLength(0);
  });
});

describe("noopDiagnosticSink", () => {
  it("accepts diagnostics without effect", () => {
    expect(() => noopDiagnosticSink.report({ severity: "info", message: "x" })).not.toThrow();
  });
});
