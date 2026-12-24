import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { Dices, Eye, Search } from "lucide-react"
import type { MyAgent } from "@/data/contract"
import { dataOf, setFace, type State } from "@/data/store"
import { currentLang, t } from "@/i18n"
import { Key, Tabs } from "@/ui/bits"
import { AVATARS, avatarOf, avatarUrl, Tile } from "@/ui/faces"
import { I } from "@/ui/icons"
import type { SheetOf, View } from "@/ui/props"
import { attempt } from "@/ui/state"
import about from "./faces.json"

/** What each picture is of. */
const ABOUT = about as unknown as Record<string, [kind: "scene" | "animal", zh: string, en: string]>
const nameOf = (id: string) => ABOUT[id]?.[currentLang() === "zh" ? 1 : 2] ?? ""

/** Shows the picture pressed at once; pressed again before the server has it, the last one counts. */
function useFace(x: MyAgent) {
  const [want, setWant] = useState<string>()
  const next = useRef<string>(undefined), sending = useRef(false)
  const now = want ?? avatarOf(x)
  const take = async (id: string) => {
    if (id === now) return
    setWant((next.current = id))
    if (sending.current) return
    sending.current = true
    while (next.current) {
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

function Form({ s, dev, x }: Pick<View, "dev"> & { s: State; x: MyAgent }) {
  const { now, take } = useFace(x)
  const [kind, setKind] = useState<"all" | "scene" | "animal">("all")
  const [find, setFind] = useState("")
  const [at, setAt] = useState(now)
  const grid = useRef<HTMLDivElement>(null)
  const used = new Map((dataOf(s.agents) ?? []).filter((a) => a.id !== x.id).map((a) => [avatarOf(a), a.title]))
  const q = find.trim().toLowerCase()
  const list = AVATARS.filter((id) => (kind === "all" || ABOUT[id]?.[0] === kind) && (!q || ABOUT[id]?.some((n, i) => i > 0 && n.toLowerCase().includes(q))))
  const free = list.filter((id) => id !== now && !used.has(id)), stop = list.includes(at) ? at : list[0]
  // Among so many the one it has is brought into view.
  useLayoutEffect(() => {
    const el = grid.current!, on = el.querySelector('[aria-checked="true"]')
    el.scrollTop += on ? on.getBoundingClientRect().top - el.getBoundingClientRect().top - (el.clientHeight - on.clientHeight) / 2 : -el.scrollTop
  }, [kind, q])
  return (
    <div className="make faces">
      <div className="faces-h">
        <Tile of={{ ...x, avatar: now }} tool={x.tool} size={dev === "p" ? 72 : 64} />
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
          label={t("Which pictures")}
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
        {list.map((id) => {
          const name = nameOf(id), title = used.get(id)
          return (
            <button key={id} type="button" role="radio" aria-checked={id === now} tabIndex={id === stop ? 0 : -1} className={`focus-ring ${title === undefined ? "" : "is-used"}`} title={title === undefined ? name : t("{name}, used by “{title}”", { name, title })} onFocus={() => setAt(id)} onClick={() => take(id)}>
              <img src={avatarUrl(id)} alt={name} loading="lazy" />
            </button>
          )
        })}
        {!list.length && <p className="mem-none">{t("None by that name.")}</p>}
      </div>
      <footer>
        <small>
          <I of={Eye} size={15} />
          <span>{t("Others see this one too. Faded ones are used by your other sessions.")}</span>
        </small>
      </footer>
    </div>
  )
}
/** Picks one of the 160 pictures for a session of mine. */
export function FaceForm({ s, dev, sheet }: SheetOf<"face">): ReactNode {
  const x = dataOf(s.agents)?.find((a) => a.id === sheet.agent)
  return x ? <Form s={s} dev={dev} x={x} /> : <p className="mem-none">{t("It isn't there any more.")}</p>
}
