"use strict";

/**
 * Package dependency boundaries for the @agenix/* monorepo.
 *
 * Acyclic; declared-only; package-name + public `exports`; no runtime-specific
 * APIs in neutral packages; runtime adapters isolated; **frontend cannot import
 * backend implementation**; only `@agenix/contracts` is shared cross-side.
 */

/** @type {Record<string, string[]>} */
const ALLOWED_WORKSPACE_DEPS = {
  "packages/core": [],
  "packages/di": [],
  "packages/diagnostics": [],
  "packages/config": [],
  "packages/application": [
    "packages/core",
    "packages/di",
    "packages/diagnostics",
    "packages/config",
  ],
  "packages/runtime-node": ["packages/core"],
  "packages/runtime-bun": ["packages/core"],
  "packages/cli": [
    "packages/core",
    "packages/application",
    "packages/config",
    "packages/diagnostics",
  ],
  "packages/contracts": [],
  "packages/backend": ["packages/contracts", "packages/di", "packages/diagnostics"],
  "packages/backend-hono": [
    "packages/application",
    "packages/backend",
    "packages/contracts",
    "packages/di",
    "packages/diagnostics",
  ],
  "packages/http-client": ["packages/contracts"],
  "packages/frontend": [],
  "packages/frontend-react": ["packages/frontend"],
  "packages/frontend-vite": ["packages/frontend"],
  "packages/frontend-tanstack": ["packages/frontend"],
};

const NEUTRAL_PACKAGES = [
  "packages/core",
  "packages/di",
  "packages/diagnostics",
  "packages/config",
  "packages/application",
  "packages/contracts",
  "packages/backend",
  "packages/http-client",
  "packages/frontend",
];

/** @param {string} pkg @param {string[]} allowed */
function boundaryRule(pkg, allowed) {
  const allowedSelf = [`^${pkg}(/|$)`, ...allowed.map((a) => `^${a}(/|$)`)];
  return {
    name: `boundary-${pkg.replace(/[^a-z0-9]+/gi, "-")}`,
    comment: `${pkg} may only depend on: ${allowed.length ? allowed.join(", ") : "(nothing)"}`,
    severity: "error",
    from: { path: `^${pkg}(/|$)` },
    to: { path: "^packages/", pathNot: allowedSelf },
  };
}

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      comment: "Circular dependencies are not allowed.",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "no-orphans",
      severity: "warn",
      from: {
        orphan: true,
        pathNot: [
          "(^|/)tsconfig\\.json$",
          "(^|/)\\.[^/]+\\.(js|cjs|mjs|json)$",
          "(^|/)[^/]+\\.config\\.(ts|mts|cts|js|mjs|cjs)$",
          "(^|/)index\\.ts$",
        ],
      },
      to: {},
    },
    {
      name: "not-to-dev-dependencies",
      severity: "error",
      from: { pathNot: "(^|/)(tests?|__tests__|\\.test\\.|\\.spec\\.)" },
      to: { dependencyTypes: ["npm-dev"] },
    },
    {
      name: "no-internal-cross-package",
      comment:
        "Cross-package imports must use the package name (explicit exports), never internal paths.",
      severity: "error",
      from: {},
      to: { path: "^packages/[^/]+/(src|internal|dist/.+/)", pathNot: ["\\.d\\.ts$"] },
    },
    {
      name: "no-runtime-specific-in-neutral",
      severity: "error",
      from: { path: `^(${NEUTRAL_PACKAGES.join("|")})(/|$)` },
      to: { path: "^(node:|bun:|bun$)" },
    },
    {
      name: "no-runtime-specific-in-neutral-builtins",
      severity: "error",
      from: { path: `^(${NEUTRAL_PACKAGES.join("|")})(/|$)` },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "no-frontend-to-backend",
      comment:
        "Frontend packages may not import backend implementation; share only @agenix/contracts.",
      severity: "error",
      from: { path: "^packages/frontend" },
      to: { path: "^packages/(backend|backend-hono)" },
    },
    ...Object.entries(ALLOWED_WORKSPACE_DEPS).map(([pkg, allowed]) => boundaryRule(pkg, allowed)),
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: ["(^|/)node_modules/", "(^|/)dist/", "(^|/)\\.turbo/", "(^|/)coverage/"] },
    tsConfig: { fileName: "tools/tsconfig/base.json" },
    tsPreCompilationDeps: true,
    combinedDependencies: true,
    moduleSystems: ["es6", "cjs"],
    progress: { type: "none" },
    reporterOptions: { text: { highlightFocused: true } },
  },
};
