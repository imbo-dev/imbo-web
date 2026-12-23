import { revive } from "./revive";

/** 接线板上的线、插头和影子。线是一条带子，明暗和边缘按离中线多远算，跟 scenes/board.ts 里二维画布画的是同一个样子。
    有的手机浏览器拿处理器画二维画布，线一动就掉帧，所以有显卡时都走这里 */
export interface Cable {
  nodes: { x: number; y: number }[];
  ends: { x: number; y: number; lift: number }[];
  /** 走过去的那道光，头在线的哪里，0 到 1；-1 是没有 */
  glow: number;
}

// 长度都按「单位」算，插头半径是 20 单位，1 单位 = S 个 CSS 像素
const vertex = `#version 300 es
layout(location=0) in vec4 a;layout(location=1) in vec2 b;
/* 画布宽、高，S，一个设备像素合多少单位 */
uniform vec4 uBox;
/* 往右、往下挪多少，半宽，放大多少 */
uniform vec4 uAt;
out vec2 q;out vec2 n;
void main(){n=a.zw;q=vec2(b.x*uAt.z,b.y);vec2 p=a.xy+(uAt.xy+n*b.x*uAt.z*uAt.w)*uBox.z;gl_Position=vec4(p/uBox.xy*vec2(2,-2)+vec2(-1,1),0,1);}`;

const fragment = `#version 300 es
/* 整数不写明的话，手机显卡只给 16 位，下面 24 位的颜色会错 */
precision highp float;precision highp int;
in vec2 q;in vec2 n;uniform vec4 uBox,uAt;uniform int uKind;uniform float uDark;
/* 光从线的哪里到哪里 */
uniform vec2 uGlow;
out vec4 o;float px;
vec3 rgb(int c){return vec3(c>>16&255,c>>8&255,c&255)/255.;}
/* 盖上一层，d 是离这层的边多远，里面是负的 */
void on(vec3 c,float d,float a){o=mix(o,vec4(c,1),clamp(.5-d/px,0.,1.)*a);}
void main(){
  px=uBox.w/uAt.w;o=vec4(0);float r=length(q);
  if(uKind==0)o=vec4(rgb(0x181E46)*(1.-uDark),1)*mix(.138,.36,uDark)*(1.-smoothstep(4.,19.,abs(q.x)));
  else if(uKind==1)o=vec4(rgb(0x141628)*(1.-uDark),1)*mix(.34,.6,uDark)*clamp((33.-length(q-vec2(3,0)))/22.,0.,1.);
  else if(uKind==2){
    /* 光总从左上来，亮边按线的走向挪 */
    vec2 u=normalize(n);
    on(rgb(0x1238B8),abs(q.x)-6.5,1.);on(rgb(0x2862F2),abs(q.x+dot(u,vec2(.5,1)))-5.3,1.);
    on(rgb(0x4C83FF),abs(q.x+dot(u,vec2(1.3,2.4)))-2.7,1.);on(rgb(0xBED6FF),abs(q.x+dot(u,vec2(2,3.4)))-.9,.85);
    on(vec3(1),length(vec2(q.x+dot(u,vec2(.6,1)),q.y-clamp(q.y,uGlow.x,uGlow.y)))-2.8,1.);
  }else{
    float y=clamp(q.y/40.+.5,0.,1.);
    on(rgb(0x08080A),length(q-vec2(0,2.3))-20.,1.);on(y<.35?mix(rgb(0x5A5963),rgb(0x2A2A2F),y/.35):mix(rgb(0x2A2A2F),rgb(0x111114),(y-.35)/.65),r-20.,1.);
    on(rgb(0x19191C),r-14.4,1.);on(mix(rgb(0x19191C),rgb(0x3B3B42),y),abs(r-14.4)-.69,1.);
    on(rgb(0x1238B8),length(q-vec2(0,.9))-8.8,1.);on(rgb(0x2862F2),r-8.,1.);on(rgb(0x7FA8FF),length(q+vec2(0,2.4))-3.4,1.);
  }
}`;

const NAMES = ["uBox", "uAt", "uKind", "uDark", "uGlow"] as const;
/** 每个节点之间补几个点 */
const FINE = 4;

export class Cables {
  private at = {} as Record<(typeof NAMES)[number], WebGLUniformLocation | null>;
  private ready = false;
  private program!: WebGLProgram;
  private data = new Float32Array(8192);
  /** 画布被收走又还回来，里面是空的，要再画一遍 */
  stale = false;

  static create(canvas: HTMLCanvasElement): Cables | null {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true });
    return gl && new Cables(canvas, gl);
  }
  private constructor(private canvas: HTMLCanvasElement, private gl: WebGL2RenderingContext) {
    this.compile(); revive(canvas, () => {}, () => { this.compile(); this.stale = true; });
  }
  private compile(): void {
    const { gl } = this, program = (this.program = gl.createProgram()); this.ready = false;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s); }
    gl.linkProgram(program);
  }
  /** 第一次画之前才问编译好了没有，编译这段时间不占着主线程 */
  private start(): void {
    const { gl, program } = this; this.ready = true;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`着色器没编过：${gl.getProgramInfoLog(program)}`);
    gl.useProgram(program); for (const n of NAMES) this.at[n] = gl.getUniformLocation(program, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    for (const [i, size, from] of [[0, 4, 0], [1, 2, 16]] as const) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 24, from); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
  }

  /** width、height 是画布的 CSS 尺寸 */
  draw(cables: Cable[], width: number, height: number, S: number, dark: boolean): void {
    if (this.gl.isContextLost()) return;
    if (!this.ready) this.start();
    this.stale = false; const { gl, at, canvas, data } = this; let k = 0;
    /** 带子上的一对点：中线位置、朝哪边展开、走到哪 */
    const pair = (x: number, y: number, nx: number, ny: number, s: number) => { for (let side = -1; side < 2; side += 2) { data[k++] = x; data[k++] = y; data[k++] = nx; data[k++] = ny; data[k++] = side; data[k++] = s; } };
    const square = (x: number, y: number, half: number, zoom: number) => { const from = k / 6; pair(x, y - half * zoom * S, 1, 0, -half); pair(x, y + half * zoom * S, 1, 0, half); return { from, half, zoom }; };
    const all = cables.map(({ nodes: n, ends, glow }) => {
      const from = k / 6; let long = 0, x0 = n[0]!.x, y0 = n[0]!.y;
      const step = (x: number, y: number, dx: number, dy: number) => { long += Math.hypot(x - x0, y - y0) / S; x0 = x; y0 = y; const l = Math.hypot(dx, dy) || 1; pair(x, y, -dy / l, dx / l, long); };
      step(x0, y0, n[1]!.x - x0, n[1]!.y - y0);
      for (let i = 1; i < n.length - 1; i++) {
        const p = n[i]!, ax = (n[i - 1]!.x + p.x) / 2, ay = (n[i - 1]!.y + p.y) / 2, bx = (n[i + 1]!.x + p.x) / 2, by = (n[i + 1]!.y + p.y) / 2;
        for (let j = 0; j < FINE; j++) { const t = j / FINE, u = 1 - t; step(u * u * ax + 2 * u * t * p.x + t * t * bx, u * u * ay + 2 * u * t * p.y + t * t * by, u * (p.x - ax) + t * (bx - p.x), u * (p.y - ay) + t * (by - p.y)); }
      }
      const z = n[n.length - 1]!; step(z.x, z.y, z.x - x0, z.y - y0);
      return { from, count: k / 6 - from, glow: glow < 0 ? [-99, -99] : [Math.max(glow - 0.13, 0) * long, glow * long], lift: Math.max(...ends.map((e) => e.lift)), shades: ends.map((e) => square(e.x, e.y + (6 + e.lift * 22) * S, 37, 1 + e.lift / 3)), plugs: ends.map((e) => square(e.x, e.y, 24, 0.875 + e.lift * 0.125)) };
    });
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, k), gl.DYNAMIC_DRAW);
    gl.uniform4f(at.uBox, width, height, S, width / canvas.width / S); gl.uniform1f(at.uDark, dark ? 1 : 0);
    const strip = (kind: number, from: number, count: number, half: number, zoom = 1, x = 0, y = 0) => { gl.uniform1i(at.uKind, kind); gl.uniform4f(at.uAt, x, y, half, zoom); gl.drawArrays(gl.TRIANGLE_STRIP, from, count); };
    for (const c of all) { strip(0, c.from, c.count, 20, 1, 6, 15.6 + c.lift * 19); for (const s of c.shades) strip(1, s.from, 4, s.half, s.zoom); }
    for (const c of all) { gl.uniform2f(at.uGlow, c.glow[0]!, c.glow[1]!); strip(2, c.from, c.count, 8); for (const s of c.plugs) strip(3, s.from, 4, s.half, s.zoom); }
  }
}
