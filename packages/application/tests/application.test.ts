import { describe, expect, it } from "vitest";

import { createApplication } from "@agenix/application";
import { DiagnosticCollector } from "@agenix/diagnostics";

describe("createApplication", () => {
  it("composes container + diagnostics and runs lifecycle", async () => {
    const diagnostics = new DiagnosticCollector();
    const app = createApplication({ name: "test", diagnostics, config: { a: 1 } });
    expect(app.name).toBe("test");
    expect(app.state).toBe("created");
    expect(app.config).toEqual({ a: 1 });
    await app.start();
    expect(app.state).toBe("started");
    await app.stop();
    expect(app.state).toBe("stopped");
    app.diagnostics.report({ severity: "info", message: "hi" });
    expect(diagnostics.diagnostics).toHaveLength(1);
  });
});
