import { useEffect } from "react"
import type { State } from "@/data/store"
import { groupPath, placeOf } from "@/lib/router"
import type { Dev, Ui } from "@/ui/state"
import { Desk } from "./desk"
import { leftIn } from "./left"
import { rest } from "./parts"
import { Mobile } from "./phone"

/** The app itself, on the layout that fits. */
export function Home({ s, u, dev, path }: { s: State; u: Ui; dev: Dev; path: string }) {
  // What opens over it is wanted next.
  useEffect(rest.get, [])
  const at = placeOf(path)!, before = u.last.main ? placeOf(u.last.main) : undefined
  if (dev === "p") return <Mobile s={s} u={u} dev={dev} path={path} />
  if (!at.set) return <Desk s={s} u={u} dev={dev} at={at} />
  // Settings lie over what was open; a group's over that group.
  const mine = at.tab === "me", behind = before && (mine || before.group === at.group) ? before : placeOf(mine ? (leftIn(s, u, "sessions") ?? "/sessions") : (u.last[at.group!] ?? groupPath(at.group!)))!
  return <Desk s={s} u={u} dev={dev} over={at} at={behind} />
}
