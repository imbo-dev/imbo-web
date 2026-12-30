import { useEffect, useLayoutEffect, useState, type ReactNode } from "react"
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Folder as FolderIcon, FolderX, ShieldCheck, X } from "lucide-react"
import type { Device, FileRef, Folder, MyAgent } from "@/data/contract"
import { ApiError } from "@/data/layer"
import { dataOf, dropOpening, foldersOn, getState, modelsOn, openSession, refreshList, retry, type Opening, type ThreadKey } from "@/data/store"
import { t } from "@/i18n"
import type { ModelChoice } from "@/lib/model"
import { navigate, placeOf, sessionPath } from "@/lib/router"
import { modelSaid, modelText, ModelPanel, Opens } from "@/session/model"
import { B, Bones, Failed, Fold, Key, onArrows, sideOf, Swap, useTry } from "@/ui/bits"
import { ToolTile } from "@/ui/faces"
import { useDirty, useKept } from "@/ui/frame"
import { computerIcon, I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { closeSheet, getUi, openSheet, type Dev } from "@/ui/state"
import { clearFiles, dropsOn, filesOf, First } from "./first"
import { Browse, whyNot } from "./folders"

// Opening a session on one of my computers (prototype/parts/6-compose.js): what it should do, with which tool, where, on
// which model. On a phone the folders and the models take the place of the form, in the same sheet.

const KEY: ThreadKey = "a:+session"
/** How many folders can be pressed without looking for one. */
const OFTEN = 5

/** A folder: by `path`, or by the `key` of its project while the path isn't known. */
type Spot = { name: string; key?: string; path?: string; used?: boolean }
/** `spot`: none picked yet when undefined, no folder when null. `model`: the tool's own without. `had`, `old`: from the one that didn't open. */
type Made = { text: string; tool?: string; on?: string; spot?: Spot | null; extra?: Spot; model?: ModelChoice; had: FileRef[]; old?: string }
const nameOf = (path: string) => path.split("/").at(-1) || path
const spotOf = ({ name, key, path, used }: Folder): Spot => ({ name, key, path, used })
const same = (a: Spot, b: Spot) => (a.key && b.key ? a.key === b.key : !!a.path && a.path === b.path)

/** Why no session can be opened on it from here. */
function shutOf(d: Device) {
  if (d.spawn?.length) return undefined
  if (!d.online) return t("Retry when online")
  // The server leaves `spawn` out both while that is off there and when no tool is connected.
  if (d.spawn || d.tools?.every((x) => !x.connected)) return t("No compatible tools installed")
  return t("Enable mobile session creation on desktop")
}

const lastAt = (a: MyAgent) => a.last_message_at ?? a.state_at ?? a.last_online_at ?? ""
/** The projects on a computer, the one last used first. */
function projectsOn(agents: MyAgent[], device: string): Spot[] {
  const all = new Map<string, Spot>()
  for (const a of agents.filter((a) => a.device_id === device).sort((a, b) => lastAt(b).localeCompare(lastAt(a)))) if (a.project && !all.has(a.project.key)) all.set(a.project.key, { ...a.project, used: true })
  return [...all.values()]
}

let again: Made | undefined
/** The form with what was said to a session that didn't open, to change something and try once more. */
export function openAgain(o: Opening) {
  const project = dataOf(getState().agents)?.find((a) => a.project?.key === o.project)?.project
  const spot = o.folder ? { name: nameOf(o.folder), path: o.folder } : o.project ? (project ?? { name: o.project, key: o.project }) : null
  again = { text: o.body, tool: o.tool, on: o.device, spot, extra: spot ?? undefined, model: o.model, had: o.attached, old: o.spawn?.id }
  openSheet({ name: "new-session" })
}

/** A sentence with a path in it, set apart from the words. */
function In({ path, say }: { path: string; say: (path: string) => string }) {
  const [before, after] = say("\0").split("\0")
  return (
    <>
      {before}
      <code title={path}>{path}</code>
      {after}
    </>
  )
}
/** Where it opens, and whether it asks first. */
function Where({ spot, on, dev }: { spot: Spot | null; on: Device; dev: Dev }) {
  if (!spot) return <In path="~/Imbo" say={(path) => t("New in ~/Imbo · Approval required").replace("~/Imbo", path)} />
  const path = spot.path ?? spot.name
  if (!spot.used) return <In path={path} say={(path) => t("{path} · Approve first use on {computer}", { path, computer: on.name })} />
  return <In path={path} say={(path) => (dev === "p" ? t("{path} · Approval required", { path }) : t("{path} · Approve edits and commands", { path }))} />
}

export function SessionForm({ s, dev, sheet }: SheetOf<"new-session">) {
  const [made, put, drop] = useKept<Made>("new-session", { text: "", had: [] })
  const { error, busy, run, clear } = useTry()
  /** The folders are open; each time they are looked at from the start. */
  const [look, setLook] = useState({ on: false, n: 0 })
  /** On a phone: the models are open. */
  const [models, setModels] = useState(false)
  const files = filesOf(s, KEY), text = made.text.trim()
  useDirty(!!text || made.had.length > 0 || !!s.attachments[KEY]?.length)
  useLayoutEffect(() => {
    if (again) put(again)
    else if (sheet.device) put({ on: sheet.device, spot: sheet.project && { ...sheet.project, used: true }, extra: sheet.project && { ...sheet.project, used: true } })
    again = undefined
    void refreshList("devices")
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as it opens
  }, [])

  const devices = dataOf(s.devices) ?? [], agents = dataOf(s.agents) ?? []
  const can = devices.filter((d) => !shutOf(d)), asked = devices.find((d) => d.id === made.on)
  // Not told where, it goes by the session being looked at.
  const at = placeOf(location.pathname)?.key, seen = agents.find((a) => `a:${a.id}` === at)
  // One that was asked for and can't be used says so, and its tools and folders fold up; no other takes its place unasked.
  const on = asked ? can.find((d) => d === asked) : (can.find((d) => d.id === seen?.device_id) ?? can[0])
  const closed = on ? undefined : (asked ?? devices[0])
  const [was, setWas] = useState(on), rows = on ?? was
  if (on && on !== was) setWas(on)

  // The folders used there, for their paths and to fill up what stands ready.
  const [used, setUsed] = useState<{ on: string; all: Spot[] }>(), id = rows?.id
  useEffect(() => {
    if (!id) return
    let live = true
    foldersOn(id, { find: "" }).then((l) => live && l && setUsed({ on: id, all: l.folders.map(spotOf) }), () => undefined)
    return () => void (live = false)
  }, [id])
  const known = used && used.on === id ? used.all : [], full = (x: Spot) => ({ ...x, ...known.find((y) => same(x, y)) })
  const mine = id ? projectsOn(agents, id) : []
  const often = [...mine, ...known.filter((x) => !mine.some((y) => same(x, y)))].slice(0, OFTEN)
  const usual = seen?.project && seen.device_id === id ? { ...seen.project, used: true } : often[0]
  const picked = made.spot === undefined || (made.on && !asked) ? (usual ?? null) : made.spot
  const spot = picked && full(picked)
  const spots = [...often, ...(made.on === id && made.extra ? [made.extra] : []), ...(spot ? [spot] : [])].map(full).filter((x, i, all) => all.findIndex((y) => same(x, y)) === i)
  // Two of the same name go by the folder they are in, too.
  const labelOf = (x: Spot) => (x.path && spots.filter((y) => y.name === x.name).length > 1 ? x.path.split("/").slice(-2).join("/") : x.name)
  const tools = rows?.spawn ?? [], tool = tools.find((x) => x.tool === made.tool) ?? tools[0]
  // Picked for one tool on one computer, it is nothing to another.
  const model = tool?.models && made.on === id && made.tool === tool.tool ? made.model : undefined, now = model?.want
  // Its line folds away with what it said.
  const [last, setLast] = useState(now), said = on && tool?.models ? now : last
  if (said !== last) setLast(said)

  const change = (x: Partial<Made>) => (clear(), put(x))
  const pick = (spot: Spot | null, extra = made.on === id ? made.extra : undefined) => (change({ on: id, spot, extra }), setLook({ ...look, on: false }))
  const move = (d: Device) => {
    change({ on: d.id, spot: undefined, extra: undefined, model: undefined })
    setLook({ on: false, n: 0 })
  }
  const where = spot ? (spot.path ? { folder: spot.path } : { project: spot.key }) : {}
  const ready = !!text && !!on && !!tool && !files.waits
  const go = () => {
    if (!ready || busy) return
    void run(async () => {
      const id = await openSession(on.id, { tool: tool.tool, body: text, model, ...where }, [...made.had, ...files.up]).catch((e) => {
        throw new ApiError(0, "", whyNot(e, on.name))
      })
      if (!id) return
      drop()
      clearFiles(getState(), KEY)
      if (made.old) dropOpening(made.old)
      // Closed meanwhile, it opens without taking over the page.
      if (getUi().sheet !== sheet) return
      closeSheet()
      navigate(sessionPath(id))
    })
  }

  const chip = (key: string, checked: boolean, icon: ReactNode, name: string, onClick: () => void, title?: string) => (
    <B key={key} cls="chip" role="radio" aria-checked={checked} title={title} onClick={onClick}>
      {icon}
      <span>{name}</span>
    </B>
  )
  const folders = on && <Browse key={`${on.id}/${look.n}`} on={on} from={spot?.path?.split("/").slice(0, -1).join("/") || undefined} count={(key) => agents.filter((a) => a.device_id === on.id && a.project?.key === key).length} onPick={(f) => pick(spotOf(f), spotOf(f))} />
  const setModel = (model?: ModelChoice) => change({ on: id, tool: tool.tool, model })
  const panel = on && tool && (
    <ModelPanel
      dev={dev}
      names={{ tool: tool.name, computer: on.name }}
      now={now}
      isNew
      ask={() => modelsOn(on.id, { tool: tool.tool, ...where })}
      onModel={(m) => m?.id !== now?.id && setModel(m && { ask: { model: m.id }, want: { id: m.id, name: m.name, effort: m.effort } })}
      onEffort={(effort) => model && setModel({ ask: { ...model.ask, effort }, want: { ...model.want, effort } })}
    />
  )
  const form =
    s.devices.status === "loading" ? (
      <Bones kind="list" n={5} />
    ) : s.devices.status === "error" ? (
      <Failed why={s.devices.error.message} again={() => retry("devices")} />
    ) : !devices.length ? (
      <div className="mem-none">
        <p>{t("Connect to view sessions")}</p>
        <Key onClick={() => (closeSheet(), navigate("/settings/computers"))}>{t("Connect computer")}</Key>
      </div>
    ) : (
      <div className="make" {...dropsOn(KEY)}>
        <First s={s} k={KEY} text={made.text} rows={3} place={t("Task description")} busy={busy} onText={(text) => change({ text })} onGo={go} had={made.had} onHad={(had) => change({ had })} />
        <div className="make-g">
          <Fold open={!!on}>
            <div className="make-row" role="radiogroup" aria-label={t("Tool")} onKeyDown={onArrows}>
              <span>{t("Tool")}</span>
              <div className="tools-pick">
                {tools.map((x) => (
                  <button key={x.tool} type="button" role="radio" aria-checked={x === tool} className="focus-ring" onClick={() => change({ tool: x.tool, ...(x !== tool && { model: undefined }) })}>
                    <ToolTile tool={x.tool} size={40} />
                    <small data-name={x.name}>{x.name}</small>
                  </button>
                ))}
              </div>
            </div>
          </Fold>
          <div className="make-row" role="radiogroup" aria-label={t("Computer")} onKeyDown={onArrows}>
            <span>{t("Computer")}</span>
            <div className="chips">
              {devices.map((d) => (
                <B key={d.id} cls="chip" role="radio" aria-checked={d === (on ?? closed)} title={d.name} onClick={() => move(d)}>
                  {dev === "d" && <I of={computerIcon(d)} size={16} />}
                  <span>{d.name}</span>
                </B>
              ))}
            </div>
          </div>
          <Fold open={!!on}>
            <div className="make-row">
              <span>{t("Folder")}</span>
              <div>
                <div className="chips" role="radiogroup" aria-label={t("Folder")} onKeyDown={onArrows}>
                  {spots.map((x) => chip(x.key ?? x.path!, !!spot && same(x, spot), <I of={FolderIcon} size={16} />, labelOf(x), () => pick(x), x.path ?? x.name))}
                  {chip("none", !spot, <I of={FolderX} size={16} />, t("None"), () => pick(null))}
                  <B cls="chip is-more" aria-expanded={look.on} onClick={() => setLook({ on: !look.on, n: look.n + Number(!look.on) })}>
                    {t("Choose another")}
                    <I of={ChevronDown} size={14} />
                  </B>
                </div>
                {dev === "d" && <Fold open={look.on}>{look.n > 0 && folders}</Fold>}
              </div>
            </div>
            <Fold open={!!tool?.models}>
              <div className="make-row is-one">
                <span>{t("Model")}</span>
                <div className="chips">
                  {dev === "d" ? (
                    <Opens name="model-new" cls="chip" up label={modelSaid(said)} panel={panel}>
                      <span>{modelText(said)}</span>
                      <I of={ChevronDown} size={16} />
                    </Opens>
                  ) : (
                    <B cls="chip" aria-label={modelSaid(said)} onClick={() => setModels(true)}>
                      <span>{modelText(said)}</span>
                      <I of={ChevronRight} size={16} />
                    </B>
                  )}
                </div>
              </div>
            </Fold>
          </Fold>
        </div>
        <footer>
          {error ? (
            <small className="oops" role="alert">
              <I of={CircleAlert} size={15} />
              <span>{error}</span>
            </small>
          ) : (
            <small role="status">
              <I of={on ? ShieldCheck : computerIcon(closed!)} size={15} />
              <span>{on ? <Where spot={spot} on={on} dev={dev} /> : shutOf(closed!)}</span>
            </small>
          )}
          <Key look="send" busy={busy} disabled={!ready} onClick={go}>
            {t("Start")}
            <I of={ArrowRight} size={16} />
          </Key>
        </footer>
      </div>
    )
  if (dev === "d") return form
  const page = !on ? "form" : look.on ? "dir" : models && tool?.models ? "model" : "form"
  return (
    <Swap k={page} how={sideOf("form", "dir", "model")}>
      <header>
        {page !== "form" && (
          <B cls="back is-back" aria-label={t("Back to New session")} onClick={() => (setLook({ ...look, on: false }), setModels(false))}>
            <I of={ChevronLeft} size={26} />
          </B>
        )}
        <h2>{{ form: t("New session"), dir: t("Choose a folder"), model: t("Model") }[page]}</h2>
        <B cls="back" aria-label={t("Close")} onClick={closeSheet}>
          <I of={X} size={24} />
        </B>
      </header>
      {page === "form" ? form : page === "dir" ? folders : <div className="md is-sheet">{panel}</div>}
    </Swap>
  )
}
