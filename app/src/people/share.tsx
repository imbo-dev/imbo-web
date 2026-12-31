import { useState, type ReactNode } from "react"
import { ChevronRight, Folder, Laptop, Search, Users } from "lucide-react"
import type { ContactShare, MyAgent, ShareLevel } from "@/data/contract"
import { dataOf, retry, retryShare, setShare, type State } from "@/data/store"
import { t } from "@/i18n"
import { B, Bones, Failed, Fold, Key, Oops, Switch, Tick, useTry } from "@/ui/bits"
import { Tile } from "@/ui/faces"
import { flip } from "@/ui/finder"
import { useDirty } from "@/ui/frame"
import { I, SessionIcon } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { doneWith } from "@/ui/state"
import { Modes } from "./parts"

// Which of my sessions a contact sees (prototype/parts/9-people.js): all, none, or whole computers, whole folders and
// single sessions.

type Spot = { device: string; key: string }
const same = (a: Spot, b: Spot) => a.device === b.device && a.key === b.key
const inSpot = (a: MyAgent, p: Spot) => a.device_id === p.device && a.project?.key === p.key

/** What they see, in one sentence. */
export function seenBy(s: State, x: ContactShare) {
  if (x.share === "all") return t("All current and future sessions")
  // What a whole computer or a whole folder already gives isn't named once more.
  const wholly = (d?: string | null) => x.devices.some((y) => y.id === d), agents = dataOf(s.agents) ?? [], spots = (x.projects ?? []).filter((p) => !wholly(p.device))
  const single = x.sessions.filter((y) => !wholly(y.device_id) && !agents.some((a) => a.id === y.id && spots.some((p) => inSpot(a, p))))
  const names = spots.flatMap((p) => agents.find((a) => inSpot(a, p))?.project?.name ?? []), lost = spots.length - names.length
  const whole = x.share === "none" ? [] : [...x.devices.map((d) => d.name), ...names, ...(lost ? [lost === 1 ? t("1 folder") : t("{n} folders", { n: lost })] : [])]
  const projects = whole.join(t(", ")), sessions = x.share === "none" ? "" : single.map((a) => a.title).join(t(", "))
  if (!projects) return sessions || t("Inbox only")
  return sessions ? t("Every session in {projects}, and {sessions}", { projects, sessions }) : t("Every session in {projects}", { projects })
}

/** More sessions than this and there is a box to look one up in. */
const MANY = 12
type One = { id: string; title: string; tool: string; avatar?: string; device?: string | null }
/** `spot`: it can be given as a whole. */
type Group = { id: string; name: string; spot?: Spot; computer?: string; all: One[] }

type Given = Pick<ContactShare["sessions"][number], "id" | "title" | "tool" | "avatar" | "device_id">
type PicksProps = { s: State; asks?: boolean; given: Given[]; before: Spot[]; whole?: { before: ContactShare["devices"]; devices: string[]; on: (l: string[]) => void }; spots: Spot[]; sessions: string[]; onSpots: (l: Spot[]) => void; onSessions: (l: string[]) => void }
/** Whole folders and single sessions, and with `whole` whole computers. `asks`: they are what an assistant may ask, not what is shared. `given`, `before`: the sessions and folders picked as it opened. */
export function Picks({ s, asks, given, before, whole: wide, spots, sessions, onSpots, onSessions }: PicksProps) {
  const [open, setOpen] = useState<string>(), [q, setQ] = useState("")
  const agents = dataOf(s.agents)!, mine = agents.filter((a) => a.online || a.wakeable || given.some((y) => y.id === a.id))
  const computers = [...(dataOf(s.devices) ?? []), ...(wide?.before ?? []).filter((d) => !dataOf(s.devices)?.some((y) => y.id === d.id))], several = computers.length > 1
  const groups: Group[] = []
  for (const a of mine) {
    const spot = a.project && a.device_id ? { device: a.device_id, key: a.project.key } : undefined, id = spot ? `${spot.device}/${spot.key}` : ""
    let g = groups.find((y) => y.id === id)
    if (!g) groups.push((g = { id, name: a.project?.name ?? t("No folder"), spot, computer: spot && several ? (a.device_name ?? undefined) : undefined, all: [] }))
    g.all.push({ ...a, device: a.device_id })
  }
  groups.sort((a, b) => Number(!a.spot) - Number(!b.spot))
  const gone = given.filter((y) => !agents.some((a) => a.id === y.id))
  if (gone.length) groups.push({ id: "gone", name: t("Other sessions"), all: gone.map((y) => ({ ...y, device: y.device_id })) })
  // Folders given earlier that no session is open in now: they have no name here, and can only be taken back.
  const lost = before.filter((p) => !agents.some((a) => inSpot(a, p))), lostOn = lost.some((p) => spots.some((y) => same(y, p)))
  const v = q.trim().toLowerCase(), hit = (text?: string) => !!text?.toLowerCase().includes(v)
  const shown = groups.map((g) => (!v || hit(g.name) || hit(g.computer) ? g : { ...g, all: g.all.filter((y) => hit(y.title)) })).filter((g) => g.all.length)
  const wholeOn = (d?: string | null) => !!d && !!wide?.devices.includes(d)
  return (
    <>
      {mine.length > MANY && (
        <label className="well focus-ring is-field mem-q">
          <I of={Search} size={16} />
          <input placeholder={t("Folders or sessions")} aria-label={t("Folders or sessions")} value={q} autoComplete="off" spellCheck={false} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.preventDefault()} />
        </label>
      )}
      <div className="gives is-in">
        {shown.map((g) => {
          const whole = !!g.spot && (wholeOn(g.spot.device) || spots.some((p) => same(p, g.spot!))), some = g.all.filter((y) => sessions.includes(y.id) || wholeOn(y.device)).length, unfolded = !!v || open === g.id
          const how = whole ? t("All, including future sessions") : some ? t("{n} selected|see", { n: some }) : g.all.length === 1 ? t("1 session") : t("{n} sessions", { n: g.all.length })
          return (
            <div key={g.id}>
              <div className="line is-low">
                <B cls="give-n" aria-expanded={unfolded} onClick={() => setOpen(open === g.id ? undefined : g.id)}>
                  <I of={ChevronRight} size={15} />
                  <I of={g.spot ? Folder : SessionIcon} size={17} />
                  <span className="give-t">
                    <b title={g.name}>{g.name}</b>
                    <small>{[groups.some((y) => y !== g && y.name === g.name) && g.computer, how].filter(Boolean).join(" · ")}</small>
                  </span>
                </B>
                {g.spot && <Switch on={whole} label={asks ? t("Can ask all in {project}", { project: g.name }) : t("Share all in {project}", { project: g.name })} disabled={wholeOn(g.spot.device)} onClick={() => onSpots(whole ? spots.filter((p) => !same(p, g.spot!)) : [...spots, g.spot!])} />}
              </div>
              <Fold open={unfolded}>
                <div className="give-l">
                  {g.all.map((y) => {
                    const given = whole || wholeOn(y.device), on = given || sessions.includes(y.id)
                    return (
                      <B key={y.id} cls="line is-low" role="checkbox" aria-checked={on} disabled={given} onClick={() => onSessions(flip(sessions, y.id))}>
                        <Tile of={y} tool={y.tool} size={24} />
                        <span className="line-t">
                          <b title={y.title}>{y.title}</b>
                        </span>
                        <Tick on={on} />
                      </B>
                    )
                  })}
                </div>
              </Fold>
            </div>
          )
        })}
        {!v &&
          wide &&
          (several || wide.before.length > 0) &&
          computers.map((d) => (
            <div key={d.id} className="line is-low">
              <span className="give-n">
                <I of={Laptop} size={17} />
                <span className="give-t">
                  <b title={d.name}>{d.name}</b>
                  <small>{wholeOn(d.id) ? t("All, including future sessions") : t("The whole computer")}</small>
                </span>
              </span>
              <Switch on={wholeOn(d.id)} label={t("Share all in {project}", { project: d.name })} onClick={() => wide.on(flip(wide.devices, d.id))} />
            </div>
          ))}
        {!v && lost.length > 0 && (
          <div className="line is-low">
            <span className="give-n">
              <I of={Folder} size={17} />
              <span className="give-t">
                <b>{lost.length === 1 ? t("1 folder") : t("{n} folders", { n: lost.length })}</b>
                <small>{t("No sessions")}</small>
              </span>
            </span>
            <Switch on={lostOn} label={t("Include empty folders")} onClick={() => onSpots(lostOn ? spots.filter((p) => !lost.some((y) => same(y, p))) : [...spots, ...lost])} />
          </div>
        )}
        {!shown.length && <p className="mem-none">{v ? t("No results for “{word}”", { word: q.trim() }) : t("No open sessions")}</p>}
      </div>
    </>
  )
}

function Form({ s, sheet, x }: { s: State; sheet: SheetOf<"share">["sheet"]; x: ContactShare }) {
  const id = sheet.account
  const [level, setLevel] = useState<ShareLevel>(x.share), [devices, setDevices] = useState(() => x.devices.map((d) => d.id)), [spots, setSpots] = useState<Spot[]>(x.projects ?? []), [sessions, setSessions] = useState(() => x.sessions.map((a) => a.id))
  const { error, busy, run } = useTry(), [touched, setTouched] = useState(false)
  useDirty(touched)
  const then =
    <T,>(put: (v: T) => void) =>
    (v: T) => {
      setTouched(true)
      put(v)
    }
  const go = async () => {
    if (!touched || (await run(() => setShare(id, level, level === "chosen" ? { devices, sessions, projects: spots } : undefined)))) doneWith(sheet)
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
        label={t("Shared with them")}
        value={level}
        pick={then(setLevel)}
        options={[
          ["all", t("All of them"), t("All computers · New sessions included")],
          ["none", t("Hide all|see"), t("Inbox only")],
          ["chosen", t("Custom"), t("By project or session")],
        ]}
      />
      {level === "chosen" && (s.agents.status === "loading" ? <Bones n={4} kind="list" /> : s.agents.status === "error" ? <Failed why={s.agents.error.message} again={() => retry("agents")} /> : <Picks s={s} given={x.sessions} before={x.projects ?? []} whole={{ before: x.devices, devices, on: then(setDevices) }} spots={spots} sessions={sessions} onSpots={then(setSpots)} onSessions={then(setSessions)} />)}
      <Oops>{error}</Oops>
      <footer>
        <small>
          <I of={Users} size={15} />
          <span>{t("Shared group sessions stay visible")}</span>
        </small>
        <Key look="send" type="submit" busy={busy}>
          {t("Done")}
        </Key>
      </footer>
    </form>
  )
}

export function ShareForm({ s, sheet }: SheetOf<"share">): ReactNode {
  const l = s.shares[sheet.account] ?? { status: "loading" }
  if (l.status === "loading") return <Bones n={4} kind="list" />
  if (l.status === "error") return <Failed why={l.error.message} again={() => void retryShare(sheet.account)} />
  return <Form s={s} sheet={sheet} x={l.data} />
}
