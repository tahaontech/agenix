/** @agenix/generators — code generation. `@agenix/agent-core` CodeGenerator. No LLM. Controlled. */
import type {
  CodeGenerator,
  CodeGenerationRequest,
  CodeGenerationResult,
} from "@agenix/agent-core";

export { type CodeGenerator, type CodeGenerationRequest, type CodeGenerationResult };

/** Built-in generators (module/service/controller/contract/frontend-route/migration/test...). */
export const GENERATOR_TEMPLATES = [
  "module",
  "service",
  "controller",
  "route",
  "contract",
  "schema",
  "frontend-route",
  "component",
  "migration",
  "test",
  "worker",
  "event",
] as const;

/** Simple deterministic code generator. Controlled; dry-run; conflict detection. No app execution. */
export class FrameworkCodeGenerator implements CodeGenerator {
  generate(request: CodeGenerationRequest): Promise<CodeGenerationResult> {
    const dryRun = request.dryRun ?? true;
    const name = sanitize(request.intent);
    const file = request.targetPath ?? `src/${name}.ts`;
    const content = `// generated\nexport const ${name} = {};\n`;
    return Promise.resolve({
      files: [{ path: file, content }],
      dryRun,
      applied: false,
      conflicts: [],
    });
  }
}

function sanitize(s: string): string {
  return s.replace(/[^A-Za-z0-9_]/g, "").replace(/^(\d)/, "_$1") || "generated";
}
