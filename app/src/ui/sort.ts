import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent as Press, type RefObject } from "react"
import { stays } from "./hold"
import { setUi } from "./state"

// Rows that are dragged up and down to another place among them: my groups, and the channels of one in its settings. The
// others make way as it goes along, and where it is let go is its place. The rows are those children of `root` that have
// a `data-flip`: what changes places slides there (move.tsx).

/** `at`: where the held one was, `to`: where it would land, `by`: how far it is from its place, `tall`: the room it takes. */
type Drag = { at: number; to: number; by: number; tall: number }
/** This near to the edge of what is seen of the list, it scrolls. */
const EDGE = 36
/** So far a pointer goes before a row goes along. A finger that has to stay first goes no further than FAR until then. */
const SLACK = 4, FAR = 8, STAY_MS = 300

export const moved = <T>(l: T[], from: number, to: number) => l.toSpliced(from, 1).toSpliced(to, 0, l[from])

/** `stay`: where a finger that moves scrolls, it takes a row along only after it stayed on it. */
export function useSort(root: RefObject<HTMLElement | null>, save: (from: number, to: number) => void, stay = false) {
  const [drag, setDrag] = useState<Drag>(), took = useRef(false), held = useRef(false)
  useEffect(() => {
    const el = root.current!, no = (e: Event) => held.current && e.preventDefault()
    // From the start: Safari asks nobody who comes while the finger is down.
    el.addEventListener("touchmove", no, { passive: false })
    return () => el.removeEventListener("touchmove", no)
  }, [root])
  const hold = (e: Press<HTMLElement>, at: number) => {
    took.current = false
    if (e.button || !e.isPrimary) return
    const key = e.currentTarget, waits = stay && e.pointerType !== "mouse", box = key.closest(".scroll, .pscroll, .rail-l")!
    const rows = [...root.current!.querySelectorAll<HTMLElement>(":scope > [data-flip]")], gap = parseFloat(getComputedStyle(root.current!).rowGap) || 0
    if (rows.length < 2) return
    const tops = rows.map((x) => x.offsetTop - rows[0].offsetTop), mids = rows.map((x, i) => tops[i] + x.offsetHeight / 2), tall = rows[at].offsetHeight
    const most = tops.at(-1)! + rows.at(-1)!.offsetHeight - tall - tops[at], start = e.clientY, from = start + box.scrollTop
    // The room it leaves at its ends isn't the list: on a phone the tabs lie over the lower one.
    const [high, low] = ((c) => [c.paddingTop, c.paddingBottom].map(parseFloat))(getComputedStyle(box)), roll = (over: number) => Math.min(14, Math.max(0, over) / 5)
    let y = start, to = at, frame = 0, went = false
    /** Where it goes from here, and how far it is from its place. */
    const find = () => {
      const by = Math.max(-tops[at], Math.min(most, y + box.scrollTop - from)), head = tops[at] + by
      const up = mids.findIndex((m, i) => i < at && head < m), down = mids.findLastIndex((m, i) => i > at && head + tall > m)
      to = up >= 0 ? up : down >= 0 ? down : at
      return by
    }
    const tick = () => {
      if (!key.isConnected) return
      const { top, bottom } = box.getBoundingClientRect()
      box.scrollTop += roll(y - bottom + low + EDGE) - roll(top + high + EDGE - y)
      const by = find()
      setDrag({ at, to, by, tall: tall + gap })
      frame = requestAnimationFrame(tick)
    }
    const take = () => {
      took.current = held.current = true
      key.focus({ preventScroll: true })
      tick()
    }
    const timer = waits ? setTimeout(() => (stays(), take()), STAY_MS) : 0
    const move = (e: PointerEvent) => {
      y = e.clientY
      went ||= Math.abs(y - start) > SLACK
      if (frame) return
      if (!waits) return void (went && take())
      if (Math.abs(y - start) > FAR) end(e)
    }
    const end = (e: Event) => {
      // Let go of between two frames, it goes where the pointer is, not where the last frame had it.
      if (frame && e.type === "pointerup") {
        y = (e as PointerEvent).clientY
        find()
      }
      for (const x of ["pointerup", "pointercancel"] as const) key.removeEventListener(x, end)
      key.removeEventListener("pointermove", move)
      removeEventListener("keydown", drop, true)
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      held.current = false
      if (!frame) return
      if (e.type === "pointerup" && to !== at) save(at, to)
      // Drawn anew, all of it: that is what the rows slide by.
      else setUi({})
      setDrag(undefined)
      // Taken along to nowhere, it was only pressed. The browser makes no press of a finger that stayed.
      if (e.type === "pointerup" && !went) key.click()
    }
    // Escape lets go of what is held, and closes nothing.
    const drop = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.preventDefault()
      end(e)
    }
    key.setPointerCapture(e.pointerId)
    addEventListener("keydown", drop, true)
    key.addEventListener("pointermove", move)
    for (const x of ["pointerup", "pointercancel"] as const) key.addEventListener(x, end)
  }
  const lift = (i: number) => {
    const by = !drag ? 0 : i === drag.at ? drag.by : i > drag.at && i <= drag.to ? -drag.tall : i < drag.at && i >= drag.to ? drag.tall : 0
    return { "data-lift": drag?.at === i ? "up" : undefined, style: { "--y": `${by}px` } as CSSProperties }
  }
  return { hold, /** What a row is given: how far it is from its place, and whether it is the held one. */ lift, /** The press that ends a drag presses nothing. */ dragged: (e: MouseEvent) => took.current && e.detail > 0 }
}
