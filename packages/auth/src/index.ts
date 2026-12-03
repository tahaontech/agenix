/**
 * @agenix/auth — Better Auth integration.
 * **No reimplemented authentication.** Official `better-auth`. Injectable. Secure defaults; CSRF; secure cookies; session + OAuth.
 */

import { betterAuth, type BetterAuthOptions, type Auth } from "better-auth";

export type AuthInstance = Auth<BetterAuthOptions>;

export interface SessionCookieConfig {
  readonly name?: string;
  readonly httpOnly?: boolean;
  readonly secure?: boolean;
  readonly sameSite?: "lax" | "strict" | "none";
  readonly path?: string;
  readonly maxAge?: number;
}

export interface OAuthProviderConfig {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly redirectURI?: string;
  readonly scope?: readonly string[];
}

export interface AuthConfig {
  /** Base URL of the app. */
  readonly baseURL?: string;
  /** Secret (server-side ONLY; never to agent/frontend). */
  readonly secret?: string;
  /** Session config. */
  readonly session?: {
    readonly expiresIn?: number;
    readonly updateAge?: number;
    readonly cookieCache?: boolean;
  };
  /** Secure cookie defaults (httpOnly, secure in prod, sameSite=lax). */
  readonly cookies?: SessionCookieConfig;
  /** OAuth social providers. */
  readonly socialProviders?: Readonly<Record<string, OAuthProviderConfig>>;
  /** Email+password. */
  readonly emailAndPassword?: {
    readonly enabled: boolean;
    readonly requireEmailVerification?: boolean;
    readonly minPasswordLength?: number;
  };
  /** CSRF protection. */
  readonly csrf?: boolean;
  /** Rate limiting. */
  readonly rateLimit?: {
    readonly enabled: boolean;
    readonly window?: number;
    readonly max?: number;
  };
  /** Pass-through Better Auth options. */
  readonly options?: Record<string, unknown>;
}

export const SECURE_SESSION_DEFAULTS = {
  expiresIn: 60 * 60 * 24 * 7,
  updateAge: 60 * 60 * 24,
  cookie: { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" },
};

/** Create Better Auth instance with secure defaults. **No reimplemented auth.** */
export function createAuth(config: AuthConfig = {}): AuthInstance {
  const secret = config.secret ?? process.env["BETTER_AUTH_SECRET"] ?? process.env["AUTH_SECRET"];
  const baseURL =
    config.baseURL ?? process.env["BETTER_AUTH_URL"] ?? process.env["BETTER_AUTH_BASE_URL"];
  const options = {
    ...(secret ? { secret } : {}),
    ...(baseURL && /^https?:\/\//.test(baseURL) ? { baseURL } : {}),
    emailAndPassword: {
      enabled: config.emailAndPassword?.enabled ?? true,
      requireEmailVerification: config.emailAndPassword?.requireEmailVerification ?? false,
      minPasswordLength: config.emailAndPassword?.minPasswordLength ?? 8,
    },
    session: {
      expiresIn: config.session?.expiresIn ?? SECURE_SESSION_DEFAULTS.expiresIn,
      updateAge: config.session?.updateAge ?? SECURE_SESSION_DEFAULTS.updateAge,
    },
    // CSRF protection (Better Auth built-in) + secure cookies
    advanced: {
      disableCSRFCheck: config.csrf === false,
      cookiePrefix: config.cookies?.name ?? "framework",
      useSecureCookies: config.cookies?.secure ?? process.env["NODE_ENV"] === "production",
    },
    ...(config.socialProviders ? { socialProviders: config.socialProviders } : {}),
    ...(config.rateLimit
      ? {
          rateLimit: {
            enabled: config.rateLimit.enabled,
            window: config.rateLimit.window ?? 60,
            max: config.rateLimit.max ?? 100,
          },
        }
      : {}),
    ...(config.options ?? {}),
  } as BetterAuthOptions;
  return betterAuth(options);
}

/** Better Auth HTTP handler (Node + Bun fetch). */
export function authHandler(auth: AuthInstance): (request: Request) => Promise<Response> {
  return (request: Request) => auth.handler(request);
}

/** Get session for request (no secret exposure). */
export async function getSession(auth: AuthInstance, request: Request): Promise<unknown> {
  return auth.api.getSession({ headers: request.headers });
}

export { betterAuth };
