import type { ReactNode } from "react"
import { Plus } from "lucide-react"
import type { Helper } from "@/data/contract"
import { retry, type State } from "@/data/store"
import { t } from "@/i18n"
import { navigate, sessionPath } from "@/lib/router"
import { Bones, Failed } from "@/ui/bits"
import { MateFace } from "@/ui/faces"
import { Line } from "@/ui/frame"
import { I } from "@/ui/icons"
import { showBeside, type Dev } from "@/ui/state"
import { HOMES, homeOf } from "./homes"
import { dayOf } from "./info"
import { PickRows } from "./pick"
import { connectPath, goConnect, halfOf, infoPath, metOf, noteOf } from "./steps"

/** To its details: beside its chat, or on a phone their own page. */
function goInfo(h: Helper, dev: Dev) {
  if (dev === "p") return navigate(infoPath(h.id))
  navigate(sessionPath(h.id))
  showBeside("info", `a:${h.id}`)
}

/** In my settings (prototype/parts/9-dot-pick.js): those I have, and the way to one more; with none, which one to connect. */
export function Assistants({ s, dev }: { s: State; dev: Dev }): ReactNode {
  const l = s.agents, all = metOf(s), half = halfOf(s)
  if (l.status !== "ready") return <div className="set-c">{l.status === "loading" ? <Bones n={3} kind="list" /> : <Failed why={l.error.message} again={() => retry("agents")} />}</div>
  if (!all.length)
    return (
      <div className="set-c">
        <p className="lead">{t("Chat in Imbo. They can ask your sessions for you.")}</p>
        <PickRows s={s} />
      </div>
    )
  return (
    <div className="set-c">
      {all.map((h) => (
        <Line
          key={h.id}
          flip={h.id}
          face={<MateFace of={h} />}
          name={h.title}
          sub={h.assistant.ready ? t(homeOf(h.tool)!.since, { when: dayOf(h.assistant.ready_at!) }) : <span className="is-warn">{t("Disconnected")}</span>}
          onClick={() => goInfo(h, dev)}
          go
        />
      ))}
      <Line
        cls="is-add"
        icon={<I of={Plus} size={18} />}
        name={half ? t("Finish connecting {name}", { name: homeOf(half.tool)!.mate }) : t("Connect another assistant")}
        sub={half ? noteOf(s, half) : HOMES.map((x) => x.mate).join(t(", "))}
        onClick={() => (half ? goConnect(half) : navigate(connectPath()))}
      />
    </div>
  )
}
