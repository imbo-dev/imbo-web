import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { ArrowUp, AtSign, ChevronDown, Paperclip, Plus, Reply, RotateCw, X } from "lucide-react"
import { brief } from "@/assistants/talk"
import { t } from "@/i18n"
import {
  addressOf,
  attach,
  canBring,
  chooseRecipient,
  chosenSession,
  contactOf,
  conversationOf,
  detach,
  draftOf,
  keepDraft,
  liveIn,
  mediaKind,
  mentionsOf,
  refreshList,
  reupload,
  send,
  showDraft,
  stopReplying,
  type Attachment,
  type State,
  type ThreadKey,
} from "@/data/store"
import { ago, fileSize, toolName } from "@/lib/format"
import { quoted } from "@/lib/markdown"
import { useOwnPicture } from "@/lib/useObjectUrl"
import { ModelKey } from "@/session/model"
import { Atts, Bold, Cut, FileName, Ghost, Key, nthOf } from "@/ui/bits"
import { Avatar, Tile } from "@/ui/faces"
import { FileArt } from "@/ui/file"
import { closeSheet, openSheet, setUi, showBeside, toast, toggleMenu, type Dev, type Ui } from "@/ui/state"
import { Item, Line, Menu, On, under } from "@/ui/frame"
import { I } from "@/ui/icons"
import { Said } from "@/ui/text"
import type { Subject } from "./subject"
import { deleteWhole, elsewhere, matching, MentionList, namedIn, typingAt } from "./mention"

// The box at the foot of a chat (prototype/parts/6-compose.js): text and files, sent as me. Enter sends and Shift+Enter
// starts a new line; on a touch screen Enter is a new line and only the key sends.

/** Counted as the server counts: code points. */
const MAX = 32_000
const TALL = 140
const byTouch = () => matchMedia("(pointer: coarse)").matches

// ── Who gets it ──────────────────────────────────────────────────────────────

/**
 * Whose terminal or how many sessions what is said here goes to; none in a session's own page, and none beside the column
 * that lists them (`listed`), unless some are named. In a direct chat it opens the places it can go to.
 */
export function Whom({ s, u, sub, dev, listed }: { s: State; u: Ui; sub: Subject; dev: Dev; listed?: boolean }) {
  const { c, key } = sub, name = `to:${key}`, only = u.named[key]?.split("\n"), cls = dev === "p" ? "to-sub focus-ring" : "to state-layer focus-ring"
  if (!c) return null
  if (c.kind === "direct") {
    if (!c.peer) return null
    const x = chosenSession(s, c), peer = c.peer.name
    return (
      <span className="has-menu">
        <button type="button" className={cls} aria-expanded={u.menu?.name === name} onClick={() => (dev === "p" ? setUi({ sheet: { name: "send-to", key } }) : toggleMenu(name))}>
          <span>
            {x ? (
              <Cut bold="name" name={x.title} say={(to) => (x.online ? t("To {to}", { to }) : t("To {to} when online", { to }))} />
            ) : (
              <Cut bold="rest" name={peer} say={(name) => t("To {to}", { to: t("{name}'s inbox", { name }) })} />
            )}
          </span>
          <I of={ChevronDown} size={13} />
        </button>
        {dev === "d" && (
          <Menu name={name} label={t("To")} cls="to-menu">
            <Places s={s} sub={sub} row={(p) => <Item key={p.id} icon={p.face(24)} name={p.name} end={<>{p.note && <small>{p.note}</small>}{p.on && <On />}</>} onClick={p.pick} />} />
          </Menu>
        )}
      </span>
    )
  }
  // A topic from a list doesn't say yet who is in it.
  if (c.kind !== "channel" && c.id > 0 && !c.sessions && s.details[c.id]?.status !== "ready") return <span className={cls} />
  const n = liveIn(s, c)
  // Nobody hears it, not even one that is offline: that is said even with the list beside it, and what can be done about it with it.
  if (!only && c.kind === "channel" && !c.listening?.length && canBring(s, c))
    return (
      <button type="button" className={`${cls} is-none`} onClick={() => openSheet({ name: "bring", id: c.id })}>
        <span>{t("No sessions listening")}</span>
        <b>{t("Add a session")}</b>
      </button>
    )
  if (listed && !only) return null
  return (
    <button type="button" className={cls} onClick={() => (dev === "p" ? openSheet({ name: c.kind === "channel" ? "hears" : "bring", id: c.id }) : (setUi({ side: "who" }), showBeside("members", key)))}>
      <span>
        {only ? (
          <Cut bold="name" name={only.length > 2 ? only[0] : only.join(t(", "))} say={(who) => (only.length > 2 ? t("Only {who} and {more} more get it", { who, more: only.length - 1, n: only.length }) : t("Only {who} gets it", { who }))} />
        ) : n ? (
          <Bold words={String(n)} say={(x) => (n === 1 ? t("{n} session gets it", { n: x }) : t("{n} sessions get it", { n: x }))} />
        ) : (
          t("People only")
        )}
      </span>
      {!only && <I of={ChevronDown} size={13} />}
    </button>
  )
}

type At = { id: string; name: string; note?: string; face: (size: number) => ReactNode; on: boolean; pick: () => void }
/** Where a message to someone can go: their inbox, or a session of theirs seen in the last 7 days. */
function Places({ s, sub, row }: { s: State; sub: Subject; row: (p: At) => ReactNode }) {
  const { c } = sub
  if (!c?.peer) return null
  const { name, avatar_url } = c.peer, chosen = chosenSession(s, c)
  const all: At[] = [
    { id: "inbox", name: t("{name}'s inbox", { name }), face: (size) => <Avatar name={name} src={avatar_url} size={size} />, on: !chosen, pick: () => chooseRecipient(c.id) },
    ...(contactOf(s, c.peer.id)?.sessions ?? []).map((x) => ({
      id: x.short_id,
      name: x.title,
      note: x.online ? toolName(x.tool) : x.last_online_at ? t("Seen {ago}", { ago: ago(x.last_online_at) }) : t("Offline"),
      face: (size: number) => <Tile of={x} tool={x.tool} size={size} off={!x.online} />,
      on: chosen?.short_id === x.short_id,
      pick: () => chooseRecipient(c.id, x.short_id),
    })),
  ]
  return <>{all.map(row)}</>
}
/** The same places, as a sheet on a phone. */
export const SendTo = ({ s, sub }: { s: State; sub: Subject }) => (
  <div role="radiogroup" aria-label={t("To")}>
    <Places s={s} sub={sub} row={(p) => <Line key={p.id} face={p.face(40)} name={p.name} sub={p.note} onClick={() => (p.pick(), closeSheet())}>{p.on && <On />}</Line>} />
  </div>
)

// ── What stands over the words ───────────────────────────────────────────────

/** A file that goes with the message: on its way up, up, or why it can't go, with a key for another try. */
function Att({ k, a, nth }: { k: ThreadKey; a: Attachment; nth: string }) {
  const [broken, setBroken] = useState(false)
  const own = !broken && mediaKind(a.name) === "image" ? a.blob : undefined, { src, heavy } = useOwnPicture(own), pic = !!own && !heavy
  const up = !a.file && !a.error
  return (
    <span className={`att ${pic ? "is-pic" : ""} ${a.error ? "is-bad" : ""}`} role="listitem" title={a.error ?? a.name}>
      {pic ? (
        src && <img src={src} alt={a.name} draggable={false} onError={() => setBroken(true)} />
      ) : (
        <>
          <FileArt name={a.name} />
          <span>
            <FileName name={a.name} />
            <small>{a.error ?? fileSize(a.size)}</small>
          </span>
        </>
      )}
      <span className="sr">{nth}</span>
      {up && <i className="bar-up" role="status" aria-label={t("Uploading…")} />}
      {a.error && (
        <button type="button" className="att-again focus-ring" aria-label={t("Reupload {name}", { name: a.name })} onClick={() => reupload(k, a.key)}>
          <I of={RotateCw} size={15} w={2} />
        </button>
      )}
      <button type="button" className="att-x focus-ring" aria-label={t("Remove {name}", { name: a.name })} onClick={() => detach(k, a.key)}>
        <I of={X} size={13} w={2.25} />
      </button>
    </span>
  )
}

function Above({ s, k }: { s: State; k: ThreadKey }) {
  const re = s.replying[k], files = s.attachments[k] ?? []
  const why = files.find((a) => a.error)?.error
  return (
    <>
      {re && (
        <div className="re is-in">
          <I of={Reply} size={15} />
          <span>
            <b>{re.from_name}</b>
            <Said>{quoted(re)}</Said>
          </span>
          <Ghost label={t("Cancel reply")} onClick={() => stopReplying(k)}>
            <I of={X} size={15} />
          </Ghost>
        </div>
      )}
      <Atts n={files.length}>
        {files.map((a, i) => (
          <Att key={a.key} k={k} a={a} nth={nthOf(i, files.length)} />
        ))}
      </Atts>
      {why && <p className="oops" role="alert">{why}</p>}
    </>
  )
}

// ── The box ──────────────────────────────────────────────────────────────────

/** Attaches them to the next message, and says what was left out. */
export function addFiles(key: ThreadKey, files: File[]) {
  const why = files.length ? attach(key, files) : undefined
  if (why) toast(why, "warning")
}

/** `listed`: who gets it stands beside the chat already. An assistant takes only words: nothing but the key to send stands beside them. */
export function Composer({ s, u, sub, dev, listed }: { s: State; u: Ui; sub: Subject; dev: Dev; listed?: boolean }) {
  const { key, c, kind, helper } = sub, phone = dev === "p"
  const [text, setText] = useState(() => draftOf(key))
  const area = useRef<HTMLTextAreaElement>(null), picker = useRef<HTMLInputElement>(null)
  const files = s.attachments[key] ?? []
  const long = Array.from(text).length
  const blank = !text.trim() && !files.length, refused = files.some((a) => a.error), rising = files.some((a) => !a.file && !a.error)

  // Its first message makes the conversation: the same box goes on in it, with what was typed since.
  const was = useRef(key)
  useEffect(() => {
    if (was.current !== key) {
      keepDraft(was.current, "")
      keepDraft(key, area.current?.value ?? "")
      was.current = key
    }
    return () => showDraft(key)
  }, [key])

  useLayoutEffect(() => {
    const el = area.current!, around = el.parentElement!
    // Measured from nothing. What is around it stays as high meanwhile: the thread over it, higher for that moment, would be moved off its end.
    around.style.minHeight = `${around.offsetHeight}px`
    el.style.height = "0px"
    el.style.height = `${Math.min(TALL, el.scrollHeight)}px`
    el.style.overflowY = el.scrollHeight > TALL ? "auto" : ""
    around.style.minHeight = ""
    if (el.selectionEnd === el.value.length) el.scrollTop = el.scrollHeight
  }, [text, dev])

  // Ready to type where there are keys to type on; on a phone the keyboard would cover what there is to read.
  useEffect(() => {
    if (!phone && !byTouch() && !under(area.current)) area.current?.focus({ preventScroll: true })
  }, [phone])
  const re = s.replying[key]?.id
  useEffect(() => {
    if (re !== undefined && !under(area.current)) area.current?.focus({ preventScroll: true })
  }, [re])

  // ── Naming ──
  const group = c?.group
  useEffect(() => {
    if (group !== undefined) refreshList("groups")
  }, [group])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- what it takes from the rest of the state is these
  const names = useMemo(() => (c ? mentionsOf(s, c) : []), [c, s.groups, s.channels, s.contacts, s.account?.id])
  const named = useMemo(() => namedIn(text, names), [text, names])
  const only = named.filter((m) => m.kind === "session").map((m) => m.name).join("\n") || undefined
  useEffect(() => {
    setUi((x) => (x.named[key] === only ? {} : { named: { ...x.named, [key]: only } }))
  }, [key, only])
  // With one person: naming a session of theirs sends it there instead of to their inbox.
  const theirs = c?.kind === "direct" ? contactOf(s, c.peer!.id)?.sessions.find((x) => (x.id ?? x.short_id) === named[0]?.id)?.short_id : undefined, chat = c?.id
  useEffect(() => {
    if (theirs && chat) chooseRecipient(chat, theirs)
  }, [chat, theirs])
  const offered = names.filter((m) => m.kind === "member" || m.online), can = canBring(s, c), lists = offered.length > 0 || can
  const [caret, setCaret] = useState<number>()
  /** Escape closed the list for the @ that starts there. */
  const [shut, setShut] = useState<number>()
  const [nav, setNav] = useState({ of: "", i: 0 })
  const list = useId()
  const typing = caret === undefined || !lists ? undefined : typingAt(text, caret)
  const found = typing && typing.start !== shut ? matching(offered, typing.query) : []
  const rows = [...found.filter((m) => m.kind === "session"), ...found.filter((m) => m.kind === "member")]
  // Under them the way to bring in another; it stays for the name of a session of mine that isn't here.
  const more = can && !!typing && typing.start !== shut && (rows.length > 0 || !typing.query || elsewhere(s, c!, typing.query)), n = rows.length + (more ? 1 : 0)
  const of = typing ? `${typing.start}:${typing.query}` : "", at = nav.of === of && nav.i < n ? nav.i : 0
  const put = useRef<number>(undefined)
  useLayoutEffect(() => {
    if (put.current === undefined) return
    area.current?.focus()
    area.current?.setSelectionRange(put.current, put.current)
    put.current = undefined
  })

  const write = (next: string, to?: number) => {
    if (to !== undefined) {
      put.current = to
      setCaret(to)
    }
    setText(next)
    keepDraft(key, next)
  }
  const pick = (insert: string) => {
    if (!typing || caret === undefined) return
    const before = `${text.slice(0, typing.start)}@${insert} `
    write(before + text.slice(caret).replace(/^ /, ""), before.length)
  }
  const bringOne = () => {
    if (!typing || caret === undefined) return
    write(text.slice(0, typing.start) + text.slice(caret), typing.start)
    openSheet({ name: "bring", id: c!.id, q: typing.query })
  }
  const at1 = () => {
    const el = area.current!, from = el.selectionStart, before = text.slice(0, from), gap = /[\w.+-]$/.test(before) ? " @" : "@"
    setShut(undefined)
    write(before + gap + text.slice(el.selectionEnd), from + gap.length)
  }

  // ── Sending ──
  /** Asked to go while a file is still on its way up: it goes once that is there. */
  const [held, setHeld] = useState(false)
  const go = () => {
    if (blank || refused) return
    if (long > MAX) return toast(t("{n}/32,000 characters", { n: long.toLocaleString("en-US") }), "warning")
    if (rising) return setHeld(true)
    setHeld(false)
    // The conversation as it is now: who it goes to may have been picked since this was drawn.
    const now = c && (conversationOf(s, c.id) ?? c)
    send(key, now ? addressOf(s, now) : "", text.trim() ? text : "", { mentions: named.length && c?.kind !== "direct" ? named.map((m) => (m.kind === "session" ? { session: m.id } : { account: m.id })) : undefined })
    // Files alone don't bring up a phone's keyboard.
    write("", phone && document.activeElement !== area.current ? undefined : 0)
  }
  const goNow = useRef(go)
  goNow.current = go
  useEffect(() => {
    if (held && !rising) goNow.current()
  }, [held, rising])

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter that takes a word from an input method; Safari ends the composing before it says so.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (n) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
      if (step) return e.preventDefault(), setNav({ of, i: (at + step + n) % n })
      if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") return e.preventDefault(), rows[at] ? pick(rows[at].insert) : bringOne()
      if (e.key === "Escape") return e.stopPropagation(), setShut(typing!.start)
    }
    if (e.key === "Escape" && re !== undefined) return e.stopPropagation(), stopReplying(key)
    if (e.key === "Enter" && !e.shiftKey && !byTouch()) {
      e.preventDefault()
      go()
    }
  }
  const box = (
    <textarea
      ref={area}
      rows={1}
      value={text}
      placeholder={kind === "g" ? t("Message # {name}", { name: sub.name }) : t("Message {name}", { name: helper ? brief(sub.name) : sub.name })}
      enterKeyHint={byTouch() ? "enter" : "send"}
      role={lists ? "combobox" : undefined}
      aria-expanded={lists ? n > 0 : undefined}
      aria-controls={n ? list : undefined}
      aria-activedescendant={n ? `${list}-${at}` : undefined}
      aria-autocomplete={lists ? "list" : undefined}
      onChange={(e) => {
        const next = e.target.value, whole = (e.nativeEvent as InputEvent).isComposing ? undefined : deleteWhole(text, next, names)
        setCaret(whole?.caret ?? e.target.selectionStart)
        setShut((x) => (x !== undefined && next[x] === "@" ? x : undefined))
        write(whole?.text ?? next, whole?.caret)
      }}
      onSelect={(e) => setCaret(e.currentTarget.selectionStart === e.currentTarget.selectionEnd ? e.currentTarget.selectionStart : undefined)}
      onBlur={() => setCaret(undefined)}
      onKeyDown={onKeyDown}
      onPaste={(e) => {
        const pasted = helper ? [] : [...e.clipboardData.files]
        // A table copied from a spreadsheet comes with a picture of itself: its words win.
        if (!pasted.length || e.clipboardData.types.includes("text/plain")) return
        e.preventDefault()
        addFiles(key, pasted)
      }}
    />
  )
  const key2send = (
    <Key look="send" icon busy={held && rising} aria-label={t("Send")} disabled={blank || refused} onMouseDown={(e) => e.preventDefault()} onClick={go}>
      <I of={ArrowUp} size={18} w={2.25} />
    </Key>
  )
  const mention = n > 0 && <MentionList id={list} items={rows} at={at} onPick={(m) => pick(m.insert)} onMore={more ? bringOne : undefined} onHover={(i) => (i === at ? undefined : setNav({ of, i }))} />
  const files1 = (
    <input
      ref={picker}
      type="file"
      multiple
      hidden
      onChange={(e) => {
        addFiles(key, [...(e.target.files ?? [])])
        e.target.value = ""
        if (!phone) area.current?.focus()
      }}
    />
  )
  if (phone)
    return (
      <div className="comp is-phone">
        {mention}
        {files1}
        <Above s={s} k={key} />
        <div className="comp-row">
          {!helper && (
            <Key look="plain" icon aria-label={t("Attach")} onClick={() => picker.current!.click()}>
              <I of={Plus} size={20} />
            </Key>
          )}
          <label className="well focus-ring is-field">{box}</label>
          {key2send}
        </div>
      </div>
    )
  if (helper)
    return (
      <div className="comp is-one">
        <div className="well focus-ring is-field" data-grow={`${re}`} onClick={(e) => e.target === e.currentTarget && area.current?.focus()}>
          <Above s={s} k={key} />
          <div className="comp-line">
            {box}
            {key2send}
          </div>
        </div>
      </div>
    )
  return (
    <div className="comp">
      {mention}
      {files1}
      <div className="well focus-ring is-field" data-grow={`${re}/${files.length > 0}/${refused}`} onClick={(e) => e.target === e.currentTarget && area.current?.focus()}>
        <Above s={s} k={key} />
        {box}
        <div className="comp-bar">
          <Ghost label={t("Attach")} onClick={() => picker.current!.click()}>
            <I of={Paperclip} size={17} />
          </Ghost>
          {sub.x && <ModelKey x={sub.x} name="model" cls="to" up />}
          {lists && (
            <Ghost label={t("Mention")} onClick={at1}>
              <I of={AtSign} size={17} />
            </Ghost>
          )}
          <Whom s={s} u={u} sub={sub} dev={dev} listed={listed} />
          <i />
          {key2send}
        </div>
      </div>
    </div>
  )
}
/** The box before it is known whom one talks with. */
export const ComposerBones = ({ phone }: { phone?: boolean }) => (
  <div className={`comp ${phone ? "is-phone" : ""}`} inert>
    {phone ? (
      <div className="comp-row">
        <label className="well is-field">
          <textarea rows={1} />
        </label>
      </div>
    ) : (
      <div className="well is-field">
        <textarea rows={1} />
        <div className="comp-bar">
          <i />
          <Key look="send" icon disabled />
        </div>
      </div>
    )}
  </div>
)
