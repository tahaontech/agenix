/**
 * `agenix new <name>` project generation. Reusable templates. Core identical across agents; only agent integration differs.
 * Validates name + target dir; prevents overwrite; interactive selection; `--no-interactive`; conflicting flag rejection; progress.
 */

import { mkdir, writeFile, access } from "node:fs/promises";
import { join, resolve } from "node:path";
import process from "node:process";
import { codingAgentRegistry, type CodingAgentAdapter } from "./coding-agent";
import {
  sharedInstructions,
  AGENIX_VERSION,
  CORE_TEMPLATE_VERSION,
  PROJECT_METADATA_SCHEMA_VERSION,
  PROJECT_METADATA_FILE,
} from "./coding-agent/shared";

export interface NewProjectOptions {
  readonly projectName: string;
  readonly agent?: string;
  /** Shorthand + --agent conflicts pre-resolved; raw flags for detection. */
  readonly claude?: boolean;
  readonly codex?: boolean;
  readonly opencode?: boolean;
  readonly none?: boolean;
  readonly agentFlag?: string;
  readonly noInteractive?: boolean;
  readonly json?: boolean;
  readonly cwd?: string;
  readonly progress?: (msg: string) => void;
  readonly promptSelect?: (agents: readonly CodingAgentAdapter[]) => Promise<string>;
}

export class NewProjectError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "NewProjectError";
    this.code = code;
  }
}

const NAME_RE = /^[a-z0-9][a-z0-9-_]*$/i;

export function validateProjectName(name: string): void {
  if (!name) throw new NewProjectError("INVALID_NAME", "Project name is required.");
  if (name.length > 214)
    throw new NewProjectError("INVALID_NAME", "Project name too long (max 214).");
  if (name.startsWith(".") || name.startsWith("_") || name.startsWith("-"))
    throw new NewProjectError("INVALID_NAME", "Project name cannot start with '.', '_' or '-'.");
  if (
    name.includes("..") ||
    name.includes("/") ||
    name.includes("\\") ||
    name.includes("@") ||
    name.includes(" ")
  )
    throw new NewProjectError("INVALID_NAME", `Invalid project name "${name}".`);
  if (!NAME_RE.test(name))
    throw new NewProjectError(
      "INVALID_NAME",
      `Invalid project name "${name}" (use letters, numbers, '-', '_').`,
    );
}

/** Resolve agent from shorthand + `--agent`, reject conflicts. */
export function resolveAgent(opts: {
  claude?: boolean;
  codex?: boolean;
  opencode?: boolean;
  none?: boolean;
  agentFlag?: string;
}): string | undefined {
  const selected: string[] = [];
  if (opts.claude) selected.push("claude");
  if (opts.codex) selected.push("codex");
  if (opts.opencode) selected.push("opencode");
  if (opts.none) selected.push("none");
  if (opts.agentFlag?.length) selected.push(opts.agentFlag);
  const unique = [...new Set(selected)];
  if (unique.length > 1)
    throw new NewProjectError(
      "CONFLICTING_AGENT_FLAGS",
      `Conflicting agent flags: ${unique.join(", ")}. Specify exactly one (--claude|--codex|--opencode|--agent <id>|--agent none|--no-interactive).`,
    );
  return unique[0];
}

export async function createNewProject(
  options: NewProjectOptions,
): Promise<{ projectDir: string; agent: string; createdFiles: string[]; metadataFile: string }> {
  const progress = options.progress ?? (() => undefined);
  validateProjectName(options.projectName);

  let agentId = options.agent ?? resolveAgent(options);
  // interactive selection when no agent + interactive
  if (!agentId) {
    if (options.noInteractive) agentId = "none";
    else if (options.promptSelect) agentId = await options.promptSelect(codingAgentRegistry.list());
    else agentId = "none";
  }
  const adapter = codingAgentRegistry.get(agentId);
  if (!adapter)
    throw new NewProjectError(
      "UNKNOWN_AGENT",
      `Unknown coding agent "${agentId}". Supported: ${codingAgentRegistry.ids().join(", ")}.`,
    );

  const cwd = options.cwd ?? process.cwd();
  const projectDir = resolve(cwd, options.projectName);
  // prevent accidental overwriting of existing projects
  try {
    await access(projectDir);
    throw new NewProjectError(
      "TARGET_EXISTS",
      `Target directory already exists: ${projectDir}. Refusing to overwrite.`,
    );
  } catch (e) {
    if (e instanceof NewProjectError) throw e; /* not exists: ok */
  }

  progress(`Creating Agenix project "${options.projectName}"...`);
  await mkdir(projectDir, { recursive: true });

  const created: string[] = [];
  async function w(path: string, content: string): Promise<void> {
    const full = join(projectDir, path);
    await mkdir(join(full, ".."), { recursive: true });
    await writeFile(full, content, { flag: "wx" });
    created.push(path);
  }

  // ---- core Agenix project template (identical regardless of agent) ----
  const pkg = {
    name: options.projectName,
    version: "0.0.0",
    type: "module",
    scripts: {
      dev: "agenix dev",
      build: "agenix build",
      start: "agenix start",
      test: "vitest run",
      check: "pnpm check",
    },
    dependencies: {
      "@agenix/core": `^${AGENIX_VERSION}`,
      "@agenix/application": `^${AGENIX_VERSION}`,
      "@agenix/cli": `^${AGENIX_VERSION}`,
    },
    devDependencies: {},
  };
  await w("package.json", JSON.stringify(pkg, null, 2) + "\n");
  await w(
    "tsconfig.json",
    JSON.stringify(
      {
        compilerOptions: {
          strict: true,
          noImplicitAny: true,
          exactOptionalPropertyTypes: true,
          noUncheckedIndexedAccess: true,
          module: "ESNext",
          moduleResolution: "Bundler",
          target: "ES2024",
          verbatimModuleSyntax: true,
        },
      },
      null,
      2,
    ) + "\n",
  );
  await w("agenix.config.ts", `export default { name: ${JSON.stringify(options.projectName)} };\n`);
  await w(
    "src/index.ts",
    `import { defineApp, defineModule } from "@agenix/application";\n\nconst appModule = defineModule({ name: "app", providers: [] });\nexport const app = defineApp({ name: ${JSON.stringify(options.projectName)}, modules: [appModule] });\n`,
  );
  await w(".gitignore", "node_modules\ndist\n.agenix\n.env\n");

  // ---- shared + agent-specific instructions ----
  const shared = sharedInstructions(options.projectName);
  const agentCreated = await adapter.generate(projectDir, {
    projectName: options.projectName,
    sharedInstructions: shared,
    coreTemplateVersion: CORE_TEMPLATE_VERSION,
  });
  for (const p of agentCreated)
    created.push(p.replace(projectDir + "/", "").replace(projectDir + "\\", ""));

  // ---- .agenix/project.json versioned metadata ----
  const metadata = {
    schemaVersion: PROJECT_METADATA_SCHEMA_VERSION,
    projectName: options.projectName,
    agenixVersion: AGENIX_VERSION,
    codingAgent: adapter.id,
    createdAt: new Date().toISOString(),
    templateVersion: CORE_TEMPLATE_VERSION,
  };
  await w(PROJECT_METADATA_FILE, JSON.stringify(metadata, null, 2) + "\n");

  // validate generated agent config
  const validation = await adapter.validate(projectDir);
  if (!validation.ok)
    throw new NewProjectError(
      "AGENT_CONFIG_INVALID",
      `Generated agent config invalid: ${validation.issues.join("; ")}`,
    );

  progress(`Project "${options.projectName}" created (agent: ${adapter.displayName}).`);
  return {
    projectDir,
    agent: adapter.id,
    createdFiles: [...new Set(created)].sort(),
    metadataFile: PROJECT_METADATA_FILE,
  };
}
