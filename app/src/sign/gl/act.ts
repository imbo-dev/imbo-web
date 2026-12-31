import type { Aim, Ball, Spot } from "../cast"
import { FACES } from "./faces"
import { Actor, pull, type Pose, type Springs } from "./play"
import { stageOf, type Bubble, type Head, type Prop } from "./stage"

// How the two of them move (prototype/parts/g3-cast.js). A page only says where they go, how big, what they look at and with
// which face; they walk there on springs, and turned round half way they go on from the speed they had. Standing still they
// look at each other every few seconds. Their eyes, how they are squeezed and what they hold is the expression's (play.ts),
// and what both turn is added up. Nothing is drawn while nothing is seen to change.

/** A shake of the head, smaller and smaller; `q`: seconds since it began. */
const noAt = (q: number) => (q >= 0 && q < 1 ? Math.sin(q * 14) * Math.exp(-q * 4) * 0.6 : 0)
/** Every 7.7 s a look at the other, 1.4 s long, not both at once. */
const glance = (t: number, i: number) => (t + i * 3.4) % 7.7 > 6.3
const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v))

/** How far it turns to look at `at`, as far as its expression lets the page say so; at nothing, it looks about. */
function look(now: Springs, gaze: Pose["gaze"], at: Spot | undefined, t: number, i: number): [yaw: number, pitch: number] {
  if (gaze === "own" || (gaze === "add" && !at)) return [0, 0]
  if (!at) return [Math.sin(t * 0.31 + i * 2.1) * 0.12, 0.04 + Math.sin(t * 0.23 + i) * 0.05]
  const d = Math.max(now.r * 2.6, 1)
  return [clamp(Math.atan2(at.x - now.x, d), 0.55), clamp(Math.atan2(now.y - at.y, d), 0.42)]
}
type One = { s: Springs; actor: Actor; face?: Ball["face"] }
const born = (a: Ball, i: number, t: number): One => ({ s: { x: a.x, y: a.y, r: a.r, show: 0, yaw: 0, pitch: 0.06, up: Infinity, noAt: -9 }, actor: new Actor(i, t + i * 1.7) })

/** Acts on `canvas` until it is dropped. `aim`, `dark`: what is wanted now; `first`: called once it shows. Null: no card for it. */
export function act(canvas: HTMLCanvasElement, aim: (w: number, h: number) => Aim, dark: () => number, first: () => void) {
  const stage = stageOf(canvas)
  if (!stage) return null
  const quiet = matchMedia("(prefers-reduced-motion: reduce)"), start = performance.now()
  const who: (One | undefined)[] = [undefined, undefined], did: { hop?: number; no?: number }[] = [{}, {}]
  let bub: Springs | undefined, bubAt: number | undefined, last = start, size: { w: number; h: number } | undefined, was = "", raf = 0, shown = false, over = false
  const tone: Springs = { v: dark() }
  const watch = new ResizeObserver(() => (size = undefined))
  watch.observe(canvas)

  const frame = (now: number) => {
    if (over && !canvas.isConnected) return end()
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
    const heads: (Head | undefined)[] = [], bubbles: Bubble[] = []
    for (const i of [0, 1]) {
      const a = i ? want.k : want.w, mate = i ? want.w : want.k, one = (who[i] ??= a && born(a, i, t))
      if (!one) continue
      const { s: x, actor } = one, face = a ? (a.face ?? "open") : one.face!, side = i ? "ink" : "white"
      actor.calm = calm
      if (face !== one.face) {
        // There with it from the start, one that waves stands as ever first, or its bubble wouldn't be seen to come.
        if (!one.face && !calm && (face === "hello" || face === "bye")) actor.play(FACES.open[side])
        actor.play(FACES[face === "ghost" ? "open" : face][side])
        one.face = face
      }
      actor.step(dt)
      const { gaze } = actor.to!, at = a?.look === "other" || (!a?.look && !calm && gaze === "free" && glance(t, i)) ? mate : (a?.look as Spot | undefined), [yaw, pitch] = look(x, gaze, at, calm ? 0 : t, i)
      const to = { x: a?.x ?? x.x, y: a?.y ?? x.y, r: a?.r ?? x.r, show: a ? (a.show ?? 1) * (face === "ghost" ? 0.34 : 1) : 0, yaw, pitch }
      if (calm || !shown) Object.assign(x, to)
      else {
        pull(x, "x", to.x, 1.35, dt)
        pull(x, "y", to.y, 1.35, dt)
        pull(x, "r", to.r, 1.6, dt)
        pull(x, "show", to.show, to.show < x.show ? 4.5 : 2.6, dt)
        pull(x, "yaw", yaw, 1.1, dt)
        pull(x, "pitch", pitch, 1.1, dt)
        // A hop: thrown up once, its own spring brings it back.
        if (a && a.hop !== did[i].hop) x.up = actor.leaping() ? Infinity : t + i * 0.09
        if (x.up <= t) Object.assign(x, { up: Infinity, vy: -x.r * 7.5 })
        if (a && a.no !== did[i].no) x.noAt = t
      }
      if (a) did[i] = { hop: a.hop, no: a.no }
      if (!a && x.show < 0.004) {
        who[i] = undefined
        continue
      }
      const { head, prop, bubble } = actor.look(x.x, x.y, x.r)
      heads[i] = { ...head, show: head.show * x.show, yaw: head.yaw + x.yaw + (calm ? 0 : noAt(t - x.noAt)), pitch: head.pitch + x.pitch, lean: (i ? -0.1 : 0.1) + x.yaw * 0.16, prop: prop && { ...prop, show: prop.show * x.show } }
      if (bubble) bubbles.push({ ...bubble, show: bubble.show * x.show })
    }
    const b = want.b
    // It comes once what was there before has gone: out of half its size; away it shrinks back.
    bubAt = b ? (bubAt ?? t + 0.14) : undefined
    if (b && !bub && (calm || !shown || t >= bubAt!)) bub = { x: b.x, y: b.y, unit: b.unit / 2, full: b.unit, show: 0, turn: b.side === 1 ? 1 : 0, roll: b.roll ?? 0, kind: b.mark ? 2 : 0 }
    if (bub) {
      if (b) Object.assign(bub, { full: b.unit, side: b.side === 1 ? 1 : 0, roll: b.roll ?? 0, kind: b.mark ? 2 : 0 })
      const to: Springs = { x: b?.x ?? bub.x, y: b?.y ?? bub.y, unit: b?.unit ?? bub.full / 2, show: b ? 1 : 0, turn: bub.side }
      if (calm || !shown) Object.assign(bub, to)
      else for (const k in to) pull(bub, k, to[k], k === "show" || k === "unit" ? (b ? 2.8 : 5) : 1.4, dt)
      if (!b && bub.show < 0.004) bub = undefined
      else {
        const hop = [0, 1, 2].map((n) => (calm ? 0 : Math.max(0, Math.sin(t * 4.2 - n * 0.7)))) as Bubble["hop"]
        // Where the page has one, their own make place for it.
        for (const own of bubbles) own.show *= Math.max(0, 1 - bub.show)
        bubbles.unshift({ x: bub.x, y: bub.y + (calm ? 0 : Math.sin(t * 1.3) * 1.5), unit: bub.unit, show: bub.show, yaw: bub.turn * Math.PI + (calm ? 0 : Math.sin(t * 0.9) * 0.1), roll: bub.roll, kind: bub.kind, dots: b?.dots ?? 1, hop })
      }
    }
    if (calm || !shown) tone.v = dark()
    else pull(tone, "v", dark(), 2.4, dt)
    // A quarter of a pixel and a few thousandths of a turn aren't seen: not drawn again.
    const n = (v: number, k: number) => Math.round(v * k)
    const things = (o: Prop) => [n(o.x, 4), n(o.y, 4), n(o.unit, 200), n(o.show, 200), n(o.yaw, 120), n(o.roll, 120)]
    const is = [
      heads.map((a) => a && [n(a.x, 4), n(a.y, 4), n(a.r, 4), n(a.show, 200), ...[a.yaw, a.pitch, a.roll].map((v) => n(v, a.r * 3)), n(a.sx, a.r * 4), n(a.sy, a.r * 4), ...a.eyes.flatMap((e) => [...[e.w, e.h, e.bend, e.x, e.y].map((v) => n(v, a.r / 28)), n(e.tilt, a.r), n(e.slant, a.r), n(e.lid, a.r * 2)]), a.prop && things(a.prop)]),
      bubbles.map((b) => [...things(b), b.dots, ...b.hop.map((v) => n(v, b.unit * 20))]),
      n(tone.v, 100),
    ].join()
    if (is === was) return
    was = is
    stage.begin()
    stage.draw(heads, bubbles[0], tone.v)
    for (const b of bubbles.slice(1)) stage.draw([], b, tone.v)
    if (!shown) (shown = true), first()
  }
  raf = requestAnimationFrame(frame)
  const end = () => (cancelAnimationFrame(raf), watch.disconnect(), stage.drop())
  // What was taken away can still be on the page, fading (ui/move.tsx): it is drawn until that is over, as a canvas without its context shows a broken picture.
  return () => ((over = true), canvas.isConnected || end())
}
