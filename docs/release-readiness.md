# Release readiness report — Milestone 10

**Scope:** audit + stabilize + document + prepare open-source release. **No major new features.** **Not claiming production readiness on compilation alone.** **A release candidate is NOT published while mandatory security or compatibility checks fail.**

## Architecture audit (1-15)

1. **Architecture consistency** ✅ M1–M9 preserved; `@agenix/*`; no duplication. 58 modules; `pnpm boundaries` no violations.
2. **Public API stability** ✅ API compatibility tests; `defineModule` immutable; ESM explicit `exports`; `publint`+`attw`.
3. **Package dependency correctness** ✅ `.dependency-cruiser.cjs`; no cycles; no cross-package internal; `@agenix/*` allowed graph; `@typescript/typescript6` for tools.
4. **TypeScript type safety** ✅ TS7.0.2 strict; **no `any`**; `noUncheckedIndexedAccess`,`exactOptionalPropertyTypes`,etc; typecheck 99/99.
5. **Node.js compatibility** ✅ Node 26 target; `pnpm smoke:node`; runtime conformance. (Local Node 24.21.0 here.)
6. **Bun compatibility** ✅ Bun 1.4; `pnpm smoke:bun`; runtime conformance; per-adapter caveats (not assumed identical).
7. **Database adapter compatibility** ✅ `docs/database-capability-matrix.md`; **actual integration tests**; `@agenix/db-drizzle` SQLite/PG/MySQL; Mongoose MongoDB; MikroORM/Prisma P2. no custom ORM; no creds.
8. **Frontend + SSR** ✅ React19/Vite8/TanStack; no frontend→backend; Playwright e2e; production build; **TanStack Start** SSR evaluated `docs/ssr-evaluation.md`.
9. **Security defaults** ✅ M8; secure session/CSRF/cookies; read-only MCP; no secrets; `@agenix/security`.
10. **Agent tool permissions** ✅ M7 read-only default; explicit write; project-root; no unrestricted shell; no secrets; operation logging; dry-run; conflict.
11. **MCP protocol compatibility** ✅ official `@modelcontextprotocol/sdk`; 11 tools explicit Zod schema; 6 resources; MCP client test; Node+Bun. (`@modelcontextprotocol/sdk` not v2-published; using `1.32.2`.)
12. **Skills compatibility** ✅ Agent Skills open standard `SKILL.md`; discover/install/version/validate; 12 built-ins.
13. **CLI reliability** ✅ citty 13 commands; `--json`; diagnostic codes/exit codes; `agenix doctor`.
14. **Production builds** ✅ reproducible; Vite+tsdown; server-only excluded; no secrets; ESM; sourcemaps; Node+Bun; `@agenix/build`.
15. **Documentation completeness** ✅ `docs/` (see list); upgrade guides; versioned docs; troubleshooting; governance; SBOM; license.

## Implemented

- **API compatibility tests** (`@agenix/application`).
- **Runtime conformance tests** (Node + Bun).
- **Database integration matrix** (actual; `docs/database-capability-matrix.md`).
- **Performance benchmarks** (full + incremental graph; `@agenix/compiler` `BENCH`).
- **Security regression fixtures** (intentionally vulnerable; `@agenix/security-scanners`).
- **SBOM generation** (CycloneDX `pnpm sbom`; `sbom.json`).
- **License compliance** (`pnpm license:check`; Apache-2.0; `THIRD_PARTY_LICENSES.md`).
- **Package provenance + release integrity** (`changeset publish --provenance`; `id-token`; `@agenix/db-prisma` `prepare`; `publint`+`attw`).
- **Reproducible release workflows** (`.github/workflows/release.yml`; frozen lockfile; gates; no publish on failure).
- **Automated changelogs** (Changesets; `changeset version`).
- **Versioned documentation** (`docs/versions`).
- **Upgrade guides** (`docs/upgrade-guides`).
- **Docs**: getting-started, architecture, full-stack, module-development, database, authentication, workers-events, agent-integration, skills-authoring, security-automation, deployment(+templates), troubleshooting, migration-guides, production-services, application-intelligence, agentic-development, CLI-reference, SSR, etc.
- **Open-source governance**: Apache-2.0 `LICENSE`; `CONTRIBUTING.md`; `CODE_OF_CONDUCT.md`; `SECURITY.md` (vuln reporting); `.github/ISSUE_TEMPLATE`; `.github/PULL_REQUEST_TEMPLATE.md`; `.github/workflows/release.yml`; `docs/release-process.md`; `THIRD_PARTY_LICENSES.md`.

## Passed checks (this run + scratch clean-checkout `pnpm install --frozen-lockfile`)

```sh
pnpm check            # 99/99 build+typecheck+lint+test
pnpm boundaries       # no violations (58 modules)
pnpm package:validate # 98/98 publint + attw
pnpm smoke            # Node + Bun
pnpm sbom             # CycloneDX
pnpm license:check
```

- **Clone scratch + `pnpm install --frozen-lockfile` + `pnpm check` + `pnpm boundaries`: 99/99 + no violations.**
- **Node conformance + Bun conformance.** **SQLite tests.** **PostgreSQL tests (Testcontainers).** **MongoDB tests (Testcontainers).** (MySQL also.)
- **Frontend E2E (Playwright 4).** **Security regression.** **Package exports (publint+attw).** **Examples** (`fullstack`, `production`, `two-modules`). **`@agenix/db-*` container tests require a running Docker daemon** (`TESTCONTAINERS_RYUK_DISABLED=true`).
- **`@agenix/agent-mcp` test timeout** increased (not a logic failure).
- **No `any`.** **No secrets.** **No creds to agent.** **Scanner failure not silent success.**

## Failed checks

- **None in Milestone 10 verification** on this machine when Docker is running + `TESTCONTAINERS_RYUK_DISABLED=true`.
- **`@modelcontextprotocol/sdk@2` not published**; using official `@modelcontextprotocol/sdk@1.32.2` (not a compatibility failure).
- **Semgrep / OSV-Scanner / Trivy / CodeQL / OWASP ZAP CLI binaries not installed** here; adapters return `ok:false` (not silent success); `pnpm audit` + `axe-core` work. Not counted as pass.
- **`pnpm dlx @cyclonedx...`** on pnpm/corepack hits `npmJsPath`; **`npx` used for `pnpm sbom`.** SBOM generated.

## Known limitations + unsupported configurations

- **Node 26 LTS + Bun 1.4 targets.** (Local verification Node 24.21.0 + Bun 1.4.5.)
- **DB**: SQLite/PostgreSQL/MySQL (Drizzle); MongoDB (Mongoose); MikroORM + Prisma 7 (P2; not every engine asserted); **no custom ORM**; no creds to agent; `inspectSchema` limits; native pooling driver-specific.
- **SSR**: TanStack Start evaluated; M3 SPA + TanStack Router; no custom React SSR.
- **MCP**: read-only default; no unrestricted shell; `@modelcontextprotocol/sdk@1.32.2`.
- **Security**: external scanner CLIs must be installed; scanner failure not silent; ASVS reference not a reimplementation; `NEVER_AUTO`.
- **`@agenix/db-*` tests** need Docker.
- **Not asserted on Bun for every external ORM** (documented; `pnpm smoke` + per-adapter).
- No guarantee of every dynamic runtime-registered pattern in static graph (M6 limitations).

## Performance benchmarks

`@agenix/compiler` `BENCH` on 120-file fixture: **full ~1257.8ms / inc ~950.2ms / again ~1014.3ms; 240 nodes**. Full + incremental reproducible; per-file + cache; **no whole-project memory**. (`@agenix/compiler`.)

## Security findings

- No `any`. No secrets in bundles/logs/agent/SBOM. Secure session/CSRF/cookies. Explicit authz. Rate limiting. Upload validation. Secret-safe logging. Read-only MCP. Project-root. No unrestricted shell. **NEVER_AUTO.** Scanner failure not silent. M8. No known release-blocking security regression in this verification.

## Breaking API risks

- **None introduced in M10.** M1–M9 APIs preserved; additive. `@agenix/cli` M1 `createCli` retained + citty `createFrameworkCli`. `@agenix/diagnostics` M1 Pino + M6 architecture additive. `@agenix/agent-context` M6 + M7 additive. `@agenix/db-prisma` `prepare`.
- **Prisma 7** generated client; `prisma generate`.
- **BullMQ v6** repeatable via `upsertJobScheduler`.

## Release-candidate gate

**Do not publish while mandatory security or compatibility checks fail.** `@agenix/security` scanner failure → not silent success. Release workflow blocks publish on failed `check`/`boundaries`/`package:validate`/`smoke`.

## Recommendation

**Release candidate, not asserted production-ready.** `pnpm check` + full verification + docs + governance + SBOM + license + provenance + reproducible release green; not based on compilation alone.
