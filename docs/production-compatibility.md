# Production service compatibility

Node 26 + Bun 1.4 targets. `pnpm smoke` verifies `@agenix/runtime-node` + `@agenix/runtime-bun`. `pnpm check` (build+typecheck+lint+test) + `pnpm boundaries` + `pnpm package:validate`.

## Matrix (Milestone 5)

| Service               | Node 26 | Bun       | Notes                                                                                |
| --------------------- | ------- | --------- | ------------------------------------------------------------------------------------ |
| Better Auth           | ✅      | 🟡 verify | `fetch`-style handler; server-side secret; verify Better Auth DB adapter per runtime |
| CASL                  | ✅      | ✅        | pure JS, runtime-neutral                                                             |
| ioredis cache         | ✅      | 🟡 verify | ioredis on Bun verify; `MemoryCache` fallback                                        |
| BullMQ                | ✅      | 🟡 verify | BullMQ on Bun verify; Redis; `NoopQueue` local no-Redis                              |
| Workers               | ✅      | 🟡 verify | separately deployed; graceful shutdown; same modules                                 |
| `ws` realtime         | ✅      | ✅        | `ws` Node + Bun compatible                                                           |
| AWS S3                | ✅      | 🟡 verify | `@aws-sdk/client-s3`; verify Bun                                                     |
| Nodemailer            | ✅      | 🟡 verify | Nodemailer on Bun verify                                                             |
| Pino                  | ✅      | ✅        | structured; secret-safe                                                              |
| OpenTelemetry         | ✅      | 🟡 verify | verify exporter per runtime                                                          |
| SQLite dev (no Redis) | ✅      | ✅        | `@agenix/db-drizzle`; `MemoryCache`; `NoopQueue`                                     |

**Not assumed identical.** Verify adapter per runtime in target. No `any`. No creds to agent. **No Redis mandatory for SQLite dev.**
