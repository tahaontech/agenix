import type { FrontendRoute } from "@agenix/frontend";

/** Re-export React + framework frontend. */
export type { FrontendRoute } from "@agenix/frontend";

/** Re-exported React namespace types. */
export type { ReactNode, ReactElement, FC, ComponentType } from "react";

/**
 * `@agenix/frontend-react` (React 19.3).
 *
 * Runtime-neutral registration is in `@agenix/frontend`; this package adds
 * React-specific helpers. **No backend implementation modules may be imported.**
 */
export function defineReactRoute(route: FrontendRoute): FrontendRoute {
  return route;
}

export { defineFrontendApp, defineFrontendRoute } from "@agenix/frontend";

/** React Hook Form re-export + Zod resolver integration point. */
export { useForm } from "react-hook-form";
export type { UseFormProps, FieldValues, SubmitHandler } from "react-hook-form";
