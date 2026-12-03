import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

export const WORKSPACE_ROOTS = ["packages", "tools", "tests", "examples"];
export const AGENIX_SCOPE = "@agenix/";
export const PUBLISH_REGISTRY = "https://registry.npmjs.org/";
export const DEP_TYPES = ["dependencies", "peerDependencies", "optionalDependencies"];
export const ALL_DEP_TYPES = [...DEP_TYPES, "devDependencies"];

const SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const PKG_NAME_RE = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;

export function isValidSemver(v) {
  return typeof v === "string" && SEMVER_RE.test(v);
}

export function isValidPackageName(n) {
  return typeof n === "string" && PKG_NAME_RE.test(n);
}

export function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

export function scanWorkspace(root) {
  const packages = [];
  const seen = new Set();
  for (const wsRoot of WORKSPACE_ROOTS) {
    const base = path.join(root, wsRoot);
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base)) {
      const dir = path.join(base, entry);
      const pjPath = path.join(dir, "package.json");
      try {
        if (!statSync(dir).isDirectory() || !existsSync(pjPath)) continue;
      } catch {
        continue;
      }
      const packageJson = readJson(pjPath);
      if (!packageJson.name || seen.has(packageJson.name)) continue;
      seen.add(packageJson.name);
      packages.push({
        name: packageJson.name,
        dir,
        packageJson,
        relDir: path.relative(root, dir).replace(/\\/g, "/"),
      });
    }
  }
  const byName = new Map(packages.map((p) => [p.name, p]));
  return { root, packages, byName };
}

export function publishablePackages(workspace) {
  return workspace.packages.filter(
    (p) => !p.packageJson.private && p.name && isValidSemver(p.packageJson.version),
  );
}

export function internalDependencies(pkg, types = DEP_TYPES) {
  const out = [];
  for (const type of types) {
    const deps = pkg.packageJson[type] || {};
    for (const [name, range] of Object.entries(deps)) {
      if (name === pkg.name) continue;
      out.push({ name, range, type });
    }
  }
  return out;
}

export function resolveDepRange(range, targetVersion) {
  const r = String(range ?? "");
  if (r.startsWith("workspace:")) {
    const rest = r.slice("workspace:".length);
    if (rest === "" || rest === "*" || rest === "^" || rest === "~")
      return { kind: "exact", version: targetVersion };
    return { kind: "exact", version: rest.replace(/^[\^~]/, ""), raw: rest };
  }
  if (r === "*" || r === "latest" || r === "") return { kind: "any", version: null };
  return { kind: "range", version: null, raw: r };
}

export function validateManifests(workspace) {
  const errors = [];
  const publishable = publishablePackages(workspace);

  for (const pkg of workspace.packages) {
    if (!isValidPackageName(pkg.name))
      errors.push(`${pkg.relDir}: invalid package name "${pkg.name}"`);
    if (!pkg.packageJson.version) errors.push(`${pkg.relDir} (${pkg.name}): missing version`);
    else if (!isValidSemver(pkg.packageJson.version))
      errors.push(
        `${pkg.relDir} (${pkg.name}): invalid semver version "${pkg.packageJson.version}"`,
      );
  }

  for (const pkg of publishable) {
    if (!pkg.name.startsWith(AGENIX_SCOPE))
      errors.push(
        `${pkg.relDir} (${pkg.name}): publishable package must be scoped under ${AGENIX_SCOPE}`,
      );
    const pc = pkg.packageJson.publishConfig || {};
    if (pc.access !== "public")
      errors.push(`${pkg.relDir} (${pkg.name}): publishConfig.access must be "public"`);
    if (pc.registry !== PUBLISH_REGISTRY)
      errors.push(
        `${pkg.relDir} (${pkg.name}): publishConfig.registry must be "${PUBLISH_REGISTRY}"`,
      );
    if (pkg.packageJson.private === true)
      errors.push(`${pkg.relDir} (${pkg.name}): publishable package marked private`);
    if (!pkg.packageJson.license) errors.push(`${pkg.relDir} (${pkg.name}): missing license`);
  }

  for (const pkg of workspace.packages) {
    if (pkg.packageJson.private) {
      const pc = pkg.packageJson.publishConfig;
      if (pc && (pc.access === "public" || pc.registry))
        errors.push(
          `${pkg.relDir} (${pkg.name}): private package must not set publishConfig.access/registry`,
        );
    }
    for (const type of ALL_DEP_TYPES) {
      const deps = pkg.packageJson[type] || {};
      for (const [depName, range] of Object.entries(deps)) {
        if (!depName.startsWith(AGENIX_SCOPE)) continue;
        const target = workspace.byName.get(depName);
        if (!target) {
          errors.push(
            `${pkg.relDir} (${pkg.name}): ${type} references unknown workspace package ${depName}`,
          );
          continue;
        }
        const r = String(range ?? "");
        const plain = r.startsWith("workspace:") ? r.slice("workspace:".length) : r;
        const ok =
          r.startsWith("workspace:") ||
          plain === "*" ||
          plain === "" ||
          plain === "^" ||
          plain === "~" ||
          /^[\^~]?\d+\.\d+\.\d+/.test(plain);
        if (!ok)
          errors.push(
            `${pkg.relDir} (${pkg.name}): ${type} ${depName} has unexpected range "${range}"`,
          );
        if (type !== "devDependencies" && target.packageJson.private) {
          errors.push(`${pkg.relDir} (${pkg.name}): ${type} depends on private package ${depName}`);
        }
      }
    }
  }

  if (errors.length) {
    const err = new Error(`package manifest validation failed:\n  - ${errors.join("\n  - ")}`);
    err.errors = errors;
    throw err;
  }
  return { publishable };
}

export function topologicalOrder(names, edgesOf) {
  const nameSet = new Set(names);
  const indeg = new Map([...nameSet].map((n) => [n, 0]));
  const dependents = new Map([...nameSet].map((n) => [n, []]));
  for (const n of nameSet) {
    for (const dep of edgesOf(n)) {
      if (!nameSet.has(dep) || dep === n) continue;
      indeg.set(n, indeg.get(n) + 1);
      dependents.get(dep).push(n);
    }
  }
  const queue = [...nameSet].filter((n) => indeg.get(n) === 0).sort();
  const order = [];
  while (queue.length) {
    const n = queue.shift();
    order.push(n);
    for (const d of dependents.get(n)) {
      indeg.set(d, indeg.get(d) - 1);
      if (indeg.get(d) === 0) {
        queue.push(d);
        queue.sort();
      }
    }
  }
  if (order.length !== nameSet.size) {
    const remaining = [...nameSet].filter((n) => !order.includes(n)).sort();
    const err = new Error(`circular dependency detected among: ${remaining.join(", ")}`);
    err.code = "ECIRCULAR";
    throw err;
  }
  return order;
}

export function orderReleases(releases, workspace) {
  const byName = new Map(releases.map((r) => [r.name, r]));
  const nameSet = new Set(byName.keys());
  const edgesOf = (name) => {
    const pkg = workspace.byName.get(name);
    if (!pkg) return [];
    return internalDependencies(pkg)
      .filter((d) => nameSet.has(d.name))
      .map((d) => d.name);
  };
  const orderedNames = topologicalOrder([...nameSet], edgesOf);
  return orderedNames.map((n) => byName.get(n));
}

export function internalDependencyVersions(pkg, workspace) {
  const out = [];
  for (const type of DEP_TYPES) {
    const deps = pkg.packageJson[type] || {};
    for (const [name, range] of Object.entries(deps)) {
      if (!name.startsWith(AGENIX_SCOPE)) continue;
      const target = workspace.byName.get(name);
      if (!target) continue;
      const resolved = resolveDepRange(range, target.packageJson.version);
      out.push({ name, type, range, targetVersion: target.packageJson.version, resolved });
    }
  }
  return out;
}
