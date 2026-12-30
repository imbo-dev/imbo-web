import { useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { dataOf, newsOf, orderGroups, type State } from "@/data/store"
import { t } from "@/i18n"
import { groupPath } from "@/lib/router"
import { upTo99 } from "@/ui/bits"
import { Place as Badge } from "@/ui/faces"
import { moved, useSort } from "@/ui/sort"
import { attempt } from "@/ui/state"

/**
 * My groups, down the side: pressed they open, dragged they go where I want them, for me alone (RULE-GROUP-ORDER-001). A
 * finger stays on one to take it along. With the keyboard they are one stop: the arrows go from one to the next, and
 * with Alt take it along. `children`: what comes after them.
 */
export function GroupKeys({ s, now, size, go, children }: { s: State; now?: number; size?: number; go: (path: string, id: number) => void; children: ReactNode }) {
  const all = dataOf(s.groups) ?? [], root = useRef<HTMLDivElement>(null), [at, setAt] = useState<number>(), [said, say] = useState("")
  const put = (from: number, to: number) => {
    const ids = moved(all, from, to).map((g) => g.id)
    void attempt(() => orderGroups(ids))
  }
  const { hold, lift, dragged } = useSort(root, put, true)
  const stop = (all.find((g) => g.id === at) ?? all.find((g) => g.id === now) ?? all[0])?.id
  const step = (e: KeyboardEvent, i: number) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]
    if (!by) return
    e.preventDefault()
    const to = Math.max(0, Math.min(all.length - 1, i + by))
    if (!e.altKey) return root.current!.querySelectorAll<HTMLElement>(".rail-g")[to].focus()
    say(t("{name}, {at} of {all}", { name: all[i].name, at: to + 1, all: all.length }))
    if (to !== i) put(i, to)
  }
  return (
    <div ref={root} className="rail-l" onBlur={() => setAt(undefined)}>
      <span className="sr" role="status">
        {said}
      </span>
      {all.map((g, i) => {
        const news = newsOf(s, g)
        return (
          <button
            key={g.id}
            type="button"
            className={`rail-g focus-ring ${news.any && !news.count ? "is-new" : ""}`}
            title={g.name}
            aria-label={news.count ? t("{name}, {n} unread", { name: g.name, n: news.count }) : g.name}
            aria-current={g.id === now ? "page" : undefined}
            aria-keyshortcuts={all.length > 1 ? "Alt+ArrowUp Alt+ArrowDown" : undefined}
            tabIndex={g.id === stop ? 0 : -1}
            data-flip={`g:${g.id}`}
            {...lift(i)}
            onFocus={() => setAt(g.id)}
            onPointerDown={(e) => hold(e, i)}
            onKeyDown={(e) => step(e, i)}
            onClick={(e) => dragged(e) || go(groupPath(g.id), g.id)}
          >
            <Badge name={g.name} src={g.avatar_url} size={size} />
            {news.count > 0 && <em className="unread">{upTo99(news.count)}</em>}
          </button>
        )
      })}
      {children}
    </div>
  )
}
