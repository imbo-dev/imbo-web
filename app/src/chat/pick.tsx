import { useEffect, useRef, useState } from "react"
import { ChevronDown, ChevronUp, Forward, Image, RotateCcw, Search, X } from "lucide-react"
import type { Message } from "@/data/contract"
import { dataOf, isMe, searchChat, type State, type ThreadKey } from "@/data/store"
import { inner } from "@/forward/said"
import { t } from "@/i18n"
import { Copied, Ghost, Key } from "@/ui/bits"
import { copy, getUi, openSheet, setUi, toast, unpick, type Ui } from "@/ui/state"
import { I } from "@/ui/icons"
import { PICKS } from "./message"
import type { Subject } from "./subject"

// What takes the place of the box while messages are picked, and the bar that finds words in a chat
// (prototype/parts/9-states.js).

const VIA = { app: () => t("App"), web: () => t("Web"), desktop: () => t("computer"), terminal: () => t("terminal") }
/** Who sent it, as text names them: "bob docs-site", "alice · App", "Nightly · Program"; never "You". */
const senderOf = ({ from: { program, name, agent, via } }: Message) => (program ? `${program.name} · ${t("Program")}` : name + (agent ? ` ${agent.title}` : ` · ${VIA[via ?? "terminal"]()}`))
/** RULE-038: the messages as text, oldest first, one "sender: text" paragraph each; one of files only by their names, what one forwards by how many. */
const transcriptOf = (ms: Message[]) => ms.map((m) => `${senderOf(m)}: ${[m.body || m.files.map((f) => f.name).join(", "), m.forward && inner(m.forward.count)].filter(Boolean).join("\n")}`).join("\n\n")
/** The messages picked in a thread, oldest first; the one a topic was opened from is among them. */
export function pickedIn(s: State, key: ThreadKey, ids: number[], root?: Message) {
  const th = s.threads[key]
  return th?.status === "ready" ? [...(root ? [root] : []), ...th.data.messages].filter((m) => ids.includes(m.id)).sort((a, b) => a.id - b.id) : []
}

export function PickBar({ s, u, sub }: { s: State; u: Ui; sub: Subject }) {
  const ids = u.pick!.ids, n = ids.length, { key } = sub
  const text = () => transcriptOf(pickedIn(s, key, ids, sub.c?.root === undefined ? undefined : s.roots[sub.c.root]))
  return (
    <div className="pickbar notice is-in">
      <b role="status">{n === 1 ? t("1 picked") : n < PICKS ? t("{n} picked", { n }) : t("Limit reached ({n})", { n })}</b>
      <i className="grow" />
      <Key look="plain" sm disabled={!n} onClick={() => void copy("picked", text()).then((ok) => (ok ? setTimeout(unpick, 1000) : toast(t("Copy failed"))))}>
        <Copied k="picked" size={15} text={t("Copy text")} />
      </Key>
      <Key look="plain" sm disabled={!n} onClick={() => openSheet({ name: "image", key, ids })}>
        <I of={Image} size={15} />
        {t("As image")}
      </Key>
      <Key sm disabled={!n} onClick={() => openSheet({ name: "forward", key, ids })}>
        <I of={Forward} size={15} />
        {t("Forward")}
      </Key>
      <Ghost label={t("Deselect")} onClick={unpick}>
        <I of={X} size={18} />
      </Ghost>
    </div>
  )
}

// ── Finding ──────────────────────────────────────────────────────────────────

/** How long typing has to stop before the search goes out, and the most characters the server takes (API-086). */
const SETTLE = 300
const MOST = 100

/** The conversation to look in; a session's own page shows my chat with my sessions. */
export function seekIn(s: State, sub: Subject) {
  if (sub.kind !== "s") return sub.c && sub.c.id > 0 ? sub.c.id : undefined
  const th = s.threads[sub.key]
  return (
    dataOf(s.conversations)?.find((c) => c.kind === "direct" && c.peer && isMe(s, c.peer.id))?.id ??
    (th?.status === "ready" ? th.data.messages.find((m) => m.conversation.kind === "direct" && (!m.conversation.peer || isMe(s, m.conversation.peer.id)))?.conversation.id : undefined)
  )
}
export const seek = (key: ThreadKey) => setUi((u) => ({ seek: u.seek?.key === key ? null : { key, q: "", hits: [] }, pick: null, menu: null, sheet: null }))

/** `keep`: the messages that show here, of those found. */
export function SeekBar({ s, u, sub, keep }: { s: State; u: Ui; sub: Subject; keep: (m: Message) => boolean }) {
  const { q, hits, at } = u.seek!, id = seekIn(s, sub), words = q.trim(), long = Array.from(words).length > MOST
  const box = useRef<HTMLInputElement>(null), kept = useRef(keep)
  kept.current = keep
  /** The words the hits are for, whether there are more than came, and whether asking failed. */
  const [found, setFound] = useState<{ words: string; more: boolean; failed?: boolean }>()
  const [tries, setTries] = useState(0)
  // Closed with the cursor in it, that goes back to the key it was opened with.
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null
    box.current?.focus()
    return () => void (document.activeElement === document.body && from?.isConnected && from.focus({ preventScroll: true }))
  }, [])
  useEffect(() => {
    if (!words || long) return
    // Nothing was said yet where there is no conversation.
    if (id === undefined) return setFound({ words, more: false })
    let on = true
    const put = (hits: number[], more: boolean, failed?: boolean) => {
      if (!on || !getUi().seek) return
      setFound({ words, more, failed })
      setUi((x) => ({ seek: x.seek && { ...x.seek, hits, at: x.seek.at !== undefined && hits.includes(x.seek.at) ? x.seek.at : hits.at(-1) } }))
    }
    const timer = setTimeout(() => {
      searchChat(id, words).then(
        (p) => p && put(p.messages.filter((m) => kept.current(m)).map((m) => m.id).sort((a, b) => a - b), p.has_more),
        () => put([], false, true),
      )
    }, SETTLE)
    return () => {
      on = false
      clearTimeout(timer)
    }
  }, [words, long, id, tries])
  const shown = words && !long ? hits : [], i = at === undefined ? -1 : shown.indexOf(at)
  const move = (by: number) => shown.length && setUi((x) => ({ seek: x.seek && { ...x.seek, at: shown[(i + by + shown.length) % shown.length] } }))
  const count = !words ? "" : long ? t("Too long") : !found ? "" : found.failed ? "" : shown.length ? `${i + 1} / ${shown.length}${found.more ? "+" : ""}` : found.words === words ? t("Not found") : ""
  return (
    <div className="seekbar is-in" role="search">
      <label className="well focus-ring is-field">
        <I of={Search} size={16} />
        <input
          ref={box}
          value={q}
          placeholder={t("Search conversation")}
          aria-label={t("Search conversation")}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(e) => setUi((x) => ({ seek: x.seek && { ...x.seek, q: e.target.value } }))}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.key !== "Enter") return
            e.preventDefault()
            move(e.shiftKey ? 1 : -1)
          }}
        />
        <small role="status">{count}</small>
        {words && !long && found?.failed && (
          <button type="button" className="retry focus-ring" title={t("Retry")} onClick={() => (setFound(undefined), setTries(tries + 1))}>
            <I of={RotateCcw} size={14} w={2} />
            {t("Search failed")}
          </button>
        )}
      </label>
      <Ghost label={t("The one before")} disabled={!shown.length} onClick={() => move(-1)}>
        <I of={ChevronUp} size={18} />
      </Ghost>
      <Ghost label={t("The one after")} disabled={!shown.length} onClick={() => move(1)}>
        <I of={ChevronDown} size={18} />
      </Ghost>
      <Ghost label={t("End search")} onClick={() => setUi({ seek: null })}>
        <I of={X} size={18} />
      </Ghost>
    </div>
  )
}
