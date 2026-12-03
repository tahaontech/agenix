import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  scanWorkspace,
  validateManifests,
  orderReleases,
  publishablePackages,
  AGENIX_SCOPE,
} from "./package-scan.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");

function fail(msg) {
  process.stderr.write(`[verify] ERROR ${msg}\n`);
  process.exit(1);
}

function main() {
  const root = process.argv[2] ? path.resolve(process.argv[2]) : REPO_ROOT;
  const workspace = scanWorkspace(root);

  let validation;
  try {
    validation = validateManifests(workspace);
  } catch (err) {
    fail(err.message);
  }

  const publishable = validation.publishable;
  const privatePkgs = workspace.packages.filter((p) => p.packageJson.private);

  const releases = publishable.map((p) => ({
    kind: "publish",
    name: p.name,
    version: p.packageJson.version,
    access: "public",
    tag: "latest",
  }));
  let ordered;
  try {
    ordered = orderReleases(releases, workspace);
  } catch (err) {
    fail(err.message);
  }

  const pos = new Map(ordered.map((r, i) => [r.name, i]));
  for (const r of ordered) {
    const pkg = workspace.byName.get(r.name);
    for (const type of ["dependencies", "peerDependencies", "optionalDependencies"]) {
      const deps = pkg.packageJson[type] || {};
      for (const depName of Object.keys(deps)) {
        if (!depName.startsWith(AGENIX_SCOPE)) continue;
        if (!pos.has(depName)) continue;
        if (pos.get(depName) >= pos.get(r.name))
          fail(
            `ordering: ${r.name} (pos ${pos.get(r.name)}) scheduled before internal dep ${depName} (pos ${pos.get(depName)})`,
          );
      }
    }
  }

  const csPath = path.join(root, ".changeset", "config.json");
  if (existsSync(csPath)) {
    const cfg = JSON.parse(readFileSync(csPath, "utf8"));
    if (cfg.access !== "public") fail(".changeset/config.json access must be 'public'");
    if (!Array.isArray(cfg.fixed) || !Array.isArray(cfg.linked))
      fail("fixed/linked must be arrays");
    if (cfg.updateInternalDependencies !== "patch" && cfg.updateInternalDependencies !== "minor")
      fail("updateInternalDependencies should be 'patch' or 'minor'");
  }

  process.stderr.write(
    `[verify] publishable=${publishable.length} private=${privatePkgs.length}\n`,
  );
  process.stderr.write(
    `[verify] dependency order OK (${ordered.length} packages; dependencies before dependents)\n`,
  );
  process.stderr.write(
    `[verify] publishConfig access=public + registry=https://registry.npmjs.org/ OK\n`,
  );
  process.stderr.write(`[verify] private packages not publishable OK\n`);
  for (const p of privatePkgs) process.stderr.write(`  private: ${p.name} (${p.relDir})\n`);
  process.stderr.write(
    `[verify] publish order:\n${ordered.map((r, i) => `  ${i + 1}. ${r.name}@${r.version}`).join("\n")}\n`,
  );
}

main();
