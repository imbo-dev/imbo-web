import type { Aim, Ball, Face, Spot } from "../cast"
import { stageOf, type Bubble, type Head } from "./stage"

// How the two of them move (prototype/parts/g3-cast.js). A page only says where they go, how big, what they look at and with
// which face; they walk there on springs, and turned round half way they go on from the speed they had. Standing still they
// breathe, blink every few seconds and look at each other. Nothing is drawn while nothing is seen to change.

/** Laughing, asleep, how much of it is there. */
const FACES: Record<Face, [done: number, offline: number, show: number]> = { open: [0, 0, 1], smile: [1, 0, 1], sleep: [0, 1, 1], ghost: [0, 0, 0.34] }

/** A critically damped spring, exact for a frame of any length; `f`: how fast. */
type Springs = Record<string, number>
function pull(s: Springs, k: string, to: number, f: number, dt: number) {
  const w = 2 * Math.PI * f, d = s[k] - to, v = s[`v${k}`] ?? 0, m = (v + w * d) * dt, e = Math.exp(-w * dt)
  s[k] = to + (d + m) * e
  s[`v${k}`] = (v - w * m) * e
}
/** Every 4.3 s, now and then twice. */
function blinkAt(t: number) {
  const c = t % 4.3, one = (s: number) => {
    const q = (c - s) / 0.15
    return q > 0 && q < 1 ? Math.sin(q * Math.PI) : 0
  }
  return Math.max(one(2.1), Math.floor(t / 4.3) % 2 ? one(2.36) : 0)
}
/** A shake of the head, smaller and smaller; `q`: seconds since it began. */
const noAt = (q: number) => (q >= 0 && q < 1 ? Math.sin(q * 14) * Math.exp(-q * 4) * 0.6 : 0)
/** Every 7.7 s a look at the other, 1.4 s long, not both at once. */
const glance = (t: number, i: number) => (t + i * 3.4) % 7.7 > 6.3
const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v))

function look(now: Springs, at: Spot | undefined, t: number, i: number): [yaw: number, pitch: number] {
  if (!at) return [Math.sin(t * 0.31 + i * 2.1) * 0.12, 0.04 + Math.sin(t * 0.23 + i) * 0.05]
  const d = Math.max(now.r * 2.6, 1)
  return [clamp(Math.atan2(at.x - now.x, d), 0.55), clamp(Math.atan2(now.y - at.y, d), 0.42)]
}
const born = (a: Ball): Springs => {
  const [done, offline] = FACES[a.face ?? "open"]
  return { x: a.x, y: a.y, r: a.r, show: 0, done, offline, yaw: 0, pitch: 0.06, up: Infinity, noAt: -9 }
}

/** Acts on `canvas` until it is dropped. `aim`, `dark`: what is wanted now; `first`: called once it shows. Null: no card for it. */
export function act(canvas: HTMLCanvasElement, aim: (w: number, h: number) => Aim, dark: () => number, first: () => void) {
  const stage = stageOf(canvas)
  if (!stage) return null
  const quiet = matchMedia("(prefers-reduced-motion: reduce)"), start = performance.now()
  const who: (Springs | undefined)[] = [undefined, undefined], did: { hop?: number; no?: number }[] = [{}, {}]
  let bub: Springs | undefined, bubAt: number | undefined, last = start, size: { w: number; h: number } | undefined, was = "", raf = 0, shown = false
  const tone: Springs = { v: dark() }
  const watch = new ResizeObserver(() => (size = undefined))
  watch.observe(canvas)

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    if (!stage.ready()) return void (was = "")
    if (!size) {
      const [w, h] = [canvas.offsetWidth, canvas.offsetHeight]
      if (!w || !h) return
      stage.resize(w, h, Math.min(devicePixelRatio, 2))
      size = { w, h }
      was = ""
    }
    const t = (now - start) / 1000, dt = Math.min(0.064, Math.max(0, (now - last) / 1000)), calm = quiet.matches, want = aim(size.w, size.h)
    last = now
    const heads: (Head | undefined)[] = []
    for (const i of [0, 1]) {
      const a = i ? want.k : want.w, mate = i ? want.w : want.k
      const x = (who[i] ??= a && born(a))
      if (!x) continue
      const [done, offline, much] = FACES[a?.face ?? "open"], at = a?.look === "other" || (!a?.look && !calm && glance(t, i)) ? mate : (a?.look as Spot | undefined), [yaw, pitch] = look(x, at, t, i)
      const to = { x: a?.x ?? x.x, y: a?.y ?? x.y, r: a?.r ?? x.r, show: a ? (a.show ?? 1) * much : 0, done, offline, yaw, pitch }
      if (calm || !shown) Object.assign(x, to, { blink: 0 })
      else {
        pull(x, "x", to.x, 1.35, dt)
        pull(x, "y", to.y, 1.35, dt)
        pull(x, "r", to.r, 1.6, dt)
        pull(x, "show", to.show, to.show < x.show ? 4.5 : 2.6, dt)
        pull(x, "done", done, 2.4, dt)
        pull(x, "offline", offline, 2.4, dt)
        pull(x, "yaw", yaw, 1.1, dt)
        pull(x, "pitch", pitch, 1.1, dt)
        // A hop: thrown up once, its own spring brings it back.
        if (a && a.hop !== did[i].hop) x.up = t + i * 0.09
        if (x.up <= t) Object.assign(x, { up: Infinity, vy: -x.r * 7.5 })
        if (a && a.no !== did[i].no) x.noAt = t
      }
      if (a) did[i] = { hop: a.hop, no: a.no }
      if (!a && x.show < 0.004) {
        who[i] = undefined
        continue
      }
      const breath = calm ? 0 : Math.sin(t * 1.85 + i * 2.3) * 0.016
      heads[i] = { x: x.x, y: x.y, r: x.r, show: x.show, yaw: x.yaw + (calm ? 0 : noAt(t - x.noAt)), pitch: x.pitch, blink: calm ? 0 : blinkAt(t + i * 1.7), done: x.done, offline: x.offline, lean: (i ? -0.1 : 0.1) + x.yaw * 0.16, sx: 1 - breath, sy: 1 + breath }
    }
    const b = want.b
    let bubble: Bubble | null = null
    // It comes once what was there before has gone: out of half its size; away it shrinks back.
    bubAt = b ? (bubAt ?? t + 0.14) : undefined
    if (b && !bub && (calm || !shown || t >= bubAt!)) bub = { x: b.x, y: b.y, unit: b.unit / 2, full: b.unit, show: 0, turn: b.side === 1 ? 1 : 0 }
    if (bub) {
      if (b) Object.assign(bub, { full: b.unit, side: b.side === 1 ? 1 : 0 })
      const to: Springs = { x: b?.x ?? bub.x, y: b?.y ?? bub.y, unit: b?.unit ?? bub.full / 2, show: b ? 1 : 0, turn: bub.side }
      if (calm || !shown) Object.assign(bub, to)
      else for (const k in to) pull(bub, k, to[k], k === "show" || k === "unit" ? (b ? 2.8 : 5) : 1.4, dt)
      if (!b && bub.show < 0.004) bub = undefined
      else {
        const hop = [0, 1, 2].map((n) => (calm ? 0 : Math.max(0, Math.sin(t * 4.2 - n * 0.7)))) as Bubble["hop"]
        bubble = { x: bub.x, y: bub.y + (calm ? 0 : Math.sin(t * 1.3) * 1.5), unit: bub.unit, show: bub.show, yaw: bub.turn * Math.PI + (calm ? 0 : Math.sin(t * 0.9) * 0.1), dots: b?.dots ?? 1, hop }
      }
    }
    if (calm || !shown) tone.v = dark()
    else pull(tone, "v", dark(), 2.4, dt)
    // A quarter of a pixel and a few thousandths of a turn aren't seen: not drawn again.
    const n = (v: number, k: number) => Math.round(v * k)
    const is = [heads.map((a) => a && [n(a.x, 4), n(a.y, 4), n(a.r, 4), n(a.show, 200), n(a.yaw, a.r * 3), n(a.pitch, a.r * 3), n(a.blink, 40), n(a.done, 60), n(a.offline, 60), n(a.sx, a.r * 4)]), bubble && [n(bubble.x, 4), n(bubble.y, 4), n(bubble.unit, 200), n(bubble.show, 200), n(bubble.yaw, 120), bubble.dots, ...bubble.hop.map((v) => n(v, bubble.unit * 20))], n(tone.v, 100)].join()
    if (is === was) return
    was = is
    // Turning round, its shadow goes first and is back after.
    stage.draw(heads, bubble, tone.v, bubble ? Math.cos(bubble.yaw) ** 4 : 0)
    if (!shown) (shown = true), first()
  }
  raf = requestAnimationFrame(frame)
  return () => (cancelAnimationFrame(raf), watch.disconnect(), stage.drop())
}
