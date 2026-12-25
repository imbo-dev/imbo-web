import { useEffect, useRef, useState } from "react"
import { Archive, ChevronRight, FolderPlus, GripVertical, Pencil } from "lucide-react"
import type { Channels, Conversation, Group } from "@/data/contract"
import { changeChannel, conversationTitle, iRun, liveIn, orderChannels, retryChannels, seersOf, type State } from "@/data/store"
import { listenLine } from "@/chat/subject"
import { Locked } from "@/channel/locked"
import { t } from "@/i18n"
import { groupPath, navigate } from "@/lib/router"
import { B, Bones, Failed, Ghost, Key } from "@/ui/bits"
import { ChannelMark, I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { moved, useSort } from "@/ui/sort"
import { attempt, openSheet, setUi, type Dev } from "@/ui/state"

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
const SAVE_MS = 600

function Order({ s, dev, g, d }: { s: State; dev: Dev; g: Group; d: Channels }) {
  const can = iRun(s, g), root = useRef<HTMLDivElement>(null)
  const [keyed, setKeyed] = useState<string[]>()
  const unsaved = useRef<() => void>(undefined), timer = useRef(0)
  const flat = keyed ?? flatOf(d)
  useEffect(() => () => unsaved.current?.(), [])
  const save = (next: string[]) => {
    // The list itself changes in this call, so the rows let go slide from where they are.
    const done = orderChannels(g.id, orderOf(next))
    void attempt(() => done)
  }
  const { hold, lift } = useSort(root, (from, to) => save(moved(flat, from, to)))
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

  /** How many see one that isn't for everyone: there is room for it on a wide window alone. */
  const seers = (c: Conversation) => {
    const n = c.viewers && dev === "d" ? seersOf(s, c).filter((m) => m.active).length : 0
    return n ? `${n === 1 ? t("1 person can see it") : t("{n} people can see it", { n })} · ` : ""
  }
  const inside = (c: Conversation) => (
    <>
      <I of={ChannelMark} size={17} />
      <span className="line-t">
        <b title={conversationTitle(c)}>
          <Locked c={c}>{conversationTitle(c)}</Locked>
        </b>
      </span>
      <small>
        {seers(c)}
        {listenLine(liveIn(s, c)) || t("People only|channel")}
      </small>
    </>
  )
  return (
    <div className="set-cat" ref={root}>
      {flat.map((x, i) => {
        const id = Number(x.slice(2)), section = x[0] === "s" ? d.sections.find((y) => y.id === id) : undefined, c = x[0] === "c" ? d.channels.find((y) => y.id === id) : undefined
        if (section)
          return (
            <h4 key={x} data-flip={x} {...lift(i)}>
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
          <div key={x} className="line is-low" data-flip={x} {...lift(i)}>
            <button
              type="button"
              className="grip focus-ring"
              aria-label={t("Move {name} with the up and down keys", { name: conversationTitle(c) })}
              title={t("Drag to move, or use the up and down keys")}
              onPointerDown={(e) => {
                // What the keys moved goes first.
                unsaved.current?.()
                hold(e, i)
              }}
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

export function Hashes({ s, dev, g }: View & { g: Group }) {
  const l = s.channels[g.id] ?? { status: "loading" }, can = iRun(s, g)
  if (l.status === "loading") return <Bones kind="list" />
  if (l.status === "error") return <Failed why={l.error.message} again={() => retryChannels(g.id)} />
  const old = l.data.channels.filter((c) => c.archived)
  return (
    <div className="set-c">
      <Order key={g.id} s={s} dev={dev} g={g} d={l.data} />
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
