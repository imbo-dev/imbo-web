import { calm, clamp, inOut, mix, smooth, span, spring } from "../lib/clock";
import { Stage, bubble, head, type Bubble, type Head } from "../gl/stage";

/** 一句话：谁说的，写什么（一行一个字符串） */
export interface Line { by: number; text: string[] }

/* 一句话从冒出来到被对方收下，各段的秒数 */
const T = { pop: 0.55, type: 0.85, read: 1.75, fly: 0.62, land: 0.5 };
const TURN = T.pop + T.type + T.read + T.fly + T.land;
const SAID = T.pop + T.type;

/** 首屏：两个头、一来一回的对话。气泡不在这里画，交给信使，这里只算它在哪、借它的光 */
export class Hero {
  readonly msg: Bubble = bubble();
  /** 气泡上该有的字，和字的深浅 */
  text = "";
  ink = 0;
  /** 停着看的时候气泡在哪，首屏坐标 */
  home = { x: 0, y: 0, w: 0 };
  heads: [Head, Head] = [head(), head()];
  private stage: Stage;
  private base = [{ x: 0, y: 0, r: 0 }, { x: 0, y: 0, r: 0 }];
  private gaze = [{ yaw: 0.3, pitch: 0.4 }, { yaw: -0.3, pitch: 0.4 }];
  private mouse = { x: 0, y: 0, idle: 9 };
  private wide = 0;
  /** 从第一句已经说出来开始，和静态图是同一个样子 */
  private clock = SAID + 0.3;
  paused = false;

  static create(root: HTMLElement, lines: Line[]): Hero | null {
    const canvas = root.querySelector("canvas")!, stage = Stage.create(canvas);
    return stage && new Hero(root, canvas, stage, lines);
  }
  private constructor(root: HTMLElement, private canvas: HTMLCanvasElement, stage: Stage, private lines: Line[]) {
    this.stage = stage;
    this.slots = [...root.querySelectorAll<HTMLElement>("[data-slot]")];
    this.measure();
    addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") this.mouse = { x: e.clientX, y: e.clientY + scrollY, idle: 0 }; }, { passive: true });
  }
  private slots: HTMLElement[];
  ready(): boolean { return this.stage.ready(); }

  /** 画布和槽位都量成页面坐标；首屏贴着页面顶，两者重合 */
  measure(scale = 1): void {
    const box = this.canvas.getBoundingClientRect();
    this.wide = box.width; this.stage.resize(box.width, box.height, Math.min(devicePixelRatio, 2) * scale);
    this.slots.forEach((s, i) => {
      const r = s.getBoundingClientRect(), x = r.left - box.left + r.width / 2, y = r.top - box.top + r.height / 2;
      if (i < 2) this.base[i] = { x, y, r: r.width / 2 };
      else this.home = { x, y, w: r.width };
    });
  }

  /** 往前走一步。away 不为空时，气泡已经被带走，两个头目送它 */
  step(dt: number, t: number, away: { x: number; y: number } | null): void {
    const { heads, msg, base, home, lines } = this, still = calm.matches;
    if (!this.paused && !still && !away) this.clock += dt;
    const turn = Math.floor(this.clock / TURN), k = this.clock - turn * TURN, line = lines[turn % lines.length]!;
    const me = line.by, you = 1 - me, dir = me === 0 ? 1 : -1;
    const a = base[me]!, b = base[you]!, sway = this.paused || still ? 0 : 1;

    // 从说话的人嘴边冒出来，停在中间，飞进听的人头里
    const from = { x: a.x + dir * a.r * 0.62, y: a.y - a.r * 0.7 }, hold = { x: home.x + dir * home.w * 0.05, y: home.y };
    const to = { x: b.x - dir * b.r * 0.46, y: b.y - b.r * 0.74 };
    const pop = spring(k, 0.52, 0.66), flyAt = SAID + T.read, fly = inOut(span(k, flyAt, flyAt + T.fly)), gone = span(k, flyAt + T.fly * 0.72, flyAt + T.fly);
    const wind = Math.sin(span(k, flyAt - 0.22, flyAt + 0.12) * Math.PI) * 0.05;
    let x = mix(from.x, hold.x, pop), y = mix(from.y, hold.y, pop) + sway * Math.sin(t * 1.5) * home.w * 0.012 * (1 - fly);
    if (fly > 0) {
      const cx = (hold.x + to.x) / 2, cy = Math.min(hold.y, to.y) - home.w * 0.34, q = 1 - fly;
      x = q * q * hold.x + 2 * q * fly * cx + fly * fly * to.x;
      y = q * q * y + 2 * q * fly * cy + fly * fly * to.y;
    }
    x -= dir * wind * home.w;
    Object.assign(msg, {
      x, y, side: -dir, tail: 1, flat: 0, hh: 29, cr: 27,
      unit: (home.w / 92) * Math.max(mix(0.12, 1, clamp(pop, 0, 1.2)) * (1 - 0.72 * fly), 0.02),
      show: smooth(span(k, 0, 0.1)) * (1 - smooth(gone)) * (k < flyAt + T.fly ? 1 : 0),
      roll: -dir * (0.12 - 0.3 * fly) - dir * wind * 1.4 + sway * Math.sin(t * 1.1) * 0.012,
      yaw: dir * (-0.12 + 0.55 * Math.sin(fly * Math.PI)) + sway * Math.sin(t * 0.9) * 0.05,
      pitch: 0.05 + sway * Math.sin(t * 1.3 + 1) * 0.035,
    });
    // 三个点先收掉，字再出来，两样不叠在一起
    const said = span(k, SAID, SAID + 0.24), beat = k * 5.4;
    msg.dots = 1 - smooth(span(said, 0, 0.5));
    msg.hop = [0, 1, 2].map((i) => Math.max(Math.sin(beat - i * 0.75), 0) * (1 - said)) as [number, number, number];
    msg.hw = 46 + 5 * smooth(said) * (1 + 0.6 * Math.sin(said * Math.PI)); msg.hh = 29 + 1.5 * Math.sin(said * Math.PI);
    this.text = said > 0.45 && gone < 0.4 ? line.text.join("\n") : "";
    this.ink = smooth(span(said, 0.45, 1)) * (1 - smooth(span(fly, 0.55, 0.9)));

    const since = k - (flyAt + T.fly);
    this.mouse.idle += dt;
    for (const i of [0, 1] as const) {
      const h = heads[i], p = base[i]!, listener = i === you && !away;
      Object.assign(h, { x: p.x, y: p.y, r: p.r });
      const breath = sway * Math.sin(t * 1.7 + i * 1.9);
      h.sy = 1 + breath * 0.006; h.sx = 1 - breath * 0.004; h.y += breath * p.r * 0.006;
      // 收下那一下：压扁、弹回；说话的人也跟着顿一下
      const hit = listener && since > 0 ? Math.exp(-7 * since) * Math.sin(since * 21) : 0;
      const push = !listener && !away ? Math.exp(-5 * k) * Math.sin(k * 15) * 0.4 : 0;
      h.sy -= (hit + push) * 0.05; h.sx += (hit + push) * 0.035; h.y += (hit + push) * p.r * 0.05;
      const joy = listener ? smooth(span(since, -0.06, 0.08)) * (1 - smooth(span(since, T.land - 0.08, T.land))) : 0;
      h.done = joy;
      h.blink = sway * blink(t + i * 1.37) * (1 - joy);
      // 眼睛跟着气泡走；鼠标在动就看鼠标
      const it = away ?? (msg.show > 0.05 ? msg : home), watch = away ? 0 : clamp(1 - (this.mouse.idle - 1.2) / 0.6) * 0.85;
      const tx = mix(it.x, this.mouse.x, watch), ty = mix(it.y, this.mouse.y, watch);
      // 手机上头有一半在屏幕外：往里多转一点，转到外侧那只眼睛露全。笑起来的眼睛更宽
      const edge = Math.asin(clamp((i ? this.wide - p.x : p.x) / p.r - mix(0.1, 0.38, joy), -1, 1)) - 0.271, turned = clamp(Math.atan2(tx - p.x, p.r * 2.1), -0.44, 0.44);
      const yaw = i ? Math.min(turned, edge) : Math.max(turned, -edge), pitch = clamp(Math.atan2(p.y - ty, p.r * 2.3), -0.34, 0.38);
      const g = this.gaze[i]!, f = still || dt === 0 ? 1 : 1 - Math.exp(-dt * 7);
      g.yaw += (yaw - g.yaw) * f; g.pitch += (pitch - g.pitch) * f;
      h.yaw = g.yaw; h.pitch = g.pitch; h.roll = (i === 0 ? 1 : -1) * 0.12; h.lean = (i === 0 ? 1 : -1) * 0.1 + g.yaw * 0.16;
    }
  }

  /** b 是这会儿的气泡，首屏坐标；shade 是它落在首屏上的影子有多重 */
  draw(b: Bubble, dark: number, shade: number): void {
    this.stage.begin();
    this.stage.draw(this.heads, b, { dark, body: 0, shade });
  }
}

/** 每 4 秒左右眨一次，偶尔连眨两下 */
export function blink(t: number): number {
  const c = t % 4.3, one = (s: number) => { const q = (c - s) / 0.15; return q > 0 && q < 1 ? Math.sin(q * Math.PI) : 0; };
  return Math.max(one(2.1), Math.floor(t / 4.3) % 2 ? one(2.36) : 0);
}
