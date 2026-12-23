import type { ReactNode } from "react"
import { Bell, BellOff, FolderPlus, Hash, Settings, UserPlus, type LucideIcon } from "lucide-react"
import type { Group } from "@/data/contract"
import { iRun, muteGroup, type State } from "@/data/store"
import { t } from "@/i18n"
import { groupSetPath, navigate } from "@/lib/router"
import { Item } from "@/ui/frame"
import { I } from "@/ui/icons"
import { attempt, openSheet } from "@/ui/state"

/** What can be done with a group, under its name on a wide window. */
export function GroupMenu({ s, g }: { s: State; g: Group }): ReactNode {
  const can = iRun(s, g), icon = (of: LucideIcon) => <I of={of} size={18} />
  return (
    <>
      <Item icon={icon(UserPlus)} name={t("Invite people")} onClick={() => navigate(`/groups/${g.id}/invite`)} />
      {can && (
        <>
          <Item icon={icon(Hash)} name={t("Add a channel")} onClick={() => openSheet({ name: "channel", group: g.id })} />
          <Item icon={icon(FolderPlus)} name={t("Add a section")} onClick={() => openSheet({ name: "section", group: g.id })} />
        </>
      )}
      <Item icon={icon(g.muted ? Bell : BellOff)} name={g.muted ? t("Unmute the whole group") : t("Mute the whole group")} onClick={() => void attempt(() => muteGroup(g.id, !g.muted))} />
      <Item icon={icon(Settings)} name={can ? t("Group settings") : t("About this group")} onClick={() => navigate(groupSetPath(g.id, "profile"))} />
    </>
  )
}
