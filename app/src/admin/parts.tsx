import { useEffect, useRef, type ReactNode, type RefObject } from "react"
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react"
import { t } from "@/i18n"
import { clock, longDate } from "@/lib/format"
import { goUp, navigate, setPath } from "@/lib/router"
import { inWords } from "@/people/parts"
import { B, Failed, Ghost, Oops } from "@/ui/bits"
import { Sure } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { Dev } from "@/ui/state"

// What the parts of the admin pages share: their top, their address, going through a long list, and asking once more.

export const count = (n: number) => n.toLocaleString("en-US")
/** With its year: a report can be old. */
export const when = (at: string) => `${longDate(at)} ${clock(at)}`

/** An account that was deleted keeps its ID; the server gives it a name of its own, in English, and an address nobody has. */
export const isGone = (x: { name: string; email?: string }) => (x.email ? x.email.endsWith("@deleted.invalid") : !x.name || x.name === "Deleted account")
export const nameOf = (x: { name: string; email?: string }) => (isGone(x) ? t("Deleted account") : x.name)

/** The same page with parts of its address changed; without a value a part goes. `push`: Back returns to how it was. */
export function turn(change: Record<string, string | number | undefined>, push = false) {
  const q = new URLSearchParams(location.search)
  for (const [k, v] of Object.entries(change)) {
    if (v === undefined) q.delete(k)
    else q.set(k, String(v))
  }
  navigate(location.pathname + (q.size ? `?${q}` : ""), { replace: !push })
}
/** A number in the address; none for anything else written there. */
export const numberIn = (q: URLSearchParams, k: string) => (/^[1-9]\d{0,8}$/.test(q.get(k) ?? "") ? Number(q.get(k)) : undefined)

/** The top of a part. A phone has the way out here; a wide window has it in the rail. */
export const Head = ({ dev, name, children }: { dev: Dev; name: string; children?: ReactNode }) =>
  dev === "p" ? (
    <header className="ph is-sub">
      <B cls="back" aria-label={t("Back")} onClick={() => goUp(setPath("account"))}>
        <I of={ChevronLeft} size={26} />
      </B>
      <h1>{name}</h1>
      {children}
    </header>
  ) : (
    <header className="bar">
      <h2>{name}</h2>
      {children}
    </header>
  )
export const scrolls = (dev: Dev) => (dev === "p" ? "pscroll" : "scroll")

/** Instead of a list: nothing in it, or nothing by that number. */
export const None = ({ title, sub }: { title: string; sub?: string }) => (
  <div className="ad-none">
    <b>{title}</b>
    {sub && <small>{sub}</small>}
  </div>
)
export const Broken = (x: { why: string; again: () => void }) => (
  <div className="ad-none">
    <Failed {...x} />
  </div>
)

/** Both long lists come 50 at a time (API-062, API-065). */
const EACH = 50
const lastOf = (total: number) => Math.max(1, Math.ceil(total / EACH))
/** For the words over a list: which of them these are. */
export const spanOf = (page: number, total: number) => ({ from: count((page - 1) * EACH + 1), to: count(Math.min(total, page * EACH)), n: count(total) })
export const isLong = (total: number) => total > EACH

/** Over a long list: which of it this is, and the ones before and after. */
export function Pager({ page, total, children }: { page: number; total: number; children: string }) {
  const last = lastOf(total)
  // Kept as keys at either end, so the one just pressed doesn't lose the cursor.
  const key = (to: number, label: string, icon: LucideIcon) => {
    const off = to < 1 || to > last
    return (
      <Ghost label={label} aria-disabled={off || undefined} onClick={() => !off && turn({ page: to > 1 ? to : undefined })}>
        <I of={icon} size={20} />
      </Ghost>
    )
  }
  return (
    <div className="ad-pager">
      <small className="num" role="status">
        {children}
      </small>
      {last > 1 && (
        <>
          {key(page - 1, t("Previous page"), ChevronLeft)}
          {key(page + 1, t("Next page"), ChevronRight)}
        </>
      )}
    </div>
  )
}

/**
 * Another page of a list starts at its top. One past the end, asked for by its address or left behind when the last one on
 * it went, gives way to the last there is.
 */
export function usePages(box: RefObject<HTMLElement | null>, page: number, shown?: { key: string; total: number }) {
  useEffect(() => void box.current?.scrollTo(0, 0), [box, shown?.key])
  const last = shown && lastOf(shown.total)
  useEffect(() => {
    if (last && page > last) turn({ page: last > 1 ? last : undefined })
  }, [page, last])
}

type Asks = { yes: string; busy: boolean; off?: boolean; error?: string; onYes: () => void; onNo: () => void; children: ReactNode; field?: ReactNode }
/** Asked once more, where the key was. The cursor goes to what is to be typed, or to Cancel; Escape is Cancel. */
export function Asked({ children, field, error, onNo, ...rest }: Asks) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current!.querySelector<HTMLElement>("input, .ask-b .is-plain")!.focus({ preventScroll: true }), [])
  return (
    <div
      ref={box}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.nativeEvent.isComposing) return
        e.preventDefault()
        onNo()
      }}
    >
      <Sure {...rest} onNo={onNo}>
        <p>{children}</p>
        {field}
        <Oops>{error}</Oops>
      </Sure>
    </div>
  )
}

export const banWords = (name: string) =>
  t("Ban {name}? They're signed out everywhere at once. Messages not delivered yet are canceled, open requests are declined, and every open report about them is closed. They aren't told. You can unban them later under Users.", { name })
/** The one ban the server refuses, which it says in English. */
export const banning = <T,>(run: () => Promise<T>) => inWords(run, (e) => (e.status === 403 ? t("Admins can't be banned.") : undefined))
