import { useRef, type MouseEvent, type PointerEvent } from "react"

export const HOLD_MS = 350
/** The finger stayed. What opens is under it: the browser's own menu for such a finger, and the press it makes when it lifts soon, would be that one's, so both are refused. */
export function stays() {
  navigator.vibrate?.(8)
  const no = (e: Event) => e.preventDefault(), over = () => (removeEventListener("contextmenu", no, true), removeEventListener("touchend", no, true))
  addEventListener("contextmenu", no, true)
  addEventListener("touchend", no, { capture: true, passive: false })
  for (const end of ["pointerup", "pointercancel"]) addEventListener(end, () => setTimeout(over, 50), { capture: true, once: true })
}
/**
 * For a row that can be pressed and has more to it: `more` runs on a right click, on the keyboard's menu key and under a
 * finger that stays, which iOS tells no page about. It is given where the menu goes.
 */
export function useHold(go?: () => void, more?: (at: { x: number; y: number }) => void) {
  const timer = useRef(0), stayed = useRef(false), stop = () => clearTimeout(timer.current)
  if (!more) return { onClick: go }
  const at = (el: HTMLElement, x: number, y: number) => {
    const b = el.getBoundingClientRect()
    more(x || y ? { x, y } : { x: b.left + 24, y: b.bottom })
  }
  return {
    onClick: (e: MouseEvent) => {
      if (!stayed.current) return go?.()
      stayed.current = false
      e.stopPropagation()
    },
    onPointerDown: ({ pointerType, currentTarget: el, clientX, clientY }: PointerEvent<HTMLElement>) => {
      stayed.current = false
      if (pointerType !== "mouse") timer.current = window.setTimeout(() => ((stayed.current = true), stays(), at(el, clientX, clientY)), HOLD_MS)
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: MouseEvent<HTMLElement>) => {
      e.preventDefault()
      if ((e.nativeEvent as globalThis.PointerEvent).pointerType !== "touch") at(e.currentTarget, e.clientX, e.clientY)
    },
  }
}
