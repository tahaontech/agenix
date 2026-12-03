import type { FrontendRoute } from "@agenix/frontend";
import { QueryClient } from "@tanstack/react-query";

/** Re-export TanStack Router + Query. */
export type { Router as TanStackRouter } from "@tanstack/react-router";
export { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/**
 * `@agenix/frontend-tanstack`: TanStack Router + TanStack Query registration
 * over `@agenix/frontend`. No backend implementation imports.
 */
export function defineTanstackRoute(route: FrontendRoute): FrontendRoute {
  return route;
}

/** Create a default TanStack Query client. */
export function createQueryClient(): QueryClient {
  return new QueryClient();
}
