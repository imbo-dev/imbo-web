import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { Search, X } from "lucide-react"
import type { Conversation, MyAgent } from "@/data/contract"
import { dataOf, groupOf, isBlocked, isMe, nowOf, seersOf, spotKey, waitsForMe, type State } from "@/data/store"
import { t } from "@/i18n"
import { Head } from "@/sign/cast"
import { B, onArrows, Tick, useHeight } from "./bits"
import { Avatar, Tile } from "./faces"
import { I } from "./icons"
import { useDev } from "./state"

// Picking sessions and people (prototype/parts/6-pick.js): one box to search in, the picked ones in it, the list under it.
// Where there are both, each has a cell of its own and one is looked at a time (RULE-PICK-001).

/** `id`: `s:` and a session's, `p:` and an account's, or whatever the list is of. `off`: why it can't be picked. */
export type Choice = { id: string; name: string; sub?: string; face: (size: number) => ReactNode; off?: string }
/** `at`: the computer a folder is on, beside its name; its rows don't say what else they are then. */
export type Rows = [title: string, rows: Choice[], at?: string]
export type Part = { id: string; name: string; groups: Rows[] }

const rank = (s: State, a: MyAgent) => (waitsForMe(s, a) ? 0 : nowOf(s, a) === "busy" ? 1 : 2)
const reachable = (a: MyAgent) => a.online || !!a.wakeable
/** My sessions by the folder they were opened in, with its computer: those with one that waits for me first, as in the list of sessions. */
export function folders(s: State, row: (a: MyAgent) => Choice, keep = reachable): Rows[] {
  const all = new Map<string, MyAgent[]>()
  for (const a of dataOf(s.agents) ?? []) if (keep(a)) all.set(spotKey(a), [...(all.get(spotKey(a)) ?? []), a])
  const top = (l: MyAgent[]) => Math.min(...l.map((a) => rank(s, a)))
  return [...all.values()].sort((a, b) => top(a) - top(b)).map((l) => [l[0].project?.name ?? t("No folder"), l.map(row), l[0].device_name ?? t("Other computer")])
}
/** Sessions, mine and then others', and people; for a topic of a group (`topic`) only those who can see it. `off`: why one can't be picked. */
export function choices(s: State, { topic, only, off }: { topic?: Conversation; only?: "mine" | "people"; off?: (id: string) => string | undefined } = {}): Part[] {
  const group = topic?.group
  const who = (topic && group !== undefined && groupOf(s, group) ? seersOf(s, topic) : (dataOf(s.contacts) ?? [])).filter((p) => p.active !== false && !isMe(s, p.id) && !isBlocked(s, p.id))
  const asked = (x: Choice): Choice => ({ ...x, off: off?.(x.id) })
  // A group's own list of its people doesn't say which of their sessions are online; the one of its channels does.
  const away = new Set((group !== undefined && dataOf(s.channels[group] ?? { status: "loading" })?.sessions.filter((x) => !x.online).map((x) => x.id)) || [])
  const theirs = who.flatMap((p) => p.sessions.filter((x) => (!("online" in x) || x.online) && !away.has(x.id!)).map((x) => asked({ id: `s:${x.id}`, name: x.title, sub: p.name, face: (n) => <Tile of={x} tool={x.tool} size={n} /> })))
  const mine = () => folders(s, (a) => asked({ id: `s:${a.id}`, name: a.title, sub: a.project?.name ?? a.device_name ?? undefined, face: (n) => <Tile of={a} tool={a.tool} size={n} /> }), (a) => reachable(a) || !!off?.(`s:${a.id}`))
  return [
    ...(only === "people" ? [] : [{ id: "sessions", name: t("Sessions"), groups: only ? mine() : [...mine(), [t("Other people's sessions"), theirs] as Rows] }]),
    ...(only === "mine" ? [] : [{ id: "people", name: t("People"), groups: [["", who.map((p) => asked({ id: `p:${p.id}`, name: p.name, face: (n) => <Avatar name={p.name} src={p.avatar_url} size={n} /> }))] as Rows] }]),
  ]
}
/** What `picked` has in it, as the server takes it. */
export const split = (picked: string[]) => ({ sessions: picked.filter((x) => x.startsWith("s:")).map((x) => x.slice(2)), accounts: picked.filter((x) => x.startsWith("p:")).map((x) => Number(x.slice(2))) })
export const flip = <T,>(l: T[], x: T) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x])

const rowsOf = (groups: Rows[]) => groups.flatMap(([, l]) => l)
/** They stay in the order they were first listed in: a session that starts to work moves nothing under the pointer. */
function useOrder() {
  const [seen] = useState(() => new Map<string, number>())
  return <T,>(l: T[], key: (x: T) => string) => {
    for (const x of l) if (!seen.has(key(x))) seen.set(key(x), seen.size)
    return l.toSorted((a, b) => seen.get(key(a))! - seen.get(key(b))!)
  }
}

type FinderProps = { parts: Part[]; picked: string[]; onPick: (id: string) => void; chips?: boolean; place: string; none?: string; first?: string; miss?: string }
/** `chips`: the picked ones stand in the box, too. `none`: there is nothing to pick. `first`: looked for already. `miss`: where the list has room, what else is said when nothing is found. */
export function Finder({ parts, picked, onPick, chips = true, place, none = t("Everyone you can bring in is already here."), first = "", miss }: FinderProps) {
  const [q, setQ] = useState(first), [at, setAt] = useState<string>(), phone = useDev() === "p", held = useOrder()
  const box = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null)
  const v = q.trim().toLowerCase(), size = phone ? 32 : 24
  // Every cell is looked through, and its number says how many it has; the one that has none gives way to one that has.
  const cells = parts
    .map(({ id, name, groups }) => {
      const all = held(groups, ([title, , at]) => `${id}/${title}/${at}`).map(([title, l, at]): Rows => [title, held(l, (x) => `${id}/${x.id}`), at])
      const hit = all.map(([title, l, at]): Rows => [title, v ? l.filter((x) => `${x.name} ${x.sub ?? ""} ${at === undefined ? "" : `${title} ${at}`}`.toLowerCase().includes(v)) : l, at]).filter(([, l]) => l.length)
      const free = rowsOf(all).filter((x) => !x.off).length
      return { id, name, hit, any: rowsOf(all).length > 0, free, n: v ? rowsOf(hit).length : free }
    })
    .filter((x) => x.any)
  const home = cells.find((x) => x.id === at) ?? cells[0], now = v && !home?.n ? (cells.find((x) => x.n) ?? home) : home
  const can = rowsOf(now?.hit ?? []).filter((x) => !x.off), aim = v ? can[0] : undefined
  const names = new Map(parts.flatMap((p) => rowsOf(p.groups)).map((x) => [x.id, x.name]))
  const take = (id: string) => (onPick(id), setQ(""))
  useHeight(box)
  useLayoutEffect(() => void (list.current!.scrollTop = 0), [now?.id, v])
  /** Down from the box into the list, and through it. */
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing || !["ArrowDown", "ArrowUp"].includes(e.key)) return
    const rows = [...list.current!.querySelectorAll<HTMLElement>(".pk:not(:disabled)")], i = rows.indexOf(document.activeElement as HTMLElement) + (e.key === "ArrowDown" ? 1 : -1)
    e.preventDefault()
    e.stopPropagation()
    if (i < 0) field.current?.focus()
    else rows[Math.min(i, rows.length - 1)]?.focus()
  }
  const inBox = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    const step = e.altKey && cells.length > 1 && { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (step) {
      const open = cells.filter((x) => !v || x.n)
      e.preventDefault()
      setAt(open[(open.indexOf(now) + step + open.length) % open.length].id)
    } else if (e.key === "Enter") {
      e.preventDefault()
      if (aim) take(aim.id)
    } else if (e.key === "Backspace" && !q && chips && picked.length) onPick(picked.at(-1)!)
  }
  const missed = <p className="mem-none">{v ? t("Nothing named “{word}”.", { word: q.trim() }) : none}</p>
  return (
    <div className="finder" ref={box} onKeyDown={onKey}>
      <label className="well focus-ring is-field">
        <I of={Search} size={16} />
        {chips &&
          picked.map((id) => {
            const name = names.get(id)
            return (
              name !== undefined && (
                <span className="got is-in" key={id}>
                  <span>{name}</span>
                  <button type="button" className="focus-ring" aria-label={t("Remove {name}", { name })} onClick={(e) => (e.preventDefault(), onPick(id))}>
                    <I of={X} size={12} w={2.5} />
                  </button>
                </span>
              )
            )
          })}
        <input ref={field} data-first="" placeholder={chips && picked.length ? t("Add another") : place} aria-label={place} value={q} autoComplete="off" spellCheck={false} onChange={(e) => setQ(e.target.value)} onKeyDown={inBox} />
      </label>
      {cells.length > 1 && (
        <div className="tabs is-flat is-cells" role="radiogroup" aria-label={t("Which list")} onKeyDown={(e) => ["ArrowLeft", "ArrowRight"].includes(e.key) && onArrows(e)}>
          {cells.map((x) => (
            <B key={x.id} role="radio" aria-checked={x === now} aria-label={t("{what}, {n}", { what: x.name, n: x.n })} tabIndex={x === now ? 0 : -1} disabled={!!v && !x.n && x !== now} onClick={() => setAt(x.id)}>
              <span className="tab-n" data-name={x.name}>
                {x.name}
              </span>
              <em style={{ minWidth: `${String(x.free).length}ch` }}>{x.n}</em>
            </B>
          ))}
          <span className="sr" role="status">
            {now && t("{what}, {n}", { what: now.name, n: now.n })}
          </span>
        </div>
      )}
      <div className="finder-l" ref={list}>
        {now?.hit.flatMap(([title, l, at], i) => [
          title && (parts.length > 1 || now.hit.length > 1 || at) && (
            <h4 key={`${title}/${at}/${i}`}>
              <span>{title}</span>
              {at && <em>{at}</em>}
            </h4>
          ),
          ...l.map((x) => {
            const on = picked.includes(x.id)
            return (
              <B key={x.id} cls={`pk ${x === aim ? "is-aim" : ""}`} role="checkbox" aria-checked={on} disabled={!!x.off} onClick={() => take(x.id)}>
                {x.face(size)}
                <b>{x.name}</b>
                <small>{!x.off && !at && x.sub}</small>
                {x.off ? <small className="pk-off">{x.off}</small> : <Tick on={on} />}
              </B>
            )
          }),
        ])}
        {!now?.hit.length &&
          (v && miss !== undefined ? (
            <div className="no-hit">
              <Head who="w" face="lost" size={60} />
              {missed}
              {miss && <p className="mem-none">{miss}</p>}
            </div>
          ) : (
            missed
          ))}
      </div>
    </div>
  )
}
