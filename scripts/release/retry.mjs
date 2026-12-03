export const DEFAULT_MAX_RETRIES = 5;
export const DEFAULT_BASE_DELAY_MS = 1000;
export const DEFAULT_MAX_DELAY_MS = 60_000;
export const OFFICIAL_REGISTRY = "https://registry.npmjs.org/";

const ALREADY_PUBLISHED_RE =
  /(cannot publish over(?: the previously published)?|previously published version|already published|EPUBLISHCONFLICT|\bE409\b|\b409\b.*conflict|Cannot stage previously published version)/i;

const PERMANENT_RE =
  /(\bENEEDAUTH\b|\bE401\b|\b401\b|unauthorized|not logged in|need auth|authentication (?:failed|required)|invalid token|token (?:is )?(?:invalid|expired|revoked)|\bE403\b|\b403\b|forbidden|permission denied|not authorized|access denied|not allowed to publish|you do not have permission|insufficient (?:permissions|scope)|\bEPUBLISHCONFLICT\b|\bE409\b|\b409\b|cannot publish over|previously published|already published|\bEPUBLISHVALIDATION\b|\bEINVALID\b|invalid (?:package )?name|invalid version|\bE404\b|\b422\b|\bEUNKNOWN\b.*\b4\d\d\b)/i;

const RETRYABLE_RE =
  /(\bE429\b|\b429\b|too many requests|rate.?limit(?:ed|ing)?|retry-after|slow down|\bE5\d\d\b|\b5\d\d\b|internal server error|bad gateway|service unavailable|gateway timeout|temporarily unavailable|\bECONNRESET\b|\bECONNREFUSED\b|\bETIMEDOUT\b|\bEAI_AGAIN\b|\bENOTFOUND\b|\bEPIPE\b|\bECONNABORTED\b|socket hang up|network error|network request failed|fetch failed|\btimeout\b|temporarily|ERR_PNPM_FETCH_5\d\d|ERR_PNPM_FETCH_429|EPROTO|EHOSTUNREACH|ENETUNREACH)/i;

const RATE_LIMIT_RE = /(\b429\b|too many requests|rate.?limit(?:ed|ing)?|retry-after)/i;

export function errorText(err) {
  if (err == null) return "";
  if (typeof err === "string") return err;
  const parts = [];
  if (err.message) parts.push(String(err.message));
  if (err.code) parts.push(String(err.code));
  if (err.stderr) parts.push(String(err.stderr));
  if (err.stdout) parts.push(String(err.stdout));
  if (err.output && Array.isArray(err.output))
    parts.push(err.output.filter(Boolean).map(String).join("\n"));
  if (err.cause) parts.push(errorText(err.cause));
  return parts.join("\n");
}

export function extractHttpStatus(text) {
  if (!text) return null;
  const s = String(text);
  const explicit = [
    ...s.matchAll(
      /(?:status(?:\s*code)?|ERR_PNPM_FETCH_|\bE|HTTP[/ ]?\d?\s*)\s*[:=]?\s*(4\d\d|5\d\d)\b/gi,
    ),
  ];
  for (const m of explicit) return Number(m[1]);
  const pnpm = /ERR_PNPM_FETCH_(4\d\d|5\d\d)/i.exec(s);
  if (pnpm) return Number(pnpm[1]);
  const eCode = /\bE(4\d\d|5\d\d)\b/.exec(s);
  if (eCode) return Number(eCode[1]);
  const bare = /\b(4\d\d|5\d\d)\b/.exec(s);
  if (bare) return Number(bare[1]);
  return null;
}

export function parseRetryAfter(value, nowMs = Date.now()) {
  if (value == null) return null;
  const s = String(value)
    .trim()
    .replace(/^["']|["']$/g, "");
  if (s === "") return null;
  if (/^\d+$/.test(s)) return Number(s) * 1000;
  if (/^\d+\.\d+$/.test(s)) return Math.round(Number(s) * 1000);
  const msMatch = /^(\d+)\s*ms$/i.exec(s);
  if (msMatch) return Number(msMatch[1]);
  const t = Date.parse(s);
  if (!Number.isNaN(t)) return Math.max(0, t - nowMs);
  return null;
}

export function extractRetryAfter(text) {
  if (!text) return null;
  const s = String(text);
  const header = /retry-after\s*[:=]\s*"?([^\s",;}]+)/i.exec(s);
  if (header) {
    const v = parseRetryAfter(header[1]);
    if (v != null) return v;
  }
  const json = /"(?:retryAfter|retry_after|retry-after)"\s*:\s*"?(\d+(?:\.\d+)?)"?/i.exec(s);
  if (json) return parseRetryAfter(json[1]);
  return null;
}

export function isAlreadyPublishedError(text) {
  return ALREADY_PUBLISHED_RE.test(String(text ?? ""));
}

export function isRateLimitError(text) {
  return RATE_LIMIT_RE.test(String(text ?? ""));
}

export function classifyPublishFailure(err) {
  const text = errorText(err);
  const status = extractHttpStatus(text);
  const retryAfterMs = extractRetryAfter(text);

  if (isAlreadyPublishedError(text)) {
    return {
      kind: "already-published",
      retryable: false,
      permanent: false,
      status,
      retryAfterMs,
      text,
    };
  }

  const statusRetryable = status === 429 || (status != null && status >= 500 && status <= 599);
  const statusPermanent = status != null && status >= 400 && status < 500 && status !== 429;

  if (status === 429 || isRateLimitError(text)) {
    return {
      kind: "retryable",
      retryable: true,
      permanent: false,
      status: status ?? 429,
      retryAfterMs,
      rateLimited: true,
      text,
    };
  }
  if (statusRetryable) {
    return { kind: "retryable", retryable: true, permanent: false, status, retryAfterMs, text };
  }
  if (statusPermanent || PERMANENT_RE.test(text)) {
    return { kind: "permanent", retryable: false, permanent: true, status, retryAfterMs, text };
  }
  if (RETRYABLE_RE.test(text)) {
    return { kind: "retryable", retryable: true, permanent: false, status, retryAfterMs, text };
  }
  return { kind: "permanent", retryable: false, permanent: true, status, retryAfterMs, text };
}

export function computeBackoffMs(
  attempt,
  baseDelayMs = DEFAULT_BASE_DELAY_MS,
  maxDelayMs = DEFAULT_MAX_DELAY_MS,
  random = Math.random,
) {
  const exp = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
  const jitter = random() * exp;
  return Math.floor(jitter);
}

export function computeDelayMs(attempt, opts = {}) {
  const baseDelayMs = opts.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const maxDelayMs = opts.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
  const random = opts.random ?? Math.random;
  const retryAfterMs = opts.retryAfterMs;
  if (retryAfterMs != null && Number.isFinite(retryAfterMs) && retryAfterMs >= 0) {
    return Math.floor(retryAfterMs);
  }
  return computeBackoffMs(attempt, baseDelayMs, maxDelayMs, random);
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function withRetry(fn, opts = {}) {
  const maxRetries = opts.maxRetries ?? DEFAULT_MAX_RETRIES;
  const sleep = opts.sleep ?? defaultSleep;
  const onRetry = opts.onRetry;
  let lastError;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      const info = classifyPublishFailure(err);
      const isLast = attempt >= maxRetries;
      if (!info.retryable || isLast) {
        if (info.retryable && isLast) {
          const wrapped = new Error(
            `Publish retries exhausted after ${maxRetries + 1} attempts (last error: ${errorText(err) || String(err)})`,
            { cause: err },
          );
          wrapped.code = "ERETRY_EXHAUSTED";
          wrapped.cause = err;
          throw wrapped;
        }
        throw err;
      }
      const delayMs = computeDelayMs(attempt, { ...opts, retryAfterMs: info.retryAfterMs });
      if (onRetry) {
        await onRetry({ attempt: attempt + 1, maxRetries, delayMs, error: err, ...info });
      }
      await sleep(delayMs);
    }
  }
  throw lastError;
}
