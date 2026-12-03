import { pino } from "pino";

/** Severity of a {@link Diagnostic}. */
export type DiagnosticSeverity = "error" | "warning" | "info" | "hint";

/** A single diagnostic message. */
export interface Diagnostic {
  readonly severity: DiagnosticSeverity;
  readonly message: string;
  /** Component that produced the diagnostic. */
  readonly source?: string;
  /** Stable machine-readable code. */
  readonly code?: string;
}

/** Receiver of diagnostics. */
export interface DiagnosticSink {
  report(diagnostic: Diagnostic): void;
}

/** Sink that discards everything. */
export const noopDiagnosticSink: DiagnosticSink = {
  report() {
    /* intentionally empty */
  },
};

/** In-memory sink collecting diagnostics for inspection. */
export class DiagnosticCollector implements DiagnosticSink {
  private readonly collected: Diagnostic[] = [];

  report(diagnostic: Diagnostic): void {
    this.collected.push(diagnostic);
  }

  /** Snapshot of collected diagnostics. */
  get diagnostics(): readonly Diagnostic[] {
    return [...this.collected];
  }

  /** Diagnostics with `error` severity. */
  get errors(): readonly Diagnostic[] {
    return this.collected.filter((d) => d.severity === "error");
  }

  /** Clear collected diagnostics. */
  clear(): void {
    this.collected.length = 0;
  }
}

/* ------------------------------------------------------------------ *
 * Structured logging (Pino)
 * ------------------------------------------------------------------ */

/** Structured logger (Pino). */
export type Logger = ReturnType<typeof pino>;

/** Create a Pino structured logger. */
export function createLogger(
  options: Parameters<typeof pino>[0] = {},
  stream?: Parameters<typeof pino>[1],
): Logger {
  return stream !== undefined ? pino(options, stream) : pino(options);
}

/** {@link DiagnosticSink} that forwards diagnostics to a Pino logger. */
export class PinoDiagnosticSink implements DiagnosticSink {
  private readonly logger: Logger;
  constructor(logger: Logger) {
    this.logger = logger;
  }

  report(diagnostic: Diagnostic): void {
    const payload = {
      ...(diagnostic.source !== undefined ? { source: diagnostic.source } : {}),
      ...(diagnostic.code !== undefined ? { code: diagnostic.code } : {}),
    };
    switch (diagnostic.severity) {
      case "error":
        this.logger.error(payload, diagnostic.message);
        break;
      case "warning":
        this.logger.warn(payload, diagnostic.message);
        break;
      case "hint":
        this.logger.trace(payload, diagnostic.message);
        break;
      case "info":
        this.logger.info(payload, diagnostic.message);
        break;
    }
  }
}

export * from "./architecture";
