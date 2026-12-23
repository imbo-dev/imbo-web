import { mix } from "../lib/clock";
import { OPEN, SHUT, SMILE } from "./eyes";
import { build, cover } from "./program";
import { revive } from "./revive";
import { fragment, vertex } from "./shader";

/** 一只眼睛。单位是头半径的 1/112，角度是度 */
export interface Eye {
  w: number; h: number;
  /** 弯多少，正的往上拱；歪多少，正的上端往外倒 */
  bend: number; tilt: number;
  /** 上眼皮盖下来多少 0 到 1，和它的斜度，正的外角低 */
  lid: number; slant: number;
  /** 离中线多远、多高 */
  x: number; y: number;
}
type Rgb = [number, number, number];
/** 手边的小道具，画在头的上面。shape 是着色器里的第几种，light、dark 是它在浅底和深底上的颜色 */
export interface Prop {
  shape: number; light: Rgb; dark: Rgb;
  x: number; y: number;
  /** 一个单位等于多少 CSS 像素。连影子不超出 72 个单位 */
  unit: number;
  yaw: number; roll: number; show: number;
}
export interface Head {
  /** 圆心和半径，单位 CSS 像素，相对画布左上角 */
  x: number; y: number; r: number;
  /** 转头，弧度。右、上为正，roll 顺时针为正，都以看的人为准 */
  yaw: number; pitch: number; roll: number;
  /** 眼睛在画面上往右倒多少，弧度。图标里白的 +10°，黑的 -10° */
  lean: number;
  /** 压扁和拉长 */
  sx: number; sy: number;
  /** 左、右两只眼睛，以看的人为准 */
  eyes: [Eye, Eye];
  prop?: Prop;
  show: number;
}
export interface Bubble {
  x: number; y: number;
  /** 一个单位等于多少 CSS 像素。气泡默认 92×58 单位 */
  unit: number;
  yaw: number; pitch: number; roll: number;
  /** 半宽、半高、圆角、半厚，单位同上 */
  hw: number; hh: number; cr: number; depth: number;
  /** 尾巴在哪边：-1 左，1 右；tail 是伸出多少 */
  side: number; tail: number;
  /** 0 是立体，1 是界面里那种平的 */
  flat: number;
  /** 里面写什么：0 三个点，1 问号，2 对勾，3 Hi */
  mark: number;
  /** 写的东西多大，以及三个点各自的跳动高度 */
  dots: number; hop: [number, number, number];
  show: number;
}

export const head = (o: Partial<Head> = {}): Head => ({ x: 0, y: 0, r: 100, yaw: 0, pitch: 0, roll: 0, lean: 0, sx: 1, sy: 1, eyes: [OPEN, OPEN], show: 1, ...o });
export const bubble = (o: Partial<Bubble> = {}): Bubble => ({ x: 0, y: 0, unit: 1, yaw: 0, pitch: 0, roll: 0, hw: 46, hh: 29, cr: 27, depth: 13.5, side: -1, tail: 1, flat: 0, mark: 0, dots: 1, hop: [0, 0, 0], show: 1, ...o });

/** 眼睛闭上几成：压成一条，竖着的顺便宽一点，眼皮跟着收 */
export const squint = (o: Eye, shut: number): Eye => ({ ...o, w: Math.max(7, o.w + (Math.max(o.w, 25) - o.w) * shut * Math.max(0, 1 - Math.abs(o.bend) / 12)), h: Math.max(7, o.h + (Math.min(o.h, 8.5) - o.h) * shut), lid: o.lid * (1 - shut * 0.8) });
const toward = (a: Eye, b: Eye, k: number): Eye => { const o = { ...a }; for (const q in o) o[q as keyof Eye] = mix(a[q as keyof Eye], b[q as keyof Eye], k); return o; };
/** 笑几成、睡几成混出来的眼睛，和它这会儿该闭上几成。几种眼睛差得远，中间先眯成一条缝再换过去，直接混会鼓成一团 */
export const blend = (smile: number, sleep: number, blink = 0): [Eye, number] => [toward(toward(OPEN, SHUT, sleep), SMILE, smile), Math.max(4 * smile * (1 - smile), 4 * sleep * (1 - sleep), blink * (1 - smile) * (1 - sleep))];
export const eyes = (smile: number, sleep: number, blink = 0): [Eye, Eye] => { const e = squint(...blend(smile, sleep, blink)); return [e, e]; };

/** 列主序的 3×3，把世界方向转到物体自己的坐标里 */
export function toLocal(yaw: number, pitch: number, roll: number): number[] {
  const [cy, sy, cx, sx, cz, sz] = [Math.cos(yaw), Math.sin(yaw), Math.cos(-pitch), Math.sin(-pitch), Math.cos(-roll), Math.sin(-roll)];
  // 物体到世界 = Ry · Rx · Rz；这里要它的转置，按列写出来正好是原矩阵的行
  const m = [
    cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx,
    cx * sz, cx * cz, -sx,
    -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx,
  ];
  return m;
}

/** 着色器里头 0 是白的、头 1 是黑的；只画一个时另一个用它占位 */
const NOBODY = head({ show: 0 });
const NOTHING = bubble({ show: 0 });
const EMPTY: Prop = { shape: 0, light: [0, 0, 0], dark: [0, 0, 0], x: 0, y: 0, unit: 1, yaw: 0, roll: 0, show: 0 };
export const RAD = Math.PI / 180;

const NAMES = ["uRes", "uDpr", "uDark", "uDraw", "uHead", "uBody", "uEyeA", "uEyeB", "uLook", "uBub", "uBubRot", "uBox", "uTail", "uDots", "uProp", "uPropRot", "uPropCol"] as const;

export class Stage {
  private at = {} as Record<(typeof NAMES)[number], WebGLUniformLocation | null>;
  private linked = false;
  dpr = 1;
  /** 编好了、画布没了，各叫一次 */
  changed?: () => void;

  static create(canvas: HTMLCanvasElement, near?: Element[]): Stage | null {
    // 没有显卡的机器（多半是爬虫和测速机）用软件画会卡住主线程，留在静态图上
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
    return gl ? new Stage(canvas, gl, near) : null;
  }

  private constructor(private canvas: HTMLCanvasElement, private gl: WebGL2RenderingContext, near?: Element[]) {
    this.compile();
    revive(canvas, gl, () => { this.linked = false; this.changed?.(); }, () => this.compile(), near);
  }
  private compile(): void {
    build(this.gl, vertex, fragment, NAMES, (at) => { this.at = at; cover(this.gl); this.linked = true; this.changed?.(); });
  }

  /** 着色器还没编好、画布没了的时候是 false */
  ready(): boolean { return this.linked; }

  resize(width: number, height: number, dpr: number): void {
    const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
    this.dpr = dpr;
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  /** 每帧先擦干净，再一组一组画；后画的盖在先画的上面 */
  begin(): void {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /** 最多两个头和一只气泡。dark 是各自的底色深浅，第三个管气泡和道具；body、shade 是气泡本体和投影画多少 */
  draw(heads: Head[], b: Bubble | null, o: { dark?: number | [number, number, number]; body?: number; shade?: number } = {}): void {
    const { gl, at } = this;
    const [w, h] = [this.canvas.width, this.canvas.height];
    const body = b ? o.body ?? 1 : 0, shade = b ? o.shade ?? 1 : 0;
    // 只算有东西的那一块
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    const grow = (x: number, y: number, rx: number, ry: number) => { x0 = Math.min(x0, x - rx); y0 = Math.min(y0, y - ry); x1 = Math.max(x1, x + rx); y1 = Math.max(y1, y + ry); };
    for (const a of heads) if (a.show > 0.002) { grow(a.x, a.y, a.r * 1.6, a.r * 1.6); if (a.prop) grow(a.prop.x, a.prop.y, a.prop.unit * 72, a.prop.unit * 72); }
    if (b && b.show * Math.max(body, shade) > 0.002) { const m = 18 + 34 * shade; grow(b.x, b.y + 8 * shade * b.unit, (Math.hypot(b.hw, b.hh * 0.5) + m) * b.unit, (Math.hypot(b.hh, b.hw * 0.32) + m) * b.unit); }
    if (x1 <= x0) return;
    const d = this.dpr;
    const [sx, sy] = [Math.max(0, Math.floor(x0 * d)), Math.max(0, Math.floor(h - y1 * d))];
    const [sw, sh] = [Math.min(w, Math.ceil(x1 * d)) - sx, Math.min(h, Math.ceil(h - y0 * d)) - sy];
    if (sw <= 0 || sh <= 0) return;
    const [p, q] = [heads[0] ?? NOBODY, heads[1] ?? NOBODY], pair = [p, q], u = b ?? NOTHING, both = pair.flatMap((a) => a.eyes), props = pair.map((a) => a.prop ?? EMPTY);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(sx, sy, sw, sh);
    gl.uniform2f(at.uRes, w, h);
    gl.uniform1f(at.uDpr, d);
    const dark = o.dark ?? 0, tone = typeof dark === "number" ? [dark, dark, dark] : dark;
    gl.uniform3fv(at.uDark, tone);
    gl.uniform4f(at.uDraw, body, shade, 0, 0);
    gl.uniform4fv(at.uHead, pair.flatMap((a) => [a.x, a.y, a.r, a.show]));
    gl.uniform4fv(at.uBody, pair.flatMap((a) => [a.sx, a.sy, 0, a.lean]));
    gl.uniform4fv(at.uEyeA, both.flatMap((e) => [e.w / 2, e.h / 2, e.bend, e.tilt * RAD]));
    gl.uniform4fv(at.uEyeB, both.flatMap((e, i) => [i % 2 ? e.x : -e.x, e.y, e.lid, e.slant * RAD]));
    gl.uniformMatrix3fv(at.uLook, false, pair.flatMap((a) => toLocal(a.yaw, a.pitch, a.roll)));
    gl.uniform4f(at.uBub, u.x, u.y, u.unit, u.show);
    gl.uniformMatrix3fv(at.uBubRot, false, toLocal(u.yaw, u.pitch, u.roll));
    gl.uniform4f(at.uBox, u.hw, u.hh, u.cr, u.depth);
    gl.uniform4f(at.uTail, u.side, u.tail, u.flat, u.mark);
    gl.uniform4f(at.uDots, u.dots, ...u.hop);
    gl.uniform4fv(at.uProp, props.flatMap((o) => [o.x, o.y, o.unit, o.show]));
    gl.uniformMatrix3fv(at.uPropRot, false, props.flatMap((o) => toLocal(o.yaw, 0, o.roll)));
    gl.uniform4fv(at.uPropCol, props.flatMap((o, i) => [...o.light.map((v, k) => mix(v, o.dark[k]!, tone[i]!)), o.shape]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
