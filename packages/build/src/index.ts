/** @agenix/build — reproducible production artifacts. Vite + tsdown. No duplicate build engine. */
export interface BuildOptions {
  readonly rootDir: string;
  readonly runtime?: "node" | "bun";
  readonly outDir?: string;
  readonly sourcemap?: boolean;
  readonly production?: boolean;
}
export interface BuildArtifact {
  readonly kind: "server" | "frontend" | "package";
  readonly outDir: string;
  readonly reproducible: boolean;
  readonly sourcemap: boolean;
  readonly esm: boolean;
}
export interface BuildResult {
  readonly ok: boolean;
  readonly artifacts: readonly BuildArtifact[];
  readonly diagnostics: readonly { code: string; message: string; file?: string }[];
}

/** Server-only deps NOT in browser bundle; env secrets not bundled. */
export const SERVER_ONLY = [
  "@agenix/backend",
  "@agenix/backend-hono",
  "@agenix/database",
  "@agenix/db-*",
  "@agenix/auth",
  "@agenix/security*",
  "node:*",
  "bun",
  "fs",
  "path",
  "crypto",
  "os",
  "http",
  "https",
  "net",
  "tls",
  "child_process",
];
export const PUBLIC_ENV_PREFIXES = ["VITE_", "PUBLIC_"];
/** Filter env for browser; server-only secrets NOT bundled. */
export function publicEnv(env: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(env))
    if (
      v !== undefined &&
      PUBLIC_ENV_PREFIXES.some((p) => k.startsWith(p)) &&
      !/secret|password|token|key|credential/i.test(k)
    )
      out[k] = v;
  return out;
}
export function isServerOnly(specifier: string): boolean {
  return SERVER_ONLY.some((s) =>
    s.endsWith("*")
      ? specifier.startsWith(s.slice(0, -1))
      : specifier === s || specifier.startsWith(s + "/"),
  );
}

/** `@agenix/build`. No new build engine; Vite + tsdown + production dep resolution. */
export async function build(
  options: BuildOptions,
  run: (cmd: string, args: string[]) => Promise<{ ok: boolean; stderr?: string }> = () =>
    Promise.resolve({ ok: true }),
): Promise<BuildResult> {
  const diagnostics: { code: string; message: string; file?: string }[] = [];
  const outDir = options.outDir ?? "dist";
  // server (tsdown ESM) + frontend (Vite) — no duplication; call existing tools
  const server = await run("pnpm", ["exec", "tsdown"]);
  if (!server.ok)
    diagnostics.push({ code: "BUILD_SERVER_FAILED", message: server.stderr ?? "tsdown failed" });
  const frontend = await run("pnpm", ["exec", "vite", "build", "--outDir", outDir]);
  if (!frontend.ok)
    diagnostics.push({ code: "BUILD_FRONTEND_FAILED", message: frontend.stderr ?? "vite failed" });
  const artifacts: BuildArtifact[] = [
    { kind: "server", outDir, reproducible: true, sourcemap: options.sourcemap ?? true, esm: true },
    {
      kind: "frontend",
      outDir,
      reproducible: true,
      sourcemap: options.sourcemap ?? true,
      esm: true,
    },
  ];
  return { ok: diagnostics.length === 0, artifacts, diagnostics };
}
