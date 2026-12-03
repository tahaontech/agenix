/**
 * @agenix/agent-core — agent development API for EXTERNAL autonomous coding agents.
 * **No built-in LLM.** No reimplemented tooling. Typed (Zod). Read-only default. Secret filtering. Project-root restriction. No unrestricted shell.
 */

import { z } from "zod";

export { z };

/** Permissions. **Read-only default.** Explicit write. No unrestricted shell. */
export type AgentPermission =
  "read" | "write" | "execute-tests" | "generate-code" | "apply-changes" | "dry-run" | "docs";
export const DEFAULT_PERMISSIONS: readonly AgentPermission[] = ["read", "docs"];

export interface AgentContextRequest {
  /** Task. */
  readonly task?: string;
  /** Focus changed files. */
  readonly changedFiles?: readonly string[];
  /** Relevant module filter. */
  readonly modules?: readonly string[];
  /** Token budget. */
  readonly tokenBudget?: number;
  /** Deterministic retrieval. */
  readonly deterministic?: boolean;
}

/** Project-root path restriction. */
export class ProjectRoot {
  readonly #root: string;
  constructor(root: string) {
    this.#root = normalize(root);
  }
  get root(): string {
    return this.#root;
  }
  /** Resolve + ensure inside project root. No escape. */
  resolve(p: string): string {
    const abs = collapse(
      normalize(p.startsWith("/") || /^[a-zA-Z]:/.test(p) ? p : joinPath(this.#root, p)),
    );
    const rel = abs.startsWith(this.#root) ? abs.slice(this.#root.length) : null;
    if (rel === null || rel.startsWith(".."))
      throw new AgentSecurityError(`Path escape blocked: ${p}`);
    return abs;
  }
  /** Within root. */
  contains(p: string): boolean {
    try {
      this.resolve(p);
      return true;
    } catch {
      return false;
    }
  }
}

function normalize(p: string): string {
  return p.replace(/\\/g, "/").replace(/\/+$/, "");
}
function joinPath(a: string, b: string): string {
  return `${a}/${b}`.replace(/\/+/g, "/");
}
function collapse(p: string): string {
  const parts: string[] = [];
  for (const seg of p.split("/")) {
    if (seg === "." || seg === "") {
      if (parts.length === 0 && p.startsWith("/")) parts.push("");
      continue;
    }
    if (seg === "..") {
      if (parts.length && parts[parts.length - 1] !== ".." && parts[parts.length - 1] !== "")
        parts.pop();
      else parts.push("..");
    } else parts.push(seg);
  }
  return parts.join("/") || "/";
}

export class AgentSecurityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgentSecurityError";
  }
}

/** Secret filtering (defense in depth). Never expose secrets/credentials/private env/unrelated source. */
export const SECRET_PATTERNS: readonly RegExp[] = [
  /\b(password|passwd|secret|token|api[_-]?key|authorization|credentials?|private[_-]?key|client[_-]?secret)\b\s*[:=]\s*\S+/gi,
  /\bBearer\s+[A-Za-z0-9._-]+/gi,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gi,
  /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /(postgres(ql)?|mysql|mongodb(\+srv)?):\/\/[^@\s]+@[^\s]+/gi,
];
export function filterSecrets(text: string): string {
  let out = text;
  for (const re of SECRET_PATTERNS) out = out.replace(re, "[redacted]");
  return out;
}
export function isSecretKey(key: string): boolean {
  return /password|secret|token|apikey|api_key|authorization|credential|privatekey|private_key/i.test(
    key,
  );
}

/** Operation logging (no secrets). */
export interface OperationLog {
  readonly op: string;
  readonly target?: string;
  readonly permission: AgentPermission;
  readonly dryRun: boolean;
  readonly ok: boolean;
  readonly timestamp: string;
  readonly message?: string;
}
export class OperationLogger {
  readonly #logs: OperationLog[] = [];
  log(entry: Omit<OperationLog, "timestamp">): void {
    this.#logs.push({
      ...entry,
      ...(entry.message ? { message: filterSecrets(entry.message) } : {}),
      timestamp: new Date().toISOString(),
    });
  }
  list(): readonly OperationLog[] {
    return [...this.#logs];
  }
}

/** Explicit tool schema. */
export const ToolSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  inputSchema: z.record(z.string(), z.unknown()),
  permission: z
    .enum(["read", "write", "execute-tests", "generate-code", "apply-changes", "dry-run", "docs"])
    .default("read"),
  readOnly: z.boolean().default(true),
});
export type ToolDefinition = z.infer<typeof ToolSchema>;

/** Code generation interface (no built-in LLM). */
export interface CodeGenerationRequest {
  readonly intent: string;
  readonly targetPath?: string;
  readonly context?: readonly string[];
  readonly dryRun?: boolean;
}
export interface CodeGenerationResult {
  readonly files: readonly { readonly path: string; readonly content: string }[];
  readonly dryRun: boolean;
  readonly applied: boolean;
  readonly conflicts?: readonly string[];
}
export interface CodeGenerator {
  generate(request: CodeGenerationRequest): Promise<CodeGenerationResult>;
}

/** Affected test execution interface. */
export interface AffectedTests {
  readonly tests: readonly string[];
  readonly reason: string;
}
export interface TestRunner {
  runAffected(
    changedFiles: readonly string[],
  ): Promise<{ affected: AffectedTests; passed?: boolean; output?: string }>;
}

/** Framework docs retrieval. */
export interface FrameworkDocs {
  search(query: string): Promise<readonly { title: string; content: string; source: string }[]>;
}
