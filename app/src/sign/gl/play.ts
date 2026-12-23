import type { Bubble, Eye, Head, Prop } from "./stage"

// How one of them plays its expressions (prototype/parts/g3-act.js; the numbers come from there). What is seen is springs on
// their way to how the expression looks standing still, plus the moves played on top of it, coming in, going on and going out,
// which all start and end at 0. When another expression comes, the springs take over the value and the speed the moves have at
// that moment, so whenever it comes nothing jumps. In here angles are degrees and lengths radii of the head.

/** Each number by its name, its speed under `v` and the name. */
export type Springs = Record<string, number>
/** At which second, how much is added, and how it gets there. */
type Key = [at: number, add: number, ease: keyof typeof EASE]
type Move = { t: number; keys: Record<string, Key[]> }
/** Beside the head: what it holds, or its bubble. `kind`: which one, or what is written in it, by its number in the shader. */
type Thing = Record<(typeof PARTS)[number] | "kind", number>
/** An expression of one of them. `gaze`: whether the page says where it looks, only adds to it, or has no say; `pace`: how fast its body is. */
export type Pose = { still: Springs; in?: Move; hold?: Move; out?: Move; prop?: Thing; bubble?: Thing; blink: boolean; gaze: "free" | "add" | "own"; pace: number }
type Held = { goal: Thing; next?: Thing; s: Springs; age: number }

const EYES = ["left", "right"] as const, PARTS = ["x", "y", "size", "roll", "yaw", "show"] as const, THINGS = ["prop", "bubble"] as const
/** How fast each spring is, in hertz: the eyes first, then where it looks, the body last. */
const FREQ: Record<string, number | undefined> = { yaw: 2.6, pitch: 2.6, roll: 2.3, sy: 3.2, sx: 3.2, lift: 3, dx: 1.9, near: 2.4, show: 3 }
const EYE = 5.2, THING = 3, COME = 7, LEAVE = 9
const RAD = Math.PI / 180

const EASE = { s: (u: number) => u * u * (3 - 2 * u), o: (u: number) => 1 - (1 - u) ** 2, i: (u: number) => u * u, l: (u: number) => u }
function sample(keys: Key[], t: number) {
  let [t0, v0] = [0, 0]
  for (const [t1, v1, ease] of keys) {
    if (t < t1) return v0 + (v1 - v0) * EASE[ease]((t - t0) / (t1 - t0 || 1))
    ;[t0, v0] = [t1, v1]
  }
  return v0
}
/** A critically damped spring, exact for a frame of any length; `f`: how fast. */
export function pull(s: Springs, k: string, to: number, f: number, dt: number) {
  const w = 2 * Math.PI * f, d = s[k] - to, v = s[`v${k}`] ?? 0, m = (v + w * d) * dt, e = Math.exp(-w * dt)
  s[k] = to + (d + m) * e
  s[`v${k}`] = (v - w * m) * e
}
const shut = (sides: readonly string[], ...keys: Key[]) => Object.fromEntries(sides.map((e) => [`${e}.shut`, keys]))
const BLINK: Move = { t: 0.21, keys: shut(EYES, [0.06, 1, "s"], [0.1, 1, "s"], [0.21, 0, "s"]) }
/** How many blinks there were by `t`: one every 4.3 s, every other time two. */
const blinks = (t: number) => Math.floor((t + 2.2) / 4.3) + Math.floor((t + 1.94) / 8.6)
const born = (goal: Thing, there = false): Held => ({ goal, s: { ...goal, show: there ? goal.show : 0 }, age: there ? 9 : 0 })
const part = (v: number) => Math.min(1, Math.max(0, v))

export class Actor {
  /** Only how each expression looks standing still. */
  calm = false
  to?: Pose
  private s: Springs = {}
  private moves: { move: Move; k: number; t: number }[] = []
  private things: Partial<Record<(typeof THINGS)[number], Held>> = {}
  private since = 0
  private wait = 0

  /** `i`: which of the two, `t`: its own time; they breathe and blink apart. */
  constructor(private i: number, private t: number) {}

  /** Goes over to `to`; the first one it is there with. */
  play(to: Pose) {
    const was = this.to, there = this.calm || !was
    if (!there) this.fold()
    this.to = to
    this.moves = []
    this.since = 0
    this.wait = there ? 0 : (to.in?.t ?? 0.35)
    if (there) this.s = { ...to.still }
    else {
      // Straight into the next one it goes out by half, or the two moves would be in each other's way.
      if (was.out) this.add(was.out, to.in ? 0.5 : 1)
      // Eyes that are very different go to a slit first: half way between the two they would be a lump.
      const far = EYES.filter((e) => {
        const gap = (k: string) => Math.abs(was.still[`${e}.${k}`] - to.still[`${e}.${k}`])
        return gap("bend") > 8 || gap("h") > 16 || gap("tilt") > 30
      })
      if (far.length) this.add({ t: 0.27, keys: shut(far, [0.07, 1, "s"], [0.13, 1, "s"], [0.27, 0, "s"]) })
      if (to.in) this.add(to.in)
    }
    for (const k of THINGS) {
      const now = this.things[k], next = to[k]
      // The same one stays; another comes once the one before has gone.
      if (now && next?.kind === now.goal.kind) Object.assign(now, { goal: next, next: undefined })
      else if (now && !there) Object.assign(now, { goal: { ...now.goal, show: 0 }, next })
      else this.things[k] = next && born(next, there)
    }
  }
  /** It is in the air by itself: a hop on top would be two. */
  leaping() {
    return !!this.to?.in?.keys.lift && this.since < this.wait
  }
  private add(move: Move, k = 1) {
    this.moves.push({ move, k, t: 0 })
  }
  /** All the moves together, `ahead` seconds from now. */
  private extra(ahead = 0) {
    const sum: Springs = {}, hold = this.to?.hold
    const put = (keys: Move["keys"], t: number, k: number) => {
      for (const q in keys) sum[q] = (sum[q] ?? 0) + sample(keys[q], t) * k
    }
    for (const { move, k, t } of this.moves) put(move.keys, t + ahead, k)
    if (hold && this.since > this.wait) put(hold.keys, (this.since + ahead - this.wait) % hold.t, 1)
    return sum
  }
  private fold() {
    const a = this.extra(), b = this.extra(1 / 240)
    for (const k in a) {
      const [thing, q] = k.split("."), held = this.things[thing as "prop"], s = held?.s ?? this.s, name = held ? q : k
      if (s[name] === undefined) continue
      s[name] += a[k]
      s[`v${name}`] = (s[`v${name}`] ?? 0) + (b[k] - a[k]) * 240
    }
    // All the way round is where it was: it doesn't turn back again.
    this.s.yaw = ((((this.s.yaw + 180) % 360) + 360) % 360) - 180
  }
  step(dt: number) {
    const { to, t } = this
    if (!to) return
    this.t += dt
    this.since += dt
    if (this.calm) dt = 1
    for (const k in to.still) pull(this.s, k, to.still[k], FREQ[k] ? FREQ[k] * to.pace : EYE, dt)
    for (const m of this.moves) m.t += dt
    this.moves = this.moves.filter((m) => m.t < m.move.t)
    if (!this.calm && to.blink && this.since > this.wait && blinks(this.t) > blinks(t)) this.add(BLINK)
    for (const k of THINGS) {
      const o = this.things[k]
      if (!o) continue
      o.age += dt
      for (const q of PARTS) pull(o.s, q, o.goal[q], q !== "show" ? THING : o.goal.show ? COME : LEAVE, dt)
      if (!o.goal.show && o.s.show < 0.02) this.things[k] = o.next && born(o.next)
    }
  }
  /** What it looks like now, standing at `x`, `y` with radius `r`. */
  look(x: number, y: number, r: number): { head: Omit<Head, "lean" | "prop">; prop?: Prop; bubble?: Bubble } {
    const { calm, t } = this, e = calm ? {} : this.extra(), v = (k: string) => this.s[k] + (e[k] ?? 0)
    const big = r * v("near"), sy = v("sy") + (calm ? 0 : Math.sin(t * 1.85 - this.i * 0.85) * 0.012)
    const eye = (side: string): Eye => {
      const [w, h, bend, tilt, lid, slant, x, y] = ["w", "h", "bend", "tilt", "lid", "slant", "x", "y"].map((k) => v(`${side}.${k}`)), closed = part(v(`${side}.shut`))
      // Closing, one that stands gets wider, one that is bent is wide already.
      return { w: Math.max(7, w + (Math.max(w, 25) - w) * closed * Math.max(0, 1 - Math.abs(bend) / 12)), h: Math.max(7, h + (Math.min(h, 8.5) - h) * closed), bend, tilt: tilt * RAD, lid: lid * (1 - closed * 0.8), slant: slant * RAD, x, y }
    }
    const thing = (k: (typeof THINGS)[number]) => {
      const o = this.things[k]
      if (!o) return undefined
      const g = (q: string) => o.s[q] + (e[`${k}.${q}`] ?? 0), show = part(g("show"))
      // Coming out it gets a little too big, then back.
      const pop = calm ? 1 : (0.35 + 0.65 * show) * (o.goal.show ? 1 + 0.16 * Math.sin(Math.min(1, o.age / 0.34) * Math.PI) : 1)
      const bob = calm ? 0 : Math.sin(t * 1.6 + (k === "prop" ? 1 : 0)) * 0.018
      return { x: x + g("x") * r, y: y - (g("y") + bob) * r, unit: (g("size") * r * pop) / 74, roll: g("roll") * RAD, yaw: g("yaw") * RAD, show, kind: o.goal.kind }
    }
    const bubble = thing("bubble")
    return {
      // Its feet stay where they are: it is squeezed and stretched from the ground up.
      head: { x: x + v("dx") * r, y: y + r - v("lift") * r - big * sy, r: big, show: v("show"), yaw: v("yaw") * RAD, pitch: v("pitch") * RAD, roll: v("roll") * RAD, sx: sy ** -0.5 * (1 + v("sx")), sy, eyes: [eye("left"), eye("right")] },
      prop: thing("prop"),
      bubble: bubble && { ...bubble, dots: 1, hop: [0, 1, 2].map((n) => (calm ? 0 : Math.max(0, Math.sin(t * 5 - n * 0.75)))) as Bubble["hop"] },
    }
  }
}
