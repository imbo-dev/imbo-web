import { revive } from "./revive";
import { fragment, vertex } from "./shader";

export interface Head {
  /** 圆心和半径，单位 CSS 像素，相对画布左上角 */
  x: number; y: number; r: number;
  /** 转头，弧度。右、上为正，roll 顺时针为正，都以看的人为准 */
  yaw: number; pitch: number; roll: number;
  /** 眼睛在画面上往右倒多少，弧度。图标里白的 +10°，黑的 -10° */
  lean: number;
  /** 压扁和拉长 */
  sx: number; sy: number;
  /** 表情的权重 0 到 1，全为 0 是在线 */
  blink: number; done: number; offline: number;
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
  /** 三个点的大小，以及各自的跳动高度 */
  dots: number; hop: [number, number, number];
  show: number;
}

export const head = (o: Partial<Head> = {}): Head => ({ x: 0, y: 0, r: 100, yaw: 0, pitch: 0, roll: 0, lean: 0, sx: 1, sy: 1, blink: 0, done: 0, offline: 0, show: 1, ...o });
export const bubble = (o: Partial<Bubble> = {}): Bubble => ({ x: 0, y: 0, unit: 1, yaw: 0, pitch: 0, roll: 0, hw: 46, hh: 29, cr: 27, depth: 13.5, side: -1, tail: 1, flat: 0, dots: 1, hop: [0, 0, 0], show: 1, ...o });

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

const NAMES = ["uRes", "uDpr", "uDark", "uDraw", "uHead", "uBody", "uFace", "uLook", "uBub", "uBubRot", "uBox", "uTail", "uDots"] as const;

export class Stage {
  private program!: WebGLProgram;
  private at = {} as Record<(typeof NAMES)[number], WebGLUniformLocation | null>;
  private linked = false;
  private slow!: { COMPLETION_STATUS_KHR: number } | null;
  dpr = 1;
  /** 画布被收走时叫一次，还回来又能画了再叫一次。每帧都在画的不用它，看 ready() 就够 */
  changed?: () => void;

  static create(canvas: HTMLCanvasElement): Stage | null {
    // 没有显卡的机器（多半是爬虫和测速机）用软件画会卡住主线程，留在静态图上
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
    return gl ? new Stage(canvas, gl) : null;
  }

  private constructor(private canvas: HTMLCanvasElement, private gl: WebGL2RenderingContext) {
    this.compile();
    const wait = () => { if (this.ready()) this.changed?.(); else requestAnimationFrame(wait); };
    revive(canvas, () => { this.linked = false; this.changed?.(); }, () => { this.compile(); if (this.changed) wait(); });
  }
  private compile(): void {
    const { gl } = this;
    this.slow = gl.getExtension("KHR_parallel_shader_compile");
    this.program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(this.program, s);
    }
    gl.linkProgram(this.program);
  }

  /** 编译在后台线程做，没好之前、画布被收走的时候返回 false */
  ready(): boolean {
    if (this.linked) return true;
    const gl = this.gl;
    if (gl.isContextLost() || (this.slow && !gl.getProgramParameter(this.program, this.slow.COMPLETION_STATUS_KHR))) return false;
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      const log = gl.getAttachedShaders(this.program)?.map((s) => gl.getShaderInfoLog(s)).join("\n");
      throw new Error(`着色器没编过：${gl.getProgramInfoLog(this.program)}\n${log}`);
    }
    gl.useProgram(this.program);
    // 一个盖住整块画布的三角形
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Int8Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.BYTE, false, 0, 0);
    for (const n of NAMES) this.at[n] = gl.getUniformLocation(this.program, n);
    this.linked = true;
    return true;
  }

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

  /** 最多两个头和一只气泡。dark 是各自的底色深浅；body、shade 是气泡本体和投影画多少 */
  draw(heads: Head[], b: Bubble | null, o: { dark?: number | [number, number, number]; body?: number; shade?: number } = {}): void {
    const { gl, at } = this;
    const [w, h] = [this.canvas.width, this.canvas.height];
    const body = b ? o.body ?? 1 : 0, shade = b ? o.shade ?? 1 : 0;
    // 只算有东西的那一块
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    const grow = (x: number, y: number, rx: number, ry: number) => { x0 = Math.min(x0, x - rx); y0 = Math.min(y0, y - ry); x1 = Math.max(x1, x + rx); y1 = Math.max(y1, y + ry); };
    for (const a of heads) if (a.show > 0.002) grow(a.x, a.y, a.r * 1.5, a.r * 1.5);
    if (b && b.show * Math.max(body, shade) > 0.002) { const m = 18 + 34 * shade; grow(b.x, b.y + 8 * shade * b.unit, (Math.hypot(b.hw, b.hh * 0.5) + m) * b.unit, (Math.hypot(b.hh, b.hw * 0.32) + m) * b.unit); }
    if (x1 <= x0) return;
    const d = this.dpr;
    const [sx, sy] = [Math.max(0, Math.floor(x0 * d)), Math.max(0, Math.floor(h - y1 * d))];
    const [sw, sh] = [Math.min(w, Math.ceil(x1 * d)) - sx, Math.min(h, Math.ceil(h - y0 * d)) - sy];
    if (sw <= 0 || sh <= 0) return;
    const [p, q] = [heads[0] ?? NOBODY, heads[1] ?? NOBODY], pair = [p, q], u = b ?? NOTHING;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(sx, sy, sw, sh);
    gl.uniform2f(at.uRes, w, h);
    gl.uniform1f(at.uDpr, d);
    const dark = o.dark ?? 0;
    gl.uniform3fv(at.uDark, typeof dark === "number" ? [dark, dark, dark] : dark);
    gl.uniform2f(at.uDraw, body, shade);
    gl.uniform4fv(at.uHead, pair.flatMap((a) => [a.x, a.y, a.r, a.show]));
    gl.uniform4fv(at.uBody, pair.flatMap((a) => [a.sx, a.sy, 0, 0]));
    gl.uniform4fv(at.uFace, pair.flatMap((a) => [a.blink, a.done, a.offline, a.lean]));
    gl.uniformMatrix3fv(at.uLook, false, pair.flatMap((a) => toLocal(a.yaw, a.pitch, a.roll)));
    gl.uniform4f(at.uBub, u.x, u.y, u.unit, u.show);
    gl.uniformMatrix3fv(at.uBubRot, false, toLocal(u.yaw, u.pitch, u.roll));
    gl.uniform4f(at.uBox, u.hw, u.hh, u.cr, u.depth);
    gl.uniform4f(at.uTail, u.side, u.tail, u.flat, 0);
    gl.uniform4f(at.uDots, u.dots, ...u.hop);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  destroy(): void { this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}
