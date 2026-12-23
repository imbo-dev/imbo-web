import { useRef, useState, type ReactNode } from "react"
import { Search, X } from "lucide-react"
import type { MyAgent } from "@/data/contract"
import { dataOf, groupOf, isBlocked, isMe, nowOf, waitsForMe, type State } from "@/data/store"
import { t } from "@/i18n"
import { B, Tick, useHeight } from "./bits"
import { Avatar, Tile } from "./faces"
import { I } from "./icons"
import { useDev } from "./state"

// Picking sessions and people (prototype/parts/6-pick.js): one box to search in, the picked ones in it, the list under it.

/** `id`: `s:` and a session's, `p:` and an account's, or whatever the list is of. `off`: why it can't be picked. */
export type Choice = { id: string; name: string; sub?: string; face: (size: number) => ReactNode; off?: string }
export type Choices = [title: string, rows: Choice[]][]

const rank = (s: State, a: MyAgent) => (waitsForMe(s, a) ? 0 : nowOf(s, a) === "busy" ? 1 : 2)
type Of = "mine" | "theirs" | "people"
/** My sessions, others' sessions, people; in a group (`group`) only those of it. `skip`: ids already there. */
export function choices(s: State, { group, only = ["mine", "theirs", "people"], skip = [] }: { group?: number; only?: Of[]; skip?: string[] } = {}): Choices {
  const g = group === undefined ? undefined : groupOf(s, group)
  const who = (g ? g.members : (dataOf(s.contacts) ?? [])).filter((p) => p.active !== false && !isMe(s, p.id) && !isBlocked(s, p.id))
  const parts: Record<Of, [string, Choice[]]> = {
    mine: [
      t("Your sessions"),
      (dataOf(s.agents) ?? [])
        .filter((a) => a.online || a.wakeable)
        .sort((a, b) => rank(s, a) - rank(s, b))
        .map((a) => ({ id: `s:${a.id}`, name: a.title, sub: a.project?.name ?? a.device_name, face: (n) => <Tile of={a} tool={a.tool} size={n} /> })),
    ],
    theirs: [
      t("Other people's sessions"),
      who.flatMap((p) => p.sessions.filter((x) => !("online" in x) || x.online).map((x): Choice => ({ id: `s:${x.id}`, name: x.title, sub: p.name, face: (n) => <Tile of={x} tool={x.tool} size={n} /> }))),
    ],
    people: [t("People"), who.map((p) => ({ id: `p:${p.id}`, name: p.name, face: (n) => <Avatar name={p.name} src={p.avatar_url} size={n} /> }))],
  }
  return only.map((k) => [parts[k][0], parts[k][1].filter((x) => !skip.includes(x.id))])
}
/** What `picked` has in it, as the server takes it. */
export const split = (picked: string[]) => ({ sessions: picked.filter((x) => x.startsWith("s:")).map((x) => x.slice(2)), accounts: picked.filter((x) => x.startsWith("p:")).map((x) => Number(x.slice(2))) })
export const flip = <T,>(l: T[], x: T) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x])

/** With `picked` it picks several; without, one press is the pick. `chips`: the picked ones stand in the box, too. */
export function Finder({ groups, picked, chips = true, onPick, place = t("Search by name or project"), none = t("Everyone you can bring in is already here."), busy }: { groups: Choices; picked?: string[]; chips?: boolean; onPick: (id: string) => void; place?: string; none?: string; busy?: string }) {
  const [q, setQ] = useState(""), phone = useDev() === "p", box = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null)
  const v = q.trim().toLowerCase(), size = phone ? 32 : 24
  const hit = groups.map(([name, l]): Choices[number] => [name, v ? l.filter((x) => `${x.name} ${x.sub ?? ""}`.toLowerCase().includes(v)) : l]).filter(([, l]) => l.length)
  const one = hit.length === 1 && groups.length === 1
  const all = groups.flatMap(([, l]) => l)
  const take = (id: string) => (onPick(id), setQ(""))
  useHeight(box)
  /** Down from the box into the list, and through it. */
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing || !["ArrowDown", "ArrowUp"].includes(e.key)) return
    const rows = [...box.current!.querySelectorAll<HTMLElement>(".pk:not(:disabled)")], i = rows.indexOf(document.activeElement as HTMLElement) + (e.key === "ArrowDown" ? 1 : -1)
    e.preventDefault()
    e.stopPropagation()
    if (i < 0) field.current?.focus()
    else rows[Math.min(i, rows.length - 1)]?.focus()
  }
  return (
    <div className="finder" ref={box} onKeyDown={onKey}>
      <label className="well focus-ring is-field">
        <I of={Search} size={16} />
        {chips && picked?.map((id) => {
          const name = all.find((x) => x.id === id)?.name
          return (
            name && (
              <span className="got is-in" key={id}>
                {name}
                <button type="button" className="focus-ring" aria-label={t("Remove {name}", { name })} onClick={(e) => (e.preventDefault(), onPick(id))}>
                  <I of={X} size={12} w={2.5} />
                </button>
              </span>
            )
          )
        })}
        <input
          ref={field}
          data-first=""
          placeholder={chips && picked?.length ? t("Add another") : place}
          aria-label={place}
          value={q}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            const first = v && hit.flatMap(([, l]) => l).find((x) => !x.off)
            if (e.key === "Enter") {
              e.preventDefault()
              if (first) take(first.id)
            } else if (e.key === "Backspace" && !q && chips && picked?.length) onPick(picked.at(-1)!)
          }}
        />
      </label>
      <div className="finder-l">
        {hit.map(([name, l]) => (
          <section key={name}>
            {!one && <h4>{name}</h4>}
            {l.map((x) => {
              const on = !!picked?.includes(x.id)
              return (
                <B key={x.id} cls="pk" role={picked ? "checkbox" : undefined} aria-checked={picked ? on : undefined} aria-busy={busy === x.id || undefined} disabled={!!x.off || !!busy} onClick={() => take(x.id)}>
                  {x.face(size)}
                  <b>{x.name}</b>
                  <small>{x.off ?? x.sub}</small>
                  {picked && !x.off && <Tick on={on} />}
                </B>
              )
            })}
          </section>
        ))}
        {!hit.length && <p className="mem-none">{v ? t("Nothing named “{word}”.", { word: q.trim() }) : none}</p>}
      </div>
    </div>
  )
}
