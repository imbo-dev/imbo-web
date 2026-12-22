import { calm, clamp, every, inOut, mix, smooth, span, spring } from "../../lib/clock";
import { Stage, bubble, head, type Bubble, type Head } from "./stage";

/** 一句话：谁说的，写什么（一行一个字符串） */
export interface Line { by: 0 | 1; text: string[] }

/* 一句话从冒出来到被对方收下，各段的秒数 */
const T = { pop: 0.55, type: 0.85, read: 1.75, fly: 0.62, land: 0.5 };
const TURN = T.pop + T.type + T.read + T.fly + T.land;

export class Duo {
  private stage: Stage;
  private canvas: HTMLCanvasElement;
  private slots: HTMLElement[];
  private say: HTMLElement;
  private heads: [Head, Head] = [head(), head()];
  private msg: Bubble = bubble();
  private base = [{ x: 0, y: 0, r: 0 }, { x: 0, y: 0, r: 0 }];
  private home = { x: 0, y: 0, w: 0 };
  private gaze = [{ yaw: 0.3, pitch: 0.4 }, { yaw: -0.3, pitch: 0.4 }];
  private mouse = { x: 0, y: 0, at: -9 };
  private t0 = -1;
  private shown = "";
  private stop?: () => void;
  private live = false;
  private slow = 0;

  static mount(root: HTMLElement, lines: Line[]): Duo | null {
    const canvas = root.querySelector("canvas")!;
    const stage = Stage.create(canvas);
    return stage ? new Duo(root, stage, canvas, lines) : null;
  }

  private constructor(private root: HTMLElement, stage: Stage, canvas: HTMLCanvasElement, private lines: Line[]) {
    this.stage = stage;
    this.canvas = canvas;
    this.slots = [...root.querySelectorAll<HTMLElement>("[data-slot]")];
    this.say = root.querySelector<HTMLElement>("[data-say]")!;
    new ResizeObserver(() => { this.measure(); if (this.live && calm.matches) this.draw(0, 0); }).observe(root);
    this.measure();
    addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") this.mouse = { x: e.clientX, y: e.clientY, at: this.now }; }, { passive: true });
    new IntersectionObserver(([e]) => (e!.isIntersecting ? this.start() : this.pause())).observe(root);
  }
  private now = 0;

  private measure(): void {
    const box = this.canvas.getBoundingClientRect();
    this.stage.resize(box.width, box.height, Math.min(devicePixelRatio, 2) * (this.slow ? 0.7 : 1));
    this.slots.forEach((s, i) => {
      const r = s.getBoundingClientRect(), x = r.left - box.left + r.width / 2, y = r.top - box.top + r.height / 2;
      if (i < 2) this.base[i] = { x, y, r: r.width / 2 };
      else this.home = { x, y, w: r.width };
    });
  }
  private start(): void { this.stop ??= every((t, dt) => this.draw(t, dt)); }
  private pause(): void { this.stop?.(); this.stop = undefined; }

  private draw(now: number, dt: number): void {
    this.now = now;
    if (!this.stage.ready()) return;
    if (this.t0 < 0) this.t0 = now;
    const t = now - this.t0;
    this.pose(t, dt);
    this.stage.render(this.heads, this.msg, document.documentElement.dataset.theme === "dark" ? 1 : 0);
    if (!this.live) { this.live = true; this.root.dataset.live = ""; }
    this.write();
    if (calm.matches) this.pause();
  }

  private pose(t: number, dt: number): void {
    const { heads, msg, base, home } = this;
    const still = calm.matches;
    const n = this.lines.length;
    // 从第一句已经停在中间、正在打字开始，和静态图是同一个样子
    const clock = still ? T.pop + T.type + 0.6 : t + T.pop;
    const turn = Math.floor(clock / TURN), k = clock - turn * TURN, line = this.lines[turn % n]!;
    const me = line.by, you = 1 - me, dir = me === 0 ? 1 : -1;
    const a = base[me]!, b = base[you]!;

    // 气泡：从说话的人嘴边冒出来，停在中间，飞进听的人头里
    const from = { x: a.x + dir * a.r * 0.62, y: a.y - a.r * 0.7 }, hold = { x: home.x + dir * home.w * 0.05, y: home.y };
    const to = { x: b.x - dir * b.r * 0.46, y: b.y - b.r * 0.74 };
    const pop = spring(k, 0.52, 0.66), flyAt = T.pop + T.type + T.read, fly = inOut(span(k, flyAt, flyAt + T.fly)), gone = span(k, flyAt + T.fly * 0.72, flyAt + T.fly);
    const wind = Math.sin(span(k, flyAt - 0.22, flyAt + 0.12) * Math.PI) * 0.05;
    const size = home.w / 92;
    let x = mix(from.x, hold.x, pop), y = mix(from.y, hold.y, pop) + Math.sin(t * 1.5) * home.w * 0.012 * (1 - fly);
    if (fly > 0) {
      const cx = (hold.x + to.x) / 2, cy = Math.min(hold.y, to.y) - home.w * 0.34, q = 1 - fly;
      x = q * q * hold.x + 2 * q * fly * cx + fly * fly * to.x;
      y = q * q * y + 2 * q * fly * cy + fly * fly * to.y;
    }
    x -= dir * wind * home.w;
    msg.x = x; msg.y = y;
    msg.side = -dir;
    msg.unit = size * Math.max(mix(0.12, 1, clamp(pop, 0, 1.2)) * (1 - 0.72 * fly) , 0.02);
    msg.show = smooth(span(k, 0, 0.1)) * (1 - smooth(gone)) * (k < flyAt + T.fly ? 1 : 0);
    msg.roll = -dir * (0.12 - 0.3 * fly) - dir * wind * 1.4 + Math.sin(t * 1.1) * 0.012;
    msg.yaw = dir * (-0.12 + 0.55 * Math.sin(fly * Math.PI)) + Math.sin(t * 0.9) * 0.05;
    msg.pitch = 0.05 + Math.sin(t * 1.3 + 1) * 0.035;
    // 三个点换成字
    const said = span(k, T.pop + T.type, T.pop + T.type + 0.16);
    msg.dots = 1 - smooth(said);
    const beat = still ? 0 : k * 5.4;
    msg.hop = [0, 1, 2].map((i) => Math.max(Math.sin(beat - i * 0.75), 0) * (1 - said)) as [number, number, number];
    msg.hw = 46 + 5 * smooth(said) * (1 + 0.6 * Math.sin(said * Math.PI)); msg.hh = 29 + 1.5 * Math.sin(said * Math.PI);
    this.shown = said > 0.3 && gone < 0.4 ? line.text.join("\n") : "";
    this.say.style.setProperty("--in", String(smooth(span(said, 0.3, 1)) * (1 - smooth(span(fly, 0.55, 0.9)))));

    // 两个头：看着气泡，收到了就笑一下
    const since = k - (flyAt + T.fly);
    for (const i of [0, 1] as const) {
      const h = heads[i], p = base[i]!, listener = i === you;
      Object.assign(h, { x: p.x, y: p.y, r: p.r });
      const breath = still ? 0 : Math.sin(t * 1.7 + i * 1.9);
      h.sy = 1 + breath * 0.006; h.sx = 1 - breath * 0.004; h.y += breath * p.r * 0.006;
      // 收下那一下：压扁、弹回
      const hit = listener && since > 0 ? Math.exp(-7 * since) * Math.sin(since * 21) : 0;
      const push = !listener ? Math.exp(-5 * k) * Math.sin(k * 15) * 0.4 : 0;
      h.sy -= (hit + push) * 0.05; h.sx += (hit + push) * 0.035; h.y += (hit + push) * p.r * 0.05;
      const joy = listener ? smooth(span(since, -0.06, 0.08)) * (1 - smooth(span(since, T.land - 0.08, T.land))) : 0;
      h.done = joy;
      h.blink = blink(t + i * 1.37) * (1 - joy);
      // 目光
      let tx = msg.show > 0.05 ? msg.x : home.x, ty = msg.show > 0.05 ? msg.y : home.y;
      const watch = clamp(1 - (this.now - this.mouse.at - 1.2) / 0.6), box = watch > 0 ? this.canvas.getBoundingClientRect() : null;
      if (box) { tx = mix(tx, this.mouse.x - box.left, watch * 0.85); ty = mix(ty, this.mouse.y - box.top, watch * 0.85); }
      const yaw = clamp(Math.atan2(tx - p.x, p.r * 2.1), -0.44, 0.44), pitch = clamp(Math.atan2(p.y - ty, p.r * 2.3), -0.1, 0.38);
      const g = this.gaze[i]!, f = still || dt === 0 ? 1 : 1 - Math.exp(-dt * 7);
      g.yaw += (yaw - g.yaw) * f; g.pitch += (pitch - g.pitch) * f;
      h.yaw = g.yaw; h.pitch = g.pitch; h.roll = (i === 0 ? 1 : -1) * 0.12; h.lean = (i === 0 ? 1 : -1) * 0.1 + g.yaw * 0.16;
    }
  }

  /** 气泡上的字是真的文字，跟着气泡走 */
  private write(): void {
    const { say, msg } = this;
    if (say.dataset.text !== this.shown && this.shown) { say.dataset.text = this.shown; say.replaceChildren(...this.shown.split("\n").map((l) => { const s = document.createElement("span"); s.textContent = l; return s; })); }
    const k = (msg.unit * 10.6) / 100;
    say.style.opacity = this.shown ? "calc(var(--in))" : "0";
    say.style.transform = `translate(-50%,-50%) translate(${msg.x.toFixed(2)}px,${msg.y.toFixed(2)}px) rotate(${msg.roll.toFixed(4)}rad) scale(${(k * Math.cos(msg.yaw)).toFixed(4)},${(k * Math.cos(msg.pitch)).toFixed(4)})`;
  }
}

/** 每 4 秒左右眨一次，偶尔连眨两下 */
function blink(t: number): number {
  const c = t % 4.3, one = (s: number) => { const q = (c - s) / 0.15; return q > 0 && q < 1 ? Math.sin(q * Math.PI) : 0; };
  return Math.max(one(2.1), Math.floor(t / 4.3) % 2 ? one(2.36) : 0);
}

