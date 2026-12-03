# Token-reduction skills (Agenix)

Built-in **token-reduction** skills in `@agenix/agent-skills`. **Open Agent Skills standard** `SKILL.md`. **Find + add.**

## Found + added (5)

- **`token-efficient-coding`** — concise output; read only needed; minimal diffs; reuse cached `.agenix`; no whole-tree; no verbose.
- **`context-compaction`** — compact context safely; summarize preserved facts; drop noise; keep decisions/constraints; reduce tokens without losing requirements.
- **`relevant-context`** — only relevant modules/services/contracts/deps/tests via `@agenix/agent-mcp project_context` + `@agenix/agent-context assembleTaskContext`; `tokenBudget`; no unrelated source; no secrets.
- **`progressive-disclosure`** — lean `SKILL.md`; metadata always; body on trigger; references/scripts on demand; <500 lines.
- **`diff-focused-edits`** — minimal targeted patches; inspect state; small diffs; no whole-file rewrite; verify.

## Agenix already reduces tokens (no duplication)

- **`@agenix/agent-context`** `assembleTaskContext`: **token budget**, deterministic, relevant, **no unrelated source**, no secrets.
- **`@agenix/agent-mcp` `project_context`** `tokenBudget`,`changedFiles`,`modules`,`deterministic`; **not entire source tree**; `@agenix/agent-mcp` read-only no secrets.
- **`@agenix/compiler` + `@agenix/graph`** `.agenix/` **persisted reproducible metadata** (don't re-read whole tree; `change_impact`, reverse deps, `@agenix/agent-mcp graph_query`); **`@agenix/agent-skills`** progressive disclosure.

## Agenix `@agenix/agent-skills`

**17 built-ins** (12 + 5). `SkillRegistry.discover`. `@agenix/agent-mcp`.

## Source

Web `anthropics/skills` inspected (`skill-creator` progressive-disclosure guidance; no official token-reduction skill found); web search 403. **Not inventing third-party.** These are Agenix built-ins, accurate to `@agenix`.
