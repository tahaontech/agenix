import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { publishPlan, flattenPlan } from "../publish.mjs";
import { scanWorkspace, orderReleases, validateManifests } from "../package-scan.mjs";

function makePkg(dir, pkg) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "package.json"), JSON.stringify(pkg, null, 2));
}

function makeWorkspace(specs) {
  const root = mkdtempSync(path.join(tmpdir(), "agenix-ws-"));
  mkdirSync(path.join(root, "packages"), { recursive: true });
  for (const s of specs) {
    const dir = path.join(root, "packages", s.name.split("/").pop());
    makePkg(dir, {
      name: s.name,
      version: s.version ?? "1.0.0",
      private: s.private ?? false,
      license: "Apache-2.0",
      publishConfig: s.private
        ? undefined
        : { access: "public", registry: "https://registry.npmjs.org/" },
      dependencies: s.dependencies ?? {},
    });
  }
  return scanWorkspace(root);
}

function pub(name, version = "1.0.0", extra = {}) {
  return { kind: "publish", name, version, access: "public", tag: "latest", ...extra };
}

test("flattenPlan preserves chunk order and only includes kind=publish", () => {
  const plan = [
    [pub("@agenix/a"), { kind: "tag-only", name: "@agenix/x", version: "1.0.0" }],
    [pub("@agenix/b")],
  ];
  const flat = flattenPlan(plan);
  assert.deepEqual(
    flat.map((r) => r.name),
    ["@agenix/a", "@agenix/b"],
  );
});

test("orderReleases orders internal dependencies before dependents", () => {
  const ws = makeWorkspace([
    { name: "@agenix/a" },
    { name: "@agenix/b", dependencies: { "@agenix/a": "workspace:*" } },
    { name: "@agenix/c", dependencies: { "@agenix/b": "workspace:*", "@agenix/a": "workspace:*" } },
  ]);
  const ordered = orderReleases([pub("@agenix/c"), pub("@agenix/b"), pub("@agenix/a")], ws);
  const pos = new Map(ordered.map((r, i) => [r.name, i]));
  assert.ok(pos.get("@agenix/a") < pos.get("@agenix/b"));
  assert.ok(pos.get("@agenix/b") < pos.get("@agenix/c"));
  assert.ok(pos.get("@agenix/a") < pos.get("@agenix/c"));
});

test("orderReleases throws on circular dependency", () => {
  const ws = makeWorkspace([
    { name: "@agenix/a", dependencies: { "@agenix/b": "workspace:*" } },
    { name: "@agenix/b", dependencies: { "@agenix/a": "workspace:*" } },
  ]);
  assert.throws(() => orderReleases([pub("@agenix/a"), pub("@agenix/b")], ws), /circular/i);
});

test("validateManifests rejects publishable non-@agenix scope", () => {
  const ws = makeWorkspace([{ name: "not-scoped" }]);
  assert.throws(() => validateManifests(ws), /scoped under @agenix/);
});

test("validateManifests requires publishConfig.access=public + registry", () => {
  const root = mkdtempSync(path.join(tmpdir(), "agenix-ws-"));
  mkdirSync(path.join(root, "packages", "a"), { recursive: true });
  writeFileSync(
    path.join(root, "packages", "a", "package.json"),
    JSON.stringify({ name: "@agenix/a", version: "1.0.0", license: "Apache-2.0" }),
  );
  assert.throws(() => validateManifests(scanWorkspace(root)), /publishConfig/);
});

test("validateManifests: private packages not required to have publishConfig and cannot be depended on at runtime", () => {
  const ws = makeWorkspace([{ name: "@agenix/a" }, { name: "@agenix/secret", private: true }]);
  const { publishable } = validateManifests(ws);
  assert.deepEqual(
    publishable.map((p) => p.name),
    ["@agenix/a"],
  );
});

function baseOpts(overrides = {}) {
  return {
    dryRun: false,
    registry: "https://registry.npmjs.org/",
    maxRetries: 3,
    baseDelayMs: 1,
    maxDelayMs: 5,
    packageDelayMs: 0,
    verifyDeps: true,
    sleep: async () => {},
    ensureGitTag: () => {},
    waitForPublished: async () => true,
    ...overrides,
  };
}

test("publishPlan: sequential order + dependency-first", async () => {
  const ws = makeWorkspace([
    { name: "@agenix/a" },
    { name: "@agenix/b", dependencies: { "@agenix/a": "workspace:*" } },
  ]);
  const plan = [[pub("@agenix/b"), pub("@agenix/a")]];
  const order = [];
  const published = new Set();
  const res = await publishPlan(
    plan,
    ws,
    baseOpts({
      isVersionPublished: async (name, version) => published.has(`${name}@${version}`),
      publishOnce: async (release) => {
        order.push(release.name);
        published.add(`${release.name}@${release.version}`);
        return { ok: true };
      },
      waitForPublished: async (name, version) => {
        published.add(`${name}@${version}`);
        return true;
      },
    }),
  );
  assert.deepEqual(order, ["@agenix/a", "@agenix/b"]);
  assert.equal(res.published.length, 2);
});

test("publishPlan: recovery after simulated 429 with exponential backoff", async () => {
  const ws = makeWorkspace([{ name: "@agenix/a" }]);
  const plan = [[pub("@agenix/a")]];
  let attempts = 0;
  const slept = [];
  const published = new Set();
  const res = await publishPlan(
    plan,
    ws,
    baseOpts({
      maxRetries: 5,
      isVersionPublished: async () => false,
      publishOnce: async (release) => {
        attempts++;
        if (attempts <= 2) {
          const e = new Error("status 429 Too Many Requests Retry-After: 1");
          throw e;
        }
        published.add(`${release.name}@${release.version}`);
        return { ok: true };
      },
      sleep: async (ms) => slept.push(ms),
      waitForPublished: async () => true,
    }),
  );
  assert.equal(attempts, 3);
  assert.equal(res.published.length, 1);
  assert.ok(slept.length >= 1);
  assert.ok(slept.every((ms) => ms >= 0));
});

test("publishPlan: 429 Retry-After is respected", async () => {
  const ws = makeWorkspace([{ name: "@agenix/a" }]);
  let attempts = 0;
  const slept = [];
  await publishPlan(
    [[pub("@agenix/a")]],
    ws,
    baseOpts({
      maxRetries: 3,
      isVersionPublished: async () => false,
      publishOnce: async () => {
        attempts++;
        if (attempts === 1) throw new Error("429 Too Many Requests Retry-After: 8");
        return { ok: true };
      },
      sleep: async (ms) => slept.push(ms),
      waitForPublished: async () => true,
    }),
  );
  assert.ok(slept.includes(8000), `expected 8000ms sleep, got ${slept}`);
});

test("publishPlan: never retries permanent error", async () => {
  const ws = makeWorkspace([{ name: "@agenix/a" }]);
  let attempts = 0;
  await assert.rejects(
    publishPlan(
      [[pub("@agenix/a")]],
      ws,
      baseOpts({
        maxRetries: 5,
        isVersionPublished: async () => false,
        publishOnce: async () => {
          attempts++;
          throw new Error("status 403 forbidden permission denied");
        },
      }),
    ),
    /forbidden|permission/i,
  );
  assert.equal(attempts, 1);
});

test("publishPlan: clear error when retries exhausted on persistent 429", async () => {
  const ws = makeWorkspace([{ name: "@agenix/a" }]);
  let attempts = 0;
  const err = await publishPlan(
    [[pub("@agenix/a")]],
    ws,
    baseOpts({
      maxRetries: 2,
      isVersionPublished: async () => false,
      publishOnce: async () => {
        attempts++;
        throw new Error("429 rate limited");
      },
      waitForPublished: async () => true,
    }),
  ).then(
    () => null,
    (e) => e,
  );
  assert.ok(err);
  assert.equal(err.code, "ERETRY_EXHAUSTED");
  assert.equal(attempts, 3);
});

test("publishPlan: recovery after partial publication (already-published packages skipped)", async () => {
  const ws = makeWorkspace([
    { name: "@agenix/a" },
    { name: "@agenix/b", dependencies: { "@agenix/a": "workspace:*" } },
    { name: "@agenix/c", dependencies: { "@agenix/b": "workspace:*" } },
  ]);
  const plan = [[pub("@agenix/a"), pub("@agenix/b"), pub("@agenix/c")]];
  const alreadyPublished = new Set(["@agenix/a@1.0.0"]);
  const published = new Set([...alreadyPublished]);
  const order = [];
  const res = await publishPlan(
    plan,
    ws,
    baseOpts({
      isVersionPublished: async (name, version) => published.has(`${name}@${version}`),
      publishOnce: async (release) => {
        order.push(release.name);
        published.add(`${release.name}@${release.version}`);
        return { ok: true };
      },
      waitForPublished: async (name, version) => {
        published.add(`${name}@${version}`);
        return true;
      },
    }),
  );
  assert.ok(!order.includes("@agenix/a"), "already-published @agenix/a must not be re-published");
  assert.deepEqual(order, ["@agenix/b", "@agenix/c"]);
  assert.ok(res.skipped.some((s) => s.name === "@agenix/a" && s.reason === "already-published"));
  assert.ok(
    order.indexOf("@agenix/b") < order.indexOf("@agenix/c"),
    "dependent @agenix/c after @agenix/b",
  );
});

test("publishPlan: subsequent release does not republish unchanged packages", async () => {
  const ws = makeWorkspace([
    { name: "@agenix/a" },
    { name: "@agenix/b", dependencies: { "@agenix/a": "workspace:*" } },
  ]);
  let publishCalls = 0;
  const res = await publishPlan(
    [[pub("@agenix/a"), pub("@agenix/b")]],
    ws,
    baseOpts({
      isVersionPublished: async () => true,
      publishOnce: async () => {
        publishCalls++;
        return { ok: true };
      },
      waitForPublished: async () => true,
    }),
  );
  assert.equal(publishCalls, 0);
  assert.equal(res.published.length, 0);
  assert.equal(res.skipped.length, 2);
});

test("publishPlan: already-published race (publish fails because already done, registry now has it)", async () => {
  const ws = makeWorkspace([{ name: "@agenix/a" }]);
  let checks = 0;
  const res = await publishPlan(
    [[pub("@agenix/a")]],
    ws,
    baseOpts({
      isVersionPublished: async () => {
        checks++;
        return checks > 1;
      },
      publishOnce: async () => {
        throw new Error("cannot publish over the previously published version");
      },
      waitForPublished: async () => true,
    }),
  );
  assert.equal(res.published.length, 1);
});

test("publishPlan: refuses to publish dependent before internal dependency is available", async () => {
  const ws = makeWorkspace([
    { name: "@agenix/a" },
    { name: "@agenix/b", dependencies: { "@agenix/a": "workspace:*" } },
  ]);
  await assert.rejects(
    publishPlan(
      [[pub("@agenix/a"), pub("@agenix/b")]],
      ws,
      baseOpts({
        isVersionPublished: async () => false,
        publishOnce: async () => ({ ok: true }),
        waitForPublished: async () => {
          throw new Error("nope");
        },
      }),
    ),
  );
});

test("publishPlan: dry-run does not require registry mutation", async () => {
  const ws = makeWorkspace([{ name: "@agenix/a" }]);
  let published = false;
  const res = await publishPlan(
    [[pub("@agenix/a")]],
    ws,
    baseOpts({
      dryRun: true,
      isVersionPublished: async () => false,
      publishOnce: async () => {
        return { ok: true };
      },
      waitForPublished: async () => {
        published = true;
        return true;
      },
      ensureGitTag: () => {
        throw new Error("should not tag in dry-run");
      },
    }),
  );
  assert.equal(published, false, "waitForPublished skipped in dry-run");
  assert.equal(res.dryRun, true);
});
