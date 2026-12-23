import { calm, clamp, every, mix, smooth, spring } from "../lib/clock";
import { Stage, bubble, head, type Bubble, type Head } from "./stage";

/** 台上的一个头。位置相对画布，单位 CSS 像素；awake 等是想要的样子，now 是眼下的样子 */
export interface Actor {
  ink: boolean; x: number; y: number; r: number;
  /** 待的地方是浅底 0 还是深底 1；不写就跟着主题走 */
  dark?: number;
  awake: number; joy: number; sad: number;
  /** 往上探多少个半径 */
  rise: number;
  /** 看哪里，画布坐标；null 就看鼠标，鼠标不动时发呆 */
  look: { x: number; y: number } | null;
  /** 上一次被气泡碰到是几点 */
  hit: number;
  now: { awake: number; joy: number; sad: number; rise: number; yaw: number; pitch: number };
}
export const actor = (o: Partial<Actor>): Actor => ({ ink: false, x: 0, y: 0, r: 50, awake: 1, joy: 0, sad: 0, rise: 0, look: null, hit: -9, now: { awake: o.awake ?? 1, joy: 0, sad: 0, rise: o.rise ?? 0, yaw: 0, pitch: 0.1 }, ...o });
/** 在路上的气泡，画在头的上面 */
export interface Drop { b: Bubble }

const NOBODY = head({ show: 0 });
const mouse = { x: 0, y: 0, idle: 9 };
addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") Object.assign(mouse, { x: e.clientX, y: e.clientY, idle: 0 }); }, { passive: true });
/** 每 4 秒左右眨一次，偶尔连眨两下 */
export function blink(t: number): number {
  const c = ((t % 4.3) + 4.3) % 4.3, one = (s: number) => { const q = (c - s) / 0.15; return q > 0 && q < 1 ? Math.sin(q * Math.PI) : 0; };
  return Math.max(one(2.1), Math.floor(t / 4.3) % 2 ? one(2.36) : 0);
}

/** 一块画布上的几个头：醒着的眨眼、看人，睡着的慢慢喘气 */
export class Crowd {
  actors: Actor[] = [];
  drops: Drop[] = [];
  /** 只打光、不画出来的气泡 */
  lamp: Bubble | null = null;
  /** 每帧先叫一次，场景在这里改目标 */
  before?: (t: number, dt: number) => void;
  t = 0;
  private stop?: () => void;
  private box = { left: 0, top: 0 };

  /** 没有显卡或不想看动效时返回 null，页面留在静态图上。能画的时候 root 上有 data-live，静态图让开 */
  static create(canvas: HTMLCanvasElement, root: HTMLElement): Crowd | null {
    if (calm.matches) return null;
    const stage = Stage.create(canvas);
    return stage && new Crowd(canvas, stage, root);
  }
  private constructor(private canvas: HTMLCanvasElement, private stage: Stage, root: HTMLElement) {
    let live = false;
    const show = (on: boolean) => { if (on !== live) root.toggleAttribute("data-live", (live = on)); };
    // 画布一没了就换回静态图，不等下次看见它
    stage.changed = () => { if (!stage.ready()) show(false); };
    const tick = (t: number, dt: number) => {
      this.t = t; show(stage.ready());
      if (!live) return;
      this.before?.(t, dt); this.step(t, dt); this.draw();
    };
    new IntersectionObserver(([e]) => { if (e!.isIntersecting) this.stop ??= every(tick); else { this.stop?.(); this.stop = undefined; } }, { rootMargin: "80px" }).observe(canvas);
  }
  measure(): void {
    const r = this.canvas.getBoundingClientRect();
    this.box = { left: r.left + scrollX, top: r.top + scrollY };
    this.stage.resize(this.canvas.clientWidth, this.canvas.clientHeight, Math.min(devicePixelRatio, 2));
  }
  /** 元素中心，画布坐标 */
  at(el: Element): { x: number; y: number; w: number; h: number } {
    const r = el.getBoundingClientRect(), c = this.canvas.getBoundingClientRect();
    return { x: r.left - c.left + r.width / 2, y: r.top - c.top + r.height / 2, w: r.width, h: r.height };
  }

  private step(t: number, dt: number): void {
    mouse.idle += dt / 2;
    const f = 1 - Math.exp(-dt * 9), g = 1 - Math.exp(-dt * 6);
    this.actors.forEach((a, i) => {
      const n = a.now, px = mouse.x - this.box.left + scrollX, py = mouse.y - this.box.top + scrollY;
      n.awake += (a.awake - n.awake) * f; n.joy += (a.joy - n.joy) * f * 1.4; n.sad += (a.sad - n.sad) * f; n.rise += (a.rise - n.rise) * g;
      const y = a.y - n.rise * a.r, busy = clamp(1.6 - mouse.idle), drift = { x: a.x + Math.sin(t * 0.31 + i * 2.1) * a.r * 1.5, y: y - a.r * (0.4 + 0.3 * Math.sin(t * 0.23 + i)) };
      const to = a.look ?? { x: mix(drift.x, px, busy), y: mix(drift.y, py, busy) };
      const yaw = clamp(Math.atan2(to.x - a.x, a.r * 2.1), -0.5, 0.5) * n.awake, pitch = mix(-0.14, clamp(Math.atan2(y - to.y, a.r * 2.3), -0.36, 0.42), n.awake);
      n.yaw += (yaw - n.yaw) * g; n.pitch += (pitch - n.pitch) * g;
    });
  }
  /** 把一个角色换成着色器要的头 */
  private pose(a: Actor, i: number): Head {
    const { now: n } = a, t = this.t, side = i % 2 ? -1 : 1, sleep = 1 - n.awake;
    const breath = Math.sin(t * mix(1.05, 1.7, n.awake) + i * 1.9), since = t - a.hit, hit = since > 0 && since < 1.6 ? Math.exp(-6.5 * since) * Math.sin(since * 20) : 0;
    const swell = breath * mix(0.018, 0.006, n.awake);
    return head({
      x: a.x, y: a.y - n.rise * a.r + breath * a.r * mix(0.02, 0.006, n.awake) + hit * a.r * 0.06, r: a.r, show: 1,
      sy: 1 + swell - hit * 0.055, sx: 1 - swell * 0.7 + hit * 0.04,
      yaw: n.yaw, pitch: n.pitch, roll: side * mix(0.2, 0.07, n.awake), lean: side * mix(0.02, 0.1, n.awake) + n.yaw * 0.16,
      blink: Math.max(smooth(sleep), blink(t + i * 1.37) * (1 - n.joy) * (1 - n.sad)) * (1 - Math.max(n.joy, n.sad) * n.awake), done: n.joy * n.awake, offline: n.sad * n.awake,
    });
  }
  private draw(): void {
    const { stage, actors, drops } = this, theme = document.documentElement.dataset.theme === "dark" ? 1 : 0;
    stage.begin();
    for (let i = 0; i < actors.length; i += 2) {
      const pair = [actors[i]!, actors[i + 1]], slot: [Head, Head] = [NOBODY, NOBODY], dark: [number, number, number] = [theme, theme, theme];
      pair.forEach((a, k) => { if (a) { const s = a.ink ? 1 : 0; slot[s] = this.pose(a, i + k); dark[s] = a.dark ?? theme; } });
      // 离这一对最近的气泡给它们打光
      const mid = (pair[0]!.x + (pair[1]?.x ?? pair[0]!.x)) / 2;
      const b = drops.reduce<Bubble | null>((m, d) => (d.b.show > 0.02 && (!m || Math.abs(d.b.x - mid) < Math.abs(m.x - mid)) ? d.b : m), this.lamp);
      stage.draw(slot, b, { dark, body: 0, shade: 0 });
    }
    for (const d of drops) if (d.b.show > 0.01) stage.draw([], d.b, { dark: theme, shade: 0.8 });
  }
}

/** 从 a 沿一条弧落到 b，k 从 0 到 1；最后缩进去。拿来送信 */
export function drop(b: Bubble, from: { x: number; y: number }, to: { x: number; y: number }, k: number, size: number, high = 0.35): void {
  const born = spring(k * 1.2, 0.5, 0.6), q = k * k * (3 - 2 * k), far = Math.hypot(to.x - from.x, to.y - from.y);
  Object.assign(b, {
    x: mix(from.x, to.x, q), y: mix(from.y, to.y, q) - Math.sin(q * Math.PI) * far * high,
    unit: (size / 92) * Math.max(born * (1 - 0.72 * smooth(clamp((k - 0.72) / 0.28))), 0.02), show: k > 0 && k < 1 ? smooth(clamp(k * 12)) * (1 - smooth(clamp((k - 0.92) / 0.08))) : 0,
    roll: 0.3 * Math.sin(q * 5 + 0.4), yaw: 0.35 * Math.sin(q * 4), pitch: 0.1,
  });
}
export { bubble };
