import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react"
import { ArrowDown } from "lucide-react"
import { plainlyAnswers } from "@/assistants/answers"
import { footOf, HelperFoot, SentLine, useSent } from "@/assistants/talk"
import type { Ask as Asked, Message } from "@/data/contract"
import { bringIn, byMe, conversationOf, isMe, loadOlder, loadThread, openThread, seeThread, whoOf, type Opening, type Outgoing, type State, type Thread as Loaded, type ThreadKey } from "@/data/store"
import { t } from "@/i18n"
import { eventOf } from "@/lib/events"
import { dayLabel, sameDay } from "@/lib/format"
import { askedThere } from "@/lib/there"
import { Bones, Failed, Spin, upTo99 } from "@/ui/bits"
import { glide, gliding } from "@/ui/glide"
import { I } from "@/ui/icons"
import { Covered } from "@/ui/props"
import { setUi, toast, type Dev, type Ui } from "@/ui/state"
import { Ask } from "./ask"
import { EndCard, EventLine } from "./foot"
import { asMessage, Msg, runOf } from "./message"
import type { Subject } from "./subject"

// The messages of a chat, oldest first; older pages come in as it is scrolled up. It opens on what is unread when that
// doesn't fit, else on the newest, and stays at its end as more comes in unless it was scrolled away.

type Item =
  | { k: string; type: "day"; at: string }
  | { k: string; type: "news"; n: number }
  | { k: string; type: "event" | "end"; m: Message }
  | { k: string; type: "m"; m: Message; out?: Outgoing; run: string; first: boolean; last: boolean }
  | { k: string; type: "ask"; a: Asked; run: string; first: boolean; last: boolean }

const NOTHING: Loaded = { messages: [], hasMore: false, older: "idle" }
/** What was said to a session as it is being opened; the same list as long as it is at the same point. */
const words = new WeakMap<Opening, Outgoing[]>()
function firstWords(o: Opening) {
  const was = words.get(o)
  if (was) return was
  const made: Outgoing[] = o.body || o.attached.length ? [{ cid: o.client_msg_id, to: "", body: o.body, files: o.attached, at: o.at, status: o.spawn?.state === "failed" ? "failed" : "sending", id: o.spawn?.message_id }] : []
  words.set(o, made)
  return made
}

/** What a thread shows of what's in it: a session's page, only what was said between it and me, its other talks being elsewhere. */
export const shows = (s: State, key: ThreadKey, m: Message) => !key.startsWith("a:") || (m.conversation.kind === "direct" && (!m.conversation.peer || isMe(s, m.conversation.peer.id)))

/** The number a message sent from here was stored under: its row goes on as the same one. */
const sentAs = new Map<number, string>()

function itemsOf(s: State, key: ThreadKey, th: Loaded, asks: Asked[], outbox: Outgoing[], unread?: { id: number; n: number }, root?: Message): Item[] {
  const out: Item[] = [], me = s.account?.id
  let day: string | undefined
  const dated = (id: string, at: string) => {
    if (day && sameDay(day, at)) return
    day = at
    out.push({ k: `d:${id}`, type: "day", at })
  }
  // Those from before the first message here wait for the page they belong to.
  const from = th.hasMore ? Date.parse(th.messages[0]?.created_at ?? "") || 0 : 0
  const waiting = asks.filter((a) => Date.parse(a.asked_at) >= from)
  const asked = (until: number) => {
    while (waiting.length && Date.parse(waiting[0].asked_at) < until) {
      const a = waiting.shift()!
      dated(a.id, a.asked_at)
      out.push({ k: `a:${a.id}`, type: "ask", a, run: `${me}/${a.agent_id}>inbox`, first: true, last: true })
    }
  }
  for (const m of root && !th.hasMore ? [root, ...th.messages] : th.messages) {
    if (!shows(s, key, m) || (m.event && !eventOf(s, m))) continue
    asked(Date.parse(m.created_at))
    dated(String(m.id), m.created_at)
    if (unread?.id === m.id) out.push({ k: "news", type: "news", n: unread.n })
    if (m.event || m.closes) out.push({ k: `m:${m.id}`, type: m.event ? "event" : "end", m })
    else out.push({ k: sentAs.get(m.id) ?? `m:${m.id}`, type: "m", m, run: runOf(key, m), first: true, last: true })
  }
  asked(Infinity)
  for (const o of outbox) {
    if (o.id) sentAs.set(o.id, `o:${o.cid}`)
    dated(o.cid, o.at)
    const m = asMessage(s, key, o)
    out.push({ k: `o:${o.cid}`, type: "m", m, out: o, run: runOf(key, m), first: true, last: true })
  }
  out.forEach((x, i) => {
    const before = out[i - 1]
    if (!before || !("run" in x) || !("run" in before) || x.run !== before.run) return
    x.first = false
    before.last = false
  })
  return out
}

/**
 * Bubbles as narrow as their lines: a browser makes one that wraps as wide as it may get. Each gets the least width that
 * takes no more lines, so no word is left alone on the last, nor is cut that would fit (RULE-036): while they are tried, a
 * bubble is at least as wide as its longest word. They are all tried together, a layout for each halving. Not those with
 * code, a table or folded text.
 */
export function fit(box: HTMLElement, again = false) {
  if (again) for (const el of box.querySelectorAll<HTMLElement>(".m-line > .bubble[data-w]")) (el.style.width = ""), delete el.dataset.w
  const all = [...box.querySelectorAll<HTMLElement>(".m-line > .bubble:not([data-w])")]
  if (!all.length) return
  // Before they are measured: Safari breaks the lines of one that has it another way (web.css), and may need one fewer.
  for (const el of all) el.dataset.w = ""
  // A page that is still coming in may be drawn smaller than it is.
  const k = box.getBoundingClientRect().width / box.offsetWidth || 1
  const its = all.flatMap((el) => {
    if (el.querySelector(".code, .t-scroll, .more")) return []
    // Who says it and what it answers stay as wide as they are; the latter's lines fill the bubble, so it is their words.
    const left = el.getBoundingClientRect().left, pad = parseFloat(getComputedStyle(el).paddingRight), max = el.offsetWidth
    const words = document.createRange()
    const kept = [...el.querySelectorAll(".who > *, .quote > *")].map((x) => (words.selectNodeContents(x), Math.ceil(((x.matches(".who > *") ? x : words).getBoundingClientRect().right - left) / k + pad)))
    return [{ el, max, tall: el.offsetHeight, hi: max, lo: Math.max(72, ...kept) }]
  })
  // One that is as narrow as it gets takes another line at once.
  let step = (x: (typeof its)[number]) => x.hi - 2
  for (let left = its; (left = left.filter((x) => x.hi - x.lo > 1)).length; step = (x) => (x.hi + x.lo) >> 1) {
    const tried = left.map((x) => Math.max(x.lo, step(x)))
    left.forEach((x, i) => Object.assign(x.el.style, { width: `${tried[i]}px`, minWidth: "min-content", overflowWrap: "break-word" }))
    const now = left.map((x) => [x.el.offsetHeight, x.el.offsetWidth])
    left.forEach((x, i) => {
      const [tall, wide] = now[i]
      if (tall > x.tall) x.lo = tried[i]
      // Its longest word holds it: that is the least, or all there is where the word is longer than a line.
      else if (wide > tried[i]) x.lo = x.hi = Math.min(x.hi, wide + 1)
      else x.hi = tried[i]
    })
  }
  for (const x of its) Object.assign(x.el.style, { width: x.hi >= x.max - 1 ? "" : `${x.hi}px`, minWidth: "", overflowWrap: "" })
}

/** Where the line over the unread stands when a chat opens on it: this far under the top. */
const UNREAD_TOP = 16
/** Up this far from the newest, the key that goes back to it shows (RULE-032). */
const FAR = 160
/** Older ones are asked for this long before the top is reached. */
const SOON = 900
/** A session's page fetches further back by itself while it has fewer than this to show. */
const ENOUGH = 12
const LIT_MS = 1400
/** As long as a box takes to grow or close up (ui/move.tsx), and a little. */
const FOLDS_MS = 320

export function Thread({ s, u, sub, dev, slim, says, branches, empty, foot }: { s: State; u: Ui; sub: Subject; dev: Dev; slim?: boolean; says: boolean; branches?: boolean; empty?: ReactNode; foot: (bare: boolean) => [is?: string, node?: ReactNode] }) {
  const { key } = sub
  const session = sub.kind === "s" ? key.slice(2) : undefined
  // One still being opened has nothing on the server yet.
  const asleep = !!sub.opening
  // A dialog leaves some of it in sight; a picture or a file, and on a phone a page or the finder, doesn't.
  const hid = useContext(Covered) || !!u.view || (dev === "p" && u.palette !== null)
  useEffect(() => (asleep ? undefined : openThread(key)), [key, asleep])
  useEffect(() => (asleep || hid ? undefined : seeThread(key)), [key, asleep, hid])
  const th = s.threads[key], thread = asleep ? NOTHING : th?.status === "ready" ? th.data : undefined
  const outbox = sub.opening ? firstWords(sub.opening) : s.outbox[key], unread = s.unreadFrom[key]
  const root = sub.kind === "t" && sub.c?.root !== undefined ? s.roots[sub.c.root] : undefined
  const asks = useMemo(() => (session ? s.asks.filter((a) => a.agent_id === session).reverse() : []), [s.asks, session])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- what it takes from the rest of the state is who I am
  const items = useMemo(() => (thread ? itemsOf(s, key, thread, asks, outbox ?? [], unread, root) : []), [s.account?.id, key, thread, asks, outbox, unread, root])
  const messages = thread?.messages
  // An assistant: what became of the last thing I said to it stands under that.
  const { helper } = sub, own = helper && items.findLast((i) => i.type === "m" && i.m.from_me), mine = own?.type === "m" ? own : undefined
  const went = useSent(helper, mine?.out ? undefined : mine?.m, messages), ends = !!own && items.at(-1) === own
  const holds = helper?.assistant.ready && mine && (mine.out ? mine.out.status === "sending" : went === "typing" ? ends : went ? went !== "late" && went !== "held" : mine.m.state === "pending")
  const said = useMemo(() => new Map(messages?.map((m) => [m.id, m])), [messages])
  const plain = useMemo(() => new Set(helper && messages?.filter((m) => plainlyAnswers(m, messages))), [!helper, messages])
  // One thing at a time stands under it all, and which that is.
  const bare = !items.length && !thread?.hasMore, [note, foots] = helper ? [footOf(helper, went, ends), <HelperFoot h={helper} is={went} last={ends} />] : foot(bare)

  const box = useRef<HTMLDivElement>(null)
  const [far, setFar] = useState(false)
  /** Where it was left for further up: what came after that is counted on the key back to the newest. */
  const [left, setLeft] = useState<number>()
  const newest = messages?.at(-1)?.id ?? 0
  const theirs = (m: Message) => shows(s, key, m) && !m.event && (session ? !m.from_me : !byMe(s, m))
  const below = far && left !== undefined ? (messages?.filter((m) => m.id > left && theirs(m)).length ?? 0) : 0

  // What came while the chat is open comes in; what was there when it opened is just there.
  const [opened] = useState(() => new Date().toISOString())
  const [known, setKnown] = useState<number>()
  if (known === undefined && thread) setKnown(newest)

  /** It stands at its end; or else on a message at its top, and where that was, for what comes in or changes over it. */
  const at = useRef({ end: true, top: 0, on: undefined as { id?: string; at: number; low: number } | undefined, first: undefined as number | undefined, high: 0, wide: 0, picking: false, placed: undefined as number | undefined })
  const stand = (row?: HTMLElement) => void (at.current.on = row && { id: row.dataset.msg, at: row.offsetTop, low: row.offsetTop + row.offsetHeight })
  const pin = () => {
    const el = box.current!, rows = el.querySelectorAll<HTMLElement>("[data-msg]")
    let lo = 0, hi = rows.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (rows[mid].offsetTop + rows[mid].offsetHeight > el.scrollTop) hi = mid
      else lo = mid + 1
    }
    stand(rows[lo])
  }
  /** What shows stays where it is as what is over it changes: a browser that does so by itself (web.css: not here) is off now and then. */
  const hold = (up = 0) => {
    const el = box.current
    // Told of a size once more as it goes.
    if (!el) return
    const { on } = at.current, row = on && el.querySelector<HTMLElement>(`[data-msg="${on.id}"]`)
    const by = (row ? row.offsetTop - on.at : 0) + up
    if (by) el.scrollTop += by
    pin()
  }
  /**
   * Older ones came in over it. By its lower edge: who said it is written over the first of them now. And it is what the
   * thread stands on until the next scroll: one of those that came may be over it in sight, and fold only after this.
   */
  const under = () => {
    const el = box.current!, { on } = at.current, row = on && el.querySelector<HTMLElement>(`[data-msg="${on.id}"]`)
    if (!row) return pin()
    el.scrollTop += row.offsetTop + row.offsetHeight - on.low
    stand(row)
  }
  // Something long in it is opened to be read from its start: it grows down from there, though the thread stood at its end.
  // Folded again, its key stays where it was pressed as the box closes up, and what is under it comes up to it.
  const folding = useRef<{ key: Element; y: number; until: number }>(undefined)
  const onFold = (e: MouseEvent) => {
    const key = (e.target as Element).closest(".more, .nod-more")
    if (!key) return
    at.current.end = false
    pin()
    folding.current = key.ariaExpanded === "true" ? { key, y: key.getBoundingClientRect().top, until: e.timeStamp + FOLDS_MS } : undefined
  }
  const ready = !!thread
  const first = messages?.[0]?.id, picking = u.pick?.key === key
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !ready) return
    const was = at.current
    if (was.picking === picking) fit(el)
    else {
      // The boxes to pick with leave less room: fitted to what is left once they are in, before they start to come.
      was.picking = picking
      el.classList.add("is-fitting")
      fit(el, true)
      el.classList.remove("is-fitting")
    }
    if (was.first !== undefined && first !== undefined && first < was.first) under()
    was.first = first
  })
  // As it opens: on what is unread, or on the newest.
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !ready) return
    el.scrollTop = el.scrollHeight
    at.current.end = true
  }, [key, ready])
  // Long messages fold once they are measured, all in the drawing after the one that brings the line: only then is it where it stays.
  const [lined, setLined] = useState<number>()
  useLayoutEffect(() => {
    const el = box.current, line = el?.querySelector<HTMLElement>(".news")
    if (!el || !line || !unread || at.current.placed === unread.id) return
    if (lined !== unread.id) {
      // Someone who went up to read while what is new was being fetched stays there.
      if (!at.current.end) return void (at.current.placed = unread.id)
      at.current.end = false
      return setLined(unread.id)
    }
    at.current.placed = unread.id
    if (el.scrollHeight - line.offsetTop <= el.clientHeight) {
      at.current.end = true
      return glide(el, "end")
    }
    el.scrollTop = line.offsetTop - UNREAD_TOP
    pin()
    setLeft(unread.id - 1)
    setFar(true)
  }, [unread, items, lined])

  // More at the end, or something else under it all: along with it, unless it was scrolled away to read. My own always.
  const tail = items.at(-1)?.k, sent = s.sent[key] ?? 0, seen = useRef({ tail, sent, note })
  useLayoutEffect(() => {
    const el = box.current, was = seen.current
    seen.current = { tail, sent, note }
    if (!el || (was.tail === tail && was.sent === sent && was.note === note) || was.tail === undefined) return
    if (sent > was.sent || at.current.end) glide(el, "end")
  }, [tail, sent, note])

  // The pane or what is in it changed its size: at its end it stays there; the box to write in grew: what shows moves up.
  useEffect(() => {
    const el = box.current
    if (!el || !ready) return
    const was = at.current
    was.high = el.clientHeight
    was.wide = el.clientWidth
    const watch = new ResizeObserver(() => {
      if (el.clientWidth !== was.wide) fit(el, true)
      if (!gliding(el)) {
        if (was.end) el.scrollTop = el.scrollHeight
        else hold(was.high - el.clientHeight)
        const fold = folding.current
        if (fold?.key.isConnected && performance.now() < fold.until) (el.scrollTop += fold.key.getBoundingClientRect().top - fold.y), pin()
      }
      was.high = el.clientHeight
      was.wide = el.clientWidth
    })
    watch.observe(el)
    watch.observe(el.firstElementChild!)
    let on = true
    void document.fonts.ready.then(() => {
      if (!on) return
      fit(el, true)
      if (gliding(el)) return
      if (was.end) el.scrollTop = el.scrollHeight
      else hold()
    })
    return () => {
      on = false
      watch.disconnect()
    }
  }, [key, ready])

  const more = !!thread?.hasMore && thread.older === "idle"
  const onScroll = () => {
    const el = box.current!, up = el.scrollHeight - el.scrollTop - el.clientHeight
    // It is wider than what shows of it (web.css): text selected to its edge would pull it aside.
    if (el.scrollLeft) el.scrollLeft = 0
    // What grows as it is put at its end leaves it short of it with nobody having scrolled: only going up is leaving it.
    if (up < 8) at.current.end = true
    else if (el.scrollTop < at.current.top) at.current.end = false
    if (at.current.end || gliding(el)) pin()
    else hold()
    at.current.top = el.scrollTop
    if (up > FAR !== far) {
      setFar(up > FAR)
      setLeft(up > FAR ? newest : undefined)
    }
    if (more && el.scrollTop < SOON) void loadOlder(key)
  }
  // A short page may not reach its top by scrolling; and most of what a session says can be in channels.
  const few = more && (session ? items.length < ENOUGH : false)
  useEffect(() => {
    const el = box.current
    if (more && el && (few || el.scrollHeight <= el.clientHeight + SOON / 2)) void loadOlder(key)
  }, [more, few, key, messages])

  // The message being answered is in sight.
  const re = s.replying[key]?.id
  useEffect(() => {
    const el = box.current, row = re === undefined ? null : el?.querySelector<HTMLElement>(`[data-msg="${re}"]`)
    if (el && row) glide(el, Math.max(el.scrollTop, row.offsetTop + row.offsetHeight + 12 - el.clientHeight), 200)
  }, [re])

  // To a message picked elsewhere, or that a reply answers: brought in, up to 10 pages back, then lit up.
  const [lit, setLit] = useState<number>()
  const jump = u.jump?.key === key ? u.jump.id : undefined
  const seek = u.seek?.key === key ? u.seek : undefined, hit = seek?.at
  const go = useRef<(id: number) => boolean>(() => false)
  go.current = (id) => {
    const el = box.current, row = el?.querySelector<HTMLElement>(`[data-msg="${id}"]`)
    if (!el || !row) return false
    at.current.end = false
    glide(el, row.offsetTop - Math.min(el.clientHeight / 3, Math.max(24, (el.clientHeight - row.offsetHeight) / 2)), 320)
    return true
  }
  useEffect(() => {
    if (jump === undefined || !ready) return
    setUi({ jump: null })
    void bringIn(key, jump).then((ok) => {
      if (!ok) return toast(t("Message too old"), "warning")
      setUi((x) => ({ long: { ...x.long, [jump]: true } }))
      setLit(jump)
    })
  }, [jump, key, ready])
  useEffect(() => {
    if (lit === undefined) return
    go.current(lit)
    const id = setTimeout(() => setLit(undefined), LIT_MS)
    return () => clearTimeout(id)
  }, [lit])
  useEffect(() => {
    if (hit === undefined || !ready) return
    void bringIn(key, hit).then((ok) => {
      if (!ok) return toast(t("Message too old"), "warning")
      setUi((x) => ({ long: { ...x.long, [hit]: true } }))
      go.current(hit)
    })
  }, [hit, key, ready])

  if (!asleep && (!th || th.status === "loading"))
    return (
      <div className="t-box">
        <Bones n={5} kind="talk" />
      </div>
    )
  if (th?.status === "error" && !asleep)
    return (
      <div className="t-box">
        <div className="mem-none is-failed is-mid">
          <Failed why={th.error.message} again={() => void loadThread(key)} />
        </div>
      </div>
    )
  const pick = u.pick?.key === key ? u.pick : undefined, mark = seek?.q.trim().toLowerCase() || undefined
  const quoted = (id?: number) => {
    const m = id === undefined ? undefined : said.get(id)
    return m && whoOf(s, m)
  }
  const opens = (m: Message) => !!branches && m.conversation.kind === "channel" && m.id !== root?.id && (!!m.topic || !conversationOf(s, m.conversation.id)?.archived)
  const x = sub.x, there = x && askedThere(x, asks)
  return (
    <div className="t-box">
      <div className="thread" ref={box} onScroll={onScroll} onClickCapture={onFold} role="log" aria-label={t("Messages with {name}", { name: sub.name })} tabIndex={-1}>
        <div className="flow">
          {thread?.hasMore && (
            <div className="older">
              {thread.older === "error" ? (
                <button type="button" className="focus-ring" onClick={() => void loadOlder(key)}>
                  {t("Tap to reload history")}
                </button>
              ) : (
                <Spin size={16} />
              )}
            </div>
          )}
          {bare && !asleep && (typeof empty === "string" ? <div className="hush">{empty}</div> : empty)}
          {items.flatMap((i) => {
            switch (i.type) {
              case "day":
                return (
                  <div key={i.k} className="day" data-flip="">
                    {dayLabel(i.at)}
                  </div>
                )
              case "news":
                return (
                  <div key={i.k} className="news" data-flip="">
                    <span>{i.n === 1 ? t("1 new message") : t("{n} new messages", { n: i.n })}</span>
                  </div>
                )
              case "event":
                return <EventLine key={i.k} s={s} m={i.m} />
              case "end":
                return <EndCard key={i.k} m={i.m} />
              case "ask":
                return (
                  <div key={i.k} className={`m is-other is-last has-more ${i.first ? "is-first" : ""}`} data-flip="">
                    <div className="m-body">
                      <Ask a={i.a} x={x} there={i.a.id === there?.id} />
                    </div>
                  </div>
                )
            }
            const { m, out } = i, menu = u.menu?.name
            const row = (
              <Msg
                key={i.k}
                s={s}
                m={m}
                k={key}
                kind={sub.kind}
                dev={dev}
                first={i.first}
                last={i.last}
                out={out}
                slim={slim}
                picked={pick && !out ? pick.ids.includes(m.id) : undefined}
                going={pick?.out}
                seen={menu === `seen:${m.id}`}
                whole={!!u.long[m.id]}
                quoted={quoted(m.quote?.id)}
                plain={plain.has(m) || undefined}
                mark={mark}
                hit={hit === m.id}
                lit={lit === m.id}
                fresh={out ? out.at > opened : (known !== undefined && m.id > known) || undefined}
                branches={opens(m)}
                says={says && m.id !== root?.id}
                kept={(helper && !helper.assistant.ready && m.from_me && !["delivered", "canceled"].includes(m.state ?? "")) || undefined}
              />
            )
            return i === own && holds ? [row, <SentLine key="sent" h={helper!} is={out ? undefined : went} low={!ends} />] : row
          })}
          {foots}
        </div>
      </div>
      {far && (
        <button type="button" className="down is-pop state-layer focus-ring" aria-label={!below ? t("Jump to latest") : below === 1 ? t("1 new · Jump to latest") : t("{n} new · Jump to latest", { n: below })} onClick={() => glide(box.current!, "end", 360)}>
          <I of={ArrowDown} size={18} w={2} />
          {below > 0 && <em className="unread">{upTo99(below)}</em>}
        </button>
      )}
    </div>
  )
}
