import { useMemo, useRef, useState, type ReactNode } from "react"
import { Hash, MessagesSquare, Plus, Search } from "lucide-react"
import { subOf } from "@/chat/subject"
import { chatsShown, conversationTitle, dataOf, type State } from "@/data/store"
import { t } from "@/i18n"
import { toolName } from "@/lib/format"
import { chatPath, navigate, personPath, sessionPath, talkPath } from "@/lib/router"
import { Avatar, TalkFace, Tile } from "@/ui/faces"
import { useTrap } from "@/ui/frame"
import { I } from "@/ui/icons"
import { openSheet, setUi } from "@/ui/state"

export const PALETTE_KEYS = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"

type Hit = { id: string; name: string; sub: string; face: ReactNode; go: () => void; at: string }
const MOST = 8
const RECENT = 6

/** Everything that can be gone to: my sessions, the channels, my chats, and contacts I have no chat with yet. */
function all(s: State): Hit[] {
  const chats = chatsShown(s), talked = new Set(chats.map((c) => c.peer?.id))
  const online = (id: number) => !!dataOf(s.contacts)?.find((p) => p.id === id)?.sessions.some((x) => x.online)
  return [
    ...(dataOf(s.agents) ?? []).map((a) => ({ id: `a:${a.id}`, name: a.title, sub: [a.project?.name, a.device_name, a.project ? undefined : toolName(a.tool)].filter(Boolean).join(" · "), face: <Tile of={a} tool={a.tool} size={28} off={!a.online} />, go: () => navigate(sessionPath(a.id)), at: a.last_message_at ?? a.state_at ?? "" })),
    ...(dataOf(s.groups) ?? []).flatMap((g) => {
      const inside = dataOf(s.channels[g.id] ?? { status: "loading" })
      return [...(inside?.channels.filter((c) => !c.archived) ?? []), ...(inside?.topics.filter((c) => c.state === "open") ?? [])].map((c) => ({
        id: `c:${c.id}`,
        name: conversationTitle(c),
        sub: g.name,
        face: (
          <span className="pal-i">
            <I of={c.kind === "topic" ? MessagesSquare : Hash} size={18} />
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

/** Goes anywhere by a few letters of its name; `q`: what is typed. */
export function Palette({ s, q }: { s: State; q: string }) {
  const box = useRef<HTMLDivElement>(null)
  useTrap(box)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- these are all it is made of
  const every = useMemo(() => all(s), [s.agents, s.groups, s.channels, s.conversations, s.contacts])
  const words = q.trim().toLowerCase()
  const hits = words ? every.filter((h) => `${h.name} ${h.sub}`.toLowerCase().includes(words)).sort((a, b) => Number(b.name.toLowerCase().startsWith(words)) - Number(a.name.toLowerCase().startsWith(words))).slice(0, MOST) : every.filter((h) => h.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, RECENT)
  const spot = words ? dataOf(s.agents)?.find((a) => a.project?.name.toLowerCase().includes(words)) : undefined
  const rows: { id: string; name: string; sub?: string; face: ReactNode; go: () => void }[] = [
    ...hits,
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
      name: t("Quick group"),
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
    <button key={r.id} id={`pal-${n}`} type="button" role="option" tabIndex={-1} aria-selected={n === i} className={`pal state-layer ${n === i ? "is-on" : ""}`} onPointerMove={() => n !== i && setAt({ of: q, i: n })} onClick={() => run(r)}>
      {r.face}
      <b>{r.name}</b>
      {r.sub && <small>{r.sub}</small>}
      {n === i && <kbd>↵</kbd>}
    </button>
  )
  return (
    <div className="scrim is-top" onPointerDown={(e) => e.target === e.currentTarget && setUi({ palette: null })}>
      <div ref={box} className="palette is-pop" role="dialog" aria-modal="true" aria-label={t("Jump to")} data-grow={`${q}/${hits.length}`} tabIndex={-1}>
        <label>
          <I of={Search} size={20} />
          <input
            value={q}
            placeholder={t("Jump to a session, person, channel or project")}
            aria-label={t("Search")}
            role="combobox"
            aria-expanded
            aria-controls="pal-list"
            aria-activedescendant={`pal-${i}`}
            autoComplete="off"
            onChange={(e) => setUi({ palette: e.target.value })}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return
              const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
              if (step) return e.preventDefault(), setAt({ of: q, i: (i + step + rows.length) % rows.length })
              if (e.key === "Enter") return e.preventDefault(), run(rows[i])
            }}
          />
          <kbd>esc</kbd>
        </label>
        <div className="pal-list" id="pal-list" role="listbox" aria-label={t("Jump to")}>
          {!words && hits.length > 0 && <h4>{t("Recent")}</h4>}
          {rows.slice(0, hits.length).map(row)}
          {words && !hits.length && <p className="mem-none">{t("No session, person or channel named “{word}”.", { word: q.trim() })}</p>}
          <h4>{t("Actions")}</h4>
          {rows.slice(hits.length).map((r, n) => row(r, n + hits.length))}
        </div>
      </div>
    </div>
  )
}
