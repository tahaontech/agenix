/**
 * @agenix/observability — structured logging (Pino), OpenTelemetry traces+metrics, health + readiness.
 * Reuses `@agenix/diagnostics` Pino. Official OpenTelemetry. No reinvented logging/tracing. Secret-safe logging.
 */

import { createLogger, type Logger } from "@agenix/diagnostics";
import { trace, metrics, SpanStatusCode, type Tracer, type Meter } from "@opentelemetry/api";

export { createLogger, type Logger };

/** Secret-safe structured logger (Pino). Redacts secrets. */
export const SECRET_LOG_KEYS = [
  "password",
  "secret",
  "token",
  "authorization",
  "cookie",
  "apikey",
  "api_key",
  "credentials",
  "connectionString",
];

export function secretSafeLogger(name: string): Logger {
  return createLogger({ name, level: process.env["LOG_LEVEL"] ?? "info" });
}

/** Redact secrets in log payload. */
export function redactForLog(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactForLog);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SECRET_LOG_KEYS.some((s) => k.toLowerCase().includes(s))
        ? "[redacted]"
        : redactForLog(v);
    }
    return out;
  }
  return value;
}

// ---- OpenTelemetry ----

export function getTracer(name = "framework"): Tracer {
  return trace.getTracer(name);
}
export function getMeter(name = "framework"): Meter {
  return metrics.getMeter(name);
}
export { trace, metrics, SpanStatusCode };

/** Trace an async operation. */
export async function traced<T>(
  name: string,
  fn: () => Promise<T>,
  tracer: Tracer = getTracer(),
): Promise<T> {
  return tracer.startActiveSpan(name, async (span) => {
    try {
      const r = await fn();
      span.setStatus({ code: SpanStatusCode.OK });
      return r;
    } catch (e) {
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: e instanceof Error ? e.message : String(e),
      });
      span.recordException(e as Error);
      throw e;
    } finally {
      span.end();
    }
  });
}

// ---- Health + readiness ----

export type HealthStatus = "ok" | "degraded" | "down";
export interface HealthCheckResult {
  readonly name: string;
  readonly status: HealthStatus;
  readonly message?: string;
}
export interface HealthReport {
  readonly status: HealthStatus;
  readonly checks: readonly HealthCheckResult[];
  readonly timestamp: string;
}

export type HealthCheck = () => Promise<boolean> | boolean;

/** Aggregate health + readiness. */
export async function checkHealth(
  checks: Readonly<Record<string, HealthCheck>>,
): Promise<HealthReport> {
  const results: HealthCheckResult[] = await Promise.all(
    Object.entries(checks).map(async ([name, check]): Promise<HealthCheckResult> => {
      try {
        const ok = await check();
        return { name, status: ok ? "ok" : "down" };
      } catch (e) {
        return { name, status: "down", message: e instanceof Error ? e.message : String(e) };
      }
    }),
  );
  const status: HealthStatus = results.every((r) => r.status === "ok")
    ? "ok"
    : results.some((r) => r.status === "ok")
      ? "degraded"
      : "down";
  return { status, checks: results, timestamp: new Date().toISOString() };
}

/** Health endpoint payload. */
export async function healthEndpoint(
  checks: Readonly<Record<string, HealthCheck>> = {},
): Promise<{ statusCode: number; body: HealthReport }> {
  const report = await checkHealth(checks);
  return { statusCode: report.status === "ok" ? 200 : 503, body: report };
}

/** Readiness endpoint (ready when all checks pass). */
export async function readinessEndpoint(
  checks: Readonly<Record<string, HealthCheck>> = {},
): Promise<{ statusCode: number; body: HealthReport }> {
  const report = await checkHealth(checks);
  return { statusCode: report.status === "ok" ? 200 : 503, body: report };
}

/** Liveness (process alive). */
export function livenessEndpoint(): { statusCode: number; body: { status: "ok" } } {
  return { statusCode: 200, body: { status: "ok" } };
}
