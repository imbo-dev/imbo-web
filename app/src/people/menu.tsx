import type { ReactNode } from "react"
import { Ban, Flag, Search, UserMinus, type LucideIcon } from "lucide-react"
import { seek } from "@/chat/pick"
import { contactOf, dataOf, isBlocked, nameOf, peerOf, unblock } from "@/data/store"
import { t } from "@/i18n"
import { cameFrom, chatPath, goUp, navigate, placeOf } from "@/lib/router"
import { B, Copied } from "@/ui/bits"
import { Item } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { attempt, copy, openSheet } from "@/ui/state"

/** What is asked once more on someone's page stands in its address: the page asks it, the menu only leads there. */
export const askOn = (what?: "block" | "remove") => navigate(location.pathname + (what ? `?ask=${what}` : ""), { replace: true })

type Does = { key: string; icon: ReactNode; name: string; run: () => void; red?: boolean; stays?: boolean }

/** What can be done with someone: lines of a menu, or the last rows of their page on a phone. */
export function PersonMenu({ s, dev, id }: View & { id: number }): ReactNode {
  const name = nameOf(s, id) ?? String(id), blocked = isBlocked(s, id), icon = (of: LucideIcon) => <I of={of} size={18} />, key = `person:${id}`
  // Opened from a group, they are reported for what they say in that one; who isn't a contact, for one we share.
  const from = cameFrom(), there = from && placeOf(from)?.group, both = dataOf(s.groups)?.filter((g) => g.members.some((m) => m.id === id)) ?? []
  const group = (both.find((g) => g.id === there) ?? (contactOf(s, id) ? undefined : both[0]))?.id
  const chat = dev === "p" ? peerOf(s, id)?.id : undefined
  const acts: Does[] = [
    ...(chat === undefined ? [] : [{ key: "seek", icon: icon(Search), name: t("Search here"), run: () => (goUp(chatPath(`c:${chat}`)), seek(`c:${chat}`)) }]),
    { key: "id", icon: <Copied k={key} size={18} />, name: t("Copy their account ID"), run: () => void copy(key, String(id)), stays: true },
    { key: "block", icon: icon(Ban), name: blocked ? t("Unblock") : t("Block…"), run: () => (blocked ? void attempt(() => unblock(id)) : askOn("block")) },
    { key: "report", icon: icon(Flag), name: t("Report…"), run: () => openSheet({ name: "report", account: id, person: name, group }) },
    ...(contactOf(s, id) ? [{ key: "remove", icon: icon(UserMinus), name: t("Remove contact…"), run: () => askOn("remove"), red: true }] : []),
  ]
  if (dev === "d") return acts.map(({ key, run, ...a }) => <Item key={key} {...a} onClick={run} />)
  return acts.map((a) => (
    <B key={a.key} cls={`line is-low ${a.red ? "is-red" : ""}`} onClick={a.run}>
      {a.icon}
      <span>{a.name}</span>
    </B>
  ))
}
