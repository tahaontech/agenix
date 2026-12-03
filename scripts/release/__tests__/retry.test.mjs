import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyPublishFailure,
  parseRetryAfter,
  extractRetryAfter,
  extractHttpStatus,
  computeBackoffMs,
  computeDelayMs,
  withRetry,
  isAlreadyPublishedError,
  DEFAULT_MAX_RETRIES,
} from "../retry.mjs";

const noopSleep = async () => {};

test("429 is retryable (multiple shapes)", () => {
  for (const text of [
    "status 429 Too Many Requests",
    "ERR_PNPM_FAILED_TO_PUBLISH ... status 429",
    "E429: rate limited exceeded",
    "Could not publish, as user undefined: rate limited exceeded",
    "ERR_PNPM_FETCH_429 429 Too Many Requests",
    "npm error 429 Too Many Requests",
  ]) {
    const info = classifyPublishFailure(new Error(text));
    assert.equal(info.retryable, true, text);
    assert.equal(info.permanent, false, text);
  }
});

test("rate-limit wording is retryable", () => {
  for (const text of [
    "rate limited exceeded",
    "Rate limit exceeded",
    "Too Many Requests",
    "slow down",
    "rate-limited",
  ]) {
    assert.equal(classifyPublishFailure(new Error(text)).retryable, true, text);
  }
});

test("transient 5xx is retryable", () => {
  for (const text of [
    "status 500 Internal Server Error",
    "502 Bad Gateway",
    "503 Service Unavailable",
    "504 Gateway Timeout",
    "ERR_PNPM_FETCH_503",
    "E500",
    "socket hang up",
    "ECONNRESET",
    "ETIMEDOUT",
    "EAI_AGAIN",
    "fetch failed",
    "network error",
    "service unavailable",
  ]) {
    assert.equal(classifyPublishFailure(new Error(text)).retryable, true, text);
  }
});

test("permanent errors are NOT retryable", () => {
  for (const text of [
    "ENEEDAUTH This command requires you to be logged in",
    "status 401 Unauthorized",
    "E401",
    "403 Forbidden",
    "E403",
    "permission denied",
    "not authorized",
    "access denied",
    "not allowed to publish",
    "you do not have permission",
    "invalid token",
    "token expired",
    "EPUBLISHCONFLICT",
    "E409 Conflict",
    "status 409",
    "cannot publish over the previously published version",
    "previously published version",
    "invalid package name",
    "invalid version",
    "EPUBLISHVALIDATION",
    "422 Unprocessable Entity",
  ]) {
    const info = classifyPublishFailure(new Error(text));
    assert.equal(info.retryable, false, text);
  }
});

test("already-published is its own non-retryable kind", () => {
  for (const text of [
    "cannot publish over the previously published version",
    "EPUBLISHCONFLICT cannot publish over",
    "already published",
    "E409 Conflict: already published",
  ]) {
    assert.equal(isAlreadyPublishedError(text), true, text);
    const info = classifyPublishFailure(new Error(text));
    assert.equal(info.kind, "already-published", text);
    assert.equal(info.retryable, false, text);
  }
});

test("unknown errors are treated as permanent (do not retry)", () => {
  const info = classifyPublishFailure(new Error("something weird happened"));
  assert.equal(info.retryable, false);
  assert.equal(info.permanent, true);
});

test("extractHttpStatus pulls numeric status", () => {
  assert.equal(extractHttpStatus("status 429 Too Many Requests"), 429);
  assert.equal(extractHttpStatus("ERR_PNPM_FETCH_503"), 503);
  assert.equal(extractHttpStatus("E401"), 401);
  assert.equal(extractHttpStatus("nothing here"), null);
});

test("parseRetryAfter handles seconds, decimals, ms, and HTTP-date", () => {
  assert.equal(parseRetryAfter("0"), 0);
  assert.equal(parseRetryAfter("2"), 2000);
  assert.equal(parseRetryAfter("1.5"), 1500);
  assert.equal(parseRetryAfter("250ms"), 250);
  const now = Date.parse("Wed, 21 Oct 2015 07:28:00 GMT");
  assert.equal(parseRetryAfter("Wed, 21 Oct 2015 07:28:05 GMT", now), 5000);
  assert.equal(parseRetryAfter("Wed, 21 Oct 2015 07:27:00 GMT", now), 0);
  assert.equal(parseRetryAfter("garbage"), null);
  assert.equal(parseRetryAfter(""), null);
  assert.equal(parseRetryAfter(null), null);
});

test("extractRetryAfter from headers and json", () => {
  assert.equal(extractRetryAfter("Retry-After: 3"), 3000);
  assert.equal(extractRetryAfter("retry-after: 4"), 4000);
  assert.equal(extractRetryAfter('{"error":{"message":"429","retryAfter":7}}'), 7000);
  assert.equal(extractRetryAfter('"retry-after": 9'), 9000);
  assert.equal(extractRetryAfter("no header"), null);
});

test("computeBackoffMs: exponential, full jitter, capped, injectable random", () => {
  const max = 60_000;
  const base = 1000;
  assert.equal(
    computeBackoffMs(0, base, max, () => 1),
    1000,
  );
  assert.equal(
    computeBackoffMs(1, base, max, () => 1),
    2000,
  );
  assert.equal(
    computeBackoffMs(2, base, max, () => 1),
    4000,
  );
  assert.equal(
    computeBackoffMs(3, base, max, () => 1),
    8000,
  );
  assert.equal(
    computeBackoffMs(0, base, max, () => 0),
    0,
  );
  assert.equal(
    computeBackoffMs(99, base, max, () => 1),
    max,
  );
  for (let attempt = 0; attempt < 8; attempt++) {
    const v = computeBackoffMs(attempt, base, max, Math.random);
    assert.ok(v >= 0 && v <= max);
  }
});

test("computeDelayMs respects Retry-After over computed backoff", () => {
  assert.equal(computeDelayMs(0, { baseDelayMs: 1000, retryAfterMs: 5000, random: () => 1 }), 5000);
  assert.equal(
    computeDelayMs(3, { baseDelayMs: 1000, maxDelayMs: 60_000, retryAfterMs: 0, random: () => 1 }),
    0,
  );
  assert.equal(
    computeDelayMs(2, {
      baseDelayMs: 1000,
      maxDelayMs: 60_000,
      retryAfterMs: null,
      random: () => 1,
    }),
    4000,
  );
});

test("withRetry: retries retryable then succeeds", async () => {
  let calls = 0;
  const slept = [];
  const result = await withRetry(
    async () => {
      calls++;
      if (calls < 3) throw new Error("status 429 Too Many Requests");
      return "ok";
    },
    { sleep: async (ms) => slept.push(ms), random: () => 0.5, baseDelayMs: 1000 },
  );
  assert.equal(result, "ok");
  assert.equal(calls, 3);
  assert.equal(slept.length, 2);
});

test("withRetry: does NOT retry permanent errors", async () => {
  let calls = 0;
  await assert.rejects(
    withRetry(
      async () => {
        calls++;
        throw new Error("status 403 forbidden permission denied");
      },
      { sleep: noopSleep, maxRetries: 5 },
    ),
    /forbidden|permission/i,
  );
  assert.equal(calls, 1);
});

test("withRetry: does NOT retry invalid credentials", async () => {
  let calls = 0;
  await assert.rejects(
    withRetry(
      async () => {
        calls++;
        throw new Error("ENEEDAUTH not logged in");
      },
      { sleep: noopSleep, maxRetries: 5 },
    ),
  );
  assert.equal(calls, 1);
});

test("withRetry: maxRetries exhausted -> clear ERETRY_EXHAUSTED", async () => {
  let calls = 0;
  const err = await withRetry(
    async () => {
      calls++;
      throw new Error("status 429 rate limited");
    },
    { sleep: noopSleep, maxRetries: 3 },
  ).then(
    () => null,
    (e) => e,
  );
  assert.ok(err);
  assert.equal(err.code, "ERETRY_EXHAUSTED");
  assert.match(err.message, /retries exhausted/i);
  assert.equal(calls, 4);
});

test("withRetry: retry count respects Retry-After", async () => {
  const slept = [];
  let calls = 0;
  await withRetry(
    async () => {
      calls++;
      if (calls === 1) throw new Error("429 Too Many Requests Retry-After: 12");
      return 1;
    },
    { sleep: async (ms) => slept.push(ms), baseDelayMs: 1000, random: () => 1 },
  );
  assert.equal(slept[0], 12_000);
});

test("DEFAULT_MAX_RETRIES is a small positive integer", () => {
  assert.ok(
    Number.isInteger(DEFAULT_MAX_RETRIES) && DEFAULT_MAX_RETRIES >= 1 && DEFAULT_MAX_RETRIES <= 10,
  );
});
