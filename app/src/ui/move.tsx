import { Component, createRef, type ReactNode } from "react"

// Transitions. The screen is measured just before a change is drawn and again after, and what changed gets the way
// between. What appears brings its own (`is-pop`, `is-in` in the styles); here is moving, growing, changing between light
// and dark, going and being replaced.
//   data-flip   a row: from where it was to where it is; one that changed places with others fades out and in again there
//   data-grow   a box: from its old height to its new one; the value says what is in it
// Menus, dialogs and rows taken away leave a copy that fades; when a column shows something else, the old goes first and
// the new comes after. On a phone only rows, cards and `data-out`: whole pages and sheets are screens/phone.tsx's.

const EASE = "cubic-bezier(.2,.8,.2,1)"
/** Room given away and taken over must move alike, or the edges come apart. */
const SLIDE = { duration: 300, easing: EASE, fill: "backwards" } as const
/** Over everything, with an entrance of their own. */
const OVER = ".scrim, .modal, .menu.is-pop, .md.is-pop, .viewer, .drop, .down"
/** Replaced as a whole. */
const PART = ".list, .list-b, .people, .chat, .bar-id, .t-box, .set-b, .v-body, .comp, .pickbar, .stopped, .t-wrap, .t-done, .nod"
/** Taken away on their own. */
const BIT = ".side, .seekbar, .offline, .foot, .ask, .re, .atts, .prev, [data-flip]"
const COLUMN = ".list, .people, .chat"
/** On a phone. */
const SMALL = "[data-flip], .nod, .re, .atts, .prev, [data-out]"
const ROLL = ".scroll, .thread, .finder-l, .shotbox, .gives, .v-body, .md-l, .md .tabs"

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches
const shown = (e: Element) => e.isConnected && e.getClientRects().length > 0
const all = (dev: Element, sel: string) => [...dev.querySelectorAll<HTMLElement>(sel)].filter((e) => shown(e) && !e.closest(".is-leaving, .swap-o"))
type Rect = { x: number; y: number; w: number; h: number }
/** Where an element is on the page's own ground. */
const ruler = (dev: Element) => {
  const o = dev.getBoundingClientRect()
  return (e: Element): Rect => {
    const r = e.getBoundingClientRect()
    return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }
  }
}
type Room = { n: number; y: number }
/** How much is empty over the messages while they don't fill the pane: they stand at the bottom of it. */
const room = (flow: Element | null | undefined): Room | null => {
  const e = flow?.firstElementChild as HTMLElement | null | undefined
  if (!flow || !e) return null
  return { n: flow.childElementCount, y: e.offsetTop - (flow as HTMLElement).offsetTop - parseFloat(getComputedStyle(flow).paddingTop) - parseFloat(getComputedStyle(e).marginTop) }
}
/** Only the outermost. */
const outer = (l: HTMLElement[]) => l.filter((e) => !l.some((x) => x !== e && x.contains(e)))

/** It, the dialog in what dims the page, and what stands on that: they come one after the other, and go so too. */
const layers = (e: Element) => {
  const on = e.matches(".scrim") ? e.firstElementChild : null
  return [e, ...(on ? [on] : []), ...(e.matches(`${OVER}, .side`) ? (on ?? e).children : [])] as HTMLElement[]
}
/** `as`: how each of its layers looked, as it may be only half way in. */
type Was = { r: Rect; up: HTMLElement | null; roll: [Element, number, number][]; as: { opacity: string; transform: string }[] }
type Look = {
  dev: HTMLElement
  skin?: string
  wide: boolean
  end: HTMLElement[]
  tops: [HTMLElement, number][]
  flip: Map<HTMLElement, Rect>
  rows: Set<Element | null>
  held?: Element | null
  grow: [HTMLElement, number, string | undefined, Room | null][]
  there: Map<HTMLElement, Was>
}

function look(dev: HTMLElement): Look {
  const at = ruler(dev), wide = dev.dataset.dev === "d", rows = all(dev, "[data-flip]")
  return {
    dev,
    skin: dev.dataset.theme,
    wide,
    end: wide ? all(dev, ".thread").filter((e) => e.scrollHeight - e.scrollTop - e.clientHeight < 8) : [],
    tops: all(dev, ".thread").map((e) => [e, e.scrollTop]),
    flip: new Map((wide ? all(dev, "[data-flip], .thread") : rows).map((e) => [e, at(e)])),
    rows: new Set(rows.map((e) => e.parentElement)),
    // By the keys, and back where it was, one of my groups goes along the others too.
    held: dev.querySelector("[data-lift], .rail-l > :focus"),
    grow: all(dev, wide ? "[data-grow], .thread" : "[data-grow]").map((e) => [e, e.offsetHeight, e.dataset.grow, room(e.closest(".flow"))]),
    there: new Map(
      all(dev, wide ? `${OVER}, ${PART}, ${BIT}` : SMALL).map((e) => [
        e,
        {
          r: at(e),
          up: e.closest(".catch")?.parentElement ?? e.parentElement,
          roll: e.matches("[data-flip]") ? [] : [e, ...e.querySelectorAll(ROLL)].filter((x) => x.scrollTop || x.scrollLeft).map((x) => [x, x.scrollTop, x.scrollLeft]),
          as: (e.matches("[data-flip]") ? [] : layers(e)).map((x) => getComputedStyle(x)).map(({ opacity, transform }) => ({ opacity, transform })),
        },
      ]),
    ),
  }
}

type Go = { keys: Keyframe[]; how: KeyframeAnimationOptions }
/** Puts a copy back where it was, takes it out from as much of it as there was and drops it. `go`: how, when it isn't by fading. */
function fade(dev: Element, g: HTMLElement, up: Element, r: Rect, ms: number, to: Keyframe = {}, wait = 0, go?: Go | null, opacity = "1") {
  g.inert = true
  g.ariaHidden = "true"
  g.classList.add("is-leaving")
  g.style.cssText = `${g.style.display ? `display:${g.style.display};` : ""}position:absolute;inset:auto;left:0;top:0;width:${r.w}px;height:${r.h}px;margin:0;box-sizing:border-box`
  up.append(g)
  const now = ruler(dev)(g)
  g.style.left = `${r.x - now.x}px`
  g.style.top = `${r.y - now.y}px`
  g.animate(go?.keys ?? [{ opacity }, { opacity: 0, ...to }], { duration: ms, delay: wait, ...go?.how, fill: "both" }).onfinish = () => g.remove()
}

function leave(dev: Element, e: HTMLElement, { r, up, roll, as }: Was, dx = 0, cut?: Go) {
  // The find bar folds up, its lower edge moving with the messages.
  const go: Go | null = cut ?? (e.matches(".seekbar") ? { keys: [{ height: `${r.h}px` }, { height: 0, paddingBlock: 0, opacity: 0 }], how: SLIDE } : null)
  // Only hidden, because the window got narrow, it's still needed: a copy fades instead.
  const g = e.isConnected ? (e.cloneNode(true) as HTMLElement) : e
  const side = e.matches(".side"), over = side || e.matches(OVER), menu = e.matches(".menu, .md")
  while (up && !shown(up)) up = up.isConnected ? up.parentElement : null
  if (!up) return false
  if (g !== e && e.matches(COLUMN)) g.style.display = "flex"
  const to = menu ? { transform: "translateY(-4px) scale(.985)" } : side ? { transform: "translateX(12px)" } : dx && e.matches(COLUMN) ? { transform: `translateX(${-dx}px)` } : {}
  fade(dev, g, menu ? (up.closest(".win") ?? up) : up, r, over ? 120 : 100, to, over ? 40 : 0, go, as[0]?.opacity)
  if (menu) g.style.zIndex = "70"
  // The words go before what they stand on, so they never show through onto those below.
  if (over)
    layers(g).forEach((c, i) => {
      if (c.parentElement === g && g.matches(".scrim")) Object.assign(c.style, as[i])
      else if (i) c.animate([{ opacity: as[i]?.opacity }, { opacity: 0 }], { duration: 60, fill: "forwards" })
    })
  const a = g === e ? null : [e, ...e.querySelectorAll("*")], b = a && [g, ...g.querySelectorAll("*")]
  for (const [x, scrollTop, scrollLeft] of roll) Object.assign(a && b ? b[a.indexOf(x)] : x, { scrollTop, scrollLeft })
  return true
}

/**
 * The rows that changed places: they don't pass over others, but fade out where they were and in where they are. As many as
 * can keep their order among those beside them only slide, and so do all of those that one was dragged along.
 */
function hops({ flip, held }: Look, at: (e: Element) => Rect) {
  type Row = { e: HTMLElement; was: number; y: number; n: number; up?: Row }
  const beside = new Map<Element | null, Row[]>(), out = new Set<HTMLElement>()
  for (const [e, r] of flip) if (shown(e) && e.matches("[data-flip]") && e.parentElement !== held?.parentElement) beside.set(e.parentElement, [...(beside.get(e.parentElement) ?? []), { e, was: r.y, y: at(e).y, n: 1 }])
  for (const l of beside.values()) {
    l.sort((a, b) => a.was - b.was)
    if (l.every((x, i) => !i || x.y >= l[i - 1].y)) continue
    // The longest run that is still in order.
    let last = l[0]
    l.forEach((x, i) => {
      for (const a of l.slice(0, i)) if (a.y <= x.y && a.n >= x.n) (x.up = a), (x.n = a.n + 1)
      if (x.n > last.n) last = x
    })
    const keep = new Set<Row>()
    for (let x: Row | undefined = last; x; x = x.up) keep.add(x)
    for (const x of l) if (!keep.has(x)) out.add(x.e)
  }
  return out
}

/** Light to dark and back: the old one lies on top and fades. */
function skin(dev: HTMLElement, old?: string) {
  const g = dev.cloneNode(true) as HTMLElement, a = dev.querySelectorAll("*"), b = g.querySelectorAll("*")
  delete g.dataset.dev
  if (old) g.dataset.theme = old
  fade(dev, g, dev.parentElement!, { x: 0, y: 0, w: dev.offsetWidth, h: dev.offsetHeight }, 260)
  a.forEach((e, i) => {
    if (e.scrollTop) b[i].scrollTop = e.scrollTop
    if (e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement) (b[i] as HTMLInputElement).value = e.value
    if (e instanceof HTMLCanvasElement) (b[i] as HTMLCanvasElement).getContext("2d")?.drawImage(e, 0, 0)
  })
}

const px = (c: CSSStyleDeclaration, k: string) => parseFloat(c.getPropertyValue(k)) || 0

function settle(was: Look) {
  const { dev, skin: tone, wide, flip, rows, held, grow, there, end, tops } = was
  if (!dev.isConnected) return
  if (tone !== dev.dataset.theme) return skin(dev, tone)
  // With the box as small as it is going to be, the messages were let down to their end already: they go there as it shrinks.
  const slid = tops.filter(([e, top]) => shown(e) && e.scrollTop < top && e.scrollHeight - e.scrollTop - e.clientHeight < 2)
  for (const [e, a, sig, up] of grow) {
    if (!shown(e)) continue
    const on = e.getAnimations().find((x) => x.id === "grow")
    if (on && sig === e.dataset.grow) continue
    on?.cancel()
    const b = e.offsetHeight
    if (Math.abs(a - b) <= 1) continue
    const c = getComputedStyle(e)
    const pad = c.boxSizing === "border-box" ? 0 : ["padding-top", "padding-bottom", "border-top-width", "border-bottom-width"].reduce((n, k) => n + px(c, k), 0)
    // The empty room over the messages gives way with it; otherwise the growth would land on the ones above at once.
    const flow = up && e.closest(".flow"), now = room(flow)
    if (flow && now && now.n === up.n && Math.abs(now.y - up.y) > 1) {
      const top = px(getComputedStyle(flow), "padding-top")
      flow.animate([up.y, now.y].map((y) => ({ paddingTop: `${top + y}px` })), { duration: 260, easing: EASE })
    }
    e.animate([a, b].map((h) => ({ height: `${h - pad}px`, maxHeight: "none", overflow: "hidden" })), { id: "grow", duration: 260, easing: EASE })
  }
  for (const [e, top] of slid) e.scrollTop = top
  const at = ruler(dev)
  // Rows that go or change places fade a little first, then the others close up, and what is new comes last.
  const hop = hops(was, at), gap = hop.size || [...there].some(([e, x]) => x.up?.isConnected && !shown(e) && (!wide || e.matches("[data-flip]"))) ? 70 : 0
  // Where rows give way to a new one, that one comes once they have: no two are ever on top of each other.
  const slides = new Set<Element | null>(), late = (e: Element) => (slides.has(e.parentElement) ? gap + 180 : 0)
  for (const e of hop) leave(dev, e, there.get(e)!)
  for (const [e, r] of flip) {
    if (!shown(e)) continue
    if (hop.has(e)) {
      e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, delay: gap + 80, fill: "backwards" })
      continue
    }
    const n = at(e), y = r.y - n.y
    // Older messages came in over it, and who said it went from its top: its words stand where they did.
    const up = e.previousElementSibling as HTMLElement | null
    if (e.dataset.msg && up && !flip.has(up) && Math.abs(y + r.h - n.h) < 1) continue
    // Another width is the text folding with the window: that goes with the window, not by sliding.
    if (Math.abs(y) > 1 && Math.abs(r.w - n.w) < 1) {
      slides.add(e.parentElement)
      const slide = e.animate([{ transform: `translateY(${y}px)` }, { transform: "translateY(0)" }], { ...SLIDE, duration: e.parentElement === held?.parentElement ? 200 : SLIDE.duration, delay: gap, composite: "add" })
      if (e !== held) continue
      // The one that goes along lies over the others until it is in its place.
      Object.assign(e.style, { position: "relative", zIndex: "1" })
      slide.onfinish = slide.oncancel = () => Object.assign(e.style, { position: "", zIndex: "" })
    }
  }
  if (gap) for (const e of all(dev, "[data-flip].is-in")) if (!flip.has(e)) e.getAnimations().forEach((x) => x.effect?.updateTiming({ delay: gap + 80 }))
  if (!wide) {
    // A row counts as new only in a list that was there; a page pushed in brings all of its own.
    outer([...there.keys()].filter((e) => !shown(e))).forEach((e) => leave(dev, e, there.get(e)!))
    const come = outer(all(dev, "[data-flip], .prev").filter((e) => !there.has(e))).filter(
      (e) => !e.matches(".is-in, .is-pop") && (rows.has(e.parentElement) || there.has(e.closest<HTMLElement>("[data-flip]")!)),
    )
    for (const e of come) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, delay: late(e) || gap + 80, fill: "backwards" })
    return
  }
  const old = outer([...there.keys()].filter((e) => !shown(e)))
  // What came with a dialog or a file opened is in that one's own entrance.
  const fresh = (e: Element) => {
    const o = e.parentElement?.closest<HTMLElement>(OVER)
    return !o || there.has(o)
  }
  const come = outer(all(dev, `${PART}, [data-flip]`).filter((e) => !there.has(e))).filter((e) => !e.matches(".is-in, .is-pop") && (!e.matches("[data-flip]") || rows.has(e.parentElement)) && fresh(e))
  // The window got narrow or wide and the list folds away or comes out: the chat's left edge slides, the list cut to it.
  const list = [old, come].map((l) => l.find((e) => e.matches(".list"))), chat = all(dev, ".chat").find((e) => there.has(e))
  if (chat && !list[0] !== !list[1]) {
    const shut = !!list[0], e = (list[0] ?? list[1])!, w = shut ? there.get(e)!.r.w : at(e).w
    const how = { duration: 320, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "backwards", id: "slide" } as const
    // Dragged back before the last one was done: on from where it stopped.
    dev.querySelectorAll(".list.is-leaving").forEach((x) => x.remove())
    for (const x of [...chat.getAnimations(), ...e.getAnimations()]) if (x.id === "slide") x.cancel()
    const from = there.get(chat)!.r, to = at(chat), m = from.x - to.x
    const keys = [shut ? w - m : -m, shut ? w : 0].map((n) => ({ clipPath: `inset(0 ${n}px 0 0)` }))
    if (shut) leave(dev, e, there.get(e)!, 0, { keys, how })
    else e.animate(keys, how)
    // Never narrower than at either end, so no bubble folds on the way.
    const minWidth = `${Math.min(from.w, to.w)}px`
    chat.animate([{ marginLeft: `${m}px`, minWidth }, { marginLeft: 0, minWidth }], how)
    for (const l of [old, come]) if (l.includes(e)) l.splice(l.indexOf(e), 1)
  }
  // Bubbles fold while it slides: a pane that was at its end stays there.
  if (chat?.getAnimations().some((x) => x.id === "slide")) for (const e of end) if (chat.contains(e)) e.scrollTop = e.scrollHeight
  // Further in: the old goes left, the new comes from the right; and the other way back. Whole pages, and the list and the
  // chat of a narrow window.
  const small = !!dev.querySelector(".win.is-small")
  const dx = come.some((e) => e.matches(small ? ".chat" : ".is-page")) ? 16 : (small ? come : old).some((e) => e.matches(small ? ".list" : ".is-page")) ? -16 : 0
  const gone = old.filter((e) => leave(dev, e, there.get(e)!, dx))
  // Opened before the last one was gone: the page is as dim as it was, and goes on from there.
  const dim = [...dev.querySelectorAll<HTMLElement>(".scrim.is-leaving")].at(-1), next = dim && all(dev, ".scrim").find((e) => !there.has(e))
  if (dim && next) {
    next.animate([{ opacity: getComputedStyle(dim).opacity }, { opacity: 1 }], 160)
    dim.style.background = "none"
  }
  for (const e of come)
    e.animate([{ opacity: 0, transform: dx && e.matches(COLUMN) ? `translateX(${dx}px)` : "none" }, { opacity: 1, transform: "none" }], { easing: EASE, duration: 180, delay: late(e) || (gone.length ? 100 : 0), fill: "backwards" })
  // Those with an entrance of their own wait for the old to be gone too.
  if (gone.length) for (const e of all(dev, `${PART}, .side`)) if (!there.has(e) && e.matches(".is-in, .side")) Object.assign(e.style, { animationDelay: "100ms", animationFillMode: "both" })
}

/** The ground everything is drawn on. `still`: this change is a fresh start and is only drawn. */
export class Ground extends Component<{ dev: "d" | "p"; theme: string; size: string; still?: string; children: ReactNode }> {
  private ref = createRef<HTMLDivElement>()
  override getSnapshotBeforeUpdate(prev: Readonly<Ground["props"]>) {
    return prev.dev !== this.props.dev || prev.still !== this.props.still || document.hidden || calm() ? null : look(this.ref.current!)
  }
  override componentDidUpdate(_p: unknown, _s: unknown, was: Look | null) {
    if (was) settle(was)
  }
  override render() {
    const { dev, theme, size, children } = this.props
    return (
      <div ref={this.ref} className={`ground ${dev === "d" ? "wide" : "phone is-touch"}`} data-dev={dev} data-theme={theme} data-size={size}>
        {children}
      </div>
    )
  }
}
