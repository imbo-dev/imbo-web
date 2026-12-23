import type { ReactNode } from "react"
import { Bell, BellOff, FolderPlus, Hash, LogOut, Settings, SquareTerminal, Trash2, UserPlus, type LucideIcon } from "lucide-react"
import type { Group } from "@/data/contract"
import { iRun, isMe, muteGroup } from "@/data/store"
import { t } from "@/i18n"
import { groupSetPath, navigate } from "@/lib/router"
import { Copied } from "@/ui/bits"
import { Item, Line } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { attempt, copy, openSheet } from "@/ui/state"

type Does = { key: string; icon: ReactNode; name: string; run: () => void; red?: boolean; stays?: boolean }

/** What can be done with a group: lines under its name on a wide window, rows of its page on a phone, where the parts of its settings have rows of their own. */
export function GroupMenu({ s, dev, g }: View & { g: Group }): ReactNode {
  const can = iRun(s, g), mine = !!g.owner && isMe(s, g.owner.id), id = `group:${g.id}`
  const size = dev === "p" ? 20 : 18, icon = (of: LucideIcon) => <I of={of} size={size} />
  const to = (...part: string[]) => () => navigate(groupSetPath(g.id, ...part))
  const acts: Does[] = [
    { key: "invite", icon: icon(UserPlus), name: t("Invite people"), run: () => navigate(`/groups/${g.id}/invite`) },
    ...(can
      ? [
          { key: "channel", icon: icon(Hash), name: t("Add a channel"), run: () => openSheet({ name: "channel", group: g.id }) },
          { key: "section", icon: icon(FolderPlus), name: t("Add a section"), run: () => openSheet({ name: "section", group: g.id }) },
        ]
      : []),
    { key: "mute", icon: icon(g.muted ? Bell : BellOff), name: g.muted ? t("Unmute the whole group") : t("Mute the whole group"), run: () => void attempt(() => muteGroup(g.id, !g.muted)) },
    ...(dev === "d"
      ? [
          { key: "set", icon: icon(Settings), name: can ? t("Group settings") : t("About this group"), run: to("profile") },
          { key: "mine", icon: icon(SquareTerminal), name: t("Your sessions in this group"), run: to("sessions") },
        ]
      : []),
    { key: "id", icon: <Copied k={id} size={size} />, name: t("Copy group ID"), run: () => void copy(id, String(g.id)), stays: true },
    { key: "leave", icon: icon(mine ? Trash2 : LogOut), name: mine ? t("Dissolve group…") : t("Leave group…"), run: to("leave"), red: true },
  ]
  if (dev === "d") return acts.map(({ key, run, ...a }) => <Item key={key} {...a} onClick={run} />)
  return acts.map((a) => <Line key={a.key} icon={a.icon} name={a.name} cls={a.red ? "is-red" : ""} onClick={a.run} />)
}
