import { useEffect, useRef } from "react"
import { Plus } from "lucide-react"
import type { Conversation } from "@/data/contract"
import { dataOf, type Mention, type State } from "@/data/store"
import { t } from "@/i18n"
import { namesAt } from "@/lib/markdown"
import { Avatar, Tile } from "@/ui/faces"
import { I } from "@/ui/icons"

// The list over the box while an @ is being typed: the sessions that hear the chat, then its people.

/**
 * The @ being typed just before the caret: one at the start or after anything but a letter, digit, ., +, - or _ (so
 * 「你好，@」 opens the list and an email address doesn't), up to the caret, no space between.
 */
export function typingAt(text: string, caret: number) {
  const m = /(?:^|[^\w.+-])@([^\s@]*)$/.exec(text.slice(0, caret))
  return m ? { start: caret - m[1].length - 1, query: m[1] } : undefined
}

/** Where the box has an @name: a row's name or what picking it writes (RULE-015). */
const namedAt = (text: string, all: Mention[]) => namesAt(text, all.flatMap((m) => [m.name, m.insert]))

/** Who is named in it, sessions and people. */
export function namedIn(text: string, all: Mention[]) {
  const said = new Set(namedAt(text, all).map(([a, b]) => text.slice(a + 1, b).toLowerCase()))
  return said.size ? all.filter((m) => said.has(m.insert.toLowerCase())) : []
}

/**
 * A deletion that reaches into an @name takes all of it (REQ-107), so no half name is left to read as text; the space
 * after the name goes on its own. `next` is `prev` with one run of characters gone; undefined when nothing changes.
 */
export function deleteWhole(prev: string, next: string, all: Mention[]) {
  if (next.length >= prev.length) return undefined
  let head = 0
  while (head < next.length && prev[head] === next[head]) head++
  let tail = 0
  while (tail < next.length - head && prev[prev.length - 1 - tail] === next[next.length - 1 - tail]) tail++
  if (head + tail !== next.length) return undefined
  let [from, to] = [head, prev.length - tail]
  for (const [s, e] of namedAt(prev, all)) if (s < to && e > from) [from, to] = [Math.min(from, s), Math.max(to, e)]
  return from === head && to === prev.length - tail ? undefined : { text: prev.slice(0, from) + prev.slice(to), caret: from }
}

/** The rows whose name has the typed letters, ignoring case; none once a name is typed out. */
export function matching(all: Mention[], query: string) {
  const q = query.toLowerCase()
  return all.some((m) => m.insert.toLowerCase() === q) ? [] : all.filter((m) => m.name.toLowerCase().includes(q))
}

/** Whether a session of mine that isn't in the chat has the typed letters in its name. */
export function elsewhere(s: State, c: Conversation, query: string) {
  const q = query.toLowerCase(), here = c.listening ?? c.sessions?.map((x) => x.id) ?? []
  return !!dataOf(s.agents)?.some((a) => (a.online || a.wakeable) && !here.includes(a.id) && a.title.toLowerCase().includes(q))
}

const whose = (m: Mention) => (m.kind === "member" ? "" : m.owner ? t("{name}'s", { name: m.owner.name }) : t("Yours"))

/** Sessions first, then people, each with what naming one does; `onMore`: last, the way to bring in another. `at`: the one Enter picks. */
export function MentionList({ id, items, at, onPick, onMore, onHover }: { id: string; items: Mention[]; at: number; onPick: (m: Mention) => void; onMore?: () => void; onHover: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => void box.current?.querySelector(".is-at")?.scrollIntoView({ block: "nearest" }), [at])
  const part = (kind: Mention["kind"], head: string) =>
    items.some((m) => m.kind === kind) && (
      <>
        <h4>{head}</h4>
        {items.map((m, i) =>
          m.kind !== kind ? null : (
            // The caret stays in the box: the pointer never takes the focus.
            <button key={m.key} id={`${id}-${i}`} type="button" role="option" aria-selected={i === at} tabIndex={-1} className={`state-layer ${i === at ? "is-at" : ""}`} onMouseDown={(e) => e.preventDefault()} onPointerMove={() => onHover(i)} onClick={() => onPick(m)}>
              {m.kind === "member" ? <Avatar name={m.name} src={m.url} size={24} /> : <Tile of={{ id: m.id, avatar: m.avatar }} tool={m.tool} size={24} />}
              <span title={m.name}>{m.name}</span>
              <small>{whose(m)}</small>
            </button>
          ),
        )}
      </>
    )
  return (
    <div ref={box} id={id} className="menu at-menu is-pop" role="listbox" aria-label={t("Mention")}>
      {part("session", t("A session: only it gets this"))}
      {part("member", t("A person: they are told"))}
      {onMore && (
        <div className="at-more" role="none">
          {items.length > 0 && <hr />}
          <button id={`${id}-${items.length}`} type="button" role="option" aria-selected={at === items.length} tabIndex={-1} className={`state-layer ${at === items.length ? "is-at" : ""}`} onMouseDown={(e) => e.preventDefault()} onPointerMove={() => onHover(items.length)} onClick={onMore}>
            <span className="mem-add">
              <I of={Plus} size={16} w={2.25} />
            </span>
            <span>{t("Bring in other sessions…")}</span>
          </button>
        </div>
      )}
    </div>
  )
}
