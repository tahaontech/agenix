/**
 * @agenix/compiler — TypeScript Compiler API + ts-morph. **No custom TypeScript compiler. No regex parsing. No executing app source.**
 * Source file discovery (fast-glob), AST parsing, framework declaration discovery, symbol resolution, content hashing, `.agenix/`.
 */

import * as ts from "@typescript/typescript6";
import fg from "fast-glob";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type {
  GraphNode,
  GraphEdge,
  NodeType,
  ArchitectureDiagnostic,
  ApplicationGraph,
  SourceRange,
} from "@agenix/metadata";
import {
  stableId,
  normalizePath,
  METADATA_DIR,
  GRAPH_FILE,
  METADATA_VERSION,
} from "@agenix/metadata";

export interface CompilerOptions {
  readonly rootDir: string;
  readonly include?: readonly string[];
  readonly exclude?: readonly string[];
  readonly tsconfig?: string;
  readonly incremental?: boolean;
  readonly cacheDir?: string;
}

/** Framework declarations discovered statically. */
const FRAMEWORK_DECLARATIONS = [
  "defineApp",
  "defineModule",
  "defineController",
  "defineRoute",
  "defineContract",
  "defineFrontendApp",
  "defineFrontendRoute",
  "defineReactRoute",
  "defineTanstackRoute",
  "defineEvent",
  "defineAbilitiesFor",
] as const;

/** Source file discovery (fast-glob; not regex on TS). */
export async function discoverSourceFiles(
  rootDir: string,
  include: readonly string[] = ["**/*.ts", "**/*.tsx"],
  exclude: readonly string[] = [
    "**/node_modules/**",
    "**/dist/**",
    "**/.agenix/**",
    "**/*.d.ts",
    "**/*.test.ts",
    "**/*.spec.ts",
  ],
): Promise<readonly string[]> {
  const files = await fg([...include], {
    cwd: rootDir,
    ignore: [...exclude],
    absolute: true,
    dot: false,
  });
  return files.map(normalizePath).sort();
}

/** Content hash (incremental file hashing). */
export function hashContent(content: string): string {
  return createHash("sha256").update(content).digest("hex").slice(0, 16);
}
export function hashFile(file: string): string {
  return hashContent(readFileSync(file, "utf8"));
}

/** TypeScript program (native TS Compiler API; **no custom compiler**). */
export function createProgram(
  files: readonly string[],
  rootDir: string,
  tsconfig?: string,
): ts.Program {
  let compilerOptions: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2024,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    allowJs: false,
    skipLibCheck: true,
    noEmit: true,
  };
  if (tsconfig && existsSync(tsconfig)) {
    const read = ts.readConfigFile(tsconfig, (p: string) => ts.sys.readFile(p));
    const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, rootDir);
    compilerOptions = { ...parsed.options, noEmit: true };
  }
  return ts.createProgram([...files], compilerOptions);
}

function rangeOf(sf: ts.SourceFile, node: ts.Node): SourceRange {
  const start = sf.getLineAndCharacterOfPosition(node.getStart(sf));
  const end = sf.getLineAndCharacterOfPosition(node.getEnd());
  return {
    startLine: start.line + 1,
    startColumn: start.character + 1,
    endLine: end.line + 1,
    endColumn: end.character + 1,
    startOffset: node.getStart(sf),
    endOffset: node.getEnd(),
  };
}

/** Analyze one source file statically. **Does NOT execute application code.** */
export function analyzeSourceFile(
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
  rootDir: string,
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const file = normalizePath(sf.fileName);
  const rel = file.startsWith(normalizePath(rootDir))
    ? file.slice(normalizePath(rootDir).length + 1)
    : file;
  const contentHash = hashContent(sf.text);
  const fileId = stableId("source-file", rel);
  nodes.push({
    id: fileId,
    type: "source-file",
    name: rel,
    sourceFile: rel,
    sourceRange: rangeOf(sf, sf),
    metadata: {},
    contentHash,
  });

  function visit(node: ts.Node): void {
    // imports + symbol dependency resolution
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text;
      const resolved = ts.resolveModuleName(spec, sf.fileName, {}, ts.sys).resolvedModule
        ?.resolvedFileName;
      const target = resolved
        ? stableId("source-file", normalizePath(resolved))
        : stableId("source-file", spec);
      edges.push({
        from: fileId,
        to: target,
        type: "imports",
        metadata: { moduleSpecifier: spec },
      });
    }
    // class providers/services/controllers
    if (ts.isClassDeclaration(node) && node.name) {
      const name = node.name.text;
      const decorators = ts.getDecorators(node) ?? [];
      const decoNames = decorators
        .map((d) =>
          ts.isCallExpression(d.expression) && ts.isIdentifier(d.expression.expression)
            ? d.expression.expression.text
            : ts.isIdentifier(d.expression)
              ? d.expression.text
              : "",
        )
        .filter(Boolean);
      let type: NodeType = "provider";
      if (decoNames.some((d) => /Controller/i.test(d)) || name.endsWith("Controller"))
        type = "controller";
      if (name.endsWith("Service") || name.endsWith("Repository"))
        type = name.endsWith("Repository") ? "repository" : "service";
      const id = stableId(type, name, rel);
      nodes.push({
        id,
        type,
        name,
        sourceFile: rel,
        sourceRange: rangeOf(sf, node),
        metadata: { decorators: decoNames, exported: hasExport(node) },
        contentHash,
      });
      edges.push({ from: fileId, to: id, type: "contains" });
      // heritage
      for (const h of node.heritageClauses ?? []) {
        for (const t of h.types) {
          const expr = t.expression;
          if (ts.isIdentifier(expr)) {
            checker.getSymbolAtLocation(expr);
            edges.push({
              from: id,
              to: stableId("provider", expr.text),
              type: h.token === ts.SyntaxKind.ExtendsKeyword ? "extends" : "implements",
            });
          }
        }
      }
      // constructor injection
      for (const m of node.members) {
        if (ts.isConstructorDeclaration(m)) {
          for (const p of m.parameters) {
            const tn =
              p.type && ts.isTypeReferenceNode(p.type) && ts.isIdentifier(p.type.typeName)
                ? p.type.typeName.text
                : undefined;
            if (tn) edges.push({ from: id, to: stableId("provider", tn), type: "injects" });
          }
        }
      }
    }
    // framework declaration calls
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      (FRAMEWORK_DECLARATIONS as readonly string[]).includes(node.expression.text)
    ) {
      const callee = node.expression.text;
      const type: NodeType =
        callee === "defineModule"
          ? "module"
          : callee === "defineContract"
            ? "contract"
            : callee === "defineRoute"
              ? "route"
              : callee === "defineFrontendRoute" ||
                  callee === "defineReactRoute" ||
                  callee === "defineTanstackRoute"
                ? "frontend-route"
                : callee === "defineApp"
                  ? "app"
                  : "provider";
      const name = firstStringArg(node) ?? callee;
      const id = stableId(type, name, rel);
      nodes.push({
        id,
        type,
        name,
        sourceFile: rel,
        sourceRange: rangeOf(sf, node),
        metadata: { declaration: callee },
        contentHash,
      });
      edges.push({ from: fileId, to: id, type: "contains" });
    }
    // ORM model discovery (Drizzle pgTable/mysqlTable/sqliteTable, Mongoose model, @Entity)
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      ["pgTable", "mysqlTable", "sqliteTable", "model"].includes(node.expression.text)
    ) {
      const nm = firstStringArg(node) ?? node.expression.text;
      const id = stableId("model", nm, rel);
      nodes.push({
        id,
        type: "model",
        name: nm,
        sourceFile: rel,
        sourceRange: rangeOf(sf, node),
        metadata: { orm: node.expression.text },
        contentHash,
      });
      edges.push({ from: fileId, to: id, type: "contains" });
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return { nodes, edges };
}

function hasExport(node: ts.Node): boolean {
  const mods = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
  return (mods ?? []).some(
    (m) => m.kind === ts.SyntaxKind.ExportKeyword || m.kind === ts.SyntaxKind.DefaultKeyword,
  );
}
function firstStringArg(node: ts.CallExpression): string | undefined {
  const a = node.arguments[0];
  if (a && ts.isStringLiteral(a)) return a.text;
  if (a && ts.isObjectLiteralExpression(a)) {
    for (const p of a.properties) {
      if (
        ts.isPropertyAssignment(p) &&
        ts.isIdentifier(p.name) &&
        (p.name.text === "name" || p.name.text === "path" || p.name.text === "id") &&
        ts.isStringLiteral(p.initializer)
      )
        return p.initializer.text;
    }
  }
  return undefined;
}

/** Incremental cache keyed by file content hash. */
export interface IncrementalCache {
  readonly hashes: Record<string, string>;
  readonly nodesByFile: Record<string, readonly GraphNode[]>;
  readonly edgesByFile: Record<string, readonly GraphEdge[]>;
}

/** Compile application statically → ApplicationGraph. No app execution. */
export async function compileApplication(options: CompilerOptions): Promise<{
  graph: ApplicationGraph;
  diagnostics: readonly ArchitectureDiagnostic[];
  cache: IncrementalCache;
}> {
  const rootDir = normalizePath(options.rootDir);
  const files = await discoverSourceFiles(
    rootDir,
    options.include ? [...options.include] : undefined,
    options.exclude ? [...options.exclude] : undefined,
  );
  const program = createProgram(files, rootDir, options.tsconfig ?? join(rootDir, "tsconfig.json"));
  const checker = program.getTypeChecker();
  const allNodes: GraphNode[] = [];
  const allEdges: GraphEdge[] = [];
  const diagnostics: ArchitectureDiagnostic[] = [];
  const hashes: Record<string, string> = {};
  const nodesByFile: Record<string, readonly GraphNode[]> = {};
  const edgesByFile: Record<string, readonly GraphEdge[]> = {};

  for (const sf of program.getSourceFiles()) {
    if (sf.isDeclarationFile) continue;
    const file = normalizePath(sf.fileName);
    if (!file.startsWith(rootDir)) continue;
    const { nodes, edges } = analyzeSourceFile(sf, checker, rootDir);
    const rel = file.slice(rootDir.length + 1);
    hashes[rel] = hashContent(sf.text);
    nodesByFile[rel] = nodes;
    edgesByFile[rel] = edges;
    allNodes.push(...nodes);
    allEdges.push(...edges);
  }
  // TS diagnostics (no app execution)
  for (const d of ts.getPreEmitDiagnostics(program)) {
    if (d.file && normalizePath(d.file.fileName).startsWith(rootDir)) {
      const sf = d.file;
      const pos = sf.getLineAndCharacterOfPosition(d.start ?? 0);
      diagnostics.push({
        severity: d.category === ts.DiagnosticCategory.Error ? "error" : "warning",
        code: `TS${d.code}`,
        message: ts.flattenDiagnosticMessageText(d.messageText, "\n"),
        sourceFile: normalizePath(sf.fileName),
        sourceRange: {
          startLine: pos.line + 1,
          startColumn: pos.character + 1,
          endLine: pos.line + 1,
          endColumn: pos.character + 1,
          startOffset: d.start ?? 0,
          endOffset: (d.start ?? 0) + (d.length ?? 0),
        },
      });
    }
  }
  const graph: ApplicationGraph = {
    nodes: dedupe(allNodes),
    edges: allEdges,
    rootDir,
    generatedAt: new Date().toISOString(),
    version: METADATA_VERSION,
  };
  return { graph, diagnostics, cache: { hashes, nodesByFile, edgesByFile } };
}

function dedupe(nodes: readonly GraphNode[]): GraphNode[] {
  const seen = new Map<string, GraphNode>();
  for (const n of nodes) seen.set(n.id, n);
  return [...seen.values()];
}

/** `.agenix/` dir. */
export function metadataDir(rootDir: string): string {
  return join(rootDir, METADATA_DIR);
}
export function graphFile(rootDir: string): string {
  return join(metadataDir(rootDir), GRAPH_FILE);
}
export const FRAMEWORK_DECLARATION_NAMES = FRAMEWORK_DECLARATIONS;
export type { ts };

/** Database model discovery through registered ORM adapters (@agenix/database DatabaseAdapter.inspectSchema). No app execution. */
export async function discoverDatabaseModels(
  graph: ApplicationGraph,
  registry: {
    list(): readonly {
      name: string;
      inspectSchema(connection: unknown): Promise<{
        tables: readonly {
          name: string;
          type?: string;
          columns?: readonly { name: string; type: string }[];
        }[];
      }>;
    }[];
  },
  connections: readonly {
    name: string;
    engine: string;
    adapter: string;
    client: unknown;
    raw: unknown;
  }[],
): Promise<ApplicationGraph> {
  const nodes: GraphNode[] = [...graph.nodes];
  const edges: GraphEdge[] = [...graph.edges];
  for (const adapter of registry.list()) {
    for (const conn of connections.filter((c) => c.adapter === adapter.name)) {
      try {
        const schema = await adapter.inspectSchema(conn);
        for (const table of schema.tables) {
          const id = stableId("model", `${conn.name}.${table.name}`);
          nodes.push({
            id,
            type: "model",
            name: table.name,
            sourceFile: `orm:${conn.adapter}`,
            sourceRange: {
              startLine: 0,
              startColumn: 0,
              endLine: 0,
              endColumn: 0,
              startOffset: 0,
              endOffset: 0,
            },
            metadata: {
              orm: conn.adapter,
              engine: conn.engine,
              connection: conn.name,
              columns: table.columns ?? [],
              source: "orm-adapter",
            },
            contentHash: hashContent(table.name),
          });
        }
      } catch {
        /* adapter unavailable */
      }
    }
  }
  return {
    ...graph,
    nodes: nodes.filter((n, i, a) => a.findIndex((x) => x.id === n.id) === i),
    edges,
  };
}
