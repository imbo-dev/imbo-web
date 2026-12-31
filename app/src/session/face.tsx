import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { Dices, Eye, Search } from "lucide-react"
import { homeOf } from "@/assistants/homes"
import type { Helper, MyAgent } from "@/data/contract"
import { agentOf, dataOf, setFace, type State } from "@/data/store"
import { currentLang, t } from "@/i18n"
import { Key, Tabs } from "@/ui/bits"
import { AVATARS, avatarOf, avatarUrl, Mark, MateFace, Tile } from "@/ui/faces"
import { I } from "@/ui/icons"
import type { SheetOf, View } from "@/ui/props"
import { attempt } from "@/ui/state"
import about from "./faces.json"

/** What each picture is of. */
const ABOUT = about as unknown as Record<string, [kind: "scene" | "animal", zh: string, en: string]>
const nameOf = (id: string) => (id === OWN ? t("Default|assistants") : (ABOUT[id]?.[currentLang() === "zh" ? 1 : 2] ?? ""))

type Any = MyAgent | Helper
const isMate = (x: Any): x is Helper => "assistant" in x
/** An assistant without a picture has its own logo. */
const OWN = ""
const faceOf = (x: Any) => (isMate(x) && !(x.avatar && AVATARS.includes(x.avatar)) ? OWN : avatarOf(x))

/** Shows the picture pressed at once; pressed again before the server has it, the last one counts. */
function useFace(x: Any) {
  const [want, setWant] = useState<string>()
  const next = useRef<string>(undefined), sending = useRef(false)
  const now = want ?? faceOf(x)
  const take = async (id: string) => {
    if (id === now) return
    setWant((next.current = id))
    if (sending.current) return
    sending.current = true
    while (next.current !== undefined) {
      const it = next.current
      next.current = undefined
      await attempt(() => setFace(x.id, it))
    }
    sending.current = false
    setWant(undefined)
  }
  return { now, take: (id: string) => void take(id) }
}

/** Arrows go through the grid as it stands; Enter or a space takes the one they are on. */
function onKeys(e: React.KeyboardEvent<HTMLElement>) {
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=radio]")], i = all.indexOf(e.target as HTMLElement)
  const wrap = all.findIndex((b) => b.offsetTop > all[0].offsetTop), row = wrap < 0 ? all.length : wrap
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + row, ArrowUp: i - row, Home: 0, End: all.length - 1 }[e.key]
  if (i < 0 || to === undefined) return
  e.preventDefault()
  all[to]?.focus()
}

function Form({ s, dev, x }: Pick<View, "dev"> & { s: State; x: Any }) {
  const { now, take } = useFace(x), home = isMate(x) ? homeOf(x.tool) : undefined
  const [kind, setKind] = useState<"all" | "scene" | "animal">("all")
  const [find, setFind] = useState("")
  const [at, setAt] = useState(now)
  const grid = useRef<HTMLDivElement>(null)
  const used = new Map([...s.helpers, ...(dataOf(s.agents) ?? [])].filter((a) => a.id !== x.id).map((a) => [faceOf(a), a.title]))
  const q = find.trim().toLowerCase()
  const own = home && kind === "all" && home.mate.toLowerCase().includes(q)
  const list = AVATARS.filter((id) => (kind === "all" || ABOUT[id]?.[0] === kind) && (!q || ABOUT[id]?.some((n, i) => i > 0 && n.toLowerCase().includes(q))))
  const free = list.filter((id) => id !== now && !used.has(id)), stop = list.includes(at) || (own && at === OWN) ? at : own ? OWN : list[0]
  // Among so many the one it has is brought into view.
  useLayoutEffect(() => {
    const el = grid.current!, on = el.querySelector('[aria-checked="true"]')
    el.scrollTop += on ? on.getBoundingClientRect().top - el.getBoundingClientRect().top - (el.clientHeight - on.clientHeight) / 2 : -el.scrollTop
  }, [kind, q])
  return (
    <div className="make faces">
      <div className="faces-h">
        {isMate(x) ? <MateFace of={{ ...x, avatar: now }} size={dev === "p" ? 72 : 64} /> : <Tile of={{ ...x, avatar: now }} tool={x.tool} size={dev === "p" ? 72 : 64} />}
        <span>
          <b title={x.title}>{x.title}</b>
          <small>{nameOf(now)}</small>
        </span>
        <Key look="plain" sm disabled={!free.length} onClick={() => take(free[Math.floor(Math.random() * free.length)])}>
          <I of={Dices} size={16} />
          {t("Another one")}
        </Key>
      </div>
      <div className="faces-t">
        <Tabs
          label={t("Filter")}
          value={kind}
          pick={setKind}
          options={[
            ["all", t("All")],
            ["scene", t("Scenes")],
            ["animal", t("Animals")],
          ]}
        />
        <label className="well focus-ring is-field">
          <I of={Search} size={16} />
          <input value={find} placeholder={t("Search by name")} aria-label={t("Search pictures by name")} autoComplete="off" enterKeyHint="search" onChange={(e) => setFind(e.target.value)} />
        </label>
      </div>
      <div ref={grid} className="faces-g" role="radiogroup" aria-label={t("Change picture")} onKeyDown={onKeys}>
        {own && (
          <button type="button" role="radio" aria-checked={now === OWN} tabIndex={stop === OWN ? 0 : -1} className="focus-ring" title={nameOf(OWN)} aria-label={nameOf(OWN)} onFocus={() => setAt(OWN)} onClick={() => take(OWN)}>
            <span className="tile" style={{ "--size": "100%" } as React.CSSProperties}>
              <Mark home={home} />
            </span>
          </button>
        )}
        {list.map((id) => {
          const name = nameOf(id), title = used.get(id)
          return (
            <button key={id} type="button" role="radio" aria-checked={id === now} tabIndex={id === stop ? 0 : -1} className={`focus-ring ${title === undefined ? "" : "is-used"}`} title={title === undefined ? name : t("{name}, used by “{title}”", { name, title })} onFocus={() => setAt(id)} onClick={() => take(id)}>
              <img src={avatarUrl(id)} alt={name} loading="lazy" />
            </button>
          )
        })}
        {!list.length && !own && <p className="mem-none">{t("No matches")}</p>}
      </div>
      <footer>
        <small>
          <I of={Eye} size={15} />
          <span>{isMate(x) ? t("Dimmed if in use") : t("Visible to others · Dimmed if in use")}</span>
        </small>
      </footer>
    </div>
  )
}
/** Picks one of the 160 pictures for a session or an assistant of mine. */
export function FaceForm({ s, dev, sheet }: SheetOf<"face">): ReactNode {
  const x = agentOf(s, sheet.agent)
  return x ? <Form s={s} dev={dev} x={x} /> : <p className="mem-none">{t("No longer available")}</p>
}
