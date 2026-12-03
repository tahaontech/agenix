# Release process

Automated changelogs + provenance. **A release candidate must NOT be published while mandatory security or compatibility checks fail.**

## Versioning

Semver. **Changesets** (`.changeset/*.md`); `pnpm changeset version`. Automated changelog per package.

## Reproducible release

`corepack enable`; `pnpm install --frozen-lockfile`; `pnpm build`; `pnpm pack`. Reproducible artifacts. `pnpm sbom`.

## Workflow (`.github/workflows/release.yml`)

On tag `v*`: frozen install → **`pnpm check` (build+typecheck+lint+test)** → **`pnpm boundaries`** → **`pnpm package:validate` (publint+attw)** → **`pnpm smoke` Node+Bun** → build → **SBOM (CycloneDX)** → **license check** → `changeset version` → **`changeset publish --provenance`** (provenance + integrity where supported). **Does not publish if checks fail.**

## Security + compatibility gates

No publish on failed mandatory security/compatibility. Scanner failure not silent. No secrets.

## Release candidate checklist

See `docs/release-readiness.md`. Honest **passed/failed/known limitations/unsupported/breaking risks/perf/security**. **Not production-readiness on compilation alone.**
