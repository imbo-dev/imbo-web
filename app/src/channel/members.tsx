import { useRef, useState, type ReactNode } from "react"
import { Plus, Search } from "lucide-react"
import type { Conversation, MyAgent } from "@/data/contract"
import { contactOf, dataOf, groupOf, isMe, nameOf, nowOf, retryChannels, setListening } from "@/data/store"
import { t } from "@/i18n"
import { navigate, personPath } from "@/lib/router"
import { B, Bones, Failed, Fold, Ghost, Switch } from "@/ui/bits"
import { Person, Tile } from "@/ui/faces"
import { choices, Finder } from "@/ui/finder"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { attempt, closeSheet } from "@/ui/state"

/** The switch slides first, then its row goes over to the other part. */
const SLIDE_MS = 240
/** More rows than this and there is a box to look one up in. */
const MANY = 15
/** Sessions I switched off here, by group: one that listens in no channel leaves the group's list, and couldn't be switched on again. */
const quiet = new Set<string>()

type Row = { id: string; name: string; tool: string; avatar?: string; online: boolean; whose?: string; mine?: MyAgent }

/** Which sessions get what is said in a channel, with a switch for each of mine, and who is in it. */
export function Members({ s, dev, c }: View & { c: Conversation }) {
  const [slid, setSlid] = useState<Record<string, boolean>>({}), timers = useRef<Record<string, number>>({})
  const [at, setAt] = useState(c.id), [q, setQ] = useState(""), [adding, setAdding] = useState(false), [busy, setBusy] = useState<string>()
  if (at !== c.id) {
    setAt(c.id)
    setQ("")
    setAdding(false)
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
  const people = g.members.filter((m) => m.active), hears = (x: Row) => !!c.listening?.includes(x.id)
  const v = q.trim().toLowerCase(), hit = (...of: (string | undefined)[]) => !v || of.some((x) => x?.toLowerCase().includes(v))
  const found = rows.filter((x) => hit(x.name, x.whose)), who = people.filter((m) => hit(m.name))
  const online = (id: number) => (isMe(s, id) ? mine : (contactOf(s, id)?.sessions ?? l.data.sessions.filter((x) => x.account_id === id))).some((x) => x.online)
  const more = c.archived ? [] : choices(s, { only: ["mine"], skip: rows.map((x) => `s:${x.id}`) })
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
  const add = async (id: string) => {
    setBusy(id)
    await attempt(() => setListening(c.id, id.slice(2), true))
    setBusy(undefined)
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
  const part = (name: string, list: Row[], none?: string, plus?: ReactNode, under?: ReactNode) =>
    list.length || none
      ? [
          <h4 key={name} className="is-in" data-flip={name}>
            {name}
            <em>{list.length || ""}</em>
            {plus}
          </h4>,
          under,
          ...(list.length
            ? list.map(row)
            : [
                <p key="none" className="mem-none is-in">
                  {none}
                </p>,
              ]),
        ]
      : []
  const some = !!more[0]?.[1].length
  const plus = some && (
    <Ghost xs label={t("Have my sessions listen")} aria-expanded={adding} onClick={() => setAdding(!adding)}>
      <I of={Plus} size={15} />
    </Ghost>
  )
  const under = (
    <Fold key="add" open={adding && some}>
      <Finder groups={more} busy={busy} place={t("Search your sessions")} onPick={(id) => void add(id)} />
    </Fold>
  )
  return (
    <div className="mems">
      {rows.length + people.length > MANY && (
        <label className="well focus-ring is-field mem-q">
          <I of={Search} size={16} />
          <input placeholder={t("Find a session or person")} aria-label={t("Find a session or person")} value={q} autoComplete="off" spellCheck={false} onChange={(e) => setQ(e.target.value)} />
        </label>
      )}
      {[
        ...part(t("Listening"), found.filter((x) => x.online && hears(x)), v ? undefined : t("No session listens here. What you say is for people only."), plus, under),
        ...part(t("Not listening here"), found.filter((x) => x.online && !hears(x))),
        ...part(t("Offline"), found.filter((x) => !x.online)),
        ...(who.length
          ? [
              <h4 key="people" data-flip="people">
                {t("People")}
                <em>{who.length}</em>
              </h4>,
            ]
          : []),
        ...who.map((m) => {
          const all = (
            <>
              <Person s={s} id={m.id} name={m.name} size={size} online={online(m.id)} />
              <span className="mem-n">{m.name}</span>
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
      ]}
      {!!v && !found.length && !who.length && <p className="mem-none">{t("Nothing named “{word}”.", { word: q.trim() })}</p>}
    </div>
  )
}
