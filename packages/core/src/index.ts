/**
 * Name of a supported JavaScript runtime.
 */
export type RuntimeName = "node" | "bun";

/**
 * Runtime-neutral adapter contract implemented identically by
 * `@agenix/runtime-node` and `@agenix/runtime-bun`.
 *
 * Implementations live in separate packages so framework-neutral code never
 * touches runtime-specific APIs.
 */
export interface RuntimeAdapter {
  /** Which runtime this adapter targets. */
  readonly name: RuntimeName;
  /** Runtime version string reported by the underlying runtime. */
  readonly version: string;
  /** Process arguments (excluding the runtime + entry executables). */
  readonly argv: readonly string[];
  /** Read-only snapshot of environment variables. Values may be `undefined`. */
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Current working directory. */
  cwd(): string;
}

/**
 * Base class for all framework errors.
 */
export class FrameworkError extends Error {
  /** Stable machine-readable error code. */
  readonly code: string;

  constructor(message: string, options: FrameworkErrorOptions = {}) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "FrameworkError";
    this.code = options.code ?? "FRAMEWORK_ERROR";
  }
}

export interface FrameworkErrorOptions {
  /** Stable machine-readable error code. */
  readonly code?: string;
  /** Underlying cause, forwarded to `Error.cause`. */
  readonly cause?: unknown;
}
