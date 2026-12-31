import { useState, type ReactNode } from "react"
import { Eye } from "lucide-react"
import type { Helper } from "@/data/contract"
import { changeHelper, dataOf, type State } from "@/data/store"
import { t } from "@/i18n"
import { Modes } from "@/people/parts"
import { Picks } from "@/people/share"
import { Key, Oops, useTry } from "@/ui/bits"
import { useDirty } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { doneWith } from "@/ui/state"

/** Which of my sessions an assistant can ask: all, none, or whole folders and single sessions. One that is in no list any more stays picked. */
function Form({ s, h, sheet }: { s: State; h: Helper; sheet: SheetOf<"reach">["sheet"] }) {
  const { assistant: a } = h, [asks, setAsks] = useState(a.asks), [spots, setSpots] = useState(a.projects), [sessions, setSessions] = useState(a.sessions), [touched, setTouched] = useState(false)
  const { error, busy, run } = useTry()
  useDirty(touched)
  const then =
    <T,>(put: (v: T) => void) =>
    (v: T) => {
      setTouched(true)
      put(v)
    }
  const go = async () => {
    if (!touched || (await run(() => changeHelper(h.id, { asks, ...(asks === "some" && { sessions, projects: spots }) })))) doneWith(sheet)
  }
  return (
    <form
      className="make"
      onSubmit={(e) => {
        e.preventDefault()
        void go()
      }}
    >
      <Modes
        label={t("Sessions it can ask")}
        value={asks}
        pick={then(setAsks)}
        options={[
          ["all", t("All of them"), t("All computers · New sessions included")],
          ["none", t("Hide all|see"), t("It can only talk to you")],
          ["some", t("Custom"), t("By project or session")],
        ]}
      />
      {asks === "some" && <Picks s={s} asks given={(dataOf(s.agents) ?? []).filter((x) => a.sessions.includes(x.id))} before={a.projects} spots={spots} sessions={sessions} onSpots={then(setSpots)} onSessions={then(setSessions)} />}
      <Oops>{error}</Oops>
      <footer>
        <small>
          <I of={Eye} size={15} />
          <span>{t("Everything it asks shows up in the session")}</span>
        </small>
        <Key look="send" type="submit" busy={busy}>
          {t("Done")}
        </Key>
      </footer>
    </form>
  )
}
export function ReachForm({ s, sheet }: SheetOf<"reach">): ReactNode {
  const h = s.helpers.find((x) => x.id === sheet.agent)
  return h ? <Form s={s} h={h} sheet={sheet} /> : <p className="mem-none">{t("No longer available")}</p>
}
