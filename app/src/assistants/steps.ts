import type { Helper } from "@/data/contract"
import { connectHelper, type State } from "@/data/store"
import { t } from "@/i18n"
import { navigate } from "@/lib/router"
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
/** It has been here: what was said with it is kept, connected or not. */
export const isMet = (h: Helper) => h.assistant.ready || !!h.assistant.gone || !!h.last_message_at

/** What is left to do before one that is on its way is connected. */
export function noteOf(s: State, h: Helper) {
  const home = homeOf(h.tool)!, at = stepOf(home, h)
  return home.slow && at === 3 && s.ties.said[h.id] ? t("Waiting for its first check") : t("{n} to go", { n: home.steps + 1 - at })
}
/** The one of it to go on with rather than begin another: on its way, else disconnected. */
export function openOf(s: State, home: Home) {
  const its = s.helpers.filter((h) => h.tool === home.tool)
  return its.find(isHalf) ?? its.find((h) => h.assistant.gone) ?? its.find((h) => !h.assistant.ready)
}

export const connectPath = (to?: string) => (to ? `/connect/${encodeURIComponent(to)}` : "/connect")
/** To its steps. One that I disconnected is told of first where no key on that page would do it: it is added again in its own app. */
export function goConnect(to: Home | Helper) {
  if ("assistant" in to) {
    if (to.assistant.gone === "person" && !homeOf(to.tool)!.web) void attempt(() => connectHelper({ id: to.id }))
    navigate(connectPath(to.id))
  } else navigate(connectPath(to.path))
}
