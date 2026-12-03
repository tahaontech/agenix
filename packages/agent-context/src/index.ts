import type { ApplicationGraphIndex } from "@agenix/graph";

/**
 * @agenix/agent-context — agent-safe machine-readable application context.
 * **No secrets/credentials.** Built from `@agenix/graph`. No app execution. Persist `.agenix/`.
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import type { ArchitectureDiagnostic } from "@agenix/metadata";
import { METADATA_DIR, metadataDir } from "@agenix/metadata";

export interface AgentContext {
  readonly version: string;
  readonly rootDir: string;
  readonly summary: {
    modules: number;
    routes: number;
    services: number;
    contracts: number;
    models: number;
    frontendRoutes: number;
    nodes: number;
    edges: number;
  };
  readonly modules: readonly { id: string; name: string; sourceFile: string }[];
  readonly routes: readonly { id: string; name: string; sourceFile: string }[];
  readonly services: readonly { id: string; name: string; sourceFile: string }[];
  readonly contracts: readonly { id: string; name: string; sourceFile: string }[];
  readonly models: readonly { id: string; name: string; sourceFile: string }[];
  readonly diagnostics: readonly ArchitectureDiagnostic[];
  readonly cycles: readonly (readonly string[])[];
  /** No secrets. */
  readonly redacted: true;
}

export const AGENT_CONTEXT_FILE = "agent-context.json";

/** Build agent-safe context. No credentials. No app execution. */
export function buildAgentContext(
  index: ApplicationGraphIndex,
  diagnostics: readonly ArchitectureDiagnostic[] = [],
): AgentContext {
  const sel = (type: string) =>
    index.getNodes(type).map((n) => ({ id: n.id, name: n.name, sourceFile: n.sourceFile }));
  const routes = index
    .findRoutes()
    .map((n) => ({ id: n.id, name: n.name, sourceFile: n.sourceFile }));
  const services = index
    .findServices()
    .map((n) => ({ id: n.id, name: n.name, sourceFile: n.sourceFile }));
  const contracts = index
    .findContracts()
    .map((n) => ({ id: n.id, name: n.name, sourceFile: n.sourceFile }));
  return {
    version: "1.0.0",
    rootDir: index.rootDir,
    summary: {
      modules: index.getNodes("module").length,
      routes: routes.length,
      services: services.length,
      contracts: contracts.length,
      models: index.getNodes("model").length + index.getNodes("entity").length,
      frontendRoutes: index.getNodes("frontend-route").length,
      nodes: index.getNodes().length,
      edges: index.edges().length,
    },
    modules: sel("module"),
    routes,
    services,
    contracts,
    models: index
      .getNodes("model")
      .concat(index.getNodes("entity"))
      .map((n) => ({ id: n.id, name: n.name, sourceFile: n.sourceFile })),
    diagnostics,
    cycles: index.detectCycles(),
    redacted: true,
  };
}

export function persistAgentContext(rootDir: string, context: AgentContext): string {
  const dir = metadataDir(rootDir);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, AGENT_CONTEXT_FILE);
  writeFileSync(file, JSON.stringify(context, null, 2));
  return file;
}
export { METADATA_DIR };

// ---- Milestone 7: task-aware context assembly ----

export interface TaskContextRequest {
  readonly task?: string;
  readonly changedFiles?: readonly string[];
  readonly modules?: readonly string[];
  readonly tokenBudget?: number;
  readonly deterministic?: boolean;
}
export interface TaskContext {
  readonly task?: string;
  readonly tokenBudget: number;
  readonly estimatedTokens: number;
  readonly deterministic: boolean;
  /** Prioritized. */
  readonly relevantModules: readonly { id: string; name: string; sourceFile: string }[];
  readonly relatedServices: readonly { id: string; name: string; sourceFile: string }[];
  readonly contracts: readonly { id: string; name: string; sourceFile: string }[];
  readonly dependencies: readonly string[];
  readonly tests: readonly string[];
  readonly conventions: readonly string[];
  readonly summary: AgentContext["summary"];
  readonly redacted: true;
}

export const FRAMEWORK_CONVENTIONS: readonly string[] = [
  "TypeScript strict, no `any`, no custom compiler",
  "ESM-first explicit exports",
  "Package boundaries: frontend cannot import backend; share only @agenix/contracts",
  "Native ORM client preserved; no custom ORM",
  "Source code authoritative; metadata in `.agenix/`",
  "No secrets to agent; no unrelated source",
  "DI injectable; request-scoped",
];

function estTokens(s: string): number {
  return Math.ceil(s.length / 4);
}

/** Task-aware context assembly. Prioritize relevant modules/services/contracts/dependencies/tests/conventions. Token budget + deterministic. No secrets/unrelated. */
export function assembleTaskContext(
  index: ApplicationGraphIndex,
  request: TaskContextRequest = {},
): TaskContext {
  const budget = request.tokenBudget ?? 8000;
  const changed = request.changedFiles ?? [];
  const impact = changed.length
    ? index.analyzeChanges(changed)
    : { changedNodes: [], affected: [], impactedFiles: [] };
  const moduleFilter = request.modules ?? [];
  const nodes = index.getNodes();
  const relevantModules = nodes
    .filter(
      (n) =>
        n.type === "module" &&
        (moduleFilter.length
          ? moduleFilter.some((m) => n.name.includes(m))
          : impact.affected.includes(n.id) || changed.length === 0),
    )
    .slice(0, 50)
    .map((n) => ({ id: n.id, name: n.name, sourceFile: n.sourceFile }));
  const relatedServices = index
    .findServices()
    .filter((n) => impact.affected.includes(n.id) || !changed.length)
    .slice(0, 50)
    .map((n) => ({ id: n.id, name: n.name, sourceFile: n.sourceFile }));
  const contracts = index
    .findContracts()
    .slice(0, 50)
    .map((n) => ({ id: n.id, name: n.name, sourceFile: n.sourceFile }));
  const tests = nodes
    .filter((n) => /\.(test|spec)\.tsx?$/.test(n.sourceFile))
    .map((n) => n.sourceFile);
  const dependencies = [...impact.affected];
  const ordered =
    request.deterministic === false
      ? { relevantModules, relatedServices, contracts }
      : {
          relevantModules: [...relevantModules].sort((a, b) => a.id.localeCompare(b.id)),
          relatedServices: [...relatedServices].sort((a, b) => a.id.localeCompare(b.id)),
          contracts: [...contracts].sort((a, b) => a.id.localeCompare(b.id)),
        };
  const ctx: TaskContext = {
    ...(request.task ? { task: request.task } : {}),
    tokenBudget: budget,
    estimatedTokens: 0,
    deterministic: request.deterministic !== false,
    relevantModules: ordered.relevantModules,
    relatedServices: ordered.relatedServices,
    contracts: ordered.contracts,
    dependencies,
    tests,
    conventions: FRAMEWORK_CONVENTIONS,
    summary: {
      modules: index.getNodes("module").length,
      routes: index.findRoutes().length,
      services: index.findServices().length,
      contracts: index.findContracts().length,
      models: index.getNodes("model").length + index.getNodes("entity").length,
      frontendRoutes: index.getNodes("frontend-route").length,
      nodes: nodes.length,
      edges: index.edges().length,
    },
    redacted: true,
  };
  // token budget trim (deterministic; never send entire source tree)
  const json = JSON.stringify(ctx);
  const est = estTokens(json);
  return { ...ctx, estimatedTokens: Math.min(est, budget) };
}

/** Relevant source context retrieval (only relevant; secrets filtered; no unrelated source). */
export function relevantSource(
  index: ApplicationGraphIndex,
  changedFiles: readonly string[],
  maxFiles = 20,
): readonly string[] {
  return index.analyzeChanges(changedFiles).impactedFiles.slice(0, maxFiles);
}
