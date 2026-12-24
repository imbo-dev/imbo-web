import { useState, type KeyboardEvent, type MouseEvent } from "react"
import { CirclePause } from "lucide-react"
import type { Job, Program, ProgramChange } from "@/data/contract"
import { changeProgram, jobsOf, programPage, removeProgram, setProgramAvatar, type State } from "@/data/store"
import { t } from "@/i18n"
import { shortDate, shortWhen, toolName } from "@/lib/format"
import { goUp, setPath } from "@/lib/router"
import { B, Bold, Bones, cut, Failed, Fold, Key, onArrows, Oops, sideOf, Swap, Switch, Tabs } from "@/ui/bits"
import { usePicture } from "@/ui/crop"
import { AppTile } from "@/ui/faces"
import { useKept } from "@/ui/frame"
import { glide } from "@/ui/glide"
import { I } from "@/ui/icons"
import { attempt, type Dev } from "@/ui/state"
import { JobRow, Waits } from "./job"
import { Ask, Coming, go, lastOf, placeOf, STATE, Step, useAsked } from "./parts"

type Of = { s: State; dev: Dev; p: Program }

// ── Its jobs ─────────────────────────────────────────────────────────────────

const STATES = ["working", "queued", "done", "failed", "expired", "canceled"] as const
type Which = "all" | Job["state"]
/** So many show at first, and so many more each time they are asked for. */
const FIRST = 5
const MORE = 20

/** How long a job is kept. */
const DAYS = 30

/** The newest `n` of them; the server gives at most 100 at a time. */
async function newest(of: { program: string; state?: Job["state"] }, n: number) {
  const all: Job[] = []
  for (;;) {
    const page = await jobsOf({ ...of, before: all.at(-1)?.id, limit: Math.min(100, n - all.length) })
    if (!page) return
    all.push(...page.jobs)
    if (!page.more || !page.jobs.length || all.length >= n) return { jobs: all, more: page.more, n }
  }
}
function List({ s, dev, p, which, n, more }: Of & { which: Which; n: number; more: () => void }) {
  const { data, why, again } = useAsked(() => newest({ program: p.id, state: which === "all" ? undefined : which }, n), [s.jobsAt, n])
  if (!data) return why ? <Failed why={why} again={again} /> : <Bones n={3} kind="list" />
  return (
    <>
      {data.jobs.map((j) => (
        <JobRow key={j.id} dev={dev} j={j} />
      ))}
      {!data.jobs.length && <p className="mem-none">{which === "all" ? t("None in the last 30 days.") : t("None like that.")}</p>}
      {why ? (
        <Failed why={why} again={again} />
      ) : (
        data.more && (
          <Key look="plain" sm cls="pr-more" busy={data.n !== n} onClick={more}>
            {t("Show {n} more", { n: MORE })}
          </Key>
        )
      )}
    </>
  )
}
function Jobs(x: Of) {
  const [{ which, n }, keep] = useKept<{ which: Which; n: number }>(`jobs:${x.p.id}`, { which: "all", n: FIRST })
  if (!x.p.last_job_at) return <p className="mem-none">{t("None yet.")}</p>
  if (Date.now() - Date.parse(x.p.last_job_at) > DAYS * 86_400_000) return <p className="mem-none">{t("None in the last 30 days.")}</p>
  return (
    <>
      <Tabs cls="is-flat pr-tabs" label={t("Which jobs")} value={which} pick={(which) => keep({ which, n: FIRST })} options={[["all", t("All")], ...STATES.map((k): [Which, string] => [k, STATE[k]()])]} />
      <Swap k={which} how={x.dev === "p" ? cut : sideOf("all", ...STATES)}>
        <List {...x} which={which} n={n} more={() => keep({ n: n + MORE })} />
      </Swap>
    </>
  )
}

// ── Its name and picture ─────────────────────────────────────────────────────

/** The most characters a program's name can have. */
const MOST = 40
function Name({ p }: { p: Program }) {
  const [text, setText] = useState<string>()
  const [busy, setBusy] = useState(false)
  const name = text?.trim(), changed = !!name && name !== p.name
  const save = async () => {
    if (!changed || busy) return
    setBusy(true)
    if (await attempt(() => changeProgram(p.id, { name }))) setText(undefined)
    setBusy(false)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.key === "Enter") void save()
    if (e.key === "Escape" && text !== undefined) {
      e.stopPropagation()
      setText(undefined)
    }
  }
  return (
    <div className="field" data-flip="f1">
      <span>{t("Name")}</span>
      <label className="well focus-ring is-field">
        <input value={text ?? p.name} maxLength={MOST} aria-label={t("Name")} autoComplete="off" enterKeyHint="done" onChange={(e) => setText(e.target.value)} onKeyDown={onKey} />
      </label>
      {changed && (
        <Key sm busy={busy} onClick={() => void save()}>
          {t("Save")}
        </Key>
      )}
    </div>
  )
}
/** The folder's name goes on to the next line whole. */
function WorksIn({ p, computer }: { p: Program; computer: string }) {
  const [before, after] = t("Works with {tool} in {folder} on {computer}", { computer, folder: "\0", tool: toolName(p.tool) }).split("\0")
  return (
    <>
      {before}
      <span className="pr-dir">{lastOf(p.folder) ?? t("an empty folder")}</span>
      {after}
    </>
  )
}
function Picture({ p }: { p: Program }) {
  const [busy, setBusy] = useState(false), pick = usePicture((picture) => setProgramAvatar(p.id, picture))
  const remove = async () => {
    setBusy(true)
    await attempt(() => setProgramAvatar(p.id))
    setBusy(false)
  }
  return (
    <>
      <div className="field" data-flip="f5">
        <span>{t("Its picture")}</span>
        {pick.input}
        <Key look="plain" sm busy={pick.busy} disabled={busy} onClick={pick.ask}>
          {t("Choose a picture")}
        </Key>
        {p.avatar_url && (
          <Key look="plain" sm busy={busy} disabled={pick.busy} onClick={() => void remove()}>
            {t("Remove")}
          </Key>
        )}
      </div>
      <Oops>{pick.why}</Oops>
    </>
  )
}

// ── What was changed ─────────────────────────────────────────────────────────

const WHAT: Record<string, (to: string) => string> = {
  created: () => t("Connected"),
  raised: () => t("Changed to same as when you ask"),
  lowered: () => t("Changed to ask first when it matters"),
  on: () => t("Turned on"),
  off: () => t("Turned off"),
  per_day: (n) => t("Daily limit set to {n}", { n }),
  renamed: (name) => t("Renamed to “{name}”", { name }),
}
const BY: Record<string, () => string> = { app: () => t("on the phone"), web: () => t("on the web"), terminal: () => t("in the terminal") }
const LOGGED = 6
function Log({ s, p }: { s: State; p: Program }) {
  const { data, why, again } = useAsked(() => programPage(p.id), [s.jobsAt])
  const [all, setAll] = useState(false)
  if (!data) return why ? <Failed why={why} again={again} /> : <Bones n={2} kind="list" />
  const row = ({ at, what, to, by }: ProgramChange) => {
    const said = WHAT[what]?.(to ?? "") ?? t("Changed a setting")
    return (
      <div className="line is-low pr-log" key={at + what} data-flip={at + what}>
        <small>{shortWhen(at)}</small>
        <span className="line-t">
          <b title={said}>{said}</b>
        </span>
        <small>{(what === "created" && p.computer?.name) || BY[by ?? ""]?.()}</small>
      </div>
    )
  }
  return (
    <>
      {data.changes.slice(0, LOGGED).map(row)}
      {data.changes.length > LOGGED && (
        <>
          <Fold open={all}>{data.changes.slice(LOGGED).map(row)}</Fold>
          <button type="button" className="link focus-ring pr-all" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? t("Show less") : t("All {n} changes", { n: data.changes.length })}
          </button>
        </>
      )}
    </>
  )
}

// ── The page ─────────────────────────────────────────────────────────────────

const ACCESS: [Program["access"], () => string, () => string][] = [
  ["ask_first", () => t("Ask first when it matters"), () => t("Sending files or data out, deleting, spending money, touching production: it stops and waits for your OK")],
  ["full", () => t("Same as when you ask"), () => t("Does all four without asking you")],
]

function Page({ s, dev, p: kept }: Of) {
  /** What was pressed, until the server has it. */
  const [want, setWant] = useState<Partial<Pick<Program, "on" | "access">>>({})
  const [sure, setSure] = useState<"off" | "full" | "revoke" | null>(null)
  const [busy, setBusy] = useState(false)
  const p = { ...kept, ...want }, { open } = p, to = p.callback && placeOf(p.callback)
  const save = async <K extends "on" | "access">(k: K, to: Program[K]) => {
    setSure(null)
    setWant((w) => ({ ...w, [k]: to }))
    await attempt(() => changeProgram(p.id, { [k]: to }))
    setWant(({ [k]: _, ...rest }) => rest as typeof want)
  }
  const pick = (k: Program["access"]) => (e: MouseEvent<HTMLElement>) => {
    if (k === "ask_first" || p.access === "full") return void (k === p.access ? setSure(null) : save("access", k))
    setSure("full")
    // What it means unfolds under the two; in a low window that is out of sight, so the page follows it.
    const page = e.currentTarget.closest<HTMLElement>(".pscroll, .pr-win > div")
    setTimeout(() => page && glide(page, page.scrollTop + page.querySelector(".modes")!.getBoundingClientRect().top - page.getBoundingClientRect().top - 40, 300), 80)
  }
  const revoke = async () => {
    setBusy(true)
    let gone = false
    await attempt(async () => (gone = await removeProgram(p.id)))
    setBusy(false)
    if (gone) dev === "d" ? go(dev) : goUp(setPath("programs"))
  }
  return (
    <div className="set-c">
      <div className="g-top pr-top">
        <AppTile id={p.id} name={p.name} src={p.avatar_url} size={64} off={!p.on} />
        <span className="line-t">
          <b title={p.name}>{p.name}</b>
          <small>{p.computer ? <WorksIn p={p} computer={p.computer.name} /> : t("Its computer signed out, so its jobs can't be done.")}</small>
        </span>
        <span>
          <Switch on={p.on} label={t("Take jobs from {name}", { name: p.name })} onClick={() => (p.on && open ? setSure(sure === "off" ? null : "off") : void save("on", !p.on))} />
        </span>
      </div>
      <Fold open={sure === "off"} flip="sure-off" follow>
        <Ask yes={t("Turn off")} onYes={() => void save("on", false)} onNo={() => setSure(null)}>
          {open > 1 ? t("{n} unfinished jobs are canceled and new ones aren't taken. You can turn it back on later.", { n: open }) : t("The unfinished job is canceled and new ones aren't taken. You can turn it back on later.")}
        </Ask>
      </Fold>
      <Fold open={!p.on} flip="off">
        <div className="halt notice is-warning pr-off">
          <I of={CirclePause} size={18} />
          <span>
            <b>{t("Off")}</b>
            <small>{t("Its jobs aren't taken. Past ones stay here.")}</small>
          </span>
        </div>
      </Fold>
      <Waits s={s} dev={dev} p={p} />
      <h4 data-flip="h1">{t("Its jobs")}</h4>
      <Jobs s={s} dev={dev} p={p} />
      <h4 data-flip="h2">{t("Before it acts")}</h4>
      <div className="modes" role="radiogroup" aria-label={t("Ask you before it acts or not")} data-flip="modes" onKeyDown={onArrows}>
        {ACCESS.map(([k, name, sub]) => {
          const on = (sure === "full" ? "full" : p.access) === k
          return (
            <B key={k} cls="mode" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={pick(k)}>
              <i className="dot" />
              <span className="line-t">
                <b>{name()}</b>
                <small>{sub()}</small>
              </span>
            </B>
          )
        })}
      </div>
      <Fold open={sure === "full"} flip="sure">
        <Ask yes={t("Don't ask me")} no={t("Keep asking")} onYes={() => void save("access", "full")} onNo={() => setSure(null)}>
          {t("Its jobs no longer ask first. They can send files and data out from its computer, delete things, spend money and touch production. Instructions hidden in the material are still ignored. Only new jobs are affected.")}
        </Ask>
      </Fold>
      <h4 data-flip="h3">{t("Name, limit and key")}</h4>
      <Name p={p} />
      <Picture p={p} />
      <div className="field" data-flip="f2">
        <span>{t("Daily limit")}</span>
        <Step n={p.per_day} by={5} max={s.jobsToday.per_day} less={t("Less")} more={t("More|one")} save={(per_day) => changeProgram(p.id, { per_day })} />
        <i className="grow" />
        <small>{t("{n} in 24 h", { n: p.today })}</small>
      </div>
      <div className="field" data-flip="f3">
        <span>{t("Sent to")}</span>
        <b className="num pr-url" title={to}>
          {to ?? t("The program picks it up")}
        </b>
      </div>
      {p.key_hint && (
        <div className="field" data-flip="f4">
          <span>{t("Key")}</span>
          <b className="num">···· {p.key_hint}</b>
          <i className="grow" />
          {p.created_at && <small>{t("Made {date}", { date: shortDate(p.created_at) })}</small>}
        </div>
      )}
      <h4 data-flip="h4">{t("Changes")}</h4>
      <Log s={s} p={p} />
      <div className="set-end" data-flip="end">
        {sure === "revoke" ? (
          <Ask tone="error" cls="is-in" yes={t("Revoke key")} busy={busy} onYes={() => void revoke()} onNo={() => setSure(null)}>
            <Bold words={t("can't be restored")} say={(part) => (!open ? t("A revoked key can't be restored. To use the program again, connect it as new. Past jobs stay for 30 days.") : open === 1 ? t("A revoked key can't be restored. To use the program again, connect it as new. The unfinished job is canceled. Past jobs stay for 30 days.") : t("A revoked key can't be restored. To use the program again, connect it as new. {n} unfinished jobs are canceled. Past jobs stay for 30 days.", { n: open })).replace(t("can't be restored"), part)} />
          </Ask>
        ) : (
          <Key look="danger" sm onClick={() => setSure("revoke")}>
            {t("Revoke key…")}
          </Key>
        )}
      </div>
    </div>
  )
}

/** One program: its jobs, what it may do, its name and its key. */
export function One({ s, dev, id }: { s: State; dev: Dev; id: string }) {
  const p = s.programs.find((p) => p.id === id)
  if (p) return <Page s={s} dev={dev} p={p} />
  return s.jobsAt ? (
    <div className="set-c">
      <p className="mem-none">{t("This program isn't here any more.")}</p>
    </div>
  ) : (
    <Coming why={s.programsWhy} />
  )
}
