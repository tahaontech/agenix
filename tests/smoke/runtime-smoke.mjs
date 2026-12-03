/**
 * Minimal runtime smoke test. Run identically on Node.js and Bun:
 *   node tests/smoke/runtime-smoke.mjs
 *   bun  tests/smoke/runtime-smoke.mjs
 *
 * No runtime-specific APIs are used by this test itself.
 */

function assert(condition, message) {
  if (!condition) {
    throw new Error(`smoke test failed: ${message}`);
  }
}

const isBun = typeof globalThis.Bun !== "undefined";
const expectedRuntime = isBun ? "bun" : "node";
const adapterPackage = isBun ? "@agenix/runtime-bun" : "@agenix/runtime-node";

// 1. Runtime-neutral core behaves identically on both runtimes.
const core = await import("@agenix/core");
const error = new core.FrameworkError("boom", { code: "E_BOOM" });
assert(error instanceof Error, "FrameworkError extends Error");
assert(error.name === "FrameworkError", "FrameworkError name");
assert(error.code === "E_BOOM", "FrameworkError code");

// 2. Runtime-neutral application composition works identically.
const appModule = await import("@agenix/application");
const app = appModule.createApplication({ name: "smoke" });
assert(app.name === "smoke", "application name");
assert(app.state === "created", "application initial state");
await app.start();
assert(app.state === "started", "application started");
await app.stop();
assert(app.state === "stopped", "application stopped");

// 2b. Milestone 2 application engine: modules + DI + config + diagnostics (identical on both runtimes).
const di = await import("@agenix/di");
const config = await import("@agenix/config");
const diagnostics = await import("@agenix/diagnostics");

const SvcToken = di.token("smokeService");
class SmokeService {
  hi() {
    return "hi";
  }
}
const mod = appModule.defineModule({
  name: "smoke",
  providers: [di.classProvider(SvcToken, SmokeService)],
  exports: [SvcToken],
});
const m2 = appModule.createApplication(appModule.defineApp({ name: "smoke2", modules: [mod] }));
await m2.start();
assert(m2.resolve(SvcToken).hi() === "hi", "cross-module DI + provider");
assert(typeof m2.createRequestScope === "function", "request scope");
await m2.shutdown();

assert(config.mergeConfig({ a: 1, n: { x: 1 } }, { n: { y: 2 } }).n.y === 2, "config merge");
const cfgSchema = config.z.object({ port: config.z.number().int().positive() });
assert(config.validateConfig(cfgSchema, { port: 1 }).port === 1, "zod config validation");

const collector = new diagnostics.DiagnosticCollector();
collector.report({ severity: "info", message: "x" });
assert(collector.diagnostics.length === 1, "diagnostic sink");
assert(typeof diagnostics.createLogger === "function", "pino logger");

// 3. The runtime adapter exposes the identical public interface on both runtimes.
const adapterModule = await import(adapterPackage);
assert(adapterModule.RUNTIME_NAME === expectedRuntime, `RUNTIME_NAME === ${expectedRuntime}`);
assert(typeof adapterModule.createRuntime === "function", "createRuntime exported");
assert(
  typeof adapterModule.runtime === "object" && adapterModule.runtime !== null,
  "runtime singleton exported",
);

const EXPECTED_KEYS = ["argv", "cwd", "env", "name", "version"];
const adapter = adapterModule.createRuntime();
const keys = Object.keys(adapter).sort();
assert(
  JSON.stringify(keys) === JSON.stringify(EXPECTED_KEYS),
  `adapter keys ${keys.join(",")} === ${EXPECTED_KEYS.join(",")}`,
);

assert(adapter.name === expectedRuntime, `adapter.name === ${expectedRuntime}`);
assert(
  typeof adapter.version === "string" && adapter.version.length > 0,
  "adapter.version non-empty string",
);
assert(Array.isArray(adapter.argv), "adapter.argv is array");
assert(typeof adapter.env === "object" && adapter.env !== null, "adapter.env is object");
assert(typeof adapter.cwd === "function", "adapter.cwd is function");
assert(typeof adapter.cwd() === "string", "adapter.cwd() returns string");

// 4. Singleton mirrors a fresh adapter's public shape.
assert(
  JSON.stringify(Object.keys(adapterModule.runtime).sort()) === JSON.stringify(EXPECTED_KEYS),
  "singleton keys match",
);

console.log(
  `smoke ok: runtime=${adapter.name} version=${adapter.version} adapter=${adapterPackage}`,
);
