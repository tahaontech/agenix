/**
 * Production example application (Milestone 5).
 * Registration/login (Better Auth), protected routes, role-based access (CASL), email job, background worker,
 * scheduled cleanup, Redis cache, S3-compatible upload, WebSocket notification. Injectable. Graceful shutdown.
 */

import { createAuth, authHandler, type AuthInstance } from "@agenix/auth";
import {
  defineAbilitiesFor,
  checkPermission,
  hasRole,
  type RoleDefinition,
  type Ability,
} from "@agenix/authorization";
import { type Cache, MemoryCache, RedisCache } from "@agenix/cache";
import { createQueue, addJob, type Queue } from "@agenix/queue";
import { WorkerRegistry, type ProcessMode } from "@agenix/workers";
import { EventBus } from "@agenix/events";
import { Scheduler } from "@agenix/scheduler";
import { NotificationPublisher } from "@agenix/realtime";
import { type Storage, type EmailProvider, sendEmailJob, validateUpload } from "@agenix/storage";
import {
  secretSafeLogger,
  checkHealth,
  healthEndpoint,
  readinessEndpoint,
  livenessEndpoint,
  type Logger,
} from "@agenix/observability";

export const ROLES: readonly RoleDefinition[] = [
  { name: "admin", permissions: [{ action: "manage", subject: "all" }] },
  {
    name: "user",
    permissions: [
      { action: "read", subject: "User" },
      { action: "update", subject: "User", conditions: { ownerId: "self" } },
    ],
  },
];

export interface ProductionServices {
  readonly auth: AuthInstance;
  readonly cache: Cache;
  readonly queue: Queue;
  readonly workers: WorkerRegistry;
  readonly events: EventBus;
  readonly scheduler: Scheduler;
  readonly storage: Storage | undefined;
  readonly email: EmailProvider | undefined;
  readonly logger: Logger;
  readonly notifications: NotificationPublisher;
  readonly mode: ProcessMode;
  close(): Promise<void>;
}

export function abilityFor(userRoles: readonly string[]): Ability {
  return defineAbilitiesFor(ROLES, userRoles);
}
export function can(
  ability: Ability,
  action: string,
  subject: Parameters<Ability["can"]>[1],
): boolean {
  return checkPermission(ability, action, subject);
}
export function roleCheck(userRoles: readonly string[], role: string): boolean {
  return hasRole(userRoles, role);
}

/** Build production services. Redis NOT mandatory for SQLite dev; `cache` defaults to memory. */
export function createProductionServices(
  options: {
    cache?: Cache;
    queue?: Queue;
    storage?: Storage;
    email?: EmailProvider;
    notifications?: NotificationPublisher;
    mode?: ProcessMode;
    redisUrl?: string;
    secret?: string;
  } = {},
): ProductionServices {
  const auth = createAuth({
    secret: options.secret ?? "dev-secret-not-for-prod-use-32-chars-min!!",
    emailAndPassword: { enabled: true },
  });
  const cache =
    options.cache ?? (options.redisUrl ? new RedisCache(options.redisUrl) : new MemoryCache());
  const queue =
    options.queue ?? createQueue("emails", options.redisUrl ? { url: options.redisUrl } : {});
  const workers = new WorkerRegistry();
  const events = new EventBus();
  const scheduler = new Scheduler();
  const logger = secretSafeLogger("production-example");
  const notifications = options.notifications ?? new NotificationPublisher(() => undefined);

  // email background job + worker
  workers.register({
    name: "email",
    queue: "emails",
    processor: async (job) => {
      if (options.email)
        await sendEmailJob(options.email, job.data as { to: string; subject: string });
    },
  });
  // scheduled cleanup
  void scheduler.scheduleCleanup("cleanup", 60_000, () => {
    logger.info("cleanup");
  });

  return {
    auth,
    cache,
    queue,
    workers,
    events,
    scheduler,
    storage: options.storage,
    email: options.email,
    logger,
    notifications,
    mode: options.mode ?? "combined",
    async close() {
      await scheduler.close();
      await workers.close();
      await cache.close();
      await queue.close();
    },
  };
}

/** Better Auth HTTP handler. */
export function authRoute(auth: AuthInstance): (request: Request) => Promise<Response> {
  return authHandler(auth);
}

/** Protected route helper (explicit permission check). */
export async function protectedRoute(
  auth: AuthInstance,
  request: Request,
  ability: Ability,
  action: string,
  subject: Parameters<Ability["can"]>[1],
): Promise<Response | null> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response("Unauthorized", { status: 401 });
  if (!checkPermission(ability, action, subject)) return new Response("Forbidden", { status: 403 });
  return null;
}

/** Email job (background worker). */
export async function enqueueEmail(queue: Queue, to: string, subject: string): Promise<void> {
  await addJob(
    queue,
    "email",
    { to, subject },
    {
      retry: { attempts: 3, backoff: { type: "exponential", delay: 1000 } },
      deadLetter: { enabled: true },
    },
  );
}

/** S3-compatible upload with validation. */
export async function uploadFile(
  storage: Storage,
  key: string,
  body: Uint8Array,
  file: { name: string; size: number; type?: string },
  contentType?: string,
): Promise<void> {
  validateUpload(file, {
    maxBytes: 5 * 1024 * 1024,
    allowedMimeTypes: ["image/png", "image/jpeg", "text/plain"],
  });
  await storage.put(key, body, contentType);
}

/** WebSocket notification. */
export function notify(
  notifications: NotificationPublisher,
  channel: string,
  payload: unknown,
): void {
  notifications.notify(channel, payload);
}

/** Health + readiness. */
export async function health(
  checks: Record<string, () => Promise<boolean> | boolean> = {},
): Promise<unknown> {
  return healthEndpoint(checks);
}
export async function readiness(
  checks: Record<string, () => Promise<boolean> | boolean> = {},
): Promise<unknown> {
  return readinessEndpoint(checks);
}
export function liveness(): unknown {
  return livenessEndpoint();
}
export { checkHealth };

export const AUTH_HANDLER_PATH = "/api/auth/*";
