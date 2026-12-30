import type { Model, ModelAnswer, ModelOffer, ModelPick, MyAgent } from "@/data/contract"

/** The words tools have for how hard a model thinks, the least first. */
const HARDER = ["off", "none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra", "persistent"]
const rank = (effort = "") => HARDER.indexOf(effort)

/**
 * How hard a model thinks that is picked without saying so: as hard as the one before it did, the next below that where it
 * can't, or else the least it can. Where the words don't compare, as hard as it does by itself.
 */
export function effortOn({ efforts, effort }: Pick<ModelOffer, "efforts" | "effort">, had?: string) {
  if (had !== undefined && efforts.includes(had)) return had
  const known = rank(had) < 0 ? [] : efforts.filter((e) => rank(e) >= 0)
  return known.findLast((e) => rank(e) <= rank(had)) ?? known[0] ?? effort
}

/** What was picked for a session, or for a new one: `ask` is what it is told, `want` what it runs on then. */
export type ModelChoice = { ask: ModelPick; want: Model }
/** What a session of mine runs on: what was picked here until that is answered, or else what it said last. A closed one runs on nothing. */
export const runsOn = ({ picks }: { picks: Partial<Record<string, ModelChoice>> }, x: Pick<MyAgent, "id" | "online" | "model">) => (x.online ? (picks[x.id]?.want ?? x.model) : undefined)

/**
 * Has sessions go on with what is picked for them, each one pick at a time. What is picked meanwhile waits for the answer;
 * only the last of it goes out, whole, as what it builds on may have been refused. `show` gets the pick that isn't answered
 * yet, and what the session runs on by an answer. The answer is given to the last pick alone.
 */
export function picking(send: (id: string, ask: ModelPick) => Promise<ModelAnswer | undefined>, show: (id: string, pick?: ModelChoice, now?: Model) => void) {
  const last = new Map<string, ModelChoice>(), out = new Map<string, Promise<unknown>>()
  return async (id: string, pick: ModelPick, want: Model) => {
    const before = last.get(id), mine = { ask: before ? { model: pick.model ?? before.ask.model, effort: want.effort } : pick, want }
    last.set(id, mine)
    show(id, mine)
    await out.get(id)
    if (last.get(id) !== mine) return
    const sent = send(id, mine.ask)
    out.set(id, sent)
    const answer = await sent
    out.delete(id)
    const isLast = last.get(id) === mine
    if (isLast) last.delete(id)
    show(id, last.get(id), answer?.now ?? (answer?.done ? want : undefined))
    return isLast ? answer : undefined
  }
}
