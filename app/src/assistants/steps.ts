import type { Helper, Message, MyAgent } from "@/data/contract"
import { connectHelper, type State } from "@/data/store"
import { t } from "@/i18n"
import { navigate, sessionPath } from "@/lib/router"
import { attempt } from "@/ui/state"
import { homeOf, type Home } from "./homes"

// How far each assistant is with being connected (FLOW-ASSISTANT; prototype/parts/9-dot-tie.js). The server knows every step;
// only whether its words were copied is this browser's.

/** Which step it is at, from 1; past the last one it is connected. */
export const stepOf = (home: Home, h?: Helper) => (!h?.assistant.added ? 1 : !h.assistant.allowed ? 2 : h.assistant.ready ? home.steps + 1 : 3)
/** One that was only looked at counts for none. */
const isBegun = ({ assistant: a }: Helper) => a.added || a.allowed || a.denied || a.lost
/** On its way to being connected. */
export const isHalf = (h: Helper) => !h.assistant.ready && !h.assistant.gone && isBegun(h)
/** It has been here: what was said with it is kept, connected or not. `last_message_at` wouldn't tell: it is only given for 7 days. */
export const isMet = (h: Helper) => h.assistant.ready || !!h.assistant.gone || !!h.last
/** Those of them there is a row for. */
export const metOf = (s: State) => s.helpers.filter((h) => isMet(h) && homeOf(h.tool))
/** The one that is on its way, of several the one begun last. */
export const halfOf = (s: State) => s.helpers.findLast((h) => isHalf(h) && !isMet(h) && homeOf(h.tool))

/** How long after its words were copied it is late. */
export const patience = (home: Home) => (home.slow ? 3_600_000 : 180_000)
/** What is left to do before one that is on its way is connected. */
export function noteOf(s: State, h: Helper) {
  const home = homeOf(h.tool)!, at = stepOf(home, h), said = s.ties.said[h.id]
  return home.slow && at === 3 && said && Date.now() < Date.parse(said) + patience(home) ? t("Waiting for its first check") : t("{n} to go", { n: home.steps + 1 - at })
}
/** The one of it to go on with rather than begin another: on its way, else disconnected. */
export function openOf(s: State, home: Home) {
  const its = s.helpers.filter((h) => h.tool === home.tool)
  return its.find(isHalf) ?? its.find((h) => h.assistant.gone) ?? its.find((h) => !h.assistant.ready)
}

/** On a phone its details are a page. */
export const infoPath = (id: string) => `${sessionPath(id)}/info`
export const connectPath = (to?: string) => (to ? `/connect/${encodeURIComponent(to)}` : "/connect")
/** To its steps. One that I disconnected is told of first where no key on that page would do it: it is added again in its own app. */
export function goConnect(to: Home | Helper) {
  if ("assistant" in to) {
    if (to.assistant.gone === "person" && !homeOf(to.tool)!.web) void attempt(() => connectHelper({ id: to.id }))
    navigate(connectPath(to.id))
  } else navigate(connectPath(to.path))
}

/** What is known of the last thing I said to it: it got there, it still hasn't been read or hasn't gone, it is being answered, or that takes too long. */
export type Sent = "there" | "long" | "undelivered" | "typing" | "late" | "held"
const SOON = 10_000, MINUTE = 60_000
/**
 * The same at `now`, with when that will be something else (`next`) if only time has to pass. It is counted from when the
 * server says it was told, or read; what Duet hasn't fetched, and what couldn't be told, has no such time. `answered`: it
 * said something to that since, or to anything (`some`).
 */
export function sentOf(h: Helper, own: Message, { answered, some }: { answered: boolean; some: boolean }, now: number): { is?: Sent; next?: number } {
  const home = homeOf(h.tool)!, said = Date.parse(own.created_at), since = own.state_at ? Date.parse(own.state_at) : said
  /** Each until so long after `from`. */
  const pass = (from: number, ...steps: [ms: number, is?: Sent][]) => {
    const [ms, is] = steps.find(([ms]) => now < from + ms)!
    return { is, next: ms === Infinity ? undefined : from + ms }
  }
  if (!h.assistant.ready || own.state === "canceled") return {}
  if (own.state === "delivered") return answered ? {} : pass(since, [3 * MINUTE, "typing"], [Infinity, some ? undefined : "held"])
  if (home.slow) return now < said + SOON ? { is: "there", next: said + SOON } : pass(Date.parse(h.assistant.heard_at ?? h.assistant.ready_at ?? own.created_at), [75 * MINUTE, "long"], [Infinity, "late"])
  return own.state === "pending" ? pass(said, [SOON], [Infinity, "undelivered"]) : pass(since, [SOON, "there"], [3 * MINUTE, "long"], [Infinity, "late"])
}

/** Whether it may ask this session of mine. */
export const mayAsk = ({ assistant: a }: Helper, x: MyAgent) =>
  a.asks === "all" || (a.asks === "some" && (a.sessions.includes(x.id) || a.projects.some((p) => p.device === x.device_id && p.key === x.project?.key)))
