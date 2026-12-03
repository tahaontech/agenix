/**
 * @agenix/graph — application graph. **No graph database required.** Reverse dependency index. Cycle + orphan + change impact + boundary.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import type {
  ApplicationGraph,
  GraphNode,
  GraphEdge,
  NodeId,
  EdgeType,
  NodeType,
  ArchitectureDiagnostic,
} from "@agenix/metadata";
import { metadataDir, graphFile, METADATA_DIR, GRAPH_FILE } from "@agenix/metadata";

export class ApplicationGraphIndex {
  readonly #nodes = new Map<NodeId, GraphNode>();
  readonly #edges: GraphEdge[] = [];
  /** Reverse dependency index: node → dependents. */
  readonly #dependents = new Map<NodeId, Set<NodeId>>();
  /** Forward: node → dependencies. */
  readonly #dependencies = new Map<NodeId, Set<NodeId>>();
  readonly rootDir: string;

  constructor(graph: ApplicationGraph) {
    this.rootDir = graph.rootDir;
    for (const n of graph.nodes) this.#nodes.set(n.id, n);
    for (const e of graph.edges) {
      this.#edges.push(e);
      add(this.#dependencies, e.from, e.to);
      add(this.#dependents, e.to, e.from);
    }
  }

  /** getNode */
  getNode(id: NodeId): GraphNode | undefined {
    return this.#nodes.get(id);
  }
  /** getNodes (optional type filter) */
  getNodes(type?: NodeType): readonly GraphNode[] {
    const all = [...this.#nodes.values()];
    return type ? all.filter((n) => n.type === type) : all;
  }
  edges(): readonly GraphEdge[] {
    return [...this.#edges];
  }
  edgesOf(id: NodeId): readonly GraphEdge[] {
    return this.#edges.filter((e) => e.from === id || e.to === id);
  }

  /** dependencies (outgoing; reverse dependency index counterpart `dependents`) */
  dependencies(id: NodeId, type?: EdgeType): readonly NodeId[] {
    const s = this.#dependencies.get(id) ?? new Set();
    return [...s].filter(
      (t) => !type || this.#edges.some((e) => e.from === id && e.to === t && e.type === type),
    );
  }
  /** dependents (reverse dependency index) */
  dependents(id: NodeId, type?: EdgeType): readonly NodeId[] {
    const s = this.#dependents.get(id) ?? new Set();
    return [...s].filter(
      (t) => !type || this.#edges.some((e) => e.to === id && e.from === t && e.type === type),
    );
  }

  /** transitive dependents (impact). */
  transitiveDependents(id: NodeId): readonly NodeId[] {
    return reachable(id, (n) => this.dependents(n));
  }
  transitiveDependencies(id: NodeId): readonly NodeId[] {
    return reachable(id, (n) => this.dependencies(n));
  }

  /** findRoutes */
  findRoutes(): readonly GraphNode[] {
    return this.getNodes("route").concat(this.getNodes("frontend-route"));
  }
  /** findServices */
  findServices(): readonly GraphNode[] {
    return this.getNodes("service").concat(this.getNodes("provider"), this.getNodes("repository"));
  }
  /** findContracts */
  findContracts(): readonly GraphNode[] {
    return this.getNodes("contract").concat(this.getNodes("schema"));
  }

  /** detectCycles (Tarjan-ish DFS on depends-on/imports/injects/extends). */
  detectCycles(): readonly (readonly NodeId[])[] {
    const cycles: NodeId[][] = [];
    const WHITE = 0,
      GRAY = 1,
      BLACK = 2;
    const color = new Map<NodeId, number>();
    const stack: NodeId[] = [];
    const adj = (n: NodeId) => [...(this.#dependencies.get(n) ?? new Set())];
    const dfs = (n: NodeId): void => {
      color.set(n, GRAY);
      stack.push(n);
      for (const m of adj(n)) {
        const c = color.get(m) ?? WHITE;
        if (c === GRAY) {
          const i = stack.indexOf(m);
          cycles.push(stack.slice(i).concat(m));
        } else if (c === WHITE) dfs(m);
      }
      stack.pop();
      color.set(n, BLACK);
    };
    for (const n of this.#nodes.keys()) if ((color.get(n) ?? WHITE) === WHITE) dfs(n);
    return cycles;
  }

  /** orphan detection (no dependents + no dependencies, excluding source-file/app/module roots). */
  findOrphans(): readonly NodeId[] {
    const out: NodeId[] = [];
    for (const id of this.#nodes.keys()) {
      const n = this.#nodes.get(id);
      if (!n) continue;
      if (["source-file", "app", "module"].includes(n.type)) continue;
      if (!this.#dependents.get(id)?.size && !this.#dependencies.get(id)?.size) out.push(id);
    }
    return out;
  }

  /** change impact analysis: given changed source files, affected nodes + transitive dependents. */
  analyzeChanges(changedFiles: readonly string[]): {
    changedNodes: readonly NodeId[];
    affected: readonly NodeId[];
    impactedFiles: readonly string[];
  } {
    const changedNodes = this.getNodes()
      .filter((n) => changedFiles.some((f) => n.sourceFile.endsWith(f) || f.endsWith(n.sourceFile)))
      .map((n) => n.id);
    const affected = new Set<NodeId>();
    for (const id of changedNodes) {
      affected.add(id);
      for (const d of this.transitiveDependents(id)) affected.add(d);
    }
    const impactedFiles = [
      ...new Set(
        [...affected]
          .map((id) => this.#nodes.get(id)?.sourceFile)
          .filter((x): x is string => Boolean(x)),
      ),
    ];
    return { changedNodes, affected: [...affected], impactedFiles };
  }

  /** validateBoundaries */
  validateBoundaries(rules: readonly BoundaryRule[]): readonly ArchitectureDiagnostic[] {
    const diags: ArchitectureDiagnostic[] = [];
    for (const e of this.#edges) {
      for (const rule of rules) {
        if (
          matchNode(e.from, this.#nodes, rule.from) &&
          matchNode(e.to, this.#nodes, rule.to) &&
          (!rule.types || rule.types.includes(e.type))
        ) {
          diags.push({
            severity: "error",
            code: "BOUNDARY_VIOLATION",
            message: rule.message ?? `Boundary violation: ${e.from} -[${e.type}]-> ${e.to}`,
            nodeId: e.from,
            related: [e.to],
          });
        }
      }
    }
    return diags;
  }

  /** serialize reproducible. */
  toJSON(): ApplicationGraph {
    return {
      nodes: this.getNodes(),
      edges: this.edges(),
      rootDir: this.rootDir,
      generatedAt: "",
      version: "1.0.0",
    };
  }

  /** persist `.agenix/`. */
  persist(rootDir = this.rootDir): string {
    const dir = metadataDir(rootDir);
    mkdirSync(dir, { recursive: true });
    const file = graphFile(rootDir);
    writeFileSync(file, JSON.stringify(this.toJSON(), null, 2));
    return file;
  }
  /** load `.agenix/`. */
  static load(rootDir: string): ApplicationGraphIndex {
    const file = graphFile(rootDir);
    const graph = JSON.parse(readFileSync(file, "utf8")) as ApplicationGraph;
    return new ApplicationGraphIndex(graph);
  }
  static persisted(rootDir: string): boolean {
    return existsSync(join(rootDir, METADATA_DIR, GRAPH_FILE));
  }
}

export interface BoundaryRule {
  readonly from: string | RegExp;
  readonly to: string | RegExp;
  readonly types?: readonly EdgeType[];
  readonly message?: string;
}

function matchNode(id: NodeId, nodes: Map<NodeId, GraphNode>, pattern: string | RegExp): boolean {
  const n = nodes.get(id);
  const name = n?.name ?? id;
  return typeof pattern === "string"
    ? id.includes(pattern) || name.includes(pattern)
    : pattern.test(id) || pattern.test(name);
}
function add(map: Map<NodeId, Set<NodeId>>, k: NodeId, v: NodeId): void {
  const s = map.get(k) ?? new Set();
  s.add(v);
  map.set(k, s);
}
function reachable(start: NodeId, next: (n: NodeId) => readonly NodeId[]): readonly NodeId[] {
  const seen = new Set<NodeId>();
  const stack = [...next(start)];
  while (stack.length) {
    const n = stack.pop();
    if (n === undefined) continue;
    if (seen.has(n)) continue;
    seen.add(n);
    stack.push(...next(n));
  }
  return [...seen];
}

// ---- Incremental graph updates ----

/** Rebuild incremental: reuse unchanged files from cache; match full rebuild. */
export async function incrementalUpdate(
  index: ApplicationGraphIndex,
  changedFiles: readonly string[],
  recompile: (files: readonly string[]) => Promise<ApplicationGraph>,
): Promise<ApplicationGraphIndex> {
  const next = await recompile(changedFiles);
  const current = index.toJSON();
  const changed = new Set(changedFiles);
  const keptNodes = current.nodes.filter(
    (n) => !changedFiles.some((f) => n.sourceFile.endsWith(f) || f.endsWith(n.sourceFile)),
  );
  const keptEdges = current.edges.filter((e) => {
    const f = index.getNode(e.from);
    const t = index.getNode(e.to);
    return !(f && changed.has(f.sourceFile)) && !(t && changed.has(t.sourceFile));
  });
  void changed;
  const merged: ApplicationGraph = {
    ...current,
    nodes: dedupe(keptNodes.concat(next.nodes)),
    edges: keptEdges.concat(next.edges),
  };
  return new ApplicationGraphIndex(merged);
}

function dedupe(nodes: readonly GraphNode[]): GraphNode[] {
  const seen = new Map<NodeId, GraphNode>();
  for (const n of nodes) seen.set(n.id, n);
  return [...seen.values()];
}

/** Standard framework boundaries (frontend↔backend, runtime-specific, etc.). */
export const DEFAULT_BOUNDARY_RULES: readonly BoundaryRule[] = [
  {
    from: /frontend/,
    to: /backend-hono|@agenix\/backend|@agenix\/database/,
    message: "Frontend must not import backend implementation",
  },
  {
    from: /frontend/,
    to: /node_modules\/@agenix\/runtime-bun|@agenix\/runtime-node/,
    message: "Frontend must not import runtime-specific",
  },
];

export { METADATA_DIR, GRAPH_FILE };
