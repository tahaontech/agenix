import { withRetry } from "./retry.mjs";

export const OFFICIAL_REGISTRY = "https://registry.npmjs.org/";

export function normalizeRegistry(url) {
  const u = String(url || OFFICIAL_REGISTRY).trim();
  return u.endsWith("/") ? u : `${u}/`;
}

export function registryUrl(env = process.env) {
  return normalizeRegistry(
    env.RELEASE_REGISTRY || env.NPM_CONFIG_REGISTRY || env.npm_config_registry || OFFICIAL_REGISTRY,
  );
}

export function authToken(env = process.env) {
  const t = env.NODE_AUTH_TOKEN || env.NPM_TOKEN || env.npm_config__authToken;
  return t && String(t).trim() !== "" ? String(t).trim() : null;
}

function packagePath(registry, name) {
  const base = normalizeRegistry(registry);
  const encodedScope = name.startsWith("@") ? `@${name.slice(1).replace("/", "%2f")}` : name;
  return `${base}${encodedScope}`;
}

export async function getPublishedVersions(name, opts = {}) {
  const registry = opts.registry ?? registryUrl();
  const token = opts.token ?? authToken();
  const fetchImpl = opts.fetchImpl ?? fetch;
  const url = packagePath(registry, name);

  const result = await withRetry(
    async () => {
      const headers = { accept: "application/vnd.npm.install-v1+json" };
      if (token) headers.authorization = `Bearer ${token}`;
      const res = await fetchImpl(url, { headers, signal: opts.signal });
      if (res.status === 404) return { published: false, versions: [] };
      const text = await res.text();
      if (res.status === 429 || (res.status >= 500 && res.status <= 599)) {
        const err = new Error(
          `registry ${res.status} for ${name}${retryAfterSuffix(res)}${text ? `: ${truncate(text)}` : ""}`,
        );
        err.status = res.status;
        err.code = res.status === 429 ? "E429" : `E${res.status}`;
        throw err;
      }
      if (!res.ok) {
        const err = new Error(`registry ${res.status} for ${name}: ${truncate(text)}`);
        err.status = res.status;
        err.code = `E${res.status}`;
        throw err;
      }
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        const err = new Error(`invalid JSON from registry for ${name}`);
        err.code = "E500";
        throw err;
      }
      const versions = json.versions ? Object.keys(json.versions) : [];
      return { published: versions.length > 0, versions };
    },
    {
      maxRetries: opts.maxRetries ?? 4,
      baseDelayMs: opts.baseDelayMs ?? 500,
      maxDelayMs: opts.maxDelayMs ?? 30_000,
      sleep: opts.sleep,
    },
  );

  return result;
}

function retryAfterSuffix(res) {
  const ra = res.headers?.get?.("retry-after");
  return ra ? ` Retry-After: ${ra}` : "";
}

function truncate(s, n = 300) {
  s = String(s);
  return s.length > n ? `${s.slice(0, n)}...` : s;
}

export async function isVersionPublished(name, version, opts = {}) {
  const { versions } = await getPublishedVersions(name, opts);
  return versions.includes(version);
}

export async function getPublishedVersionsSafe(name, opts = {}) {
  try {
    return await getPublishedVersions(name, opts);
  } catch {
    return { published: false, versions: [], error: true };
  }
}

export async function waitForPublished(name, version, opts = {}) {
  const timeoutMs = opts.timeoutMs ?? 120_000;
  const intervalMs = opts.intervalMs ?? 1000;
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const start = now();
  for (;;) {
    if (await isVersionPublished(name, version, opts)) return true;
    if (now() - start >= timeoutMs) {
      throw new Error(
        `timed out waiting for ${name}@${version} to become available in registry ${opts.registry ?? registryUrl()}`,
      );
    }
    await sleep(intervalMs);
  }
}

export function packageRegistryPath(registry, name) {
  return packagePath(registry, name);
}
