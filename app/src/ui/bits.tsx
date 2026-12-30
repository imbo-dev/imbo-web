import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref, type RefObject } from "react"
import { Check, Copy, Search as Glass, WifiOff, X } from "lucide-react"
import { messageOf } from "@/data/layer"
import { t } from "@/i18n"
import { calm } from "./glide"
import { I } from "./icons"
import { copy, toast, useUi } from "./state"

// The small parts every screen is put together from, written as the prototype has them (prototype/parts/3-bits.js); their
// looks are styles/parts.css.

type Press = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> & { cls?: string }
/** Every button: the state layer, the focus ring, and never a submit. */
export const B = ({ cls = "", children, ...rest }: Press) => (
  <button type="button" className={`${cls} state-layer focus-ring`} {...rest}>
    {children}
  </button>
)
type KeyLook = "send" | "plain" | "danger" | "yes" | "no"
/** A key. `look`: none is the page's main one. `busy`: it is being done; the key keeps its width. */
export const Key = ({ look, sm, icon, busy, cls = "", children, disabled, ...rest }: Press & { look?: KeyLook; sm?: boolean; icon?: boolean; busy?: boolean }) => (
  <B cls={`key ${look ? `is-${look}` : ""} ${sm ? "is-sm" : ""} ${icon ? "is-icon" : ""} ${busy ? "is-busy" : ""} ${cls}`} disabled={disabled} aria-busy={busy || undefined} {...(busy ? { ...rest, onClick: undefined } : rest)}>
    {children}
  </B>
)
/** An icon that can be pressed. `label` says what it does, to a screen reader and on hover. */
export const Ghost = ({ label, on, children, xs, kbd, cls = "", ...rest }: Press & { label: string; on?: boolean; xs?: boolean; kbd?: string }) => (
  <B cls={`ghost ${xs ? "is-xs" : ""} ${on ? "is-on" : ""} ${cls}`} aria-label={label} title={kbd ? `${label} ${kbd}` : label} aria-pressed={on} {...rest}>
    {children}
  </B>
)

/** Keys pressed for good (copy, forward, save): the icon shrinks, a tick is drawn, the words change; back when `on` goes. */
export const Done = ({ on, icon, size = 16, text, done }: { on?: boolean; icon: ReactNode; size?: number; text?: string; done?: string }) => (
  <span className={`done ${text ? "" : "is-bare"} ${on ? "is-done" : ""}`}>
    <span className="done-i">
      {icon}
      <svg className="is-ok" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 12.5l5.2 5.2L20 6.8" />
      </svg>
    </span>
    {text && (
      <span className="done-t">
        <span aria-hidden={!!on}>{text}</span>
        <span aria-hidden={!on}>{done}</span>
      </span>
    )}
  </span>
)
/** The two sheets of paper, a tick for 1.4 s after `k` was copied. */
export const Copied = ({ k, size = 16, text, done = t("Copied") }: { k: unknown; size?: number; text?: string; done?: string }) => (
  <Done on={useUi().copied === k} icon={<I of={Copy} size={size} />} size={size} text={text} done={done} />
)
export const CopyKey = ({ label, text }: { label: string; text: string }) => (
  <Ghost label={label} onClick={() => copy(label, text)}>
    <Copied k={label} />
  </Ghost>
)

/** Yes and no: the green tick and the red cross, half the row each. `off`: it can't be a yes yet; the ID of `why`, which says what for. */
export const YesNo = ({ yes, no, onYes, onNo, busy, only, off, why }: { yes: string; no: string; onYes: () => void; onNo: () => void; busy?: boolean; only?: "no"; off?: string; why?: ReactNode }) => (
  <div className="yesno">
    {only !== "no" && (
      <Key look="yes" sm busy={busy} disabled={!!off} aria-describedby={off} onClick={onYes}>
        <I of={Check} size={16} w={2.5} />
        {yes}
      </Key>
    )}
    <Key look="no" sm busy={busy} onClick={onNo}>
      <I of={X} size={16} w={2.5} />
      {no}
    </Key>
    {only !== "no" && why}
  </div>
)

export const Switch = ({ on, label, onClick, disabled }: { on: boolean; label: string; onClick: () => void; disabled?: boolean }) => (
  <button type="button" className={`switch focus-ring ${on ? "is-on" : ""}`} role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick}>
    <i />
  </button>
)
/** The tick at the end of a row that can be picked. */
export const Tick = ({ on }: { on: boolean }) => <span className={`tick ${on ? "is-on" : ""}`}>{on && <I of={Check} size={12} w={3} />}</span>

/** An arrow key goes to the next of a set of radios, or the one before. */
function goTo(e: React.KeyboardEvent<HTMLElement>) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
  if (!step || e.nativeEvent.isComposing) return
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)')]
  const next = all[(all.indexOf(e.target as HTMLElement) + step + all.length) % all.length]
  if (!next) return
  e.preventDefault()
  next.focus()
  return next
}
/** Arrow keys go through a set of radios, as they do in a form's own. */
export const onArrows = (e: React.KeyboardEvent<HTMLElement>) => goTo(e)?.click()
/**
 * For radios where picking one does something at once: the arrow keys (`keys` of them) only go to it, and Enter or the space
 * bar picks it. The Tab key comes in at `first`.
 */
export function useStops<K>(first: K, ...keys: string[]) {
  const [at, setAt] = useState<K>()
  return {
    group: { onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void (keys.includes(e.key) && goTo(e)), onBlur: () => setAt(undefined) },
    one: (k: K) => ({ tabIndex: k === (at ?? first) ? 0 : -1, onFocus: () => setAt(k) }),
  }
}
/** A count as it is written in its circle: past 99 there is no room, it says 99+. */
export const upTo99 = (n: number) => (n > 99 ? "99+" : n)
export type TabOf<K extends string> = [id: K, name: string, n?: number, loud?: boolean]
/** `still`: picking one does something at once, so the arrow keys only go to it. */
export function Tabs<K extends string>({ label, value, options, pick, cls = "", still, ...rest }: { label: string; value?: K; options: TabOf<K>[]; pick: (id: K) => void; cls?: string; still?: boolean; ref?: Ref<HTMLDivElement>; onScroll?: () => void }) {
  const stops = useStops((options.find(([id]) => id === value) ?? options[0])?.[0], "ArrowLeft", "ArrowRight")
  return (
    <div className={`tabs ${cls}`} role="radiogroup" aria-label={label} onKeyDown={onArrows} {...(still && stops.group)} {...rest}>
      {options.map(([id, name, n, loud]) => (
        <B key={id} role="radio" aria-checked={id === value} tabIndex={id === value ? 0 : -1} {...(still && stops.one(id))} onClick={() => pick(id)}>
          <span className="tab-n" data-name={name}>
            {name}
          </span>
          {!!n && <em className={loud ? "unread" : ""}>{loud ? upTo99(n) : n}</em>}
        </B>
      ))}
    </div>
  )
}

/** What opens at the end of a list is below the edge: the list follows it. */
function useFollow(box: RefObject<HTMLElement | null>, on: boolean) {
  const was = useRef(on)
  useEffect(() => {
    if (on && !was.current) {
      const id = setTimeout(() => box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 240)
      was.current = on
      return () => clearTimeout(id)
    }
    was.current = on
  }, [box, on])
}
/** Opens and folds: from no height to what is in it. Folded, nothing in it can be reached. `follow`: what opens is a question or a form, and is to be seen. */
export function Fold({ open, flip, follow = false, children }: { open: boolean; flip?: string; follow?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useFollow(box, open && follow)
  return (
    <div ref={box} className={`folds ${open ? "is-open" : ""}`} data-flip={flip} inert={!open}>
      <div>{children}</div>
    </div>
  )
}

type Way = "next" | "prev" | "push" | "pop" | "cut" | ""
/** For a Swap: further along the list goes to the left, back goes to the right. */
export const sideOf =
  (...order: string[]) =>
  (a: string, b: string): Way =>
    order.indexOf(a) < order.indexOf(b) ? "next" : "prev"
/** For a Swap: the new one is just there, as with every tab on a phone, where only what marks the tab slides. */
export const cut = (): Way => "cut"
/** How each layer of a Swap looks while it is still on its way, and the shade over it. */
const stood = (box: Element | null) =>
  new Map(
    [...(box?.children ?? [])]
      .filter((el) => el.getAnimations().some((a) => a.playState === "running"))
      .map((el) => [
        el,
        [null, "::after"].map((part) => {
          const { opacity, translate, transform } = getComputedStyle(el, part)
          return { opacity, translate, transform }
        }),
      ]),
  )
/** Shows something else when `k` changes: the old goes first and the new comes after, so no words lie on others. Changed again before that is over, each goes on from how it looks. */
export function Swap({ k, how, cls = "", children }: { k: string; how?: (from: string, to: string) => Way; cls?: string; children: ReactNode }) {
  const [now, setNow] = useState<{ k: string; n: number; way: Way; old: { k: string; body: ReactNode }[]; from?: ReturnType<typeof stood> }>({ k, n: 0, way: "", old: [] })
  const last = useRef<ReactNode>(children), box = useRef<HTMLDivElement>(null)
  if (now.k !== k) {
    const way = how?.(now.k, k) ?? ""
    setNow(way === "cut" ? { k, n: 0, way: "", old: [] } : { k, n: now.n + 1, way, old: [...now.old, { k: now.k, body: last.current }].filter((x) => x.k !== k), from: stood(box.current) })
  }
  useLayoutEffect(() => {
    last.current = children
  })
  const { n, old, way, from } = now
  useLayoutEffect(() => {
    for (const [el, was] of from ?? [])
      for (const { effect } of el.getAnimations({ subtree: true }))
        if (effect instanceof KeyframeEffect && effect.target === el) effect.setKeyframes([{ ...was[effect.pseudoElement ? 1 : 0], offset: 0 }, ...effect.getKeyframes().filter((x) => x.offset !== 0)])
  }, [from])
  useEffect(() => {
    if (!old.length) return
    const id = setTimeout(() => setNow((x) => (x.n === n ? { ...x, old: [] } : x)), way === "push" || way === "pop" ? 480 : 110)
    return () => clearTimeout(id)
  }, [n, old, way])
  return (
    <div ref={box} className={`swap ${cls} ${way ? `is-${way}` : ""}`}>
      {[
        ...old.map((x) => (
          <div key={x.k} className="swap-o" inert>
            {x.body}
          </div>
        )),
        <div key={k} className={n ? "swap-i" : ""}>
          {children}
        </div>,
      ]}
    </div>
  )
}

export type Layer = { key: string; node: ReactNode; cls?: string }
/** What was taken away stays `ms` longer to play its way out; only the top one does. Something new laid over at once, it stays under it. */
export function useStay(list: Layer[], ms: number): Layer[] {
  const [now, setNow] = useState<{ was: Layer[]; gone?: Layer & { at: number } }>({ was: list })
  const same = now.was.length === list.length && now.was.every((x, i) => x.key === list[i].key)
  const shown = useRef(list)
  if (!same) {
    const top = shown.current.at(-1), has = (l: Layer[], x: Layer) => l.some((y) => y.key === x.key)
    const at = top ? list.filter((x) => has(now.was, x)).length : 0
    setNow({ was: list, gone: top && !has(list, top) ? { ...top, at, cls: at < list.length ? "is-left" : "is-out" } : now.gone && !has(list, now.gone) ? now.gone : undefined })
  }
  useLayoutEffect(() => {
    shown.current = list
  })
  const { gone } = now
  useEffect(() => {
    if (!gone) return
    const id = setTimeout(() => setNow((x) => (x.gone === gone ? { was: x.was } : x)), ms)
    return () => clearTimeout(id)
  }, [gone, ms])
  return gone && !list.some((x) => x.key === gone.key) ? list.toSpliced(gone.at, 0, gone) : list
}
export const layer = (x: Layer) => (
  <div key={x.key} className={`layer ${x.cls ?? ""}`} inert={!!x.cls && x.cls !== "is-top"}>
    {x.node}
  </div>
)
/** One layer: without `on` it plays its way out and goes. Another `k` is another one. */
export const Stay = ({ on, k = "x", ms = 480, children }: { on: boolean; k?: string; ms?: number; children: ReactNode }) => useStay(on ? [{ key: k, node: children }] : [], ms).map(layer)

/** What Safari colours its bars by, above and below the page: what lies over the page changes them too. */
export const Edges = ({ is }: { is: "" | "is-dim" | "is-view" | "is-look" }) => (
  <>
    <i className={`edge ${is}`} />
    <i className={`edge is-low ${is}`} />
  </>
)

/** Something in it, or it itself, grows or folds of its own accord. */
const growing = (el: Element) => el.getAnimations({ subtree: true }).some((x) => x.id === "h" || x.id === "grow" || (x instanceof CSSTransition && x.transitionProperty === "grid-template-rows"))
/**
 * A frame whose content changed grows from its old height to the new one: that of the last thing in it. Changed again on its
 * way, it goes on from how high it is by then. While something in it is growing by itself, it goes along.
 */
export function useHeight(ref: RefObject<HTMLElement | null>, also?: Keyframe) {
  const was = useRef(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const watch = new ResizeObserver(() => {
      const own = el.getAnimations().find((x) => x.id === "h"), way = own?.effect as KeyframeEffect | undefined, keys = way?.getKeyframes()
      const from = own ? el.offsetHeight : was.current
      // How high it is without its own way there.
      way?.setKeyframes([])
      const now = el.offsetHeight
      if (keys && Math.abs(was.current - now) <= 2) return way!.setKeyframes(keys)
      own?.cancel()
      was.current = now
      if (from && Math.abs(from - now) > 2 && !calm() && (own || !growing(el)))
        el.animate([from, now].map((h) => ({ height: `${h}px`, ...also })), { id: "h", duration: 300, easing: "cubic-bezier(.2, .8, .2, 1)" })
    })
    watch.observe(el.lastElementChild ?? el)
    return () => watch.disconnect()
  }, [ref, also])
}
/** It won't close: a shake says so. */
export const nudge = (el?: Element | null) => el?.animate([0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 340, easing: "ease-out" })

/** A sentence with one part of it in bold: `say` puts that part where its language wants it. */
export function Bold({ words, say }: { words: string; say: (part: string) => string }) {
  const [before, after] = say("\0").split("\0")
  return (
    <>
      {before}
      <b>{words}</b>
      {after}
    </>
  )
}
/** A line about someone or something: with no room for all of it the name is cut, not what is said of it. `bold`: from the name on, or only the name. Read out, it is one sentence. */
export function Cut({ name, say, bold }: { name: string; say: (name: string) => string; bold?: "name" | "rest" }) {
  const all = say(name), at = all.indexOf(name), Name = bold ? "b" : "span", Rest = bold === "rest" ? "b" : "span"
  if (at < 0) return <span>{all}</span>
  return (
    <span className="cut">
      <span className="sr">{all}</span>
      <span aria-hidden="true">{all.slice(0, at)}</span>
      <Name aria-hidden="true">{name}</Name>
      <Rest aria-hidden="true">{all.slice(at + name.length)}</Rest>
    </span>
  )
}

/** What has to be typed to go on stands over its box, not in it: a long one is there whole, and still is while it is typed. */
export const Retype = ({ children, label, ...input }: InputHTMLAttributes<HTMLInputElement> & { label?: string }) => (
  <label className="retype">
    <span>{children}</span>
    <span className="well focus-ring is-field">
      <input aria-label={label} autoComplete="off" autoCapitalize="off" spellCheck={false} {...input} />
    </span>
  </label>
)
/** Over the box of what can't be taken back: the word that is to be typed there. */
export const TypeWord = () => <Bold words={t("DELETE")} say={(word) => t("Type {word} to confirm", { word })} />

/** A file's name in one line: with no room for all of it, it is cut before its last few letters and what kind it is. Read out, it is whole. */
export function FileName({ name }: { name: string }) {
  const box = useRef<HTMLElement>(null), [cut, setCut] = useState<string>()
  useLayoutEffect(() => {
    const el = box.current!, room = el.clientWidth, pen = document.createElement("canvas").getContext("2d")
    if (!pen || el.scrollWidth <= room) return
    pen.font = getComputedStyle(el).font
    const all = Array.from(name), dot = all.lastIndexOf("."), end = Math.max(0, (dot > 0 && all.length - dot <= 8 ? dot : all.length) - 4), tail = `…${all.slice(end).join("")}`
    let n = end
    while (n && pen.measureText(all.slice(0, n).join("") + tail).width > room) n--
    setCut(all.slice(0, n).join("") + tail)
  }, [name])
  return (
    <b className="fname" ref={box}>
      {cut === undefined ? (
        name
      ) : (
        <>
          <span className="sr">{name}</span>
          <span aria-hidden="true">{cut}</span>
        </>
      )}
    </b>
  )
}

/** Which of the files it is, read out: a browser says where a list begins and ends, not how far along it one is. */
export const nthOf = (i: number, count: number) => t("{n} of {count}|attached", { n: i + 1, count })
/** The files that go with a message, side by side: what doesn't fit is slid to. Those just added are in sight, and when one goes the others close up. */
export function Atts({ n, children }: { n: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), was = useRef(n), roll = useRef(0), at = useRef(new Map<Element, number>())
  /** On which sides there is more. */
  const sides = () => {
    const el = box.current!, left = (roll.current = el.scrollLeft)
    el.classList.toggle("is-l", left > 1)
    el.classList.toggle("is-r", el.scrollWidth - el.clientWidth - left > 1)
  }
  useLayoutEffect(() => {
    const el = box.current, had = at.current, from = roll.current, still = calm()
    at.current = new Map()
    if (!el) return void ((was.current = 0), (roll.current = 0))
    if (n > was.current) el.scrollTo({ left: el.scrollWidth, behavior: was.current && !still ? "smooth" : "instant" })
    for (const e of [...el.children] as HTMLElement[]) {
      const now = e.offsetLeft, then = had.get(e), by = then === undefined ? 0 : then - from - (now - el.scrollLeft)
      at.current.set(e, now)
      if (still || !had.size) continue
      if (then === undefined) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out" })
      else if (Math.abs(by) > 1) e.animate([{ transform: `translateX(${by}px)` }, { transform: "none" }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" })
    }
    was.current = n
    sides()
  }, [n])
  const any = n > 0
  useEffect(() => {
    const el = box.current
    if (!el) return
    // A mouse's wheel only turns up and down: here that is left and right, and the chat stays where it is.
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return
      e.preventDefault()
      el.scrollLeft += e.deltaMode ? e.deltaY * 40 : e.deltaY
    }
    el.addEventListener("wheel", wheel, { passive: false })
    return () => el.removeEventListener("wheel", wheel)
  }, [any])
  // A card's width changes after it is there: its name is cut to fit, it couldn't go up, it is no picture after all.
  useEffect(() => {
    const el = box.current
    if (!el) return
    const watch = new ResizeObserver(sides)
    for (const e of [el, ...el.children]) watch.observe(e)
    return () => watch.disconnect()
  }, [n])
  return (
    any && (
      <div
        className="atts is-in"
        role="list"
        ref={box}
        onScroll={sides}
        onFocus={(e) => e.target.matches(":focus-visible") && e.target.closest(".att")?.scrollIntoView({ block: "nearest", inline: "nearest" })}
      >
        {children}
      </div>
    )
  )
}

/** The search box that opens the finder. */
export const Search = ({ text = t("Search"), kbd, onClick }: { text?: string; kbd?: string; onClick: () => void }) => (
  <B cls="well search" onClick={onClick}>
    <I of={Glass} size={16} />
    <span>{text}</span>
    {kbd && <kbd>{kbd}</kbd>}
  </B>
)

const WIDTHS = [62, 44, 70, 52, 38, 58, 66, 48]
/** Loading: grey bars in the shape of what comes. `tall`: rows of two lines beside a face; `md`: models. */
export const Bones = ({ n = 8, kind, tall }: { n?: number; kind: "list" | "talk" | "md"; tall?: boolean }) => (
  <div className={`bones is-${kind} ${tall ? "is-tall" : ""}`} role="status" aria-label={t("Loading")}>
    {Array.from({ length: n }, (_, i) => (
      <div key={i} className={kind === "talk" && i % 3 === 2 ? "is-own" : ""}>
        <i />
        <span style={{ width: `${WIDTHS[i % 8]}%` }} />
      </div>
    ))}
  </div>
)
/** The same for the tabs over my sessions. */
export const TabBones = () => (
  <div className="bones-t">
    {[85, 91, 75].map((w) => (
      <i key={w} style={{ width: w }} />
    ))}
  </div>
)
/** The same for the face and the name over a chat. */
export const BarBones = () => (
  <span className="bones is-bar" aria-hidden="true">
    <i />
    <span />
  </span>
)
/** Something couldn't be fetched or shown, where it would have been. */
export function Failed({ why, again, act = t("Retry") }: { why: string; again: () => void | Promise<void>; act?: string }) {
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    await again()
    setBusy(false)
  }
  return (
    <div className="mem-none is-failed" role="alert">
      <p>{why}</p>
      <Key look="plain" sm busy={busy} onClick={() => void go()}>
        {act}
      </Key>
    </div>
  )
}

/** Read marks: an empty ring, a part of it, a tick. */
export function Read({ read, total }: { read: number; total: number }) {
  const c = 2 * Math.PI * 3
  return (
    <span className="readmark" title={read >= total ? t("Read by all") : t("{n} of {all} read", { n: read, all: total })}>
      {read >= total ? (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="7" fill="currentColor" />
          <path d="m5 8.2 2.1 2.1L11 6.2" fill="none" stroke="var(--face)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6.4" fill="none" stroke="currentColor" strokeWidth="1.2" />
          {read > 0 && <circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="6" strokeDasharray={`${(c * read) / total} ${c}`} transform="rotate(-90 8 8)" />}
        </svg>
      )}
    </span>
  )
}

/** A bar that is there for a while: it grows from no height, and shrinks away with what was in it. */
export function Slot({ on, children }: { on: boolean; children: ReactNode }) {
  const kept = useRef<ReactNode>(null), box = useRef<HTMLDivElement>(null)
  if (on) kept.current = children
  useFollow(box, on)
  return (
    <div ref={box} className={`slot ${on ? "is-open" : ""}`} inert={!on}>
      <div>{kept.current}</div>
    </div>
  )
}
/** Over what is on the page while the server can't be reached. `sends`: something can be sent from here; elsewhere what is shown may be old. */
export const Offline = ({ sends }: { sends?: boolean }) => (
  <div className={`offline notice is-warning is-in ${sends ? "" : "is-old"}`} role="status">
    <I of={WifiOff} size={16} />
    <span>{sends ? t("Queued until online") : t("Offline · Sync pending")}</span>
  </div>
)
/** The time a sentence waits for: a line of it stays, `role="status"`. */
export const Spin = ({ size = 18 }: { size?: number }) => (
  <span className="spin" role="status" aria-label={t("One moment")}>
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-6.2-8.56" />
    </svg>
  </span>
)

/** What went wrong with what was just tried, until the next try. */
export function useTry() {
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const on = useRef(true)
  useEffect(() => {
    on.current = true
    return () => void (on.current = false)
  }, [])
  /** Runs it once at a time; true when it went through. */
  const run = async (f: () => Promise<unknown>) => {
    if (busy) return false
    setBusy(true)
    setError(undefined)
    try {
      await f()
      return true
    } catch (e) {
      if (on.current) setError(messageOf(e))
      else toast(messageOf(e))
      return false
    } finally {
      if (on.current) setBusy(false)
    }
  }
  return { error, busy, run, clear: () => setError(undefined) }
}
/** The line under a field or over the keys: what went wrong. */
export const Oops = ({ children }: { children?: string }) => (children ? <p className="oops" role="alert">{children}</p> : null)
