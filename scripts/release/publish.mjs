import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  OFFICIAL_REGISTRY,
  normalizeRegistry,
  registryUrl,
  isVersionPublished,
  waitForPublished,
} from "./registry.mjs";
import {
  classifyPublishFailure,
  errorText,
  isAlreadyPublishedError,
  withRetry,
  DEFAULT_MAX_RETRIES,
  DEFAULT_BASE_DELAY_MS,
  DEFAULT_MAX_DELAY_MS,
} from "./retry.mjs";
import {
  scanWorkspace,
  validateManifests,
  orderReleases,
  internalDependencyVersions,
} from "./package-scan.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const CHANGESET_BIN = path.join(REPO_ROOT, "node_modules", "@changesets", "cli", "bin.js");
const IS_WIN = process.platform === "win32";

export function log(...args) {
  process.stderr.write(`[release] ${args.join(" ")}\n`);
}

function envInt(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

function envFlag(name, ...aliases) {
  const names = [name, ...aliases];
  for (const n of names) {
    for (const key of [n, n.toLowerCase()]) {
      const v = process.env[key];
      if (v != null && v !== "" && !/^(0|false|no|off)$/i.test(v)) return true;
    }
  }
  return process.argv.includes(
    `--${name
      .replace(/^RELEASE_/, "")
      .toLowerCase()
      .replace(/_/g, "-")}`,
  );
}

function quoteWinArg(a) {
  a = String(a);
  if (a === "") return '""';
  if (!/[\s"&|<>^()%!]/.test(a)) return a;
  return `"${a.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, "$1$1")}"`;
}

export function spawnCmd(cmd, args, opts = {}) {
  const cwd = opts.cwd ?? REPO_ROOT;
  const env = { ...process.env, ...(opts.env || {}) };
  const base = {
    cwd,
    encoding: "utf8",
    env,
    maxBuffer: 64 * 1024 * 1024,
    stdio: opts.stdio ?? "pipe",
  };

  let result;
  if (IS_WIN && opts.shell !== false) {
    const line = [quoteWinArg(cmd), ...args.map(quoteWinArg)].join(" ");
    result = spawnSync(line, { ...base, shell: true, windowsVerbatimArguments: false });
  } else {
    result = spawnSync(cmd, args, { ...base, shell: false });
  }

  return {
    exitCode: result.status ?? (result.error ? 1 : 0),
    stdout: result.stdout || "",
    stderr: result.stderr || "",
    error: result.error || null,
  };
}

export function spawnNode(args, opts = {}) {
  return spawnCmd(process.execPath, args, { ...opts, shell: false });
}

export class PublishError extends Error {
  constructor(message, info = {}) {
    super(message);
    this.name = "PublishError";
    this.code = info.code ?? null;
    this.exitCode = info.exitCode ?? null;
    this.stdout = info.stdout ?? "";
    this.stderr = info.stderr ?? "";
    this.release = info.release ?? null;
  }
}

export function publishOnce(release, pkg, opts = {}) {
  const dryRun = opts.dryRun ?? false;
  const registry = opts.registry ?? registryUrl();
  const tag = release.tag || "latest";
  const access = release.access || "public";
  const args = [
    "publish",
    "--no-git-checks",
    `--access=${access}`,
    `--tag=${tag}`,
    `--registry=${normalizeRegistry(registry)}`,
  ];
  if (dryRun) args.push("--dry-run");
  else if (opts.provenance) args.push("--provenance");
  args.push(opts.packageSpec ?? ".");

  const res = spawnCmd("pnpm", args, { cwd: pkg.dir, env: opts.env });
  if (res.exitCode !== 0) {
    const text = `${res.stderr}\n${res.stdout}\n${res.error ? res.error.message : ""}`.trim();
    throw new PublishError(
      `pnpm publish failed for ${release.name}@${release.version}: ${text || `exit ${res.exitCode}`}`,
      {
        exitCode: res.exitCode,
        stdout: res.stdout,
        stderr: res.stderr,
        release,
      },
    );
  }
  return { ok: true, stdout: res.stdout, stderr: res.stderr };
}

function loadPlanFile(file) {
  const json = JSON.parse(readFileSync(file, "utf8"));
  if (!json || typeof json !== "object" || !Array.isArray(json.plan))
    throw new Error(`invalid publish plan file: ${file}`);
  if (json.version !== 1) throw new Error(`invalid publish plan version in ${file}: expected 1`);
  return json.plan;
}

export function getPublishPlan(root, opts = {}) {
  if (opts.planFile) return loadPlanFile(opts.planFile);
  const tmp = mkdtempSync(path.join(tmpdir(), "agenix-publish-plan-"));
  const out = path.join(tmp, "publish-plan.json");
  try {
    const res = spawnNode([CHANGESET_BIN, "publish-plan", "--output", out], { cwd: root });
    if (res.exitCode !== 0) {
      throw new Error(
        `changeset publish-plan failed (exit ${res.exitCode}):\n${res.stderr}\n${res.stdout}`,
      );
    }
    if (!existsSync(out)) return [];
    return loadPlanFile(out);
  } finally {
    try {
      rmSync(tmp, { recursive: true, force: true });
    } catch {}
  }
}

export function flattenPlan(plan) {
  const releases = [];
  for (const chunk of plan) {
    for (const entry of chunk) {
      if (entry && entry.kind === "publish") releases.push(entry);
    }
  }
  return releases;
}

function git(args, cwd) {
  return spawnCmd("git", args, { cwd, shell: IS_WIN });
}

function tagExists(name, version, cwd) {
  const tag = `${name}@${version}`;
  const local = git(["tag", "-l", tag], cwd);
  return local.stdout.trim().split(/\r?\n/).includes(tag);
}

function ensureGitTag(name, version, cwd, dryRun) {
  if (dryRun) return;
  const tag = `${name}@${version}`;
  if (tagExists(name, version, cwd)) return;
  git(["tag", tag], cwd);
}

export async function publishPlan(plan, workspace, opts = {}) {
  const dryRun = opts.dryRun ?? false;
  const registry = opts.registry ?? registryUrl();
  const maxRetries = opts.maxRetries ?? DEFAULT_MAX_RETRIES;
  const baseDelayMs = opts.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const maxDelayMs = opts.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
  const packageDelayMs = opts.packageDelayMs ?? 250;
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const isVersionPublishedFn =
    opts.isVersionPublished ?? ((name, version) => isVersionPublished(name, version, { registry }));
  const waitForPublishedFn =
    opts.waitForPublished ??
    ((name, version) =>
      waitForPublished(name, version, {
        registry,
        timeoutMs: opts.publishWaitTimeoutMs ?? 120_000,
        sleep,
      }));
  const publishOnceFn =
    opts.publishOnce ??
    ((release, pkg) =>
      publishOnce(release, pkg, { dryRun, registry, provenance: opts.provenance }));
  const ensureGitTagFn = opts.ensureGitTag ?? ensureGitTag;
  const verifyDeps = opts.verifyDeps ?? true;

  const rootDir = workspace.root ?? REPO_ROOT;
  const releases = orderReleases(flattenPlan(plan), workspace);
  const results = { published: [], skipped: [], tagged: [], dryRun, total: releases.length };
  const done = new Set();

  for (const release of releases) {
    const name = release.name;
    const version = release.version;
    const pkg = workspace.byName.get(name);
    if (!pkg) throw new Error(`release references package not found in workspace: ${name}`);

    if (await isVersionPublishedFn(name, version)) {
      log(`SKIP ${name}@${version} already published in registry; will not republish`);
      results.skipped.push({ name, version, reason: "already-published" });
      done.add(`${name}@${version}`);
      if (!dryRun) {
        ensureGitTagFn(name, version, rootDir, dryRun);
        results.tagged.push(`${name}@${version}`);
      }
      continue;
    }

    if (verifyDeps) {
      await assertInternalDepsAvailable(pkg, workspace, done, isVersionPublishedFn);
    }

    await withRetry(
      async () => {
        try {
          await publishOnceFn(release, pkg);
        } catch (err) {
          const info = classifyPublishFailure(err);
          if (info.kind === "already-published" || isAlreadyPublishedError(errorText(err))) {
            if (await isVersionPublishedFn(name, version)) {
              log(
                `OK ${name}@${version} already present after publish attempt; treating as published`,
              );
              return;
            }
          }
          throw err;
        }
      },
      {
        maxRetries,
        baseDelayMs,
        maxDelayMs,
        sleep,
        onRetry: ({ attempt, maxRetries: max, delayMs, kind, status }) => {
          log(
            `RETRY ${name}@${version} attempt ${attempt}/${max} in ${delayMs}ms (kind=${kind}${status ? ` status=${status}` : ""})`,
          );
        },
      },
    );

    if (!dryRun) {
      await waitForPublishedFn(name, version);
    }

    log(`PUBLISHED ${name}@${version}${dryRun ? " (dry-run)" : ""}`);
    results.published.push({ name, version });
    done.add(`${name}@${version}`);
    if (!dryRun) {
      ensureGitTagFn(name, version, rootDir, dryRun);
      results.tagged.push(`${name}@${version}`);
    }

    if (packageDelayMs > 0) await sleep(packageDelayMs);
  }

  return results;
}

async function assertInternalDepsAvailable(pkg, workspace, done, isVersionPublishedFn) {
  const deps = internalDependencyVersions(pkg, workspace);
  for (const dep of deps) {
    const key = `${dep.name}@${dep.targetVersion}`;
    if (done.has(key)) continue;
    const resolvedVersion = dep.resolved.version ?? dep.targetVersion;
    const available = await isVersionPublishedFn(dep.name, resolvedVersion);
    if (!available) {
      throw new Error(
        `refusing to publish ${pkg.name}@${pkg.packageJson.version}: required internal dependency ${dep.name}@${resolvedVersion} is not yet available in the registry`,
      );
    }
  }
}

export async function run(opts = {}) {
  const root = opts.root ?? REPO_ROOT;
  const dryRun = opts.dryRun ?? (envFlag("RELEASE_DRY_RUN") || process.argv.includes("--dry-run"));
  const registry = opts.registry ?? registryUrl();
  const maxRetries = opts.maxRetries ?? envInt("RELEASE_MAX_RETRIES", DEFAULT_MAX_RETRIES);
  const baseDelayMs = opts.baseDelayMs ?? envInt("RELEASE_BASE_DELAY_MS", DEFAULT_BASE_DELAY_MS);
  const maxDelayMs = opts.maxDelayMs ?? envInt("RELEASE_MAX_DELAY_MS", DEFAULT_MAX_DELAY_MS);
  const packageDelayMs = opts.packageDelayMs ?? envInt("RELEASE_PACKAGE_DELAY_MS", 250);
  const provenance =
    opts.provenance ?? (envFlag("RELEASE_PROVENANCE") || envFlag("NPM_CONFIG_PROVENANCE"));
  const publishWaitTimeoutMs =
    opts.publishWaitTimeoutMs ?? envInt("RELEASE_PUBLISH_WAIT_TIMEOUT_MS", 120_000);
  const gitTag = opts.gitTag ?? !envFlag("RELEASE_NO_GIT_TAG");

  const planFile = opts.planFile ?? process.env.RELEASE_PLAN_FILE ?? null;

  const workspace = scanWorkspace(root);
  const { publishable } = validateManifests(workspace);

  const plan = opts.plan ?? getPublishPlan(root, { planFile });
  const releases = flattenPlan(plan);

  log(
    `registry=${registry} dryRun=${dryRun} maxRetries=${maxRetries} baseDelayMs=${baseDelayMs} maxDelayMs=${maxDelayMs}`,
  );
  log(
    `publishable packages in workspace: ${publishable.length}; releases in plan: ${releases.length}`,
  );

  if (releases.length === 0) {
    log("No unpublished packages to publish.");
    return { published: [], skipped: [], tagged: [], total: 0 };
  }

  const results = await publishPlan(plan, workspace, {
    dryRun,
    registry,
    maxRetries,
    baseDelayMs,
    maxDelayMs,
    packageDelayMs,
    provenance,
    publishWaitTimeoutMs,
    ensureGitTag: gitTag ? undefined : () => {},
  });

  log(
    `done. published=${results.published.length} skipped=${results.skipped.length} total=${results.total}`,
  );
  return results;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  run()
    .then(() => process.exit(0))
    .catch((err) => {
      log(`FATAL ${errorText(err) || err}`);
      process.exit(1);
    });
}

export { OFFICIAL_REGISTRY };
