import { clamp } from "../lib/clock";
import { squint, type Eye } from "./stage";

/* 演：一个头这会儿是什么样子，每帧算一次。样子 = 弹簧（往这个表情静止的样子走）+ 正在放的动作（进、停着时的循环、出）。
   动作都从 0 开始、到 0 结束。换表情时把动作此刻的值和速度折进弹簧，所以从哪个表情、哪一刻接过去都连得上（Bollo，GDC 2018「Inertialization」）。
   算法和吉祥物仓库的 mascot/src/act.js 一个数都不差，要改先改那边。角度是度 */
const EYES = ["left", "right"] as const, THINGS = ["prop", "bubble"] as const, PARTS = ["x", "y", "size", "roll", "yaw", "show"] as const;
type Which = (typeof THINGS)[number];
type Part = (typeof PARTS)[number];
type Num = "yaw" | "pitch" | "roll" | "sy" | "sx" | "lift" | "dx" | "near" | "show" | `${(typeof EYES)[number]}.${keyof Eye | "shut"}`;
type Moved = Num | `${Which}.${Part}`;
/** 静止的样子。长度是头半径，眼睛的数是头半径的 1/112 */
export type Stills = Record<Num, number>;
/** 第几秒、加上多少、怎么走过去：s 缓进缓出，o 冲出去慢下来，i 慢慢加速，l 匀速 */
type Key = [at: number, add: number, ease: keyof typeof EASE];
interface Move { t: number; keys: Partial<Record<Moved, Key[]>> }
/** 道具写 kind，气泡写 mark。位置从站着时的圆心算 */
interface Thing extends Record<Part, number> { kind?: string; mark?: number }
/** 一个头在一个表情里的全部。gaze 是看哪归谁管：free 归台上，add 只加上台上指的，own 自己有朝向；pace 是身子的弹簧快几成 */
export interface Pose { still: Stills; in?: Move; hold?: Move; out?: Move; prop?: Thing; bubble?: Thing; blink: boolean; gaze: "free" | "add" | "own"; pace: number }
interface Spring { x: number; v: number }
interface Held { goal: Thing; next?: Thing; s: Record<Part, Spring>; age: number }

/** 弹簧多快（赫兹）：眼睛最快，看哪其次，身子慢一点 */
const FREQ: Partial<Record<Num, number>> = { yaw: 2.6, pitch: 2.6, roll: 2.3, sy: 3.2, sx: 3.2, lift: 3, dx: 1.9, near: 2.4, show: 3 }, EYE = 5.2, THING = 3, COME = 7, LEAVE = 9;
const LID: Key[] = [[0.06, 1, "s"], [0.1, 1, "s"], [0.21, 0, "s"]], BLINK: Move = { t: 0.21, keys: { "left.shut": LID, "right.shut": LID } };
/** 到 t 秒为止该眨几次：每 4.3 秒一次，隔一次连眨两下 */
const winks = (t: number) => Math.floor((t + 2.2) / 4.3) + Math.floor((t + 1.94) / 8.6);

const EASE = { s: (u: number) => u * u * (3 - 2 * u), o: (u: number) => 1 - (1 - u) ** 2, i: (u: number) => u * u, l: (u: number) => u };
function sample(keys: Key[], t: number): number {
  let [t0, v0] = [0, 0];
  for (const [t1, v1, e] of keys) {
    if (t < t1) return v0 + (v1 - v0) * EASE[e]((t - t0) / (t1 - t0 || 1));
    [t0, v0] = [t1, v1];
  }
  return v0;
}
/** 临界阻尼弹簧的精确解，一帧多长都稳 */
function pull(s: Spring, to: number, f: number, dt: number): void {
  const w = 2 * Math.PI * f, d = s.x - to, m = (s.v + w * d) * dt, e = Math.exp(-w * dt);
  s.x = to + (d + m) * e;
  s.v = (s.v - w * m) * e;
}
const born = (to: Thing, jump = false): Held => ({ goal: to, s: Object.fromEntries(PARTS.map((q) => [q, { x: q === "show" && !jump ? 0 : to[q], v: 0 }])) as Record<Part, Spring>, age: jump ? 9 : 0 });

export class Act {
  /** 正在演的，换成它几秒了 */
  to?: Pose;
  since = 0;
  /** 还没放完的动作 */
  segs: { move: Move; k: number; t: number }[] = [];
  private s = {} as Record<Num, Spring>;
  private things: Record<Which, Held | null> = { prop: null, bubble: null };
  private wait = 0;
  private t: number;

  /** i 是第几只，只用来把呼吸和眨眼错开；calm 是一动不动，直接给静止的样子 */
  constructor(private i = 0, private calm = false) { this.t = i * 1.7; }

  /** 换一个表情，从眼下的样子走过去。jump 是直接站好 */
  play(to: Pose, jump = false): void {
    const was = this.to;
    jump ||= this.calm || !was;
    if (!jump) this.fold();
    this.to = to; this.segs = []; this.since = 0; this.wait = jump ? 0 : to.in?.t ?? 0.35;
    for (const k of Object.keys(to.still) as Num[]) if (jump || !this.s[k]) this.s[k] = { x: to.still[k], v: 0 };
    if (was && !jump) {
      // 直接接下一个表情时「出」收一半，免得和下一个的「进」抢
      if (was.out) this.add(was.out, to.in ? 0.5 : 1);
      // 眼睛的样子差得多时，先眯成一条缝再换过去，不然中间会鼓成一团
      for (const e of EYES) {
        const far = (k: keyof Eye) => Math.abs(was.still[`${e}.${k}`] - to.still[`${e}.${k}`]);
        if (far("bend") > 8 || far("h") > 16 || far("tilt") > 30) this.add({ t: 0.27, keys: { [`${e}.shut`]: [[0.07, 1, "s"], [0.13, 1, "s"], [0.27, 0, "s"]] } });
      }
      if (to.in) this.add(to.in);
    }
    for (const k of THINGS) this.swap(k, to[k], jump);
  }
  private add(move: Move, k = 1): void { this.segs.push({ move, k, t: 0 }); }
  /** 道具和气泡：同一种的接着用，不同的先收掉旧的 */
  private swap(k: Which, to: Thing | undefined, jump: boolean): void {
    const now = this.things[k];
    if (now && to && now.goal.kind === to.kind) { now.goal = to; now.next = undefined; }
    else if (now && !jump) { now.goal = { ...now.goal, show: 0 }; now.next = to; }
    else this.things[k] = to ? born(to, jump) : null;
  }
  /** 正在放的动作加起来 */
  private extra(ahead = 0): Partial<Record<Moved, number>> {
    const out: Partial<Record<Moved, number>> = {}, hold = this.to?.hold;
    const put = (keys: Move["keys"], t: number, k: number) => { for (const q of Object.keys(keys) as Moved[]) out[q] = (out[q] ?? 0) + sample(keys[q]!, t) * k; };
    for (const { move, t, k } of this.segs) put(move.keys, t + ahead, k);
    if (hold && this.since > this.wait) put(hold.keys, (this.since + ahead - this.wait) % hold.t, 1);
    return out;
  }
  /** 把动作此刻的值和速度折进弹簧 */
  private fold(): void {
    const a = this.extra(), b = this.extra(1 / 240);
    for (const k of Object.keys(a) as Moved[]) {
      const [o, q] = k.split(".") as [string, Part], held = o === "prop" || o === "bubble" ? this.things[o] : null, s = held ? held.s[q] : this.s[k as Num];
      // 道具已经收掉的，没有弹簧可折
      if (s) { s.x += a[k]!; s.v += (b[k]! - a[k]!) * 240; }
    }
    // 转了一整圈的收回到半圈以内，不倒着转回来
    const y = this.s.yaw;
    y.x = ((((y.x + 180) % 360) + 360) % 360) - 180;
  }
  step(dt: number): void {
    const { to, calm } = this;
    if (!to) return;
    this.t += dt; this.since += dt;
    if (calm) dt = 1;
    for (const k of Object.keys(to.still) as Num[]) pull(this.s[k], to.still[k], FREQ[k] ? FREQ[k] * to.pace : EYE, dt);
    for (const g of this.segs) g.t += dt;
    this.segs = this.segs.filter((g) => g.t < g.move.t);
    if (!calm && to.blink && this.since > this.wait && winks(this.t) > winks(this.t - dt)) this.add(BLINK);
    for (const k of THINGS) {
      const o = this.things[k];
      if (!o) continue;
      o.age += dt;
      for (const q of PARTS) pull(o.s[q], o.goal[q], q === "show" ? (o.goal.show ? COME : LEAVE) : THING, dt);
      if (!o.goal.show && o.s.show.x < 0.02) this.things[k] = o.next ? born(o.next) : null;
    }
  }
  /** 这会儿的样子。x、y 是站着时的圆心，r 是半径 */
  look(x: number, y: number, r: number) {
    const { calm, t } = this, e = calm ? {} : this.extra(), v = (k: Num) => this.s[k].x + (e[k] ?? 0);
    const breathe = calm ? 0 : Math.sin(t * 1.85 - this.i * 0.85) * 0.012;
    const R = r * v("near"), sy = v("sy") + breathe, sx = sy ** -0.5 * (1 + v("sx"));
    const eye = (s: (typeof EYES)[number]) => squint({ w: v(`${s}.w`), h: v(`${s}.h`), bend: v(`${s}.bend`), tilt: v(`${s}.tilt`), lid: v(`${s}.lid`), slant: v(`${s}.slant`), x: v(`${s}.x`), y: v(`${s}.y`) }, clamp(v(`${s}.shut`)));
    const eyes: [Eye, Eye] = [eye("left"), eye("right")];
    const thing = (k: Which) => {
      const o = this.things[k];
      if (!o) return;
      const g = (q: Part) => o.s[q].x + (e[`${k}.${q}`] ?? 0), show = clamp(g("show"));
      // 冒出来时从小弹大一点再回来
      const pop = calm ? 1 : (0.35 + 0.65 * show) * (1 + 0.16 * Math.sin(Math.min(1, o.age / 0.34) * Math.PI) * (o.goal.show ? 1 : 0));
      const bob = calm ? 0 : Math.sin(t * 1.6 + (k === "prop" ? 1 : 0)) * 0.018;
      return {
        kind: o.goal.kind, mark: o.goal.mark, x: x + g("x") * r, y: y - (g("y") + bob) * r, unit: (g("size") * r * pop) / 74, roll: g("roll"), yaw: g("yaw"), show,
        /** 气泡转身时投影先收掉，转过来再出 */
        shade: k === "bubble" ? Math.cos((g("yaw") * Math.PI) / 180) ** 4 : 1,
        hop: (k === "bubble" && !calm ? [0, 1, 2].map((n) => Math.max(0, Math.sin(t * 5 - n * 0.75))) : [0, 0, 0]) as [number, number, number],
      };
    };
    // 脚底不动，压扁和拉长都从地面算
    return { head: { x: x + v("dx") * r, y: y + r - v("lift") * r - R * sy, r: R, show: v("show"), yaw: v("yaw"), pitch: v("pitch"), roll: v("roll"), sx, sy, eyes }, prop: thing("prop"), bubble: thing("bubble") };
  }
}
