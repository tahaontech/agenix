import { publicEnv } from "@agenix/frontend";

/** Vite dev proxy target (development proxy between frontend and backend). */
export interface DevProxy {
  readonly target: string;
  readonly rewrite?: (path: string) => string;
}

/**
 * Build a Vite `server.proxy` entry forwarding `prefix` (default `/api`) to the
 * backend in development. Backend URL must NOT be server-only... it's a dev
 * target only.
 */
export function backendDevProxy(
  target: string,
  prefix = "/api",
): Record<string, { target: string; changeOrigin: boolean }> {
  return { [prefix]: { target, changeOrigin: true } };
}

/** Public env exposed to the browser bundle (only `VITE_*` / `PUBLIC_*`). */
export function frontendPublicEnv(
  env: Record<string, string | undefined>,
): Record<string, string | undefined> {
  return { ...publicEnv(env) };
}

export interface FrontendViteConfigInput {
  readonly publicEnv?: Record<string, string | undefined>;
  readonly backendUrl?: string;
  readonly apiPrefix?: string;
}

/** Minimal typed Vite config fragment for a frontend app. */
export function frontendViteConfig(input: FrontendViteConfigInput = {}): {
  server: { proxy?: Record<string, { target: string; changeOrigin: boolean }> };
  envPrefix: string[];
  build: { outDir: string; emptyOutDir: boolean };
} {
  return {
    server:
      input.backendUrl !== undefined
        ? { proxy: backendDevProxy(input.backendUrl, input.apiPrefix ?? "/api") }
        : {},
    envPrefix: ["VITE_", "PUBLIC_"],
    build: { outDir: "dist", emptyOutDir: true },
  };
}
