import { useRef, useState } from "react"
import { Pencil, Plus, Search } from "lucide-react"
import type { Conversation, MyAgent } from "@/data/contract"
import { canBring, contactOf, dataOf, groupOf, iRun, isMe, nameOf, nowOf, retryChannels, runsIt, seersIn, setListening, takesViewers } from "@/data/store"
import { t } from "@/i18n"
import { navigate, personPath } from "@/lib/router"
import { B, Bones, Failed, Ghost, Switch } from "@/ui/bits"
import { Person, Tile } from "@/ui/faces"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { attempt, closeSheet, openSheet } from "@/ui/state"

/** The switch slides first, then its row goes over to the other part. */
const SLIDE_MS = 240
/** More rows than this and there is a box to look one up in. */
const MANY = 15
/** Sessions I switched off here, by group: one that listens in no channel leaves the group's list, and couldn't be switched on again. */
const quiet = new Set<string>()

type Row = { id: string; name: string; tool: string; avatar?: string; online: boolean; whose?: string; mine?: MyAgent }

/** Which sessions get what is said in a channel, with a switch for each of mine, and who can see it. First the way to bring in more of mine. */
export function Members({ s, dev, c }: View & { c: Conversation }) {
  const [slid, setSlid] = useState<Record<string, boolean>>({}), timers = useRef<Record<string, number>>({})
  const [at, setAt] = useState(c.id), [q, setQ] = useState("")
  if (at !== c.id) {
    setAt(c.id)
    setQ("")
  }
  const g = groupOf(s, c.group!), l = s.channels[c.group!] ?? { status: "loading" }
  if (l.status === "error") return <div className="mems"><Failed why={l.error.message} again={() => retryChannels(c.group!)} /></div>
  if (!g || l.status === "loading") return <Bones kind="list" n={6} />

  const mine = dataOf(s.agents) ?? [], here = new Set([...l.data.sessions, ...g.my_sessions].map((x) => x.id).concat(c.listening ?? []))
  const rows: Row[] = [
    ...mine.filter((a) => here.has(a.id) || quiet.has(`${g.id}:${a.id}`)).map((a) => ({ id: a.id, name: a.title, tool: a.tool, avatar: a.avatar, online: a.online, mine: a })),
    ...l.data.sessions
      .filter((x) => !mine.some((a) => a.id === x.id))
      .map((x) => ({ id: x.id, name: x.title, tool: x.tool, avatar: x.avatar, online: x.online, whose: isMe(s, x.account_id) ? undefined : nameOf(s, x.account_id) })),
  ]
  const people = seersIn(g, c.viewers).filter((m) => m.active), hears = (x: Row) => !!c.listening?.includes(x.id)
  const v = q.trim().toLowerCase(), hit = (...of: (string | undefined)[]) => !v || of.some((x) => x?.toLowerCase().includes(v))
  const found = rows.filter((x) => hit(x.name, x.whose)), who = people.filter((m) => hit(m.name))
  const online = (id: number) => (contactOf(s, id)?.sessions ?? l.data.sessions.filter((x) => x.account_id === id)).some((x) => x.online)
  const size = dev === "p" ? 36 : 28

  const flip = (x: Row) => {
    const on = !hears(x), { [x.id]: _, ...rest } = slid
    clearTimeout(timers.current[x.id])
    // Pressed again before it went over: it stays.
    if (x.id in slid) return setSlid(rest)
    setSlid({ ...slid, [x.id]: on })
    timers.current[x.id] = window.setTimeout(() => {
      if (!on) quiet.add(`${g.id}:${x.id}`)
      void attempt(() => {
        const done = setListening(c.id, x.id, on)
        setSlid(({ [x.id]: _, ...rest }) => rest)
        return done
      })
    }, SLIDE_MS)
  }

  const row = (x: Row) => (
    <div key={x.id} className={`mem ${x.online && hears(x) ? "" : "is-dim"}`} data-flip={x.id}>
      <Tile of={x} tool={x.tool} size={size} busy={!!x.mine && nowOf(s, x.mine) === "busy"} off={!x.online} />
      <span className="mem-n" title={x.whose ? `${x.name} · ${x.whose}` : x.name}>
        {x.name}
      </span>
      {x.mine && x.online && !c.archived && (
        <span data-hear="">
          <Switch on={slid[x.id] ?? hears(x)} label={t("{name} listens here", { name: x.name })} onClick={() => flip(x)} />
        </span>
      )}
    </div>
  )
  const part = (name: string, list: Row[], none?: string) =>
    list.length || none
      ? [
          <h4 key={name} className="is-in" data-flip={name}>
            {name}
            <em>{list.length || ""}</em>
          </h4>,
          ...(list.length
            ? list.map(row)
            : [
                <p key="none" className="mem-none is-in">
                  {none}
                </p>,
              ]),
        ]
      : []
  return (
    <div className="mems">
      {rows.length + people.length > MANY && (
        <label className="well focus-ring is-field mem-q">
          <I of={Search} size={16} />
          <input placeholder={t("Search sessions or people")} aria-label={t("Search sessions or people")} value={q} autoComplete="off" spellCheck={false} onChange={(e) => setQ(e.target.value)} />
        </label>
      )}
      {canBring(s, c) && (
        <B cls="mem is-add" data-flip="add" onClick={() => openSheet({ name: "bring", id: c.id, back: { name: "hears", id: c.id } })}>
          <span className="mem-add">
            <I of={Plus} size={dev === "p" ? 20 : 16} w={2.25} />
          </span>
          <span className="mem-n">{t("Bring in sessions")}</span>
        </B>
      )}
      {[
        ...part(t("Listening"), found.filter((x) => x.online && hears(x)), v ? undefined : t("No session listens here. What you say is for people only.")),
        ...part(t("Not listening here"), found.filter((x) => x.online && !hears(x))),
        ...part(t("Offline"), found.filter((x) => !x.online)),
        ...(who.length
          ? [
              <h4 key="people" data-flip="people">
                {c.viewers ? t("Who can see it") : t("People")}
                <em>{who.length}</em>
                {c.viewers && iRun(s, g) && takesViewers(s, g.id) && (
                  <Ghost label={t("Change who can see it")} onClick={() => openSheet({ name: "channel", group: g.id, id: c.id, seen: "alone", back: dev === "p" ? { name: "hears", id: c.id } : undefined })}>
                    <I of={Pencil} size={16} />
                  </Ghost>
                )}
              </h4>,
            ]
          : []),
        ...who.map((m) => {
          const all = (
            <>
              <Person s={s} id={m.id} name={m.name} size={size} online={!isMe(s, m.id) && online(m.id)} />
              <span className="mem-n">{m.name}</span>
              {c.viewers && runsIt(g, m) && <em className="role">{g.owner?.id === m.id ? t("Owner") : t("Admin")}</em>}
            </>
          )
          return isMe(s, m.id) ? (
            <div key={m.id} className="mem" data-flip={`p:${m.id}`} title={m.name}>
              {all}
            </div>
          ) : (
            <B key={m.id} cls="mem" data-flip={`p:${m.id}`} title={m.name} onClick={() => (closeSheet(), navigate(personPath(m.id)))}>
              {all}
            </B>
          )
        }),
        ...(c.viewers && !v && people.length < g.members.filter((m) => m.active).length ? [<p key="only" className="mem-none" data-flip="only">{t("Nobody else in the group can see this channel.")}</p>] : []),
      ]}
      {!!v && !found.length && !who.length && <p className="mem-none">{t("Nothing named “{word}”.", { word: q.trim() })}</p>}
    </div>
  )
}
