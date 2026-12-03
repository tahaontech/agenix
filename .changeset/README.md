# Changesets

This repository uses [Changesets](https://github.com/changesets/changesets) for
independent package versioning.

- Run `pnpm changeset` to add a changeset describing your change.
- Each `@agenix/*` package versions independently.
- Run `pnpm version` to apply pending changesets, and `pnpm release` to build
  and publish.
