import { spawnSync } from "node:child_process";
import { OFFICIAL_REGISTRY, normalizeRegistry, authToken } from "./registry.mjs";

const REGISTRY = normalizeRegistry(
  process.env.RELEASE_REGISTRY || process.env.NPM_CONFIG_REGISTRY || OFFICIAL_REGISTRY,
);
const SCOPE = process.env.RELEASE_SCOPE || "@agenix";
const IS_WIN = process.platform === "win32";

function log(msg) {
  process.stderr.write(`[auth-check] ${msg}\n`);
}

function run(cmd, args) {
  const res = spawnSync(cmd, args, {
    encoding: "utf8",
    shell: IS_WIN,
    maxBuffer: 16 * 1024 * 1024,
  });
  return {
    code: res.status ?? 1,
    stdout: (res.stdout || "").trim(),
    stderr: (res.stderr || "").trim(),
  };
}

function npm(args) {
  return run("npm", [...args, `--registry=${REGISTRY}`]);
}

function fail(msg) {
  log(`ERROR ${msg}`);
  process.exit(1);
}

function mask(value) {
  if (value == null || value === "") return "(unset)";
  return "(set; value hidden)";
}

function main() {
  if (REGISTRY !== OFFICIAL_REGISTRY) {
    fail(`registry must be official npm registry ${OFFICIAL_REGISTRY}, got ${REGISTRY}`);
  }

  const token = authToken(process.env);
  const nodeAuthSet =
    process.env.NODE_AUTH_TOKEN != null && process.env.NODE_AUTH_TOKEN.trim() !== "";
  const npmTokenSet = process.env.NPM_TOKEN != null && process.env.NPM_TOKEN.trim() !== "";

  log(`registry=${REGISTRY}`);
  log(`official-npm-registry=true`);
  log(`NODE_AUTH_TOKEN ${mask(process.env.NODE_AUTH_TOKEN)}`);
  log(`NPM_TOKEN ${mask(process.env.NPM_TOKEN)}`);
  log(`auth-token-resolved=${token ? "yes" : "no"}`);

  const userconfig = process.env.NPM_CONFIG_USERCONFIG || null;
  log(`NPM_CONFIG_USERCONFIG ${userconfig ? userconfig : "(unset)"}`);

  const cfg = npm(["config", "list"]);
  const safeCfg = cfg.stdout
    .split(/\r?\n/)
    .filter(
      (line) => !/_authToken|_password|_auth\b|:_auth|certfile|keyfile|_secret|token=/i.test(line),
    )
    .join("\n");
  log(`effective npm config (secrets redacted):\n${safeCfg || "(none)"}`);

  const scopeReg = npm(["config", "get", `${SCOPE}:registry`]);
  if (scopeReg.code === 0 && scopeReg.stdout && !scopeReg.stdout.includes("undefined")) {
    log(`${SCOPE}:registry=${scopeReg.stdout}`);
  } else {
    log(`${SCOPE}:registry=(not set; using global registry)`);
  }

  if (!token && !nodeAuthSet && !npmTokenSet) {
    fail(
      "no npm auth token configured (set NODE_AUTH_TOKEN from NPM_TOKEN secret; never commit a token)",
    );
  }

  const whoami = npm(["whoami"]);
  if (whoami.code !== 0) {
    log(whoami.stderr || whoami.stdout || "npm whoami failed");
    fail("npm authentication failed (npm whoami returned non-zero); stopping before any publish");
  }
  const username =
    whoami.stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .pop() || "";
  if (!username || username.toLowerCase() === "undefined") {
    fail("npm whoami returned no username ('user undefined'); token invalid or lacks access");
  }
  log(`authenticated as npm user: ${username}`);

  const org = npm(["access", "list", "packages", SCOPE]);
  if (org.code === 0) {
    const lines = org.stdout.split(/\r?\n/).filter(Boolean);
    const readWrite = lines.filter((l) => /read-write\s*$/i.test(l)).length;
    log(
      `org/scope access check ok for ${SCOPE}; packages listed=${lines.length}; read-write=${readWrite}`,
    );
    if (readWrite === 0 && lines.length > 0)
      log("WARNING no read-write packages reported; verify token has publish permission");
  } else {
    log(
      `WARNING could not list ${SCOPE} packages (org membership/publish rights not fully verifiable): ${org.stderr || org.stdout}`,
    );
  }

  log("authentication OK; safe to publish");
}

main();
