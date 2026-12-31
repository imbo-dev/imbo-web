import { memo, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { ArrowRight, CircleCheck, Clock, ListChecks, MessagesSquare, Reply, RotateCcw, Trash2 } from "lucide-react"
import { homeOf } from "@/assistants/homes"
import { Asked, askedOf } from "@/assistants/talk"
import type { InReplyTo, Message, Someone, TopicCard } from "@/data/contract"
import { messageOf, type ApiError } from "@/data/layer"
import {
  answerTo,
  byMe,
  contactOf,
  conversationOf,
  discard,
  dropReceipts,
  isMe,
  loadReceipts,
  mentionsOf,
  photoOf,
  replyTo,
  resend,
  resendTo,
  startTopic,
  unblock,
  useStore,
  type Outgoing,
  type State,
  type ThreadKey,
} from "@/data/store"
import { ForwardCard } from "@/forward/card"
import { t } from "@/i18n"
import { widthOf } from "@/lib/chars"
import { clock, dateTime } from "@/lib/format"
import { codeLines, onlyCode, plain, quoted } from "@/lib/markdown"
import { wordsIn } from "@/lib/part"
import { groupPath, navigate, personPath, sessionPath, setPath } from "@/lib/router"
import { Copied, Read, Tick } from "@/ui/bits"
import { Avatar, Member, Name } from "@/ui/faces"
import { Menu } from "@/ui/frame"
import { I } from "@/ui/icons"
import { HOLD_MS, stays } from "@/ui/hold"
import { attempt, copy, openSheet, setUi, toast, toggleMenu, type Dev } from "@/ui/state"
import { endsInWords, Said, Text } from "@/ui/text"
import { Files } from "./files"
import type { Kind } from "./subject"

// A message as it stands in a chat (prototype/parts/4-thread.js). Mine are on the right, blue when I said them and pale
// when one of my sessions did; everyone else's are on the left. What the same one says in a row to the same place stands
// together: its name in the first bubble, its picture by the last. In a session's own page that session is the other side,
// and no pictures show but between it and an assistant.

/** The session whose own page a thread is. */
const itOf = (key: ThreadKey) => (key.startsWith("a:") ? key.slice(2) : undefined)
type Side = "own" | "agent" | "other"
export const sideOf = (s: State, m: Message, key: ThreadKey): Side => (!byMe(s, m) || (m.from.agent && m.from.agent.id === itOf(key)) ? "other" : m.from.agent ? "agent" : "own")

/** What tells one run of messages from the next: who said them, from which session, and to whom when that is one of a few. */
export function runOf(key: ThreadKey, m: Message) {
  const it = itOf(key)
  const to = m.conversation.kind !== "direct" || !m.to ? "" : m.to.id === it ? "it" : m.to.tool === "terminal" ? "inbox" : m.to.short_id
  return `${m.from.account_id}/${m.from.agent?.id ?? m.from.program?.id ?? ""}>${to}`
}

/** Whom one on its way names, by the names the chat has for them. */
function namedIn(s: State, key: ThreadKey, o: Outgoing): Someone[] {
  const c = key.startsWith("c:") ? conversationOf(s, Number(key.slice(2))) : undefined
  const all = c ? mentionsOf(s, c) : []
  return o.mentions!.flatMap((x) => all.find((y) => y.id === ("session" in x ? x.session : x.account)) ?? []).map((x) => ({ name: x.name }))
}
/** One on its way, as the message it is about to be; the same object as long as it is the same one. */
const made = new WeakMap<Outgoing, Message>()
let last = 0
const ids = new Map<string, number>()
export function asMessage(s: State, key: ThreadKey, o: Outgoing): Message {
  const was = made.get(o)
  if (was) return was
  if (!ids.has(o.cid)) ids.set(o.cid, --last)
  const direct = key.startsWith("p:") || /^\d+(\/|$)/.test(o.to), [account, short] = o.to.split("/")
  const x = direct && short ? contactOf(s, Number(account))?.sessions.find((x) => x.short_id === short) : undefined
  const m: Message = {
    id: o.id ?? ids.get(o.cid)!,
    from: { account_id: s.account!.id, name: s.account!.name },
    conversation: { kind: direct || key.startsWith("a:") ? "direct" : "channel", id: 0 },
    body: o.body,
    created_at: o.at,
    reply_to: "",
    files: o.files,
    from_me: true,
    quote: o.inReplyTo,
    mentions: o.mentions?.length ? namedIn(s, key, o) : [],
    to: itOf(key) ? { id: itOf(key)!, short_id: "", title: "", tool: "" } : direct ? { id: x?.id ?? "", short_id: short ?? "", title: x?.title ?? short ?? "", tool: short ? (x?.tool ?? "") : "terminal" } : undefined,
  }
  made.set(o, m)
  return m
}

/** The start of what a message says, or its files' names. */
export const gist = (m: Pick<Message, "body" | "files" | "forward">) =>
  plain(m.body) || m.files.map((f) => f.name).join(t(", ")) || (m.forward ? (m.forward.count === 1 ? t("Forwarded 1 message") : t("Forwarded {n} messages", { n: m.forward.count })) : "")
/** How `body` is written, that this version can read: only as it is. */
const readable = (m: Message) => !m.enc
const wordsOf = (m: Message) => (readable(m) ? m.body : t("Update to view"))

/** Opens the topic from a message, or an empty one beside the channel until something is said in it. */
export function branch(m: Message) {
  const g = m.conversation.group?.id
  if (g === undefined) return
  if (!m.topic) startTopic(m)
  navigate(groupPath(g, m.conversation.id, m.topic ? `c:${m.topic.id}` : `t:${m.id}`))
}
/** The next message here answers this one; in a direct chat it goes to whoever said it. */
export function reply(s: State, key: ThreadKey, m: Message, part?: string) {
  const c = key.startsWith("c:") ? conversationOf(s, Number(key.slice(2))) : undefined
  if (c) answerTo(s, c, m)
  replyTo(key, m, part)
}
/** Goes to a message of the thread and lights it up. */
export const jump = (key: ThreadKey, id: number) => setUi({ jump: { key, id } })
/** The most messages that can be picked at once: a forwarded record holds no more. */
export const PICKS = 50
/** Ticks go beside the messages, this one's first. */
export const startPick = (key: ThreadKey, id?: number) => setUi({ pick: { key, ids: id === undefined ? [] : [id] }, seek: null, menu: null, sheet: null })

type Head = { name?: string; kind?: string; of?: Someone & { id?: string }; owner?: { name: string; url?: string }; to?: string }
/** Over the words of the first of a run: who said it, whose session it is, and to whom when not to everyone. */
function headOf(s: State, m: Message, key: ThreadKey): Head | undefined {
  const it = itOf(key), { agent, program } = m.from
  const mine = byMe(s, m), direct = m.conversation.kind === "direct"
  // To someone's inbox is to them: it goes unsaid.
  const to = !direct || !m.to || m.to.id === it || m.to.tool === "terminal" ? undefined : m.to.title
  if (agent ? agent.id === it && !to : (mine || direct) && !to) return undefined
  const mate = agent && homeOf(agent.tool)
  return {
    // What a session answers an assistant is on that session's own page.
    name: agent && agent.id === it && m.to && homeOf(m.to.tool) ? undefined : (agent?.title ?? program?.name ?? (mine ? t("Me") : m.from.name)),
    kind: program ? t("Program") : mate && t("Assistant"),
    of: agent && !mate ? { id: agent.id, name: agent.title, avatar: agent.avatar } : undefined,
    owner: agent && !mine && !direct ? { name: m.from.name, url: photoOf(s, m.from.account_id) } : undefined,
    to,
  }
}
/** With no room for all of it, whose it is and who it is for give way first, down to a few letters; a short one stays whole. */
const givesWay = (name: string) => (widthOf(name) > 9 ? "is-long" : "")
const Who = ({ h }: { h: Head }) => (
  <div className="who">
    {h.name !== undefined && (h.of ? <Name of={h.of}>{h.name}</Name> : <b>{h.name}</b>)}
    {h.kind && <span>{h.kind}</span>}
    {h.owner && (
      <span className={givesWay(h.owner.name)}>
        <Avatar name={h.owner.name} src={h.owner.url} size={14} />
        <span>{h.owner.name}</span>
      </span>
    )}
    {h.to && (
      <span className={givesWay(h.to)}>
        <I of={ArrowRight} size={12} />
        <span>{h.to}</span>
      </span>
    )}
  </div>
)

/** Over a reply, what it answers: who, and the start of what they said or the part replied to. Pressed, it goes there. */
function Quote({ q, who, onOpen }: { q: InReplyTo; who?: string; onOpen?: () => void }) {
  const gone = q.from_name === undefined
  const press = gone || !onOpen ? {} : { role: "button", tabIndex: 0, onClick: onOpen, onKeyDown: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen()) }
  return (
    <div className="quote focus-ring" {...press}>
      {gone ? (
        <span>{t("Original unavailable")}</span>
      ) : (
        <>
          <b>{who ?? q.from_name}</b>
          <span>{q.forward ? (q.forward === 1 ? t("[Forwarded] 1 message") : t("[Forwarded] {n} messages", { n: q.forward })) : <Said>{quoted(q)}</Said>}</span>
        </>
      )}
    </div>
  )
}

/** Under a message, the topic opened from it. */
function TopicStub({ s, k, group, channel }: { s: State; k: TopicCard; group: number; channel: number }) {
  const over = k.state === "closed"
  const said = k.messages ? (k.messages === 1 ? t("1 message") : t("{n} messages", { n: k.messages })) : t("No messages")
  return (
    <button type="button" className={`stub state-layer focus-ring ${over ? "is-done" : ""}`} onClick={() => navigate(groupPath(group, channel, `c:${k.id}`))}>
      <I of={over ? CircleCheck : MessagesSquare} size={16} />
      <span className="stub-main">
        <b>{k.title || t("Topic")}</b>
        <small>{[said, over ? t("Closed|topic") : k.messages > 0 && k.last_at && t("last at {at}", { at: clock(k.last_at) })].filter(Boolean).join(" · ")}</small>
      </span>
      <span className="stack">
        {k.who
          .filter((x) => x.session || x.account === undefined || !isMe(s, x.account))
          .slice(0, 3)
          .map((x, i) => (
            <Member key={i} s={s} of={x} size={20} />
          ))}
      </span>
    </button>
  )
}

/** Who has read it, and who hasn't: a session says whose it is when it isn't mine. */
function SeenBy({ m }: { m: Message }) {
  const s = useStore(), l = s.receipts[m.id]
  useLayoutEffect(() => {
    void loadReceipts(m.id)
    return () => dropReceipts(m.id)
  }, [m.id])
  const all = l?.status === "ready" ? l.data : []
  const part = (title: string, read: boolean) => {
    const rows = all.filter((r) => r.read === read)
    return (
      rows.length > 0 && (
        <>
          <h4>{title}</h4>
          {rows.map((r) => (
            <p key={`${r.account.id}/${r.agent.id}`}>{r.agent.tool === "terminal" ? (isMe(s, r.account.id) ? t("You") : r.account.name) : isMe(s, r.account.id) ? r.agent.title : `${r.agent.title} · ${r.account.name}`}</p>
          ))}
        </>
      )
    )
  }
  return (
    <Menu name={`seen:${m.id}`} label={t("Read by")} cls="seen" within=".thread">
      {l?.status === "error" ? <p>{l.error.message}</p> : l?.status !== "ready" ? <p>{t("Loading")}</p> : null}
      {part(t("Read"), true)}
      {part(t("Not yet"), false)}
    </Menu>
  )
}

/** Refusals worth another try: no answer, over the rate limit, a server fault. The same `client_msg_id` makes it safe. */
const retryable = (e: ApiError) => e.status === 0 || e.status === 429 || e.status >= 500 || e.type === "contract"
/** Why a send was refused. */
function refusal(e: ApiError, group: boolean, name: string) {
  switch (e.type) {
    case "/errors/body-invalid":
      return t("1–32,000 characters")
    case "/errors/rate-limited":
      return e.retryAfter ? t("Sending too fast. Retry in {n} s.", { n: e.retryAfter }) : t("Sending too fast")
    case "/errors/not-contact":
      return t("{name} no longer a contact", { name })
    case "/errors/not-member":
      return t("No longer a member")
    case "/errors/recipient-not-found":
      return group ? t("Group dissolved") : e.message
    case "/errors/session-not-found":
      return t("Session unavailable. Use {name}’s inbox.", { name })
    case "/errors/blocked":
      return t("{name} doesn't accept your messages.", { name })
    case "/errors/unblock-first":
      return t("Unblock {name} first", { name })
    case "/errors/recipient-inactive":
      return group ? t("No recipients available") : t("{name}’s account is inactive", { name })
    case "/errors/file-expired":
      return t("Reattach missing file")
    case "/errors/file-too-large":
      return t("100 MB per message")
    case "/errors/reply-not-found":
      return t("Original not found")
  }
  return e.status === 0 ? t("Check connection") : messageOf(e)
}
/** What can be done about one that didn't go. */
export function failureOf(s: State, key: ThreadKey, o: Outgoing) {
  const e = o.status === "failed" ? o.error : undefined
  if (!e) return undefined
  const direct = /^\d+(\/|$)/.test(o.to), account = o.to.split("/")[0]
  const name = (direct && contactOf(s, Number(account))?.name) || account
  const again: { label: string; run: () => void } = retryable(e)
    ? { label: t("Send again"), run: () => resend(key, o.cid) }
    : e.type === "/errors/session-not-found"
      ? { label: t("Send to inbox"), run: () => resendTo(key, o.cid, account) }
      : e.type === "/errors/unblock-first"
        ? { label: t("Unblock and send"), run: () => void attempt(() => unblock(Number(account)).then(() => resend(key, o.cid))) }
        : { label: t("Discard"), run: () => discard(key, o.cid) }
  return { why: refusal(e, !direct && !itOf(key), name), again }
}

/** What was selected of a message's words, for a reply to that part. */
const selectedIn = (el: Element | null | undefined) => {
  const sel = getSelection()
  return el && sel && !sel.isCollapsed && el.contains(sel.getRangeAt(0).commonAncestorContainer) ? wordsIn(sel) : undefined
}

export type MsgProps = {
  s: State
  m: Message
  /** The thread it is in, and what kind of chat that is. */
  k: ThreadKey
  kind: Kind
  dev: Dev
  /** It starts a run, or ends one (`runOf`). */
  first: boolean
  last: boolean
  /** It is still on its way. */
  out?: Outgoing
  /** In the column of a topic: less stands beside it. */
  slim?: boolean
  /** Only to look at: in a picture to share, in a record. */
  still?: boolean
  /** While messages are being picked: whether it is one of them. */
  picked?: boolean
  /** The ticks are sliding away. */
  going?: boolean
  /** Who has read it is open. */
  seen?: boolean
  /** A long one shown whole. */
  whole?: boolean
  /** Who said what it answers, by the name it has here. */
  quoted?: string
  /** What it answers is plain, and isn't written over it. */
  plain?: boolean
  /** What is being looked for; `hit`: this is the one it is at. */
  mark?: string
  hit?: boolean
  /** Just jumped to. */
  lit?: boolean
  /** Came while the chat was open. */
  fresh?: boolean
  /** A topic can be opened from it. */
  branches?: boolean
  /** It can be answered here. */
  says?: boolean
  /** It is kept for an assistant that is gone. */
  kept?: boolean
}

/** Code by itself is folded when it has more lines than this. */
const LINES = 16
/** Where folded code ends when a block of which not even two lines would show starts there: with the one before it. */
function endOf(el: HTMLElement) {
  const blocks = [...el.children] as HTMLElement[], from = blocks[0].offsetTop, max = parseFloat(getComputedStyle(el).maxHeight)
  const foot = (x: HTMLElement) => x.offsetTop + x.offsetHeight - from
  const at = blocks.findIndex((x) => foot(x) > max), lines = blocks[at]?.querySelectorAll<HTMLElement>("pre > span")
  return at > 0 && foot(lines[Math.min(lines.length, 2) - 1]) > max ? foot(blocks[at - 1]) : undefined
}

const Row = ({ s, m, k, kind, dev, first, last, out, slim, still, picked, going, seen, whole, quoted, plain: bare, mark, hit, lit, fresh, branches, says, kept }: MsgProps) => {
  const row = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null)
  const side = sideOf(s, m, k), mine = byMe(s, m)
  const asked = askedOf(m, itOf(k)), head = first && !asked ? headOf(s, m, k) : undefined
  const body = wordsOf(m), names = m.mentions.flatMap((x) => x.name || [])
  // Only code, pictures, videos, files or a record: they stand by themselves, what they answer above them and the time below.
  const re = bare ? undefined : m.quote, code = !asked && onlyCode(body), cards = !!asked || ((m.files.length > 0 || !!m.forward) && readable(m)), extra = code || cards
  const said = !code && !asked && (!!body || (!!re && !cards))
  const topic = still || k !== `c:${m.conversation.id}` ? undefined : m.topic
  const fail = out && failureOf(s, k, out)
  const picking = picked !== undefined

  // Text taller than 16 lines shows its start until asked for the rest (RULE-034), and so does code by itself with more
  // lines than that (RULE-BARE-001). Only what could be that tall is measured.
  const could = !still && !code && (body.length > 300 || (body.match(/\n/g)?.length ?? 0) > 12)
  const [tall, setTall] = useState(false)
  useLayoutEffect(() => {
    const el = inner.current
    if (!could || !el) return
    // The room for the time isn't text: on a line of its own it doesn't count. Nor does the line more that a bubble as
    // narrow as its lines may take (thread.tsx).
    const gap = el.querySelector<HTMLElement>(".t-gap"), { style } = el.parentElement!, { width } = style
    if (gap) gap.style.display = "none"
    style.width = ""
    setTall(el.scrollHeight > 16.5 * parseFloat(getComputedStyle(el).lineHeight))
    style.width = width
    if (gap) gap.style.display = ""
  }, [could, body])
  const long = code ? !still && codeLines(body) > LINES : tall && could, folded = long && !whole
  const [end, setEnd] = useState<number>()
  useLayoutEffect(() => setEnd(folded && code ? endOf(inner.current!) : undefined), [folded, code, body])

  // What others said has a mark only until my sessions have read it; its place then stays, so nothing moves.
  const counted = !still && !asked && !!m.receipts && (mine || m.receipts.read < m.receipts.total)
  const [had, setHad] = useState(false)
  if (counted && !had) setHad(true)
  const readBy = had && m.receipts ? m.receipts : undefined
  const waits = s.offline && !out?.id
  const state =
    out && out.status === "sending" ? (
      <i role="img" aria-label={waits ? t("Send when online") : t("Sending…")} title={waits ? t("Send when online") : t("Sending…")}>
        <I of={Clock} size={13} />
      </i>
    ) : kept ? (
      <i role="img" aria-label={t("Not delivered")} title={t("Not delivered")}>
        <I of={Clock} size={13} />
      </i>
    ) : readBy ? (
      kind === "s" || still ? (
        <i role="img" aria-label={readBy.read < readBy.total ? t("Not yet") : t("Read")}>
          <Read {...readBy} />
        </i>
      ) : (
        <button type="button" className="focus-ring has-menu" aria-label={t("Read by")} aria-expanded={!!seen} onClick={() => toggleMenu(`seen:${m.id}`)}>
          <Read {...readBy} />
        </button>
      )
    ) : null

  const under = extra || !!topic
  const inLine = !long && !!m.body && endsInWords(body, names)
  // Its width was fitted to what was in it (thread.tsx): something else in it, it is fitted again.
  useLayoutEffect(() => {
    const el = row.current?.querySelector<HTMLElement>(".m-line > .bubble")
    if (!el) return
    el.style.width = ""
    delete el.dataset.w
  }, [body, !state, long, re, head?.name, head?.to])

  const time = (
    <time className={inLine ? "is-in-line" : ""} dateTime={m.created_at} title={dateTime(m.created_at)}>
      {clock(m.created_at)}
      {state}
    </time>
  )
  const quote = re && <Quote q={re} who={quoted} onOpen={still || out ? undefined : () => jump(k, re.id)} />
  const more = long && (
    <button type="button" className="more focus-ring" aria-expanded={!!whole} onClick={() => setUi((u) => ({ long: { ...u.long, [m.id]: !whole } }))}>
      <span className="more-t">{whole ? t("Show less") : t("Show more")}</span>
    </button>
  )
  const words = (
    <div ref={inner} className={`${code ? "code-long" : ""} ${folded ? "is-long" : ""}`} style={end === undefined ? undefined : { maxHeight: end }} data-grow={long ? String(!!whole) : undefined}>
      {!code && quote}
      {!!body && <Text body={body} names={names} mark={mark} gap={inLine} folded={folded} />}
      {!code && more}
    </div>
  )
  const tools = !still && dev === "d" && (out ? !!fail || waits || !!out.soon : true) && <Tools s={s} m={m} k={k} kind={kind} slim={slim} branches={branches} says={says} out={out} box={inner} />
  // An assistant's words to a session, and the answer, have the face of who said them in the other's chat.
  const face = (kind !== "s" || (side === "agent" && [m.from.agent, m.to].some((x) => x && homeOf(x.tool)))) && (
    <span className="m-face">{last && (still || picking ? <Member s={s} of={someoneOf(m)} size={32} /> : <Opens s={s} m={m} />)}</span>
  )
  const notes = still
    ? []
    : [
        m.from.unconfirmed !== undefined && (m.from.unconfirmed ? t("From {name} · Unverified sender", { name: m.from.unconfirmed }) : t("Other computer · Unverified")),
        m.state === "canceled" && t("Not delivered"),
      ].filter(Boolean)
  const held = useHeld(dev === "p" && !still && !picking, says && !out ? () => reply(s, k, m) : undefined, () => openSheet({ name: "message", key: k, message: m }))
  const pick = picking
    ? () =>
        setUi(({ pick: x }) => {
          if (!x || (!picked && x.ids.length >= PICKS)) return {}
          return { pick: { ...x, ids: picked ? x.ids.filter((id) => id !== m.id) : [...x.ids, m.id] } }
        })
    : undefined
  return (
    <div
      ref={row}
      className={["m", `is-${side}`, first && "is-first", last && "is-last", (under || !said) && "has-more", fresh && "is-in", fail && "is-fail", picking && "is-pick", going && "is-out", hit && "is-hit", lit && "is-lit"].filter(Boolean).join(" ")}
      data-msg={still ? undefined : m.id}
      data-flip=""
      {...(picking ? { role: "checkbox", "aria-checked": picked, tabIndex: 0, onKeyDown: (e: React.KeyboardEvent) => e.key === " " && (e.preventDefault(), pick!()) } : {})}
      onClickCapture={pick && ((e) => (e.preventDefault(), e.stopPropagation(), pick()))}
      {...held}
    >
      {picking && <Tick on={picked} />}
      {dev === "p" && !still && !picking && says && (
        <span className="sw" aria-hidden="true">
          <I of={Reply} size={20} />
        </span>
      )}
      {face}
      <div className="m-body">
        {!said && head && <Who h={head} />}
        {said && (
          <div className="m-line">
            <div className={`bubble is-${side === "other" ? "x" : side} ${first ? "" : "is-join-top"} ${last && !under ? "is-tail" : "is-join-bottom"} ${state ? "has-mark" : ""}`}>
              {head && <Who h={head} />}
              {words}
              {time}
            </div>
            {fail && <Again {...fail.again} />}
            {seen && <SeenBy m={m} />}
            {tools}
          </div>
        )}
        {extra && (
          <div className="m-line">
            <div className={said ? "m-extra" : "m-cards"}>
              {!said && quote}
              {code && words}
              {asked && <Asked m={m} to={asked} />}
              {m.forward && <ForwardCard s={s} m={m} dev={dev} still={still} time={said ? undefined : time} />}
              <Files files={m.files} still={still} k={still || out ? undefined : k} id={m.id} />
              {!said && (!m.forward || (code && long)) && (
                <div className="m-foot">
                  {code && more}
                  {!m.forward && time}
                </div>
              )}
            </div>
            {!said && fail && <Again {...fail.again} />}
            {!said && seen && <SeenBy m={m} />}
            {!said && tools}
          </div>
        )}
        {fail && <small className="why">{fail.why}</small>}
        {topic && m.conversation.group && <TopicStub s={s} k={topic} group={m.conversation.group.id} channel={m.conversation.id} />}
        {notes.map((x) => (
          <small key={String(x)} className="m-note">
            {x}
          </small>
        ))}
      </div>
    </div>
  )
}
const Again = ({ label, run }: { label: string; run: () => void }) => (
  <button type="button" className="retry focus-ring" onClick={run}>
    <I of={RotateCcw} size={14} w={2} />
    {label}
  </button>
)

/** A message is drawn again when it changed, not each time anything else on the page does. */
export const Msg = memo(Row, ({ s: a, ...x }, { s: b, ...y }) => {
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]) as Set<keyof typeof x>
  for (const k of keys) if (x[k] !== y[k]) return false
  if (a.account !== b.account || (x.out && (a.offline !== b.offline || a.contacts !== b.contacts))) return false
  return (a.contacts === b.contacts && a.groups === b.groups) || photoOf(a, x.m.from.account_id) === photoOf(b, x.m.from.account_id)
})

const someoneOf = (m: Message): Someone & { tool?: string; program?: string } =>
  m.from.program ? { program: m.from.program.id, name: m.from.program.name, avatar_url: m.from.program.avatar_url } : m.from.agent ? { session: m.from.agent.id, name: m.from.agent.title, avatar: m.from.agent.avatar, tool: m.from.agent.tool } : { account: m.from.account_id, name: m.from.name }
/** The picture by the last of a run opens whose it is: someone's page, or my session's or program's own. */
function Opens({ s, m }: { s: State; m: Message }) {
  const mine = isMe(s, m.from.account_id), { program } = m.from, face = <Member s={s} of={someoneOf(m)} size={32} />
  if (mine && program && s.programs.some((p) => p.id === program.id))
    return (
      <button type="button" className="m-who focus-ring" title={program.name} aria-label={t("Program {name}", { name: program.name })} onClick={() => navigate(setPath("programs", program.id))}>
        {face}
      </button>
    )
  if (program || (mine && !m.from.agent)) return face
  const name = mine ? m.from.agent!.title : m.from.name, mate = mine && homeOf(m.from.agent!.tool)
  return (
    <button type="button" className="m-who focus-ring" title={name} aria-label={mate ? name : mine ? t("Session {title}", { title: name }) : t("{name}'s profile", { name })} onClick={() => navigate(mine ? sessionPath(m.from.agent!.id) : personPath(m.from.account_id))}>
      {face}
    </button>
  )
}

export type Does = { icon: ReactNode; label: string; run: () => void; stays?: boolean; red?: boolean }
/** What can be done with a message, by name; which of them, and where, is for whoever shows them. */
export function actsOf(s: State, k: ThreadKey, m: Message, { out, part, size = 16 }: { out?: Outgoing; part?: () => string | undefined; size?: number } = {}) {
  return {
    re: { icon: <I of={Reply} size={size} />, label: t("Reply"), run: () => reply(s, k, m, part?.()) },
    topic: { icon: <I of={MessagesSquare} size={size} />, label: m.topic ? t("View topic") : t("Open topic"), run: () => branch(m) },
    copy: { icon: <Copied k={m} size={size} />, label: t("Copy"), run: () => void copy(m, m.body || gist(m)).then((ok) => ok || toast(t("Copy failed"))), stays: true },
    pick: { icon: <I of={ListChecks} size={size} />, label: t("Select several"), run: () => startPick(k, m.id) },
    drop: { icon: <I of={Trash2} size={size} />, label: t("Discard"), run: () => out && discard(k, out.cid), red: true },
  } satisfies Record<string, Does>
}

/** Beside a message under the pointer, on the line of its time. */
function Tools({ s, m, k, kind, slim, branches, says, out, box }: Pick<MsgProps, "s" | "m" | "k" | "kind" | "slim" | "branches" | "says" | "out"> & { box: React.RefObject<HTMLDivElement | null> }) {
  const all = actsOf(s, k, m, { out, part: () => selectedIn(box.current) })
  const its: (keyof typeof all)[] = out ? ["copy", "drop"] : slim ? ["re", "copy"] : kind === "g" ? ["re", "topic", "copy", "pick"] : ["re", "copy", "pick"]
  const can = its.filter((x) => (x === "re" ? says : x === "topic" ? branches : x === "copy" ? !!m.body : true))
  if (!can.length) return null
  // The selection in the bubble stays while a key is pressed: a reply takes that part.
  const keep = (e: React.MouseEvent) => e.preventDefault()
  return (
    <div className="tools-at">
      <div className="tools" onMouseDown={keep}>
        {can.map((x) => (
          <button key={x} type="button" className="state-layer focus-ring" aria-label={all[x].label} title={all[x].label} onClick={all[x].run}>
            {all[x].icon}
          </button>
        ))}
      </div>
    </div>
  )
}

/** How far left a message is pulled to reply to it (RULE-037), and how much of the pull past that it follows. */
const REPLY_AT = 56
const PAST = 0.3
/** On a phone: pulled left it is replied to, held it opens what can be done with it. */
function useHeld(on: boolean, onReply: (() => void) | undefined, onHold: () => void) {
  const hand = useRef<{ x: number; y: number; id: number; timer: number; pull?: number }>(null)
  if (!on) return {}
  const put = (el: HTMLElement, x: number, slow = false) => {
    el.style.transition = slow ? "transform .24s cubic-bezier(.2,.8,.2,1)" : "none"
    el.style.transform = x ? `translateX(${x}px)` : ""
    el.classList.toggle("is-pulled", x < 0)
    el.querySelector(".sw")?.classList.toggle("is-on", -x >= REPLY_AT)
  }
  const end = (el: HTMLElement) => {
    const h = hand.current
    if (!h) return
    clearTimeout(h.timer)
    hand.current = null
    if (h.pull === undefined) return
    if (h.pull >= REPLY_AT) onReply?.()
    put(el, 0, true)
  }
  return {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse" || !e.isPrimary) return
      const el = e.currentTarget
      hand.current = {
        x: e.clientX,
        y: e.clientY,
        id: e.pointerId,
        timer: window.setTimeout(() => {
          hand.current = null
          stays()
          onHold()
        }, HOLD_MS),
      }
      // Held on a link or a key, the finger let go would press it too.
      el.addEventListener("click", (c) => hand.current === null && c.timeStamp - e.timeStamp > HOLD_MS && (c.preventDefault(), c.stopPropagation()), { capture: true, once: true })
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const h = hand.current
      if (!h || h.id !== e.pointerId) return
      const [x, y] = [e.clientX - h.x, e.clientY - h.y]
      if (h.pull === undefined) {
        if (Math.hypot(x, y) < 10) return
        clearTimeout(h.timer)
        if (!onReply || x > 0 || Math.abs(y) > Math.abs(x)) return void (hand.current = null)
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      h.pull = Math.max(0, -x)
      put(e.currentTarget, -(h.pull > REPLY_AT ? REPLY_AT + (h.pull - REPLY_AT) * PAST : h.pull))
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => end(e.currentTarget),
    onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => {
      const h = hand.current
      if (h) clearTimeout(h.timer)
      if (h?.pull !== undefined) put(e.currentTarget, 0, true)
      hand.current = null
    },
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault()
      if (!hand.current && (e.nativeEvent as PointerEvent).pointerType === "mouse") onHold()
    },
  }
}
