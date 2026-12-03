import { CodingAgentRegistry } from "./registry";
import { claudeAdapter, codexAdapter, opencodeAdapter, noneAdapter } from "./adapters";

/** Default registry. Extensible: `codingAgentRegistry.register(myAdapter)`. */
export const codingAgentRegistry = new CodingAgentRegistry();
codingAgentRegistry.register(claudeAdapter);
codingAgentRegistry.register(codexAdapter);
codingAgentRegistry.register(opencodeAdapter);
codingAgentRegistry.register(noneAdapter);

export { claudeAdapter, codexAdapter, opencodeAdapter, noneAdapter };
export type { CodingAgentAdapter, CodingAgentId, AgentGenerationContext } from "./registry";
export { CodingAgentRegistry } from "./registry";
