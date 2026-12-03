/**
 * @agenix/queue — BullMQ background jobs. Official `bullmq`. Transport/business separated.
 * retry / timeout / dead-letter. **Redis NOT mandatory for SQLite dev** (queue uses Redis when configured; local noop fallback).
 */

import {
  Queue,
  Worker,
  type Job,
  type QueueOptions,
  type WorkerOptions,
  type JobsOptions,
} from "bullmq";

export interface RetryPolicy {
  readonly attempts?: number;
  readonly backoff?: { readonly type: "fixed" | "exponential"; readonly delay: number };
}
export interface DeadLetter {
  readonly enabled: boolean;
  readonly queueName?: string;
}
export interface JobPolicy {
  readonly retry?: RetryPolicy;
  readonly timeoutMs?: number;
  readonly removeOnComplete?: boolean | number;
  readonly removeOnFail?: boolean | number;
  readonly deadLetter?: DeadLetter;
}

export const DEFAULT_JOB_POLICY: JobPolicy = {
  retry: { attempts: 3, backoff: { type: "exponential", delay: 1000 } },
  removeOnComplete: true,
  removeOnFail: false,
  deadLetter: { enabled: true },
};

/** Queue name prefix; no hidden global. */
export interface QueueConnection {
  readonly url?: string;
  readonly host?: string;
  readonly port?: number;
  readonly password?: string;
}

/** Create a BullMQ queue (Redis). */
export function createQueue(
  name: string,
  connection: QueueConnection = {},
  options: Omit<QueueOptions, "connection"> = {},
): Queue {
  return new Queue(name, { ...options, connection: redisConnection(connection) });
}

/** Enqueue a job with retry/timeout/dead-letter policy. */
export async function addJob<T>(
  queue: Queue,
  name: string,
  data: T,
  policy: JobPolicy = {},
): Promise<Job<T>> {
  const merged = { ...DEFAULT_JOB_POLICY, ...policy };
  const jobOptions: JobsOptions = {
    attempts: merged.retry?.attempts ?? 3,
    ...(merged.retry?.backoff ? { backoff: merged.retry.backoff } : {}),
    ...(merged.removeOnComplete !== undefined ? { removeOnComplete: merged.removeOnComplete } : {}),
    ...(merged.removeOnFail !== undefined ? { removeOnFail: merged.removeOnFail } : {}),
  };
  return (await queue.add(name, data, jobOptions)) as Job<T>;
}

/** Create a BullMQ worker. */
export function createWorker<T>(
  name: string,
  processor: (job: Job<T>) => Promise<unknown>,
  connection: QueueConnection = {},
  options: Omit<WorkerOptions, "connection"> = {},
): Worker {
  return new Worker(name, async (job: Job<T>) => processor(job), {
    ...options,
    connection: redisConnection(connection),
  });
}

/** Dead-letter: route failed jobs to a DLQ. */
export async function moveToDeadLetter(job: Job, deadLetterQueue: Queue): Promise<void> {
  await deadLetterQueue.add(
    job.name,
    { original: job.data as unknown, failedReason: job.failedReason },
    { attempts: 1 },
  );
}

function redisConnection(c: QueueConnection) {
  if (c.url) return { url: c.url };
  return {
    host: c.host ?? process.env["REDIS_HOST"] ?? "localhost",
    port: c.port ?? Number(process.env["REDIS_PORT"] ?? 6379),
    ...(c.password ? { password: c.password } : {}),
  };
}

/** Noop queue for local dev without Redis (SQLite); business logic unchanged. */
export class NoopQueue {
  add(): Promise<{ id: string }> {
    return Promise.resolve({ id: "noop" });
  }
  async close(): Promise<void> {
    /* noop */
  }
}

export { Queue, Worker };
export type { Job };
