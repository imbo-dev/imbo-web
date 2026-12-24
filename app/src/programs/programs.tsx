import { useState, type ReactNode } from "react"
import { AppWindow, ArrowRight, ChevronLeft, CircleCheck } from "lucide-react"
import type { Program } from "@/data/contract"
import { setAtOnce, stopPrograms, type State } from "@/data/store"
import { t } from "@/i18n"
import { Fold, Ghost, Key, Swap } from "@/ui/bits"
import { AppTile, Tile } from "@/ui/faces"
import { Line } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { attempt, type Dev } from "@/ui/state"
import { JobPage, Waits } from "./job"
import { One } from "./one"
import { Ask, Cmd, Coming, go, lastOf, Step } from "./parts"

// Programs that hand my sessions work (prototype/parts/9-programs.js): all of them, one (one.tsx), one of its jobs (job.tsx).

/** No program yet: what one is for, and the command that connects it. */
const None = ({ dev }: { dev: Dev }) => (
  <div className="set-c pr-none">
    <span className="pr-how">
      <i>
        <I of={AppWindow} size={22} />
      </i>
      <I of={ArrowRight} size={18} />
      <Tile of={{ avatar: "a071" }} tool="claude-code" size={48} />
      <I of={ArrowRight} size={18} />
      <i>
        <I of={CircleCheck} size={22} />
      </i>
    </span>
    <h3>{t("Let programs send jobs to your sessions")}</h3>
    <p>{t("Say your error monitor sees something break: it sends Claude Code a job and gets back what was found. Before touching production, spending or deleting, it asks you here.")}</p>
    <p className="pr-l">{dev === "p" ? t("Run this in a terminal on your computer:") : t("Run this in a terminal:")}</p>
    <Cmd />
  </div>
)

/** At the end of a program's row: what waits, what is being done, or how much it sent. */
function countOf(p: Program, dev: Dev) {
  if (!p.on) return t("Off")
  if (p.questions) return p.questions === 1 ? t("1 waiting") : t("{n} waiting", { n: p.questions })
  if (p.open) return t("{n} working", { n: p.open })
  return dev === "p" ? t("{n} sent", { n: p.today }) : t("{n} in 24 h", { n: p.today })
}
function All({ s, dev }: { s: State; dev: Dev }) {
  const [sure, setSure] = useState(false), [busy, setBusy] = useState(false)
  const l = s.programs, { today, per_day } = s.jobsToday, on = l.some((p) => p.on), open = l.reduce((n, p) => n + p.open, 0)
  if (!s.jobsAt) return <Coming why={s.programsWhy} />
  if (!l.length) return <None dev={dev} />
  const stop = async () => {
    setBusy(true)
    if (await attempt(stopPrograms)) setSure(false)
    setBusy(false)
  }
  const computers = [...new Map(l.flatMap((p) => (p.computer ? [[p.computer.id, p.computer] as const] : []))).values()]
  return (
    <div className="set-c">
      <Waits s={s} dev={dev} />
      {l.map((p) => (
        <Line
          key={p.id}
          cls={p.on ? "" : "is-dim"}
          flip={p.id}
          face={<AppTile id={p.id} name={p.name} src={p.avatar_url} size={36} off={!p.on} />}
          name={<span title={p.name}>{p.name}</span>}
          sub={[lastOf(p.folder), p.computer?.name ?? t("Its computer signed out")].filter(Boolean).join(" · ")}
          onClick={() => go(dev, p.id)}
          go
        >
          <small className={p.on && p.questions ? "is-link" : ""}>{countOf(p, dev)}</small>
        </Line>
      ))}
      {computers.length > 0 && <h4 data-flip="h-once">{t("Jobs at once on each computer")}</h4>}
      {computers.map((c) => (
        <Line key={c.id} low flip={`c-${c.id}`} name={<span title={c.name}>{c.name}</span>}>
          <Step n={c.at_once} max={10} less={t("One less")} more={t("One more")} save={(n) => setAtOnce(c.id, n)} />
        </Line>
      ))}
      <h4 data-flip="h-new">{t("Connect another")}</h4>
      <div className="pr-new" data-flip="new">
        <Cmd />
        <p>{dev === "p" ? t("Run it in a terminal on your computer and pick a computer, a tool and a folder. You get a key.") : t("Run it in a terminal and pick a computer, a tool and a folder. You get a key.")}</p>
      </div>
      <div className="set-end is-row" data-flip="end">
        <span className="pr-sum">
          <b>{today === 1 ? t("1 job in the last 24 h") : t("{n} jobs in the last 24 h", { n: today })}</b>
          <small>{t("All programs together: {n} at most", { n: per_day })}</small>
        </span>
        {on && (
          <Key look="plain" sm aria-expanded={sure} onClick={() => setSure(!sure)}>
            {t("Stop all…")}
          </Key>
        )}
      </div>
      <Fold open={sure && on} flip="alloff" follow>
        <Ask yes={t("Stop all")} busy={busy} onYes={() => void stop()} onNo={() => setSure(false)}>
          {!open ? t("New jobs aren't taken. You can turn programs back on one by one.") : open === 1 ? t("The unfinished job is canceled and new ones aren't taken. You can turn programs back on one by one.") : t("All {n} unfinished jobs are canceled and new ones aren't taken. You can turn programs back on one by one.", { n: open })}
        </Ask>
      </Fold>
    </div>
  )
}

const depth = (k: string) => k.split("/").length
/** Programs that hand my sessions work: all of them, one, or one of its jobs. It is the part `programs` of my settings. */
export function Programs({ s, dev, part }: View & { part: string[] }): ReactNode {
  const [id, job] = part
  const page = job ? <JobPage key={job} s={s} dev={dev} id={job} /> : id ? <One key={id} s={s} dev={dev} id={id} /> : <All s={s} dev={dev} />
  if (dev === "p") return page
  return (
    <Swap k={["all", ...part].join("/")} how={(a, b) => (depth(b) > depth(a) ? "push" : "pop")} cls="pr-win">
      {page}
    </Swap>
  )
}
/** A program's page is one of the programs', a job's is one of its program's. */
export const programsTitle = (s: State, part: string[]) => (part.length > 1 && s.programs.find((p) => p.id === part[0])?.name) || t("Programs")
/** The title inside the settings window: further in, the way back is before it. */
export const ProgramsHead = ({ s, part }: { s: State; part: string[] }) =>
  part.length ? (
    <span className="pr-back">
      <Ghost label={t("Back")} onClick={() => go("d", ...part.slice(0, -1))}>
        <I of={ChevronLeft} size={20} />
      </Ghost>
      <span title={programsTitle(s, part)}>{programsTitle(s, part)}</span>
    </span>
  ) : (
    programsTitle(s, part)
  )
