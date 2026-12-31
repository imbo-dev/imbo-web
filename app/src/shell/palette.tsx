import { useMemo, useRef, useState, type ReactNode } from "react"
import { ChevronLeft, ConciergeBell, MessagesSquare, Plus, Search } from "lucide-react"
import { HOMES, homeOf } from "@/assistants/homes"
import { connectPath, goConnect, metOf, openOf } from "@/assistants/steps"
import { subOf } from "@/chat/subject"
import { chatsShown, conversationTitle, dataOf, nowOf, type State } from "@/data/store"
import { t } from "@/i18n"
import { toolName } from "@/lib/format"
import { chatPath, navigate, personPath, sessionPath, talkPath } from "@/lib/router"
import { Head } from "@/sign/cast"
import { B } from "@/ui/bits"
import { Avatar, HomeMark, MateFace, TalkFace, Tile } from "@/ui/faces"
import { useTrap } from "@/ui/frame"
import { ChannelMark, I } from "@/ui/icons"
import { openSheet, setUi, type Dev } from "@/ui/state"

export const PALETTE_KEYS = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"

/** `also`: found by this too, without showing it. */
type Hit = { id: string; name: string; sub: string; also?: string; face: ReactNode; go: () => void; at: string }
const MOST = 8
const RECENT = 6

/** Everything that can be gone to: my assistants and sessions, the channels, my chats, and contacts I have no chat with yet. */
function all(s: State): Hit[] {
  const chats = chatsShown(s), talked = new Set(chats.map((c) => c.peer?.id))
  const online = (id: number) => !!dataOf(s.contacts)?.find((p) => p.id === id)?.sessions.some((x) => x.online)
  return [
    ...metOf(s).map((h) => ({ id: `h:${h.id}`, name: h.title, sub: t(homeOf(h.tool)!.sub), also: homeOf(h.tool)!.mate, face: <MateFace of={h} size={28} />, go: () => navigate(sessionPath(h.id)), at: h.last_message_at ?? h.assistant.ready_at ?? "" })),
    ...(dataOf(s.agents) ?? []).map((a) => ({ id: `a:${a.id}`, name: a.title, sub: [a.project?.name, a.device_name, a.project ? undefined : toolName(a.tool)].filter(Boolean).join(" · "), also: toolName(a.tool), face: <Tile of={a} tool={a.tool} size={28} busy={nowOf(s, a) === "busy"} off={!a.online} />, go: () => navigate(sessionPath(a.id)), at: a.last_message_at ?? a.state_at ?? "" })),
    ...(dataOf(s.groups) ?? []).flatMap((g) => {
      const inside = dataOf(s.channels[g.id] ?? { status: "loading" })
      return [...(inside?.channels.filter((c) => !c.archived) ?? []), ...(inside?.topics.filter((c) => c.state === "open") ?? [])].map((c) => ({
        id: `c:${c.id}`,
        name: conversationTitle(c),
        sub: g.name,
        face: (
          <span className="pal-i">
            <I of={c.kind === "topic" ? MessagesSquare : ChannelMark} size={18} />
          </span>
        ),
        go: () => navigate(talkPath(c)),
        at: c.last?.created_at ?? "",
      }))
    }),
    ...chats.map((c) => ({ id: `c:${c.id}`, name: conversationTitle(c), sub: subOf(s, c), face: <TalkFace s={s} c={c} size={28} />, go: () => navigate(chatPath(`c:${c.id}`)), at: c.last?.created_at ?? "" })),
    ...(dataOf(s.contacts) ?? []).filter((p) => !talked.has(p.id)).map((p) => ({ id: `p:${p.id}`, name: p.name, sub: t("Contacts"), face: <Avatar name={p.name} src={p.avatar_url} size={28} online={online(p.id)} />, go: () => navigate(personPath(p.id)), at: "" })),
  ]
}

/** Those I don't have, by the first letters of their names or of the word for them all. Until my assistants are known, nobody can say which those are. */
function toConnect(s: State, words: string) {
  if (words.length < 2 || s.agents.status !== "ready") return []
  const starts = (x?: string) => !!x?.toLowerCase().startsWith(words)
  return [
    ...HOMES.filter((home) => !metOf(s).some((h) => h.tool === home.tool) && (starts(home.mate) || (home.web && starts(home.app)))).map((home) => ({ id: `tie/${home.path}`, name: t(home.link), sub: t(home.what), face: <HomeMark home={home} />, go: () => goConnect(openOf(s, home) ?? home) })),
    ...(starts(t("Assistants")) ? [{ id: "tie", name: t("Connect an assistant"), sub: HOMES.map((x) => x.mate).join(t(", ")), face: <I of={ConciergeBell} size={18} />, go: () => navigate(connectPath()) }] : []),
  ].map((r) => ({ ...r, face: <span className="pal-i">{r.face}</span> }))
}

/** Goes anywhere by a few letters of its name; `q`: what is typed. On a phone it is a page. */
export function Palette({ s, q, dev }: { s: State; q: string; dev: Dev }) {
  const box = useRef<HTMLDivElement>(null)
  useTrap(box)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- these are all it is made of
  const every = useMemo(() => all(s), [s.helpers, s.agents, s.groups, s.channels, s.conversations, s.contacts])
  const words = q.trim().toLowerCase()
  const hits = words ? every.filter((h) => `${h.name} ${h.sub} ${h.also ?? ""}`.toLowerCase().includes(words)).sort((a, b) => Number(b.name.toLowerCase().startsWith(words)) - Number(a.name.toLowerCase().startsWith(words))).slice(0, MOST) : every.filter((h) => h.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, RECENT)
  const spot = words ? dataOf(s.agents)?.find((a) => a.project?.name.toLowerCase().includes(words)) : undefined
  const ties = toConnect(s, words)
  const rows: { id: string; name: string; sub?: string; face: ReactNode; go: () => void }[] = [
    ...hits,
    ...ties,
    {
      id: "new",
      name: spot?.project ? t("New session in {folder}", { folder: spot.project.name }) : t("New session"),
      face: (
        <span className="pal-i">
          <I of={Plus} size={18} />
        </span>
      ),
      go: () => openSheet({ name: "new-session", device: spot?.device_id ?? undefined, project: spot?.project ?? undefined }),
    },
    {
      id: "temp",
      name: t("New huddle"),
      face: (
        <span className="pal-i">
          <I of={MessagesSquare} size={18} />
        </span>
      ),
      go: () => openSheet({ name: "temp" }),
    },
  ]
  const [at, setAt] = useState({ of: q, i: 0 }), i = at.of === q ? Math.min(at.i, rows.length - 1) : 0
  const run = (r: (typeof rows)[number]) => (setUi({ palette: null }), r.go())
  const row = (r: (typeof rows)[number], n: number) => (
    <button key={r.id} id={`pal-${n}`} type="button" role="option" tabIndex={-1} aria-selected={n === i} className={`pal state-layer ${dev === "d" && n === i ? "is-on" : ""}`} onPointerMove={() => n !== i && setAt({ of: q, i: n })} onClick={() => run(r)}>
      {r.face}
      <b>{r.name}</b>
      {r.sub && <small>{r.sub}</small>}
      {dev === "d" && n === i && <kbd>↵</kbd>}
    </button>
  )
  const shut = () => setUi({ palette: null })
  const input = (
    <input
      value={q}
      placeholder={t("Sessions, people, channels, projects")}
      aria-label={t("Search")}
      role="combobox"
      aria-expanded
      aria-controls="pal-list"
      aria-activedescendant={`pal-${i}`}
      autoComplete="off"
      enterKeyHint="go"
      autoFocus={dev === "p"}
      data-first
      onChange={(e) => setUi({ palette: e.target.value })}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || e.keyCode === 229) return
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
        if (step) return e.preventDefault(), setAt({ of: q, i: (i + step + rows.length) % rows.length })
        if (e.key === "Enter") return e.preventDefault(), run(rows[i])
      }}
    />
  )
  const list = (
    <div className="pal-list" id="pal-list" role="listbox" aria-label={t("Jump to")}>
      {!words && hits.length > 0 && <h4>{t("Recent")}</h4>}
      {rows.slice(0, hits.length).map(row)}
      {words && !hits.length && !ties.length && (
        <div className="no-hit is-in">
          <Head who="w" face="lost" size={60} />
          <p className="mem-none">{t("No results for “{word}”", { word: q.trim() })}</p>
        </div>
      )}
      <h4>{t("Actions")}</h4>
      {rows.slice(hits.length).map((r, n) => row(r, n + hits.length))}
    </div>
  )
  if (dev === "p")
    return (
      <div className="palette is-page" ref={box}>
        <header className="ph is-chat">
          <B cls="back" aria-label={t("Back")} onClick={shut}>
            <I of={ChevronLeft} size={26} />
          </B>
          <label className="well focus-ring is-field">
            <I of={Search} size={18} />
            {input}
          </label>
        </header>
        <div className="pscroll">{list}</div>
      </div>
    )
  return (
    <div className="scrim is-top" onPointerDown={(e) => e.target === e.currentTarget && shut()}>
      <div ref={box} className="palette is-pop" role="dialog" aria-modal="true" aria-label={t("Jump to")} data-grow={`${q}/${hits.length}`} tabIndex={-1}>
        <label>
          <I of={Search} size={20} />
          {input}
          <kbd>esc</kbd>
        </label>
        {list}
      </div>
    </div>
  )
}
