/** Shared development instructions for generated coding-agent configs. Accurate to Agenix M1–M10. No invented commands. */
export const AGENIX_VERSION = "1.0.0-rc.0";
export const CORE_TEMPLATE_VERSION = "1.0.0";
export const PROJECT_METADATA_SCHEMA_VERSION = "1.0.0";
export const PROJECT_METADATA_FILE = ".agenix/project.json";

export function sharedInstructions(projectName: string): string {
  return `# ${projectName} — Agenix project

## What Agenix is
**Agenix — The Agent-First Application Framework.** Open-source, agent-first, full-stack **TypeScript** framework for human developers and AI coding agents. Built on a **pnpm + Turborepo** monorepo; TypeScript 7 strict; ESM-first; **no \`any\`**; package boundaries; AI agents are first-class. Core engine (\`@agenix/application\`, \`@agenix/di\`, \`@agenix/config\`, \`@agenix/diagnostics\`), full-stack HTTP+React (\`@agenix/backend-hono\`,\`@agenix/contracts\`,\`@agenix/http-client\`,\`@agenix/frontend-*\`), persistence (\`@agenix/database\`,\`@agenix/db-*\`), production services (\`@agenix/auth\`,\`@agenix/authorization\`,\`@agenix/queue\`,\`@agenix/workers\`,\`@agenix/realtime\`,\`@agenix/storage\`,\`@agenix/observability\`,\`@agenix/cache\`,\`@agenix/scheduler\`,\`@agenix/events\`), Application Intelligence (\`@agenix/compiler\`,\`@agenix/graph\`,\`@agenix/metadata\`,\`@agenix/agent-context\`), agentic MCP + Skills (\`@agenix/agent-mcp\`,\`@agenix/agent-skills\`), security (\`@agenix/security*\`), CLI/build/deploy (\`@agenix/cli\`,\`@agenix/build\`,\`@agenix/deployment\`).

## Project structure
- \`src/\` application source; \`agenix.config.ts\`; \`.agenix/project.json\` (versioned project metadata); pnpm workspace; generated app.
- Modules: \`defineModule({ name, providers, imports, exports })\` + \`defineApp\`. DI injectable. Request-scoped. No hidden global mutable state. 

## Run the application
\`\`\`sh
pnpm install            # or: bun install
pnpm dev                # development; hot reload; Node 26 + Bun 1.4
pnpm build              # production (reproducible; no secrets bundled; server-only excluded from browser)
pnpm start              # production startup
\`\`\`
CLI: \`agenix dev\`, \`agenix build\`, \`agenix start\`. (No invented commands.)

## Run tests
\`\`\`sh
pnpm test               # Vitest + Playwright where present
pnpm check              # build + typecheck + lint + test
\`\`\`
\`agenix test\`. Affected testing \`agenix test --affected\`. 

## Build
\`pnpm build\` / \`agenix build\`. Production reproducible; ESM; sourcemaps; no secrets; server-only excluded. 

## Agenix architectural conventions
- TypeScript strict; **no \`any\`**; \`exactOptionalPropertyTypes\`; \`noUncheckedIndexedAccess\`; \`noPropertyAccessFromIndexSignature\`; \`verbatimModuleSyntax\`; ESM-first; explicit exports. 
- **Package boundaries**: frontend cannot import backend implementation; share only \`@agenix/contracts\`. No circular. No runtime-specific in neutral. 
- **Source authoritative**; metadata in \`.agenix/\`. No manually maintained duplicate. No custom ORM/compiler. 
- **No secrets** in source/agent context/logs/bundles. Server-only env not exposed. 
- Injectable services; no reimplemented auth/queues/Redis/logging/email/storage/scanners. 

## Built-in agentic capabilities
- **MCP** \`@agenix/agent-mcp\` (\`agenix agent --mcp\`; read-only default; explicit write; no secrets; project-root; no unrestricted shell). 
- **Agent Skills** \`@agenix/agent-skills\` (open standard \`SKILL.md\`; discover/install). 
- **Application Intelligence** \`@agenix/compiler\`+\`@agenix/graph\` (\`.agenix/\`; \`agenix graph\`). 
- **Security automation** \`@agenix/security*\` (\`agenix security\`; scanner failure not silent; nothing auto-disables security). 
- **CLI** \`agenix ...\`. 

## How to extend safely
Add modules/providers/routes/contracts; keep boundaries; no \`any\`; no secrets; run \`pnpm check\` + \`agenix check\`; changesets. Do not disable security controls, weaken authorization, expose secrets, or apply destructive changes. 

## Supported package managers
pnpm + Bun. (Coding agents installed separately; not auto-installed.)
`;
}
