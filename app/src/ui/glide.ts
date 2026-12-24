export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches

const on = new WeakMap<Element, () => void>()
/** It is being scrolled by `glide` right now. */
export const gliding = (el: Element) => on.has(el)
/** Scrolls to `to`, or to its end wherever that is by then. A wheel, a finger or the scrollbar takes over. */
export function glide(el: HTMLElement, to: number | "end", ms = 260) {
  on.get(el)?.()
  const goal = () => Math.max(0, Math.min(el.scrollHeight - el.clientHeight, to === "end" ? Infinity : to))
  let from = el.scrollTop
  if (calm() || document.hidden || Math.abs(goal() - from) < 2) return void (el.scrollTop = goal())
  // From far away it starts a screen and a half off rather than racing past everything between.
  const most = el.clientHeight * 1.5
  if (Math.abs(goal() - from) > most * 2) from = goal() - Math.sign(goal() - from) * most
  let id = 0
  const start = performance.now()
  const stop = () => {
    cancelAnimationFrame(id)
    on.delete(el)
    for (const k of ["wheel", "touchstart", "pointerdown"] as const) el.removeEventListener(k, stop)
  }
  const step = (now: number) => {
    const k = Math.min(1, Math.max(0, (now - start) / ms))
    el.scrollTop = from + (goal() - from) * (1 - (1 - k) ** 3)
    if (k < 1) id = requestAnimationFrame(step)
    else stop()
  }
  on.set(el, stop)
  for (const k of ["wheel", "touchstart", "pointerdown"] as const) el.addEventListener(k, stop, { passive: true })
  id = requestAnimationFrame(step)
}
