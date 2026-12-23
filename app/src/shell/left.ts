import { isHere, subjectOf } from "@/chat/subject"
import type { State } from "@/data/store"
import { placeOf } from "@/lib/router"
import type { Ui } from "@/ui/state"

/** The one left open in `at`, unless it is gone by now. */
export function leftIn(s: State, u: Ui, at: "sessions" | "chats") {
  const path = u.last[at], key = path && placeOf(path)?.key
  if (!key) return undefined
  const found = subjectOf(s, key)
  return found === "gone" || (isHere(found) && found.c && s.removed[found.c.id] !== undefined) ? undefined : path
}
