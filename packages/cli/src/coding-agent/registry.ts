/**
 * Coding-agent adapter architecture. **Registry-based**, extensible (Cursor/Copilot/Gemini/Windsurf...).
 * No built-in LLM. Does not install agents. Preserves existing user config (no overwrite).
 */

/** Coding agent identifier. */
export type CodingAgentId = "claude" | "codex" | "opencode" | "none" | (string & {});

/** Common interface every adapter implements. */
export interface CodingAgentAdapter {
  /** Agent identification. */
  readonly id: CodingAgentId;
  /** Display name. */
  readonly displayName: string;
  /** CLI shorthand flag (e.g. `--claude`). */
  readonly shorthandFlag?: string;
  /** Whether `--agent <id>` accepts this id. */
  readonly aliases?: readonly string[];
  /** Required dependencies / optional integrations (not installed automatically). */
  readonly requiredDependencies?: readonly string[];
  readonly optionalIntegrations?: readonly string[];
  /** Generate agent-specific files (instructions + config + dirs). `noOverwrite`. */
  generate(projectDir: string, ctx: AgentGenerationContext): Promise<readonly string[]>;
  /** Validate generated configuration. */
  validate(projectDir: string): Promise<{ ok: boolean; issues: readonly string[] }>;
}

export interface AgentGenerationContext {
  readonly projectName: string;
  /** Shared development instructions body (core; agent adds specifics). */
  readonly sharedInstructions: string;
  /** Core project structure description. */
  readonly coreTemplateVersion: string;
}

/** Registry-based adapter system (no hardcoded conditional throughout CLI). */
export class CodingAgentRegistry {
  readonly #adapters = new Map<string, CodingAgentAdapter>();

  register(adapter: CodingAgentAdapter): void {
    this.#adapters.set(adapter.id, adapter);
    for (const a of adapter.aliases ?? []) this.#adapters.set(a, adapter);
  }

  has(id: string): boolean {
    return this.#adapters.has(id);
  }
  get(id: string): CodingAgentAdapter | undefined {
    return this.#adapters.get(id);
  }
  list(): readonly CodingAgentAdapter[] {
    return [...new Set(this.#adapters.values())];
  }
  ids(): readonly string[] {
    return this.list().map((a) => a.id);
  }
  /** All shorthand flags for conflict detection. */
  shorthandFlags(): readonly string[] {
    return this.list().flatMap((a) => (a.shorthandFlag ? [a.shorthandFlag] : []));
  }
}
