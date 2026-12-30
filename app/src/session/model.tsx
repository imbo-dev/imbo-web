import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react"
import { createPortal } from "react-dom"
import { Check, ChevronDown, Clock, Search } from "lucide-react"
import type { Model, ModelOffer, ModelPick, MyAgent } from "@/data/contract"
import { ApiError, messageOf } from "@/data/layer"
import { modelsOf, nowOf, pickModel, useStore } from "@/data/store"
import { t, type Key as Word } from "@/i18n"
import { toolName } from "@/lib/format"
import { effortOn, runsOn } from "@/lib/model"
import { whyOf } from "@/lib/why"
import { B, Bones, Failed, Fold, Tabs, useHeight, useStops } from "@/ui/bits"
import { useTrap } from "@/ui/frame"
import { calm } from "@/ui/glide"
import { I } from "@/ui/icons"
import { closeMenu, getUi, openSheet, toast, toggleMenu, useUi, type Dev } from "@/ui/state"

// What a session runs on, and how hard that thinks (prototype/parts/9-model.js): the keys that say it, and the one panel
// they all open, beside the key on a wide window and in a sheet on a phone. What there is to pick comes from the computer.

// ── In words ─────────────────────────────────────────────────────────────────

const LEVELS = new Map<string, Word>([
  ["off", "Off"],
  ["none", "Off"],
  ["minimal", "Minimal"],
  ["low", "Low"],
  ["medium", "Medium"],
  ["high", "High"],
  ["xhigh", "XHigh"],
  ["max", "Max"],
  ["ultra", "Ultra"],
  ["persistent", "Persistent"],
])
/** How hard it thinks. A word this page doesn't know stays as the tool has it. */
const levelOf = (effort: string) => (LEVELS.has(effort) ? t(LEVELS.get(effort)!) : effort)
/** Without a model it is the tool's own. */
const nameOf = (m?: Model) => m?.name ?? m?.id ?? t("Default")
export const modelText = (m?: Model) => [nameOf(m), m?.effort && levelOf(m.effort)].filter(Boolean).join(" · ")
/** The same, read out. */
export const modelSaid = (m?: Model) => (m?.effort ? t("Model and effort, {model}, {effort}", { model: nameOf(m), effort: levelOf(m.effort) }) : t("Model and effort, {model}", { model: nameOf(m) }))

/** The names of a tool and of the computer it is on. */
type At = { tool: string; computer: string }
/** Why a model wasn't changed, or can't be, or which there are isn't known. */
function whyNot({ reason, detail }: { reason?: string; detail?: string }, { tool, computer }: At) {
  switch (reason) {
    case "closed":
      return t("Session closed")
    case "offline":
      return t("Computer offline")
    case "silent":
      return t("The computer didn't answer.")
    case "gone":
      return t("{tool} no longer offers this model", { tool })
    case "refused":
      return detail ? t("{tool} refused: {detail}", { tool, detail }) : t("Retry later|why")
    case "reopen":
      return t("Opened before Imbo was updated. Reopen it to change this.")
    case "update":
      return t("Update {tool} on {computer} to change this", { tool, computer })
    case "by_hand":
      return t("Change this on {computer}", { computer })
  }
  return detail ? whyOf(detail) : t("Retry later|why")
}

// ── The panel ────────────────────────────────────────────────────────────────

/** Within so many ms of the last, a press as near to it as this is the same one again. */
const AGAIN = 500, NEAR = 22
let last = { at: -AGAIN, x: 0, y: 0, here: false }
/** With one of them on the panel it does nothing: the models move as the levels under them come or go, and by then another one is under the pointer. */
addEventListener(
  "click",
  (e) => {
    // Pressed on a key by Enter, it has no count.
    if (!e.detail) return
    const was = last
    last = { at: e.timeStamp, x: e.clientX, y: e.clientY, here: !!(e.target as Element).closest?.(".md") }
    // A mouse and a finger may go by two clocks, and the later press then has the earlier time.
    if (!(last.here || was.here) || Math.abs(last.at - was.at) >= AGAIN || Math.hypot(last.x - was.x, last.y - was.y) >= NEAR) return
    e.preventDefault()
    e.stopPropagation()
  },
  true,
)

/** More lines than this scroll, and more models than `MANY` can be searched. */
const LONG = 8, MANY = 12

/** One a line, those of one maker together. The first one, with no ID, is the tool's own default (`tool`). */
function List({ list, at, waits, tool, pick }: { list: ModelOffer[]; at?: string; waits?: boolean; tool?: string; pick: (m?: ModelOffer) => void }) {
  const [q, setQ] = useState(""), word = q.trim().toLowerCase(), box = useRef<HTMLDivElement>(null)
  const makers = new Set(list.flatMap((m) => m.group ?? [])), makerOf = (m: ModelOffer) => (makers.size > 1 ? m.group : undefined)
  const rows = list.length + (makers.size > 1 ? makers.size : 0) + (tool === undefined ? 0 : 1)
  const hit = list.filter((m) => `${m.name} ${m.group ?? ""}`.toLowerCase().includes(word)), own = tool !== undefined && !word
  const ids = [...(own ? [""] : []), ...hit.map((m) => m.id)], stops = useStops(at !== undefined && ids.includes(at) ? at : ids[0], "ArrowUp", "ArrowDown")
  // The one it is on is in sight as the list opens.
  useLayoutEffect(() => {
    const el = box.current!, on = el.querySelector<HTMLElement>('[aria-checked="true"]')
    if (on) el.scrollTop = on.offsetTop - (el.clientHeight - on.offsetHeight) / 2
  }, [])
  const row = (id: string, name: string, end?: string, m?: ModelOffer) => (
    <B key={id} cls="pk" role="radio" aria-checked={id === at} title={name} {...stops.one(id)} onClick={() => pick(m)}>
      <b>{name}</b>
      <i className="grow" />
      {end && <small>{end}</small>}
      {id === at && (waits ? <Dots /> : <Tick />)}
    </B>
  )
  return (
    <>
      {list.length > MANY && (
        <label className="well focus-ring is-field">
          <I of={Search} size={16} />
          <input value={q} placeholder={t("Find model")} aria-label={t("Find model")} autoComplete="off" spellCheck={false} enterKeyHint="search" onChange={(e) => (setQ(e.target.value), (box.current!.scrollTop = 0))} />
        </label>
      )}
      <div ref={box} className={`md-l ${rows > LONG ? "is-long" : ""}`} role="radiogroup" aria-label={t("Model")} {...stops.group}>
        {own && row("", t("Default"), at === "" ? undefined : t("Follows {tool}", { tool }))}
        {[...new Set([undefined, ...hit.map(makerOf)])].map((maker) => (
          <section key={maker ?? ""}>
            {maker && <h4 title={maker}>{maker}</h4>}
            {hit.filter((m) => makerOf(m) === maker).map((m) => row(m.id, m.name, m.note === "credits" ? t("Billed separately") : undefined, m))}
          </section>
        ))}
        {!hit.length && <p className="mem-none">{t("“{q}” not found", { q: q.trim() })}</p>}
      </div>
    </>
  )
}
const Tick = () => (
  <i className="cm-on">
    <I of={Check} size={16} w={2.5} />
  </i>
)
const Dots = () => (
  <span className="pr-m is-working">
    <i />
    <i />
    <i />
  </span>
)

/** From the least to the most, side by side. With no room for all they slide, faded where there is more, the lit one in sight. */
function Levels({ list, at, pick }: { list: string[]; at?: string; pick: (effort: string) => void }) {
  const box = useRef<HTMLDivElement>(null), was = useRef(""), all = list.join()
  const sides = () => {
    const el = box.current!, left = el.scrollLeft
    el.classList.toggle("is-l", left > 1)
    el.classList.toggle("is-r", el.scrollWidth - el.clientWidth - left > 1)
  }
  useLayoutEffect(() => {
    const el = box.current!, on = el.querySelector<HTMLElement>('[aria-checked="true"]')
    if (on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: was.current === all && !calm() ? "smooth" : "instant" })
    was.current = all
    sides()
  }, [all, at])
  return <Tabs still ref={box} onScroll={sides} label={t("Effort")} cls={`is-flat is-even ${list.length > 6 ? "is-many" : ""}`} value={at} options={list.map((e) => [e, levelOf(e)])} pick={pick} />
}

/** What the panel stands in: its height goes along with what is in it. A sheet's does so by itself. */
function Frame({ dev, children }: { dev: Dev; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useHeight(box, CLIP)
  return (
    <div className="md-box" ref={dev === "d" ? box : undefined}>
      <div>
        {dev === "d" && <h4 className="md-h">{t("Model")}</h4>}
        {children}
      </div>
    </div>
  )
}
const CLIP = { overflow: "clip" }

type PanelProps = {
  dev: Dev
  names: At
  /** What is picked; none is the tool's own default, which a new session's list begins with (`isNew`). */
  now?: Model
  isNew?: boolean
  /** The model picked isn't confirmed yet. */
  waits?: boolean
  /** Asks the computer which there are. */
  ask: () => Promise<ModelOffer[] | undefined>
  /** A model; without one, the tool's own default. */
  onModel: (m?: ModelOffer) => void
  onEffort: (effort: string) => void
  children?: ReactNode
}
/** Every time it opens it asks which models there are. */
export function ModelPanel({ dev, names, now, isNew, waits, ask, onModel, onEffort, children }: PanelProps) {
  const [got, setGot] = useState<{ list?: ModelOffer[]; why?: string }>({})
  const load = async () => {
    setGot({})
    try {
      setGot({ list: await ask() })
    } catch (e) {
      setGot({ why: whyNot(e instanceof ApiError && e.reason ? e : { detail: messageOf(e) }, names) })
    }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- as it opens
  useEffect(() => void load(), [])
  const efforts = got.list?.find((m) => m.id === now?.id)?.efforts ?? []
  // They fold away with what was in them.
  const [was, setWas] = useState(efforts), levels = efforts.length ? efforts : was
  if (levels !== was) setWas(levels)
  return (
    <Frame dev={dev}>
      {got.why ? (
        <Failed why={t("Couldn’t load models: {why}", { why: got.why })} again={load} />
      ) : !got.list ? (
        <div className="md-l">
          <div className="pk">
            <b>{nameOf(now)}</b>
            <i className="grow" />
            <Tick />
          </div>
          <Bones kind="md" n={3} />
        </div>
      ) : (
        <>
          <List list={got.list} at={isNew && !now ? "" : now?.id} waits={waits} tool={isNew ? names.tool : undefined} pick={onModel} />
          <Fold open={efforts.length > 0}>
            <h4 className="md-h">{t("Effort")}</h4>
            <Levels list={levels} at={now?.effort} pick={onEffort} />
          </Fold>
          {children}
        </>
      )}
    </Frame>
  )
}

/** What a session of mine runs on, and what else it could. */
export function SessionModel({ x, dev }: { x: MyAgent; dev: Dev }) {
  const s = useStore(), now = runsOn(s, x), names = { tool: toolName(x.tool), computer: x.device_name ?? t("that computer") }
  /** How the last pick went. */
  const [how, setHow] = useState<{ why?: string; later?: boolean }>({}), here = useRef(false)
  // Its turn is over: what was to wait for that has come.
  const idle = nowOf(s, x) === "idle", [rested, setRested] = useState(idle)
  if (idle !== rested) {
    setRested(idle)
    if (idle) setHow({ why: how.why })
  }
  useEffect(() => {
    here.current = true
    return () => void (here.current = false)
  }, [])
  const pick = async (ask: ModelPick, want: Model) => {
    setHow({})
    const r = await pickModel(x.id, ask, want)
    if (!r) return
    const why = r.done ? undefined : t("Couldn’t change: {why}", { why: whyNot(r, names) })
    if (here.current) setHow({ why, later: r.done && r.later })
    else if (why) toast(why)
  }
  const said = how.why && (
    <p key={how.why} className="md-n is-why">
      {how.why}
    </p>
  )
  if (!now) return null
  if (now.fixed)
    return (
      <Frame dev={dev}>
        <div className="md-one">
          <b>{modelText(now)}</b>
        </div>
        <div role="status">{said || <p className="md-n">{whyNot({ reason: now.fixed }, names)}</p>}</div>
      </Frame>
    )
  // The usual words keep their room under these, so that no model moves as one is picked.
  const instead = said || (how.later && (
    <p className="md-n">
      <I of={Clock} size={14} />
      <span>{t("Applies after this turn")}</span>
    </p>
  ))
  return (
    <ModelPanel
      dev={dev}
      names={names}
      now={now}
      waits={s.picks[x.id]?.ask.model !== undefined}
      ask={() => modelsOf(x.id)}
      onModel={(m) => m && m.id !== now.id && void pick({ model: m.id }, { id: m.id, name: m.name, effort: effortOn(m, now.effort) })}
      onEffort={(effort) => effort !== now.effort && void pick({ effort }, { ...now, effort })}
    >
      <div className="md-f" role="status">
        <p className={`md-n ${instead ? "is-held" : ""}`}>{t("This session only. After a model change, the next message rereads the whole chat and uses more.")}</p>
        {instead}
      </div>
    </ModelPanel>
  )
}

// ── The keys ─────────────────────────────────────────────────────────────────

/** How near the panel comes to the window's edge, and how tall it gets. */
const EDGE = 16, TALL = 520
/** Beside the key it was opened with: over it, or under it at the right of the window. With more room the other way, there; with too little, what is in it scrolls. */
function Beside({ of, up, children }: { of: RefObject<HTMLElement | null>; up?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useTrap(ref, false)
  useLayoutEffect(() => {
    const el = ref.current!
    const stand = () => {
      const win = el.parentElement!.getBoundingClientRect(), key = of.current!.getBoundingClientRect(), gap = up ? 8 : 4
      const over = key.top - win.top - gap - EDGE, under = win.bottom - key.bottom - gap - EDGE, isUp = up ? over >= Math.min(TALL, under) : under < Math.min(TALL, over)
      const left = up ? key.left - win.left : win.width - 20 - el.offsetWidth
      el.classList.toggle("is-up", isUp)
      el.style.cssText = `--room:${isUp ? over : under}px;left:${Math.max(EDGE, Math.min(left, win.width - EDGE - el.offsetWidth))}px;${isUp ? `bottom:${win.bottom - key.top + gap}px` : `top:${key.bottom - win.top + gap}px`}`
    }
    stand()
    const watch = new ResizeObserver(stand)
    for (const box of [el.parentElement!, of.current!.offsetParent!]) watch.observe(box)
    return () => watch.disconnect()
  }, [of, up])
  // Pressing beside it closes only this, and leaves the cursor where it was.
  const beside = (e: React.MouseEvent) => e.target === e.currentTarget
  return (
    <div className="catch" onMouseDown={(e) => beside(e) && e.preventDefault()} onClick={(e) => beside(e) && closeMenu()}>
      <div ref={ref} className="md is-pop" role="dialog" aria-modal="true" aria-label={t("Model")} tabIndex={-1}>
        {children}
      </div>
    </div>
  )
}
/** A key that opens a panel beside it, on a wide window; `name`: as the one menu that is open. */
export function Opens({ name, cls, up, label, title, panel, children }: { name: string; cls: string; up?: boolean; label: string; title?: string; panel: ReactNode; children: ReactNode }) {
  const key = useRef<HTMLButtonElement>(null), on = useUi().menu?.name === name
  // What it is about may go away while it is open.
  useEffect(() => () => void (getUi().menu?.name === name && closeMenu()), [name])
  return (
    <>
      <button ref={key} type="button" className={`${cls} state-layer focus-ring`} aria-label={label} title={title} aria-haspopup="dialog" aria-expanded={on} onMouseDown={(e) => e.preventDefault()} onClick={() => toggleMenu(name)}>
        {children}
      </button>
      {on &&
        createPortal(
          <Beside of={key} up={up}>
            {panel}
          </Beside>,
          document.querySelector(".win")!,
        )}
    </>
  )
}

const Text = ({ now }: { now: Model }) => (
  <>
    <span>{modelText(now)}</span>
    {!now.fixed && <I of={ChevronDown} size={13} />}
  </>
)
/** What a session runs on, where a wide window says so: under what is being written (`up`), and among its details. */
export function ModelKey({ x, name, cls, up }: { x: MyAgent; name: string; cls: string; up?: boolean }) {
  const now = runsOn(useStore(), x)
  if (!now) return null
  return (
    <Opens name={`${name}:${x.id}`} cls={`${cls} md-k`} up={up} label={modelSaid(now)} title={t("Model and effort")} panel={<SessionModel x={x} dev="d" />}>
      <Text now={now} />
    </Opens>
  )
}
/** On a phone, under its name: the folder gives way to it. */
export const ModelLine = ({ x, now }: { x: MyAgent; now: Model }) => (
  <button type="button" className="to-sub md-s focus-ring" aria-label={modelSaid(now)} onClick={() => openSheet({ name: "model", agent: x.id })}>
    {x.project && (
      <>
        <span>{x.project.name}</span>
        <i>·</i>
      </>
    )}
    <b>{modelText(now)}</b>
    {!now.fixed && <I of={ChevronDown} size={13} />}
  </button>
)
