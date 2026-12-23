import { revive } from "./revive";

/** 一张贴在页面上的蓝色气泡，能沿一个方向卷起来，露出底下的字。
    卷筒的截面是个圆：贴着的那头从圆的最低点绕上去，从上面看，每个像素落在圆的哪个角度，就能倒推出它是贴纸上的哪一点 */
const vertex = `#version 300 es
layout(location=0) in vec2 a;void main(){gl_Position=vec4(a,0,1);}`;

const fragment = `#version 300 es
precision highp float;
uniform vec4 uRes;   /* 画布的 CSS 宽高，设备像素比，底边露多厚 */
uniform vec4 uRoll;  /* 卷的方向 x y，卷到哪，卷筒的半径 */
uniform vec2 uBox;   /* 贴纸的上边和高 */
uniform vec2 uTone;  /* 深色是 1，影子有多实 */
uniform sampler2D uSheet;  /* 红是外形，绿是字 */
out vec4 o;
const float PI=3.14159265;
const vec3 L=normalize(vec3(-.42,-.62,.72)),FACE=vec3(.1569,.3843,.9490),TOP=vec3(.2300,.4700,.9900),LIP=vec3(.0706,.2275,.6196);
vec2 at(vec2 p){return textureLod(uSheet,p/uRes.xy,0.).rg;}
float blur(vec2 p,float lod){return textureLod(uSheet,p/uRes.xy,lod).r;}
void over(vec3 c,float a){o=vec4(c*a,a)+o*(1.-a);}
/* 正面：蓝底白字，上边一条细亮边 */
vec4 face(vec2 p){
  vec2 s=at(p);float up=at(p-vec2(0,1.6)).r;
  vec3 c=mix(TOP,FACE,smoothstep(0.,.62,(p.y-uBox.x)/uBox.y));c=mix(c,vec3(1),.34*clamp(s.r-up,0.,1.));
  return vec4(mix(c,vec3(1),s.g),s.r);
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y*uRes.z-gl_FragCoord.y)/uRes.z,u=uRoll.xy;float R=uRoll.w,d=dot(p,u)-uRoll.z;o=vec4(0);
  /* 还贴着的那片 */
  if(d>0.){over(LIP,at(p-vec2(0,uRes.w)).r);vec4 t=face(p);over(t.rgb,t.a);}
  /* 影子：光从左上来，卷筒的影子往右下挪一点再化开 */
  vec2 e=p-vec2(.5,.72)*R;float f=dot(e,u)-uRoll.z;
  over(vec3(.02,.04,.13),blur(e-u*(f+R*(PI+asin(clamp(f/R,-1.,1.)))),log2(R*uRes.z*.55))*(1.-smoothstep(R*.2,R*1.95,abs(f)))*mix(.5,.72,uTone.x)*uTone.y);
  if(abs(d)<R){
    float s=d/R,h=sqrt(1.-s*s),edge=clamp((R-abs(d))*uRes.z,0.,1.);
    /* 刚掀起来、还没翻过顶的一截，看到的是正面 */
    if(d<0.){float a=asin(-s);vec4 t=face(p-u*(d+R*a));over(t.rgb*max(1.+(dot(vec3(u*sin(a),cos(a)),L)-L.z)*1.15,.42),t.a*edge);}
    /* 翻过顶的，看到的是背面 */
    vec3 n=vec3(u*s,h);float lit=clamp(dot(n,L),0.,1.),shine=pow(clamp(dot(n,normalize(L+vec3(0,0,1))),0.,1.),38.);
    vec3 back=mix(vec3(.50,.57,.76),vec3(.985,.99,1.),smoothstep(.05,.95,lit))+shine*.16+vec3(.05,.13,.42)*pow(max(s,0.),4.)*.55;back*=mix(1.,.86,uTone.x)*(1.-.13*clamp(1.6-(R+d),0.,1.));
    vec2 q=p-u*(d+R*(PI+asin(s)));float on=at(q).r;over(vec3(.03,.06,.2),blur(q,2.6)*.42*edge*(1.-on));over(back,on*edge);
  }
}`;

const NAMES = ["uRes", "uRoll", "uBox", "uTone", "uSheet"] as const;

export class Roll {
  private at = {} as Record<(typeof NAMES)[number], WebGLUniformLocation | null>;
  private ready = false;
  private program!: WebGLProgram;
  /** 画布没了又还回来，里面是空的，要重新量、重新画 */
  changed?: () => void;
  width = 0;
  height = 0;
  private dpr = 1;

  static create(canvas: HTMLCanvasElement): Roll | null {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true });
    return gl && new Roll(canvas, gl);
  }
  private constructor(private canvas: HTMLCanvasElement, private gl: WebGL2RenderingContext) {
    this.compile(); revive(canvas, gl, () => {}, () => { this.compile(); this.changed?.(); });
  }
  private compile(): void {
    const { gl } = this, program = (this.program = gl.createProgram()); this.ready = false;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s); }
    gl.linkProgram(program);
  }
  private start(): void {
    const { gl, program } = this; this.ready = true;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`着色器没编过：${gl.getProgramInfoLog(program)}${gl.getAttachedShaders(program)?.map((s) => gl.getShaderInfoLog(s)).join("")}`);
    gl.useProgram(program); for (const n of NAMES) this.at[n] = gl.getUniformLocation(program, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Int8Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.BYTE, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }

  /** 画布多大、贴纸长什么样。paint 用白色画外形和字，坐标是 CSS 像素；字和外形各画一遍 */
  sheet(width: number, height: number, paint: { shape(g: CanvasRenderingContext2D): void; words(g: CanvasRenderingContext2D): void }): void {
    if (this.gl.isContextLost()) return;
    if (!this.ready) this.start();
    const { gl, canvas } = this, dpr = Math.min(devicePixelRatio, 2); this.width = width; this.height = height; this.dpr = dpr;
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!; c.width = canvas.width; c.height = canvas.height;
    g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height); g.scale(dpr, dpr);
    g.fillStyle = "#f00"; paint.shape(g); g.globalCompositeOperation = "lighter"; g.fillStyle = "#0f0"; paint.words(g);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, gl.RG, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** dir 是卷的方向，to 是卷到哪，R 是卷筒的半径；top、tall 是贴纸的上边和高；shade 是影子有多实 */
  draw(dir: [number, number], to: number, R: number, top: number, tall: number, lip: number, dark: boolean, shade: number): void {
    if (!this.ready) return;
    const { gl, at } = this; gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform4f(at.uRes, this.width, this.height, this.dpr, lip); gl.uniform4f(at.uRoll, dir[0], dir[1], to, R); gl.uniform2f(at.uBox, top, tall); gl.uniform2f(at.uTone, dark ? 1 : 0, shade);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
