import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Bell, BellOff, ChevronDown, ChevronRight, CircleMinus, Folder, MessageSquareDot, MessageSquareText, Pin, PinOff, Plus, Unplug } from "lucide-react"
import type { Conversation, MyAgent } from "@/data/contract"
import { conversationTitle, chatsShown, cutOff, dataOf, folderOf, foldSpot, isMe, markChatRead, nowOf, openingsShown, questionsOf, questionsTotal, removeChat, setChatPrefs, silenced, spotKey, stopped, titleFrom, waitsForMe, type Opening, type State } from "@/data/store"
import { t } from "@/i18n"
import { eventOf } from "@/lib/events"
import { shortWhen, since } from "@/lib/format"
import { chatPath, navigate, sessionPath, setPath } from "@/lib/router"
import { waitLine } from "@/lib/session-line"
import { gist } from "@/chat/message"
import { visible } from "@/lib/visible"
import { B, Cut, cut, Fold, Ghost, sideOf, Swap, Tabs, upTo99 } from "@/ui/bits"
import { AppTile, TalkFace, Tile } from "@/ui/faces"
import { glide } from "@/ui/glide"
import { useHold } from "@/ui/hold"
import { I } from "@/ui/icons"
import { attempt, openSheet, setUi, toast, toggleMenu, type Dev, type Ui } from "@/ui/state"
import { Said } from "@/ui/text"

// The two long lists (prototype/parts/5-lists.js): the chats, and my sessions under the folders they were opened in. A
// group's channels are channel/channels.tsx, the contacts people/.

type RowProps = { id: string; on?: boolean; face: ReactNode; title: string; time?: string; prev: ReactNode; right?: ReactNode; cls?: string; note?: string; onClick?: () => void; onMore?: (at: { x: number; y: number }) => void }
/** A name with what it says under it. `note`: what only its colour says. `onMore`: what a right click, or a finger that stays, opens. */
export const Row = ({ id, on, face, title, time, prev, right, cls = "", note, onClick, onMore }: RowProps) => (
  <button type="button" className={`row state-layer focus-ring ${on ? "is-on" : ""} ${cls}`} data-flip={id} aria-current={on ? "page" : undefined} aria-description={note} {...useHold(onClick, onMore)}>
    {face}
    <span className="row-main">
      <span className="row-line">
        <b>{title}</b>
        {time && <time>{time}</time>}
      </span>
      <span className="row-line">
        <span className="prev">{prev}</span>
        {right}
      </span>
    </span>
  </button>
)
// ── Chats ────────────────────────────────────────────────────────────────────

/** What can be done with a chat from the list, for me only (FLOW-CHAT-PREFS). */
export function chatActs(c: Conversation) {
  const unread = c.unread > 0 || !!c.marked_unread, off = silenced(c)
  return [
    { key: "pin", name: c.pinned ? t("Unpin") : t("Pin"), icon: c.pinned ? PinOff : Pin, run: () => void attempt(() => setChatPrefs(c.id, { pinned: !c.pinned })) },
    {
      key: "unread",
      name: unread ? t("Mark as read") : t("Mark as unread"),
      icon: unread ? MessageSquareText : MessageSquareDot,
      run: () => void attempt(() => (!unread ? setChatPrefs(c.id, { marked_unread: true }) : c.last ? markChatRead(c.id) : setChatPrefs(c.id, { marked_unread: false }))),
    },
    { key: "mute", name: off ? t("Unmute") : t("Mute"), icon: off ? Bell : BellOff, run: () => void attempt(() => setChatPrefs(c.id, { notify: off ? "all" : "none" })) },
    {
      key: "remove",
      name: t("Remove"),
      icon: CircleMinus,
      red: true,
      run: () => {
        removeChat(c.id)
        toast(t("{name} hidden until next message", { name: conversationTitle(c) }), "success", { name: t("Undo"), run: () => removeChat(c.id, false) })
      },
    },
  ]
}

function ChatRow({ s, c, dev, on }: { s: State; c: Conversation; dev: Dev; on: boolean }) {
  const { last } = c, muted = silenced(c), draft = on ? undefined : s.drafted[`c:${c.id}`]?.replace(/\s+/g, " ").trim()
  // Who said it: a session by its name, me, or in a huddle someone else. What the one I talk with says is theirs.
  const event = last && eventOf(s, last)
  const who = last && !event && (last.from.agent?.title ?? (isMe(s, last.from.account_id) ? t("You") : c.kind !== "direct" ? last.from.name : undefined))
  const says = event?.text ?? (last ? gist(last) : "")
  return (
    <Row
      id={`c:${c.id}`}
      on={on}
      cls={c.pinned ? "is-pinned" : ""}
      note={c.pinned ? t("Pinned") : undefined}
      face={<TalkFace s={s} c={c} size={dev === "p" ? 48 : 40} />}
      title={conversationTitle(c)}
      time={last && shortWhen(last.created_at)}
      prev={
        draft ? (
          <>
            <em>{t("Draft: ")}</em>
            <Said>{draft}</Said>
          </>
        ) : who ? (
          <Said>{t("{who}: {text}", { who: visible(who), text: says })}</Said>
        ) : (
          <Said>{says}</Said>
        )
      }
      right={
        <>
          {muted && <I of={BellOff} size={14} role="img" aria-hidden={false} aria-label={t("Muted")} />}
          {c.unread > 0 && !on ? <span className={`unread ${muted ? "is-muted" : ""}`}>{upTo99(c.unread)}</span> : c.marked_unread ? <span className="unread is-dot" aria-label={t("Unread")} /> : null}
        </>
      }
      onClick={() => navigate(chatPath(`c:${c.id}`))}
      onMore={(at) => (dev === "p" ? openSheet({ name: "chat", id: c.id }) : toggleMenu(`chat:${c.id}`, at))}
    />
  )
}
/** Pinned first, then the newest. `at`: the one open beside them. */
export const ChatRows = ({ s, dev, at }: { s: State; dev: Dev; at?: number }) => (
  <div className="rows">
    {chatsShown(s).map((c) => (
      <ChatRow key={c.id} s={s} c={c} dev={dev} on={at === c.id} />
    ))}
  </div>
)

// ── Sessions ─────────────────────────────────────────────────────────────────

/** The most sessions the server lists (API-014). */
const MOST = 200
/** When it last did something. */
const lastOf = (a: MyAgent) => a.state_at ?? a.last_message_at ?? a.last_online_at
const working = (s: State, a: MyAgent) => ["busy", "opening"].includes(nowOf(s, a))
/** How much it asks to be seen: 2 waits for me, 1 works or was just used, 0 idle. */
function weightOf(s: State, a: MyAgent) {
  if (waitsForMe(s, a)) return 2
  const now = nowOf(s, a)
  return now === "busy" || now === "opening" || ((now === "idle" || now === "unknown") && Date.now() - Date.parse(lastOf(a) ?? "") < 5 * 60_000) ? 1 : 0
}

type Spot = { key: string; folder: string; project?: { key: string; name: string }; computer: string; device: string | null; sessions: MyAgent[]; openings: Opening[] }
/** The folders my sessions were opened in, one on each computer, in the order their first session comes. */
function spotsOf(agents: MyAgent[]) {
  const all = new Map<string, Spot>()
  for (const a of agents) {
    const key = spotKey(a), was = all.get(key)
    if (was) was.sessions.push(a)
    else all.set(key, { key, folder: a.project?.name ?? t("No folder"), project: a.project ?? undefined, computer: a.device_name ?? t("Other computer"), device: a.device_id, sessions: [a], openings: [] })
  }
  return [...all.values()]
}

/** The folders with the sessions that aren't open yet, each on top of the folder it opens in. */
function withOpenings(s: State, spots: Spot[], openings: Opening[]) {
  for (const o of openings) {
    const folder = folderOf(s, o), was = spots.find((p) => p.device === o.device && (o.project ? p.project?.key === o.project : p.project?.name === folder))
    if (was) was.openings.push(o)
    else
      spots.unshift({
        key: `${o.device}/new/${o.folder ?? o.project ?? ""}`,
        folder: folder ?? t("No folder"),
        computer: dataOf(s.devices)?.find((d) => d.id === o.device)?.name ?? t("Other computer"),
        device: o.device,
        sessions: [],
        openings: [o],
      })
  }
  return spots
}

/**
 * The weights the list is drawn with: they only go up while it is read, so opening a session moves nothing. It is worked
 * out again when something new happens, or another view is picked (`why`).
 */
type Kept = { why: string; weights: Record<string, number>; order: string[] }
let left: Kept = { why: "", weights: {}, order: [] }
function useKept(s: State, agents: MyAgent[], why: string) {
  const [kept, setKept] = useState(left)
  const now = Object.fromEntries(agents.map((a) => [a.id, weightOf(s, a)]))
  let next = kept
  if (kept.why !== why || agents.some((a) => !(a.id in kept.weights) || now[a.id] > kept.weights[a.id])) {
    const top = (p: Spot) => Math.max(...p.sessions.map((a) => now[a.id]))
    next = { why, weights: now, order: spotsOf(agents).sort((a, b) => top(b) - top(a)).flatMap((p) => p.sessions.map((a) => a.id)) }
    setKept(next)
  }
  useEffect(() => void (left = next))
  return next
}
/** The sessions that are, or were while the list is read, the only one of their folder: they are listed, and stay so as others come. */
function useAlone(shown: Spot[], view: string) {
  const [kept, setKept] = useState<{ view: string; ids: string[] }>({ view, ids: [] })
  const was = kept.view === view ? kept.ids : []
  const come = shown.flatMap((p) => (p.sessions.length + p.openings.length === 1 ? p.sessions.map((a) => a.id) : [])).filter((id) => !was.includes(id))
  const ids = come.length ? [...was, ...come] : was
  if (kept.view !== view || come.length) setKept({ view, ids })
  return ids
}
/** Draws again every half minute: how long ago is in words. */
function useClock() {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(id)
  }, [])
}

function Session({ s, a, dev, on }: { s: State; a: MyAgent; dev: Dev; on: boolean }) {
  const now = nowOf(s, a), line = waitLine(s, a), at = lastOf(a), cut = cutOff(s, a)
  const when = now === "opening" ? t("Opening") : now === "off" && !cut ? t("Closed") : (cut || now === "idle") && line?.tone !== "asks" && at ? since(at) : ""
  return (
    <B cls={`ses ${on ? "is-on" : ""} ${line ? "has-prev" : ""}`} data-grow={line ? "prev" : ""} data-flip={a.id} aria-current={on ? "page" : undefined} onClick={() => navigate(sessionPath(a.id))}>
      <Tile of={a} tool={a.tool} size={dev === "p" ? 40 : 28} busy={working(s, a)} off={now === "off" && !cut} />
      <span className="ses-t">
        {a.title}
        {line && <span className={`prev ${line.tone === "stuck" ? "is-warn" : line.tone === "asks" ? "is-ask" : ""}`}>{line.tone === "said" ? <Said>{line.text}</Said> : line.text}</span>}
      </span>
      {a.unread > 0 && !on ? <span className="unread">{upTo99(a.unread)}</span> : <small>{when}</small>}
    </B>
  )
}

/** A session that isn't open yet, or didn't open: what was said to it is on its page. */
function Unopened({ s, o, dev, on }: { s: State; o: Opening; dev: Dev; on: boolean }) {
  const { id, state } = o.spawn!, computer = dataOf(s.devices)?.find((d) => d.id === o.device)?.name ?? t("that computer")
  const line = state === "asking" ? t("Awaiting approval on {on}", { on: computer }) : state === "failed" ? t("Couldn’t start") : undefined
  return (
    <B cls={`ses ${on ? "is-on" : ""} ${line ? "has-prev" : ""}`} data-grow={line ? "prev" : ""} data-flip={id} aria-current={on ? "page" : undefined} onClick={() => navigate(sessionPath(id))}>
      <Tile of={{ id }} tool={o.tool} size={dev === "p" ? 40 : 28} busy={!line} off={state === "failed"} />
      <span className="ses-t">
        {titleFrom(o.body) || t("A new session")}
        {line && <span className={`prev ${state === "failed" ? "is-warn" : "is-ask"}`}>{line}</span>}
      </span>
      {!line && <small>{t("Opening")}</small>}
    </B>
  )
}

/** A program that hands my sessions work has stopped for my OK. */
function Knock({ s }: { s: State }) {
  const n = questionsTotal(s), first = s.programs.find((p) => questionsOf(p) > 0)
  if (!first) return null
  return (
    <B cls="knock notice is-info is-in" data-flip="jobs" onClick={() => navigate(n === 1 ? setPath("programs", first.id) : setPath("programs"))}>
      <AppTile id={first.id} name={first.name} src={first.avatar_url} size={22} />
      {n > 1 ? <span>{t("Program approvals pending: {n}", { n })}</span> : <Cut name={first.name} say={(name) => t("{name} needs approval", { name })} />}
      <I of={ChevronRight} size={15} />
    </B>
  )
}

const VIEWS = ["all", "wait", "busy"] as const
/** What a folder that is folded away still says: how many messages in it I haven't read, but for those of the one that is open, and one for each other session that stopped. */
const newsOf = (s: State, p: Spot, at?: string) => p.sessions.reduce((n, a) => n + ((a.id === at ? 0 : a.unread) || +stopped(s, a)), 0)
/** Those that wait for me, work or were just used show, and the only one of a folder; the rest of each are one line that unfolds. A folder is folded away by its name. */
export function Directory({ s, u, dev, at }: { s: State; u: Ui; dev: Dev; at?: string }) {
  useClock()
  const all = useMemo(() => dataOf(s.agents) ?? [], [s.agents]), view = u.filter
  const newest = useMemo(() => all.reduce((to, a) => (a.last_message_at && a.last_message_at > to ? a.last_message_at : to), ""), [all])
  const { weights, order } = useKept(s, all, `${view} ${newest}`)
  const place = new Map(order.map((id, i) => [id, i]))
  const unopened = openingsShown(s).filter((o) => view === "all" || (view === "busy" && o.spawn!.state === "starting"))
  const spots = spotsOf(all.filter((a) => view === "all" || (view === "wait" ? weights[a.id] === 2 : working(s, a) || weights[a.id] === 1)).sort((a, b) => place.get(a.id)! - place.get(b.id)!))
  const shown = withOpenings(s, spots, unopened), alone = useAlone(shown, view)
  const box = useRef<HTMLDivElement>(null)
  // Come from the finder, the row that is open is in sight.
  useLayoutEffect(() => {
    const el = box.current?.querySelector(".ses.is-on"), sc = box.current?.parentElement
    if (!el || !sc || el.closest("[inert]")) return
    const a = el.getBoundingClientRect(), b = sc.getBoundingClientRect()
    if (a.bottom > b.bottom - 8 || a.top < b.top) glide(sc, sc.scrollTop + a.top - b.top - b.height / 3)
  }, [at])
  const line = (a: MyAgent) => <Session key={a.id} s={s} a={a} dev={dev} on={at === a.id} />
  return (
    <div className="dir" ref={box}>
      <Tabs
        label={t("Filter")}
        value={view}
        pick={(filter) => setUi({ filter })}
        options={[
          ["all", t("All"), all.length + openingsShown(s).length],
          ["wait", t("Awaiting reply|tab"), all.filter((a) => waitsForMe(s, a)).length],
          ["busy", t("Busy"), all.filter((a) => nowOf(s, a) === "busy").length],
        ]}
      />
      {view !== "busy" && <Knock s={s} />}
      <Swap k={view} how={dev === "p" ? cut : sideOf(...VIEWS)}>
        {!shown.length && <p className="mem-none">{view === "wait" ? t("No pending replies") : t("No busy sessions")}</p>}
        {shown.map((p) => {
          const lively = view === "all" ? p.sessions.filter((a) => a.id === at || weights[a.id] > 0 || alone.includes(a.id)) : p.sessions
          const rest = p.sessions.filter((a) => !lively.includes(a)), open = s.spots.more.includes(p.key)
          const sure = !rest.some((a) => nowOf(s, a) === "unknown")
          const lost = dataOf(s.devices)?.find((d) => d.id === p.device)?.online === false
          // Looking for those that wait or work, none is hidden.
          const shut = view === "all" && s.spots.shut.includes(p.key), n = p.sessions.length + p.openings.length, news = shut ? newsOf(s, p, at) : 0
          const title = (
            <>
              <span className="proj-a">{view === "all" && <I of={ChevronDown} size={14} />}</span>
              <I of={Folder} size={15} />
              <b title={p.folder}>{p.folder}</b>
              {lost ? (
                <span className="is-warn" title={p.computer}>
                  <I of={Unplug} size={13} /> {t("Computer offline|computer")}
                </span>
              ) : (
                <span title={p.computer}>{p.computer}</span>
              )}
              {shut && (
                <small className="num is-in" aria-label={t("{n} sessions", { n })}>
                  {n}
                </small>
              )}
              {news > 0 && <em className="unread is-in">{upTo99(news)}</em>}
            </>
          )
          return (
            <section key={p.key} className="proj">
              <header data-flip={p.key}>
                {view === "all" ? (
                  <button type="button" className="proj-t focus-ring" aria-expanded={!shut} onClick={() => foldSpot("shut", p.key)}>
                    {title}
                  </button>
                ) : (
                  <div className="proj-t">{title}</div>
                )}
                <Ghost xs label={t("New session in {folder}", { folder: p.folder })} onClick={() => openSheet({ name: "new-session", device: p.device ?? undefined, project: p.project })}>
                  <I of={Plus} size={15} />
                </Ghost>
              </header>
              <Fold open={!shut}>
                {p.openings.map((o) => (
                  <Unopened key={o.spawn!.id} s={s} o={o} dev={dev} on={at === o.spawn!.id} />
                ))}
                {lively.map(line)}
                {rest.length > 0 && (
                  <>
                    <Fold open={open}>{rest.map(line)}</Fold>
                    <B cls="fold" data-flip={`fold:${p.key}`} aria-expanded={open} onClick={() => foldSpot("more", p.key)}>
                      <I of={ChevronRight} size={14} />
                      {open ? (sure ? t("Hide idle sessions") : t("Show less")) : sure ? t("{n} more idle", { n: rest.length }) : t("{n} more", { n: rest.length })}
                    </B>
                  </>
                )}
              </Fold>
            </section>
          )
        })}
        {all.length >= MOST && view === "all" && <p className="mem-none">{t("Last {n} sessions", { n: MOST })}</p>}
      </Swap>
    </div>
  )
}
