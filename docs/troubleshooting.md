# Troubleshooting

- **`pnpm check` fails**: run `pnpm build` first; typecheck; lint; test. No `any`; boundaries. `pnpm boundaries`.
- **TypeScript**: TS7.0.2 strict; no `any`; `exactOptionalPropertyTypes`; `noUncheckedIndexedAccess`; `noPropertyAccessFromIndexSignature`; `verbatimModuleSyntax`. `@typescript/typescript6` for typescript-eslint/depcruise.
- **Bun**: `pnpm smoke:bun`; verify per adapter (not assumed).
- **Docker/testcontainers**: start Docker; `TESTCONTAINERS_RYUK_DISABLED=true`; images.
- **DB**: no creds in agent; `@agenix/database`. no Redis mandatory for SQLite.
- **MCP**: read-only; no secrets; `@agenix/agent-mcp`.
- **CLI JSON**: `--json`. diagnostic codes/exit codes. `agenix doctor`.
- **Security**: scanner failure not silent success. `@agenix/security`.
