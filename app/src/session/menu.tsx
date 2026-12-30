import { useEffect, type ReactNode } from "react"
import { Cat, CircleStop, Cpu, ListChecks, MessageSquareText, Pencil, Plus, Search, type LucideIcon } from "lucide-react"
import { seek } from "@/chat/pick"
import { startPick } from "@/chat/message"
import { dataOf, markSessionRead, type ThreadKey } from "@/data/store"
import { t } from "@/i18n"
import { toolName } from "@/lib/format"
import { runsOn } from "@/lib/model"
import { navigate, sessionPath } from "@/lib/router"
import { Copied } from "@/ui/bits"
import { Act, Item } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { attempt, closeSheet, copy, getUi, openSheet, setUi, showBeside, toast } from "@/ui/state"
import { Ending } from "./end"
import { modelText } from "./model"

type Does = { key: string; icon: ReactNode; name: string; run: () => void; red?: boolean; end?: ReactNode; stays?: boolean }

/** What can be done with a session of mine: lines of a menu, or of a sheet on a phone. */
export function SessionMenu({ s, u, dev, id }: View & { id: string }): ReactNode {
  const x = dataOf(s.agents)?.find((a) => a.id === id)
  // On a phone it is asked in the sheet, so it goes with it.
  useEffect(() => {
    if (dev === "p") return () => void (getUi().ending === id && setUi({ ending: null }))
  }, [dev, id])
  if (!x) return null
  const key: ThreadKey = `a:${id}`, copied = `id:${id}`, model = runsOn(s, x)
  const size = dev === "d" ? 18 : 20, icon = (of: LucideIcon) => <I of={of} size={size} />
  const there = (run: () => void) => () => (navigate(sessionPath(id)), run())
  const acts: Does[] = [
    { key: "seek", icon: icon(Search), name: t("Search conversation"), run: there(() => seek(key)) },
    { key: "pick", icon: icon(ListChecks), name: t("Select several"), run: there(() => startPick(key)) },
    { key: "rename", icon: icon(Pencil), name: t("Rename"), run: () => openSheet({ name: "rename", agent: id }) },
    { key: "face", icon: icon(Cat), name: t("Change picture"), run: () => openSheet({ name: "face", agent: id }) },
    // A wide window has it under what is being written.
    ...(dev === "p" && model ? [{ key: "model", icon: icon(Cpu), name: t("Model"), run: () => openSheet({ name: "model", agent: id }), end: <small className="md-m">{modelText(model)}</small> }] : []),
    { key: "id", icon: <Copied k={copied} size={size} />, name: t("Copy ID"), run: () => void copy(copied, x.short_id).then((ok) => ok || toast(t("Copy failed"))), stays: true },
    { key: "new", icon: icon(Plus), name: x.project ? t("New session in {folder}", { folder: x.project.name }) : t("New session"), run: () => openSheet({ name: "new-session", device: x.device_id ?? undefined, project: x.project }) },
    ...(x.unread > 0 ? [{ key: "read", icon: icon(MessageSquareText), name: t("Mark as read"), run: () => void attempt(() => markSessionRead(id)).then(() => dev === "p" && closeSheet()) }] : []),
    ...(x.online ? [{ key: "end", icon: icon(CircleStop), name: t("End session…"), run: dev === "p" ? () => setUi({ ending: id }) : there(() => (setUi({ ending: id }), showBeside("info", key))), red: true }] : []),
  ]
  if (dev === "d") return acts.map(({ key, run, ...a }) => <Item key={key} {...a} onClick={run} />)
  return (
    <>
      <p className="where">{[toolName(x.tool), x.device_name, x.project?.name].filter(Boolean).join(" · ")}</p>
      {acts.map(({ key, run, stays: _, ...a }) => (key === "end" && u.ending === id ? <Ending key={key} x={x} onClose={closeSheet} /> : <Act key={key} {...a} onClick={run} />))}
    </>
  )
}
