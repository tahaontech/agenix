/**
 * @agenix/workers — worker registration through application modules.
 * **Workers reuse `@agenix/application` module definitions**; supports API-only + separately deployed worker processes.
 * Graceful shutdown. Transport/business separated. No hidden global mutable state.
 */

import type { Application, ModuleDefinition } from "@agenix/application";
import type { Worker } from "bullmq";

/** Worker registration. */
export interface WorkerRegistration {
  readonly name: string;
  /** Queue name. */
  readonly queue: string;
  /** BullMQ processor. */
  readonly processor: (job: { id?: string; name: string; data: unknown }) => Promise<unknown>;
  /** Concurrency. */
  readonly concurrency?: number;
  /** Retry policy. */
  readonly retry?: { readonly attempts?: number; readonly backoffMs?: number };
  /** Source application module (reuses M1–M5 module definitions). */
  readonly module?: ModuleDefinition;
}

/** Process mode: API-only (no workers) vs separately deployed worker. */
export type ProcessMode = "api-only" | "worker" | "combined";

export class WorkerRegistry {
  readonly #registrations: WorkerRegistration[] = [];
  readonly #workers = new Map<string, Worker>();

  /** Register a worker (optionally via an application module). */
  register(registration: WorkerRegistration): void {
    this.#registrations.push(registration);
  }

  /** Register worker contributions from a `@agenix/application` module. */
  registerFromModule(
    module: ModuleDefinition,
    registration: Omit<WorkerRegistration, "module" | "name"> & { name?: string },
  ): void {
    this.register({ name: registration.name ?? module.name, module, ...registration });
  }

  list(): readonly WorkerRegistration[] {
    return [...this.#registrations];
  }

  /** Start all registered workers (separate worker process). */
  async start(
    app: Application,
    createWorkerFn: (reg: WorkerRegistration, app: Application) => Promise<Worker>,
  ): Promise<void> {
    for (const reg of this.#registrations) {
      const worker = await createWorkerFn(reg, app);
      this.#workers.set(reg.name, worker);
    }
  }

  /** Graceful shutdown of workers + app. */
  async close(): Promise<void> {
    for (const [, worker] of [...this.#workers].reverse()) {
      try {
        await worker.close();
      } catch {
        /* ignore */
      }
    }
    this.#workers.clear();
  }
}

/** API-only vs separately deployed worker processes. */
export function isWorkerProcess(mode: ProcessMode, env: NodeJS.ProcessEnv = process.env): boolean {
  const role = env["PROCESS_ROLE"] ?? env["WORKER_MODE"];
  if (mode === "api-only") return false;
  if (mode === "worker") return true;
  return role === "worker";
}
