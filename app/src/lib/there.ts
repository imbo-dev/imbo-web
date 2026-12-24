import type { Ask, MyAgent } from "@/data/contract"

/** Stopped this soon after a card was over, it asks the same thing again. The two times are from two clocks. */
const BOUNCE_MS = 5000

/**
 * The card a session goes on asking at its computer, as its tool only takes an answer in its own window (RULE-ASK-006):
 * allowed from here, or closed with nobody's answer, and it waits there since. It asks one thing at a time, the last.
 */
export function askedThere(x: MyAgent, asks: Ask[]): Ask | undefined {
  if (!x.online || x.state !== "stuck" || x.stuck_on === "login" || !x.state_at) return
  let last: Ask | undefined
  for (const a of asks) if (a.agent_id === x.id && (!last || Date.parse(a.asked_at) > Date.parse(last.asked_at))) last = a
  const over = last?.allow === undefined ? last?.ended_at : last.allow && last.by !== "terminal" ? last.answered_at : undefined
  return over && Date.parse(x.state_at) <= Date.parse(over) + BOUNCE_MS ? last : undefined
}
