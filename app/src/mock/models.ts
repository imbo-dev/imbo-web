import type { Model, ModelOffer } from "@/data/contract"

// The models each tool has, and what my sessions run on, as in the prototype (prototype/parts/9-model.js).

const FIVE = ["low", "medium", "high", "xhigh", "max"], SIX = [...FIVE, "ultra"]
const m = (id: string, name: string, efforts: string[] = [], effort?: string, note?: string): ModelOffer => ({ id, name, efforts, effort, note })
const by = (group: string, ...l: ModelOffer[]) => l.map((m) => ({ ...m, group }))
export const OFFERS: Record<string, ModelOffer[]> = {
  "claude-code": [m("opus", "Opus 5.6", FIVE, "high"), m("fable", "Fable 5.2", FIVE, "high", "credits"), m("sonnet", "Sonnet 5.6", FIVE, "high"), m("haiku", "Haiku 5.5", FIVE, "medium")],
  codex: [m("astra63", "GPT-6.3 Astra", [...SIX, "persistent"], "low"), m("sol62", "GPT-6.2 Sol", SIX, "low"), m("astra62", "GPT-6.2 Astra", SIX, "low"), m("terra61", "GPT-6.1 Terra", SIX, "low"), m("sol61", "GPT-6.1 Sol", SIX, "low"), m("astra6", "GPT-6 Astra", SIX, "low"), m("sol6", "GPT-6 Sol", SIX, "medium"), m("luna6", "GPT-6 Luna", FIVE, "medium"), m("sol56", "GPT-5.6 Sol", SIX, "low"), m("terra56", "GPT-5.6 Terra", SIX, "medium"), m("luna56", "GPT-5.6 Luna", FIVE, "medium"), m("gpt55", "GPT-5.5", FIVE.slice(0, 4), "medium")],
  opencode: [
    ...by("DeepSeek", m("dsv4", "DeepSeek V4", ["low", "high", "max"], "high"), m("dsv4f", "DeepSeek V4 Flash", ["low", "high"], "low"), m("dsr2", "DeepSeek R2")),
    ...by("Moonshot AI", m("k3", "Kimi K3", ["low", "high"], "high"), m("k3t", "Kimi K3 Turbo"), m("k26", "Kimi K2.6")),
    ...by("Z.AI", m("glm52", "GLM-5.2", ["low", "medium", "high"], "medium"), m("glm52a", "GLM-5.2 Air"), m("glm5v", "GLM-5V")),
    ...by("Anthropic", m("oc-opus", "Claude Opus 5.6", FIVE, "high"), m("oc-sonnet", "Claude Sonnet 5.6", FIVE, "high"), m("oc-haiku", "Claude Haiku 5.5", FIVE, "medium")),
    ...by("OpenAI", m("oc-astra", "GPT-6.3 Astra", SIX, "low"), m("oc-sol", "GPT-6.2 Sol", SIX, "low"), m("oc-luna", "GPT-6 Luna", FIVE, "medium")),
  ],
}
type On = [id: string, effort?: string]
/** By each tool's own settings. Cursor and Antigravity don't say. */
const FIRST: Record<string, On> = { "claude-code": ["opus", "high"], codex: ["sol62", "medium"], opencode: ["dsv4", "high"] }
const RUNS: Record<string, On> = { lcp: ["sonnet", "medium"], track: ["haiku", "low"], refund: ["opus", "xhigh"], p95: ["astra63", "xhigh"], risk: ["astra63", "ultra"], i18n: ["glm52a"] }
const FIXED: Record<string, string> = { a11y: "reopen", funnel: "update", proof: "by_hand" }

export const runs = (tool: string, [id, effort]: On): Model => ({ id, name: OFFERS[tool].find((m) => m.id === id)?.name, effort })
/** What a session of mine runs on; a new one has no `id` here yet. */
export function modelFor(tool: string, id = ""): Model | undefined {
  const on = RUNS[id] ?? FIRST[tool]
  return on && { ...runs(tool, on), fixed: FIXED[id] }
}
