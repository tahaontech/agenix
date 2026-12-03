/**
 * @agenix/metadata — application intelligence metadata. Source code remains authoritative.
 * Reproducible machine-readable model persisted in `.agenix/`. NOT a manually maintained duplicate.
 */

/** Stable logical identifier. e.g. `module:users`, `route:GET /api/users`, `service:UsersService`, `contract:ListUsers`, `model:User`, `frontend-route:/users`. */
export type NodeId = string;

/** Node type. */
export type NodeType =
  | "module"
  | "controller"
  | "route"
  | "provider"
  | "service"
  | "repository"
  | "contract"
  | "schema"
  | "model"
  | "entity"
  | "frontend-route"
  | "component"
  | "page"
  | "middleware"
  | "event"
  | "worker"
  | "scheduler"
  | "migration"
  | "source-file"
  | "app"
  | (string & {});

/** Explicit relationship type on every edge. */
export type EdgeType =
  | "contains"
  | "imports"
  | "exports"
  | "depends-on"
  | "provides"
  | "injects"
  | "uses"
  | "implements"
  | "extends"
  | "registered-in"
  | "route-handler"
  | "uses-contract"
  | "returns-contract"
  | "accepts-contract"
  | "model-relation"
  | "frontend-backend-contract"
  | "emits"
  | "subscribes"
  | "reads"
  | "writes"
  | "middleware"
  | "calls"
  | (string & {});

/** Source range. */
export interface SourceRange {
  readonly startLine: number;
  readonly startColumn: number;
  readonly endLine: number;
  readonly endColumn: number;
  readonly startOffset: number;
  readonly endOffset: number;
}

/** Graph node. */
export interface GraphNode {
  /** Stable logical identifier. */
  readonly id: NodeId;
  readonly type: NodeType;
  /** Logical name. */
  readonly name: string;
  /** Source file (absolute or repo-relative). */
  readonly sourceFile: string;
  readonly sourceRange: SourceRange;
  /** Arbitrary metadata. */
  readonly metadata: Readonly<Record<string, unknown>>;
  /** Content hash (incremental file hashing). */
  readonly contentHash: string;
}

/** Graph edge. Every edge has explicit relationship type. */
export interface GraphEdge {
  readonly from: NodeId;
  readonly to: NodeId;
  readonly type: EdgeType;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

/** Application graph. */
export interface ApplicationGraph {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
  readonly rootDir: string;
  readonly generatedAt: string;
  readonly version: string;
}

/** Structured architecture diagnostic. */
export interface ArchitectureDiagnostic {
  readonly severity: "error" | "warning" | "info" | "hint";
  readonly code: string;
  readonly message: string;
  readonly nodeId?: NodeId;
  readonly sourceFile?: string;
  readonly sourceRange?: SourceRange;
  readonly related?: readonly NodeId[];
}

/** Stable id. */
export function stableId(type: NodeType, name: string, sourceFile?: string): NodeId {
  return `${type}:${name}${sourceFile ? `@${normalizePath(sourceFile)}` : ""}`;
}
export function normalizePath(p: string): string {
  return p.replace(/\\/g, "/").replace(/\/+/g, "/");
}

export const METADATA_DIR = ".agenix";
export const GRAPH_FILE = "graph.json";
export const METADATA_VERSION = "1.0.0";

export function metadataDir(rootDir: string): string {
  return rootDir.replace(/\\/g, "/").replace(/\/+$/, "") + "/" + METADATA_DIR;
}
export function graphFile(rootDir: string): string {
  return metadataDir(rootDir) + "/" + GRAPH_FILE;
}
