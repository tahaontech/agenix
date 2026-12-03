import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {
  getPublishedVersions,
  isVersionPublished,
  waitForPublished,
  normalizeRegistry,
} from "../registry.mjs";

function startServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () =>
      resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }),
    );
  });
}

test("normalizeRegistry adds trailing slash and requires official shape", () => {
  assert.equal(normalizeRegistry("https://registry.npmjs.org"), "https://registry.npmjs.org/");
  assert.equal(normalizeRegistry("https://registry.npmjs.org/"), "https://registry.npmjs.org/");
});

test("getPublishedVersions returns [] on 404", async () => {
  const { server, url } = await startServer((req, res) => {
    res.statusCode = 404;
    res.end("{}");
  });
  try {
    const r = await getPublishedVersions("@agenix/nope", { registry: url, sleep: async () => {} });
    assert.deepEqual(r.versions, []);
    assert.equal(r.published, false);
  } finally {
    server.close();
  }
});

test("getPublishedVersions retries 429 then succeeds (recovery after simulated 429)", async () => {
  let hits = 0;
  const { server, url } = await startServer((req, res) => {
    hits++;
    if (hits <= 2) {
      res.statusCode = 429;
      res.setHeader("retry-after", "0");
      res.end("rate limited");
      return;
    }
    res.statusCode = 200;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ name: "@agenix/a", versions: { "1.0.0": {} } }));
  });
  try {
    const r = await getPublishedVersions("@agenix/a", {
      registry: url,
      sleep: async () => {},
      baseDelayMs: 1,
    });
    assert.deepEqual(r.versions, ["1.0.0"]);
    assert.ok(hits >= 3);
  } finally {
    server.close();
  }
});

test("getPublishedVersions retries 5xx then succeeds", async () => {
  let hits = 0;
  const { server, url } = await startServer((req, res) => {
    hits++;
    if (hits === 1) {
      res.statusCode = 503;
      res.end("unavailable");
      return;
    }
    res.statusCode = 200;
    res.end(JSON.stringify({ versions: { "1.0.0": {} } }));
  });
  try {
    const r = await getPublishedVersions("@agenix/a", {
      registry: url,
      sleep: async () => {},
      baseDelayMs: 1,
    });
    assert.deepEqual(r.versions, ["1.0.0"]);
  } finally {
    server.close();
  }
});

test("getPublishedVersions does NOT retry 401", async () => {
  let hits = 0;
  const { server, url } = await startServer((req, res) => {
    hits++;
    res.statusCode = 401;
    res.end("unauthorized");
  });
  try {
    await assert.rejects(
      getPublishedVersions("@agenix/a", { registry: url, sleep: async () => {}, baseDelayMs: 1 }),
    );
    assert.equal(hits, 1);
  } finally {
    server.close();
  }
});

test("isVersionPublished", async () => {
  const { server, url } = await startServer((req, res) => {
    res.end(JSON.stringify({ versions: { "1.0.0": {}, "1.1.0": {} } }));
  });
  try {
    assert.equal(await isVersionPublished("@agenix/a", "1.0.0", { registry: url }), true);
    assert.equal(await isVersionPublished("@agenix/a", "9.9.9", { registry: url }), false);
  } finally {
    server.close();
  }
});

test("waitForPublished polls until version appears (partial-publication recovery)", async () => {
  let calls = 0;
  const { server, url } = await startServer((req, res) => {
    calls++;
    const versions = calls >= 3 ? { "1.0.0": {} } : {};
    res.end(JSON.stringify({ versions }));
  });
  try {
    const ok = await waitForPublished("@agenix/a", "1.0.0", {
      registry: url,
      intervalMs: 1,
      timeoutMs: 5000,
      sleep: async () => {},
    });
    assert.equal(ok, true);
    assert.ok(calls >= 3);
  } finally {
    server.close();
  }
});

test("waitForPublished times out clearly", async () => {
  const { server, url } = await startServer((req, res) =>
    res.end(JSON.stringify({ versions: {} })),
  );
  try {
    await assert.rejects(
      waitForPublished("@agenix/a", "1.0.0", {
        registry: url,
        intervalMs: 1,
        timeoutMs: 5,
        sleep: async () => {},
      }),
      /timed out/i,
    );
  } finally {
    server.close();
  }
});
