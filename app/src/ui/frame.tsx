import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react"
import { Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, EyeOff, TriangleAlert, X } from "lucide-react"
import { onForget } from "@/data/store"
import { t } from "@/i18n"
import { B, Ghost, Key, nudge, Offline, Slot, Swap, Tick, upTo99, useHeight } from "./bits"
import { I } from "./icons"
import { clearToast, closeMenu, closeSheet, getUi, setUi, useBand, useUi } from "./state"

// What things stand in: menus, dialogs, sheets, the rows of a settings page, the card that asks once more.

// ── Menus ────────────────────────────────────────────────────────────────────

let shut = false
/** Anything pressed outside the open menu and what opened it closes it, and does nothing else. */
addEventListener(
  "pointerdown",
  (e) => {
    const at = e.target as Element
    shut = !!getUi().menu && !at.closest?.(".menu, .has-menu, .catch, [aria-expanded='true']")
    if (!shut) return
    e.stopPropagation()
    closeMenu()
  },
  true,
)
addEventListener(
  "click",
  (e) => {
    // Pressed on a key by Enter, it has no count.
    if (!shut || !e.detail) return
    shut = false
    e.preventDefault()
    e.stopPropagation()
  },
  true,
)
/** Up and down go through the keys of a menu. */
const onKeys = (e: React.KeyboardEvent<HTMLElement>) => {
  if (!["ArrowDown", "ArrowUp"].includes(e.key) || e.target instanceof HTMLInputElement) return
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled)")], i = all.indexOf(document.activeElement as HTMLElement)
  e.preventDefault()
  all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus()
}
/**
 * The menu called `name`, while it is the one open (`toggleMenu`). It stands in a `.has-menu` beside the key that opens it.
 * `within`: one that opens upwards goes down instead when there is no room up to the top of that.
 */
type MenuProps = { name: string; label: string; cls?: string; style?: CSSProperties; within?: string; children: ReactNode }
export const Menu = ({ name, ...it }: MenuProps) => useUi().menu?.name === name && <Opened {...it} />
/** By itself: the focus is given back as this goes, while what has it is still there. */
function Opened({ label, cls = "", style, within, children }: Omit<MenuProps, "name">) {
  const ref = useRef<HTMLDivElement>(null)
  // Taken now: what is in it may take the focus itself.
  const [from] = useState(() => document.activeElement as HTMLElement | null)
  useLayoutEffect(() => {
    const el = ref.current!
    const up = within && el.closest(within)
    if (up && el.getBoundingClientRect().top < up.getBoundingClientRect().top) el.classList.add("is-below")
    // Never out of the window: up to the edge at the most.
    const b = el.getBoundingClientRect(), x = Math.min(0, innerWidth - 8 - b.right) || Math.max(0, 8 - b.left), y = Math.min(0, innerHeight - 8 - b.bottom)
    if (x || y) el.style.translate = `${x}px ${y}px`
    if (from?.matches(":focus-visible")) el.querySelector<HTMLElement>("button:not(:disabled), input")?.focus()
    return () => {
      if (el.contains(document.activeElement)) from?.focus()
    }
  }, [within, from])
  return (
    <div ref={ref} className={`menu is-pop ${cls}`} style={style} role="group" aria-label={label} onKeyDown={onKeys}>
      {children}
    </div>
  )
}
/** One that is on or off, with a box at its right that says which. */
const box = (checked?: boolean) => (checked === undefined ? {} : ({ role: "checkbox", "aria-checked": checked } as const))
const Box = ({ on }: { on: boolean }) => (
  <i className="keep-c">
    <Tick on={on} />
  </i>
)
/** A line of a menu. `end`: what stands at its right, a tick or what it is now. */
export const Item = ({ icon, name, kbd, red, end, checked, disabled, onClick, stays }: { icon?: ReactNode; name: string; kbd?: string; red?: boolean; end?: ReactNode; checked?: boolean; disabled?: boolean; onClick: () => void; stays?: boolean }) => (
  <B cls={red ? "is-red" : ""} disabled={disabled} {...box(checked)} onClick={() => (stays || closeMenu(), onClick())}>
    {icon}
    <span>{name}</span>
    {kbd && <kbd>{kbd}</kbd>}
    {end}
    {checked !== undefined && <Box on={checked} />}
  </B>
)
/** The tick of the one that is on. */
export const On = () => (
  <i className="cm-on" role="img" aria-label={t("Selected")}>
    <I of={Check} size={16} w={2.5} />
  </i>
)
/** A line of a sheet on a phone; with `sub` it is one of the tall ones. */
export const Act = ({ icon, name, sub, red, end, checked, disabled, onClick }: { icon: ReactNode; name: string; sub?: string; red?: boolean; end?: ReactNode; checked?: boolean; disabled?: boolean; onClick: () => void }) => (
  <B cls={`act ${sub ? "" : "is-low"} ${red ? "is-red" : ""}`} disabled={disabled} {...box(checked)} onClick={onClick}>
    <span className="act-i">{icon}</span>
    {sub ? (
      <span>
        <b>{name}</b>
        <small>{sub}</small>
      </span>
    ) : (
      <b>{name}</b>
    )}
    {end}
    {checked !== undefined && <Box on={checked} />}
  </B>
)

// ── Dialogs ──────────────────────────────────────────────────────────────────

const STOPS = 'button:not(:disabled):not([tabindex="-1"]), input:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]'
/** What Tab stays inside of, the last opened last: only that one keeps it. */
const traps: HTMLElement[] = []
/** Whether something open lies over it: then it takes no focus by itself. */
export const under = (el: Element | null) => traps.length > 0 && !traps.at(-1)!.contains(el)
/** Tab stays inside while it is open, and goes back to where it was after. `first`: on a wide window what is written in first gets the cursor. */
export function useTrap(ref: RefObject<HTMLElement | null>, first = true) {
  // Looked at before what is in it is drawn: a box in it may take the cursor as it comes.
  const [from] = useState(() => document.activeElement as HTMLElement | null)
  useEffect(() => {
    const el = ref.current!
    traps.push(el)
    if (!el.contains(document.activeElement)) (first ? (el.querySelector<HTMLElement>("[data-first]") ?? el) : el).focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || traps.at(-1) !== el) return
      const all = [...el.querySelectorAll<HTMLElement>(STOPS)].filter((x) => x.getClientRects().length && !x.closest("[inert]"))
      const end = e.shiftKey ? all[0] : all.at(-1), at = document.activeElement
      if (at !== end && at !== el && el.contains(at)) return
      e.preventDefault()
      ;(e.shiftKey ? all.at(-1) : all[0])?.focus()
    }
    addEventListener("keydown", onKey)
    return () => {
      removeEventListener("keydown", onKey)
      traps.splice(traps.indexOf(el), 1)
      if (from?.isConnected) from.focus({ preventScroll: true })
    }
  }, [ref, first, from])
}
const lost = () => !document.activeElement || document.activeElement === document.body || !!document.activeElement.closest("[inert]")
/** A question that stands in for the key it came from: that key's focus goes to its way out, and back to the key after. */
export function useInPlace(ref: RefObject<HTMLElement | null>) {
  const [from] = useState(() => document.activeElement as HTMLElement | null)
  useEffect(() => {
    const el = ref.current!, around = el.closest(".set-c, .make, .modal, .sheet, .menu, .chat") ?? document.body
    if (lost()) el.querySelector<HTMLElement>(".ask-b .key:last-child")?.focus({ preventScroll: true })
    return () =>
      void setTimeout(() => {
        if (lost()) (from?.isConnected ? from : [...around.querySelectorAll("button")].find((b) => b.textContent === from?.textContent))?.focus({ preventScroll: true })
      })
  }, [ref, from])
}
/** Whether a form has something in it: while it does, a click beside the dialog shakes it rather than closing it. */
export function useDirty(on: boolean) {
  useEffect(() => {
    if (getUi().dirty !== on) setUi({ dirty: on })
  }, [on])
}
const beside = (e: React.MouseEvent<HTMLElement>, close: () => void) => {
  if (e.target !== e.currentTarget) return
  if (getUi().dirty) nudge(e.currentTarget.firstElementChild)
  else close()
}

/** On a wide window. `back`: from a page of it to the one before. */
export function Modal({ title, cls = "", bare, back, onClose = closeSheet, children }: { title: string; cls?: string; bare?: boolean; back?: () => void; onClose?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useTrap(ref)
  return (
    <div className="scrim" onPointerDown={(e) => beside(e, onClose)}>
      <div ref={ref} className={`modal is-pop ${cls}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        {bare ? (
          children
        ) : (
          <>
            <header>
              {back && (
                <Ghost label={t("Back")} onClick={back}>
                  <I of={ChevronLeft} size={20} />
                </Ghost>
              )}
              <h2>{title}</h2>
              <Ghost label={t("Close")} onClick={onClose}>
                <I of={X} size={18} />
              </Ghost>
            </header>
            {children}
          </>
        )}
      </div>
    </div>
  )
}
/** How fast a sheet is let go, in pixels a millisecond, over its last moments: flung down, or being pushed back up. As in the App. */
const LATELY = 80
const FAST = 0.8
const BACK = 0.1
/** On a phone, from the bottom. `k`: which one it is; another one takes its place in the same frame. `head`: its title as it is drawn, where it has more to it. */
export function BottomSheet({ k, title, head = title, back, onClose = closeSheet, children }: { k: string; title?: string; head?: ReactNode; back?: () => void; onClose?: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useHeight(box)
  useTrap(box, false)
  // Pulled down by the bar at its top. Let go two fifths down it goes on, unless it is on its way back up; flung down it goes from anywhere.
  const pull = (e: React.PointerEvent<HTMLElement>) => {
    const el = box.current!, from = e.clientY, tall = el.offsetHeight, bar = e.currentTarget
    let y = 0, lately: { at: number; y: number }[] = []
    bar.setPointerCapture(e.pointerId)
    const move = (e: PointerEvent) => {
      y = Math.max(0, e.clientY - from)
      lately = [...lately.filter((p) => e.timeStamp - p.at < LATELY), { at: e.timeStamp, y }]
      Object.assign(el.style, { transition: "none", transform: `translateY(${(y / tall) * 100}%)` })
    }
    const up = (e: PointerEvent) => {
      bar.removeEventListener("pointermove", move)
      const was = lately.find((p) => e.timeStamp - p.at < LATELY)
      const speed = was ? (y - was.y) / Math.max(1, e.timeStamp - was.at) : 0
      const go = speed > FAST || (y > tall * 0.4 && speed > -BACK), held = getUi().dirty
      el.style.transition = ""
      if (go && !held) return onClose()
      el.style.transform = ""
      if (go) nudge(el)
    }
    bar.addEventListener("pointermove", move)
    bar.addEventListener("lostpointercapture", up, { once: true })
  }
  return (
    <div className="scrim is-sheet" onClick={(e) => beside(e, onClose)}>
      <div ref={box} className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <i className="grab" onPointerDown={pull} />
        <Swap k={k} how={(a, b) => (a === "plus" || b === "part" || b === "bring" ? "next" : "prev")}>
          {title && (
            <header>
              {back && (
                <B cls="back is-back" aria-label={t("Back")} onClick={back}>
                  <I of={ChevronLeft} size={26} />
                </B>
              )}
              <h2>{head}</h2>
              <B cls="back" aria-label={t("Close")} onClick={onClose}>
                <I of={X} size={24} />
              </B>
            </header>
          )}
          {children}
        </Swap>
      </div>
    </div>
  )
}

// ── Pages of settings ────────────────────────────────────────────────────────

type LineProps = { icon?: ReactNode; face?: ReactNode; name: ReactNode; sub?: ReactNode; low?: boolean; cls?: string; flip?: string; children?: ReactNode; onClick?: () => void; disabled?: boolean; go?: boolean }
/** A row: an icon in its box or a face, a name with what it says under it, and what can be done with it at the end. `go`: it leads on. */
export const Line = ({ icon, face, name, sub, low, cls = "", flip, children, onClick, disabled, go }: LineProps) => {
  const all = (
    <>
      {icon && <span className="act-i">{icon}</span>}
      {face}
      <span className="line-t">
        <b>{name}</b>
        {sub && <small>{sub}</small>}
      </span>
      {children}
      {go && <I of={ChevronRight} size={16} />}
    </>
  )
  const of = `line ${low ? "is-low" : ""} ${cls}`
  return onClick ? (
    <B cls={of} data-flip={flip} disabled={disabled} onClick={onClick}>
      {all}
    </B>
  ) : (
    <div className={of} data-flip={flip}>
      {all}
    </div>
  )
}
/** Asked once more, where the key was, before something that can't be taken back. */
export function Sure({ children, yes, danger = true, busy, off, onYes, onNo }: { children: ReactNode; yes: string; danger?: boolean; busy?: boolean; off?: boolean; onYes: () => void; onNo: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useInPlace(ref)
  return (
    <div ref={ref} className="ask notice is-in">
      {typeof children === "string" ? <p>{children}</p> : children}
      <div className="ask-b">
        <Key look={danger ? "danger" : undefined} sm busy={busy} disabled={off} onClick={onYes}>
          {yes}
        </Key>
        <Key look="plain" sm onClick={onNo}>
          {t("Cancel")}
        </Key>
      </div>
    </div>
  )
}
/** A window with its parts on the left: my settings and a group's. */
export const Split = <K extends string>({ label, offline, head, name, at, parts, pick, onClose, children }: { label: string; offline: boolean; head: ReactNode; name: ReactNode; at: K; parts: [K, string, number?][]; pick: (k: K) => void; onClose: () => void; children: ReactNode }) => (
  <Modal title={label} cls="is-set" bare onClose={onClose}>
    <nav>
      <div className="set-h">{head}</div>
      {parts.map(([k, n, count]) => (
        <B key={k} aria-current={k === at ? "page" : undefined} onClick={() => pick(k)}>
          {n}
          {!!count && <em className="unread">{upTo99(count)}</em>}
        </B>
      ))}
    </nav>
    <section>
      <header>
        <h2 className="bar-id" key={at}>
          {name}
        </h2>
        <Ghost label={t("Close")} onClick={onClose}>
          <I of={X} size={18} />
        </Ghost>
      </header>
      <Slot on={offline}>
        <Offline />
      </Slot>
      <div className="scroll set-b" key={at}>
        {children}
      </div>
    </section>
  </Modal>
)

/** What a page that was left half filled in had in it, for the next time it opens; until it is sent. */
const left = new Map<string, unknown>()
onForget(() => left.clear())
/** Fills in some of it before that page opens. */
export const fillIn = (key: string, change: object) => void left.set(key, { ...(left.get(key) as object | undefined), ...change })
export function useKept<T>(key: string, first: T): [T, (change: Partial<T>) => void, () => void] {
  const [now, setNow] = useState<T>(() => ({ ...first, ...(left.get(key) as Partial<T> | undefined) }))
  const put = (change: Partial<T>) =>
    setNow((x) => {
      const next = { ...x, ...change }
      left.set(key, next)
      return next
    })
  return [now, put, () => void left.delete(key)]
}

const TONE = { error: CircleAlert, success: CircleCheck, warning: TriangleAlert, gone: EyeOff }
export function Toast() {
  const x = useUi().toast
  return x ? (
    <div className={`toast notice is-${x.tone} is-in`} role={x.tone === "error" ? "alert" : "status"} onPointerEnter={() => clearToast()} onPointerLeave={() => clearToast(2000)}>
      <I of={TONE[x.tone]} size={18} />
      <span>{x.text}</span>
      {x.act && (
        <button type="button" className="link focus-ring" onClick={() => (setUi({ toast: null }), x.act!.run())}>
          {x.act.name}
        </button>
      )}
    </div>
  ) : null
}

/** Closes the column beside a chat where it lies over the chat, and so over the key that opened it. */
export const CloseOver = () =>
  useBand() !== "full" && (
    <Ghost label={t("Close")} onClick={() => setUi({ over: null })}>
      <I of={X} size={18} />
    </Ghost>
  )
