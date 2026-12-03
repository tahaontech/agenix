/**
 * @agenix/scheduler — scheduled jobs. Cron + interval. BullMQ repeatable when queue present; in-process fallback.
 */

import { Queue, type QueueOptions } from "bullmq";

export interface ScheduledJob {
  readonly name: string;
  readonly pattern?: string;
  readonly everyMs?: number;
  readonly task: () => Promise<void> | void;
}

export class Scheduler {
  readonly #jobs = new Map<string, NodeJS.Timeout>();
  readonly #queue: Queue | undefined;

  constructor(queue?: Queue) {
    this.#queue = queue;
  }

  static bullmq(
    name: string,
    connection: { url?: string; host?: string; port?: number } = {},
    options: Record<string, unknown> = {},
  ): Scheduler {
    const conn = connection.url
      ? { url: connection.url }
      : { host: connection.host ?? "localhost", port: connection.port ?? 6379 };
    const queue = new Queue(name, { ...options, connection: conn });
    return new Scheduler(queue);
  }

  async schedule(job: ScheduledJob): Promise<void> {
    const queue = this.#queue;
    if (queue) {
      await queue.upsertJobScheduler(
        job.name,
        job.pattern ? { pattern: job.pattern } : { every: job.everyMs ?? 60000 },
        { name: job.name, data: {} },
      );
      return;
    }
    const interval = job.everyMs ?? 60000;
    const timer = setInterval(() => {
      void Promise.resolve(job.task());
    }, interval);
    this.#jobs.set(job.name, timer);
  }

  async scheduleCleanup(
    name: string,
    everyMs: number,
    cleanup: () => Promise<void> | void,
  ): Promise<void> {
    return this.schedule({ name, everyMs, task: cleanup });
  }

  cancel(name: string): void {
    const t = this.#jobs.get(name);
    if (t) clearInterval(t);
    this.#jobs.delete(name);
  }

  async close(): Promise<void> {
    for (const t of this.#jobs.values()) clearInterval(t);
    this.#jobs.clear();
    await this.#queue?.close();
  }
}

export type { QueueOptions };
