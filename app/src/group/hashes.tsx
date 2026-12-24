import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as Press } from "react"
import { Archive, ChevronRight, FolderPlus, GripVertical, Pencil } from "lucide-react"
import type { Channels, Conversation, Group } from "@/data/contract"
import { changeChannel, conversationTitle, iRun, liveIn, orderChannels, retryChannels, type State } from "@/data/store"
import { listenLine } from "@/chat/subject"
import { t } from "@/i18n"
import { groupPath, navigate } from "@/lib/router"
import { B, Bones, Failed, Ghost, Key } from "@/ui/bits"
import { ChannelMark, I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { attempt, openSheet, setUi } from "@/ui/state"

// The channels of a group in its settings (prototype/parts/9-groups.js): their order and sections, and the archived ones.
// Headings and channels are one flat list here, `s:` and `c:` with their numbers: a channel is under the heading before it.

const flatOf = (d: Channels) => {
  const under = (id?: number) => d.channels.filter((c) => !c.archived && (id === undefined ? !d.sections.some((x) => x.id === c.section) : c.section === id)).map((c) => `c:${c.id}`)
  return [...under(), ...d.sections.flatMap((x) => [`s:${x.id}`, ...under(x.id)])]
}
function orderOf(flat: string[]) {
  const all: { section: number | null; channels: number[] }[] = [{ section: null, channels: [] }]
  for (const x of flat) {
    const id = Number(x.slice(2))
    if (x[0] === "s") all.push({ section: id, channels: [] })
    else all.at(-1)!.channels.push(id)
  }
  return all
}
const moved = (l: string[], from: number, to: number) => l.toSpliced(from, 1).toSpliced(to, 0, l[from])

const SAVE_MS = 600, EDGE = 48
/** `at`: where the held one was, `to`: where it would land, `by`: how far it is from its place, `tall`: the room it takes. */
type Drag = { at: number; to: number; by: number; tall: number }
const shift = (d: Drag | undefined, i: number): CSSProperties | undefined => {
  const by = !d ? 0 : i === d.at ? d.by : i > d.at && i <= d.to ? -d.tall : i < d.at && i >= d.to ? d.tall : 0
  return by ? { transform: `translateY(${by}px)` } : undefined
}

function Order({ s, g, d }: { s: State; g: Group; d: Channels }) {
  const can = iRun(s, g), root = useRef<HTMLDivElement>(null)
  const [keyed, setKeyed] = useState<string[]>(), [drag, setDrag] = useState<Drag>()
  const unsaved = useRef<() => void>(undefined), timer = useRef(0)
  const flat = keyed ?? flatOf(d)
  useEffect(() => () => unsaved.current?.(), [])
  const save = (next: string[]) => {
    // The list itself changes in this call, so the rows let go slide from where they are.
    const done = orderChannels(g.id, orderOf(next))
    void attempt(() => done)
  }
  /** By the arrow keys, one place at a time; it is sent once they rest. */
  const step = (from: number, by: number) => {
    const to = from + by
    if (to < 0 || to >= flat.length) return
    const next = moved(flat, from, to)
    setKeyed(next)
    setUi({})
    clearTimeout(timer.current)
    unsaved.current = () => {
      clearTimeout(timer.current)
      unsaved.current = undefined
      save(next)
      setKeyed(undefined)
    }
    timer.current = window.setTimeout(() => unsaved.current?.(), SAVE_MS)
  }
  const hold = (e: Press<HTMLElement>, at: number) => {
    if (e.button) return
    unsaved.current?.()
    const grip = e.currentTarget, box = grip.closest(".scroll, .pscroll")!, rows = [...root.current!.children] as HTMLElement[]
    const tops = rows.map((x) => x.offsetTop - rows[0].offsetTop), mids = rows.map((x, i) => tops[i] + x.offsetHeight / 2), tall = rows[at].offsetHeight
    const most = tops.at(-1)! + rows.at(-1)!.offsetHeight - tall - tops[at], start = e.clientY, from = start + box.scrollTop
    let y = start, to = at, frame = 0
    const tick = () => {
      if (!grip.isConnected) return
      const { top, bottom } = box.getBoundingClientRect()
      box.scrollTop += (Math.min(0, y - top - EDGE) + Math.max(0, y - bottom + EDGE)) / 5
      const by = Math.max(-tops[at], Math.min(most, y + box.scrollTop - from)), head = tops[at] + by
      const up = mids.findIndex((m, i) => i < at && head < m), down = mids.findLastIndex((m, i) => i > at && head + tall > m)
      to = up >= 0 ? up : down >= 0 ? down : at
      setDrag({ at, to, by, tall })
      frame = requestAnimationFrame(tick)
    }
    const move = (e: PointerEvent) => {
      y = e.clientY
      if (!frame && Math.abs(y - start) > 3) tick()
    }
    const end = (e: Event) => {
      for (const x of ["pointerup", "pointercancel"] as const) grip.removeEventListener(x, end)
      grip.removeEventListener("pointermove", move)
      removeEventListener("keydown", drop, true)
      cancelAnimationFrame(frame)
      if (e.type === "pointerup" && to !== at) save(moved(flat, at, to))
      setDrag(undefined)
    }
    // Escape lets go of what is held, and closes nothing.
    const drop = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.preventDefault()
      end(e)
    }
    grip.setPointerCapture(e.pointerId)
    addEventListener("keydown", drop, true)
    grip.addEventListener("pointermove", move)
    for (const x of ["pointerup", "pointercancel"] as const) grip.addEventListener(x, end)
  }

  const inside = (c: Conversation) => (
    <>
      <I of={ChannelMark} size={17} />
      <span className="line-t">
        <b title={conversationTitle(c)}>{conversationTitle(c)}</b>
      </span>
      <small>{listenLine(liveIn(s, c)) || t("People only|channel")}</small>
    </>
  )
  return (
    <div className={`set-cat ${drag ? "is-moving" : ""}`} ref={root}>
      {flat.map((x, i) => {
        const id = Number(x.slice(2)), section = x[0] === "s" ? d.sections.find((y) => y.id === id) : undefined, c = x[0] === "c" ? d.channels.find((y) => y.id === id) : undefined
        if (section)
          return (
            <h4 key={x} data-flip={x} style={shift(drag, i)}>
              <span title={section.name}>{section.name}</span>
              {can && (
                <Ghost xs label={t("Rename section")} onClick={() => openSheet({ name: "section", group: g.id, id })}>
                  <I of={Pencil} size={14} />
                </Ghost>
              )}
            </h4>
          )
        if (!c) return null
        if (!can)
          return (
            <B key={x} cls="line is-low" data-flip={x} onClick={() => navigate(groupPath(g.id, id))}>
              {inside(c)}
            </B>
          )
        return (
          <div key={x} className={`line is-low ${drag?.at === i ? "is-held" : ""}`} data-flip={x} style={shift(drag, i)}>
            <button
              type="button"
              className="grip focus-ring"
              aria-label={t("Move {name} with the up and down keys", { name: conversationTitle(c) })}
              title={t("Drag to move, or use the up and down keys")}
              onPointerDown={(e) => hold(e, i)}
              onKeyDown={(e) => {
                if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return
                e.preventDefault()
                step(i, e.key === "ArrowUp" ? -1 : 1)
              }}
            >
              <I of={GripVertical} size={16} />
            </button>
            <B cls="hash-b" onClick={() => openSheet({ name: "channel", group: g.id, id })}>
              {inside(c)}
              <I of={ChevronRight} size={16} />
            </B>
          </div>
        )
      })}
    </div>
  )
}

function Old({ c, can }: { c: Conversation; can: boolean }) {
  const [busy, setBusy] = useState(false)
  const back = async () => {
    setBusy(true)
    await attempt(() => changeChannel(c.id, { archived: false }))
    setBusy(false)
  }
  return (
    <div className="line is-low is-dim" data-flip={`c:${c.id}`}>
      <I of={Archive} size={17} />
      <span className="line-t">
        <b title={conversationTitle(c)}>{conversationTitle(c)}</b>
      </span>
      {can && (
        <Key look="plain" sm busy={busy} onClick={() => void back()}>
          {t("Restore")}
        </Key>
      )}
    </div>
  )
}

export function Hashes({ s, g }: View & { g: Group }) {
  const l = s.channels[g.id] ?? { status: "loading" }, can = iRun(s, g)
  if (l.status === "loading") return <Bones kind="list" />
  if (l.status === "error") return <Failed why={l.error.message} again={() => retryChannels(g.id)} />
  const old = l.data.channels.filter((c) => c.archived)
  return (
    <div className="set-c">
      <Order key={g.id} s={s} g={g} d={l.data} />
      {old.length > 0 && (
        <section className="set-cat">
          <h4 data-flip="old">{t("Archived")}</h4>
          {old.map((c) => (
            <Old key={c.id} c={c} can={can} />
          ))}
        </section>
      )}
      {can && (
        <div className="set-add" data-flip="add">
          <Key look="plain" sm onClick={() => openSheet({ name: "channel", group: g.id })}>
            <I of={ChannelMark} size={15} />
            {t("Add a channel")}
          </Key>
          <Key look="plain" sm onClick={() => openSheet({ name: "section", group: g.id })}>
            <I of={FolderPlus} size={15} />
            {t("Add a section")}
          </Key>
        </div>
      )}
    </div>
  )
}
