// How a picture stands in the frame its avatar is cut from (RULE-AVATAR-001). Everything is counted in sides of that
// frame: 0, 0 is its middle, and at `z` 1 the shorter side of the picture just fills it.

export const CLOSEST = 4
/** `turns`: quarters to the left. */
export type Look = { z: number; x: number; y: number; turns: number }
type Of = { width: number; height: number }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** How far it can go either way with the frame still full. */
const room = ({ width: w, height: h }: Of, { z, turns }: Look) => {
  const m = Math.min(w, h), [a, b] = turns % 2 ? [h, w] : [w, h]
  return [((a / m) * z - 1) / 2, ((b / m) * z - 1) / 2]
}
/** Back to where the frame is full. */
export function settled(of: Of, look: Look): Look {
  const z = clamp(look.z, 1, CLOSEST), [x, y] = room(of, { ...look, z })
  return { ...look, z, x: clamp(look.x, -x, x), y: clamp(look.y, -y, y) }
}
/** Held past an end, it follows with three tenths of the rest. */
const PULL = 0.3
const past = (v: number, a: number, b: number) => (v < a ? a - (a - v) * PULL : v > b ? b + (v - b) * PULL : v)
export function held(of: Of, look: Look): Look {
  const [x, y] = room(of, { ...look, z: Math.max(1, look.z) })
  return { ...look, x: past(look.x, -x, x), y: past(look.y, -y, y) }
}
export const heldZoom = (z: number) => past(z, 1, CLOSEST)
/** As near as `z`, about a point that stays where it is. */
export const zoomed = (look: Look, z: number, px = 0, py = 0): Look => ({ ...look, z, x: px - ((px - look.x) * z) / look.z, y: py - ((py - look.y) * z) / look.z })
/** A quarter to the left, about the middle of the frame. */
export const turned = (look: Look): Look => ({ ...look, turns: look.turns + 1, x: look.y, y: -look.x })
/** As it was at first; turned on to the nearest upright, not all the way back. */
export const fresh = (look?: Look): Look => ({ z: 1, x: 0, y: 0, turns: look ? Math.round(look.turns / 4) * 4 : 0 })
/** Where the slider stands, from 0 to 1: every time it is twice as near is half of the way. */
export const wayOf = (z: number) => Math.log2(z) / Math.log2(CLOSEST)
export const zoomAt = (way: number) => CLOSEST ** way
