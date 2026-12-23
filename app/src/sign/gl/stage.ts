import { PAINT } from "./faces"
import { fragment, vertex } from "./shader"

// Two characters, a speech bubble and something small beside each of them on one canvas, drawn by a shader
// (prototype/parts/g2-stage.js, for a canvas that is always in sight). Positions are CSS pixels from the canvas's top left,
// angles radians.

/** `w`, `h`: its size, `bend`: up in the middle, `tilt`: its top outwards, `lid`: how much of it the lid covers, `slant`: the lid lower outside, `x`, `y`: where; lengths in 1/112 of the head's radius. */
export type Eye = Record<"w" | "h" | "bend" | "tilt" | "lid" | "slant" | "x" | "y", number>
/** `unit`: pixels to one unit, it being about 60 of them. `kind`: which one it is, by its number in the shader. */
export type Prop = Record<"x" | "y" | "unit" | "yaw" | "roll" | "show" | "kind", number>
export type Head = {
  x: number
  y: number
  r: number
  /** Turned right, up, and over to the right. `lean`: how far only its eyes tilt to the right. */
  yaw: number
  pitch: number
  roll: number
  lean: number
  /** Squeezed and stretched. */
  sx: number
  sy: number
  /** The left one, the right one, as they are seen. */
  eyes: [Eye, Eye]
  prop?: Prop
  show: number
}
/** `unit`: pixels to one unit, the bubble being 92 × 58 of them. `kind`: what is in it, three dots or by the number in the shader; `dots`: the size of that; `hop`: how high each dot is. */
export type Bubble = Prop & { dots: number; hop: [number, number, number] }

const NO_EYE: Eye = { w: 1, h: 1, bend: 0, tilt: 0, lid: 0, slant: 0, x: 0, y: 0 }
const NOBODY: Head = { x: 0, y: 0, r: 100, yaw: 0, pitch: 0, roll: 0, lean: 0, sx: 1, sy: 1, eyes: [NO_EYE, NO_EYE], show: 0 }
const NOTHING: Bubble = { x: 0, y: 0, unit: 1, yaw: 0, roll: 0, kind: 0, dots: 1, hop: [0, 0, 0], show: 0 }
/** Half its width and height, its corner, half its depth, in its units. */
const BOX = [46, 29, 27, 13.5] as const

/** Column-major 3 × 3 that turns a direction of the world into one of the thing itself. */
function toLocal(yaw: number, pitch: number, roll: number) {
  const [cy, sy, cx, sx, cz, sz] = [Math.cos(yaw), Math.sin(yaw), Math.cos(-pitch), Math.sin(-pitch), Math.cos(-roll), Math.sin(-roll)]
  return [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx]
}

const NAMES = ["uRes", "uDpr", "uDark", "uDraw", "uHead", "uBody", "uEyeA", "uEyeB", "uLook", "uBub", "uBubRot", "uBox", "uTail", "uDots", "uProp", "uPropRot", "uPropCol"] as const

export type Stage = {
  /** The shader is compiled and the canvas is there: it can be drawn on. */
  ready: () => boolean
  resize: (w: number, h: number, dpr: number) => void
  /** Wipes it; what is drawn after goes over what was drawn before. */
  begin: () => void
  /** `dark`: how dark what they stand on is. */
  draw: (heads: (Head | undefined)[], b: Bubble | undefined, dark: number) => void
  drop: () => void
}

/** Null without a graphics card: drawn by the processor it would hold up the page, and the still picture stays. */
export function stageOf(canvas: HTMLCanvasElement): Stage | null {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true })
  if (!gl) return null
  let at: Record<(typeof NAMES)[number], WebGLUniformLocation | null> | undefined, dpr = 1
  // Compiled off the main thread where the browser can; asked every frame whether it is done.
  const build = () => {
    const program = gl.createProgram(), slow = gl.getExtension("KHR_parallel_shader_compile")
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, source)
      gl.compileShader(s)
      gl.attachShader(program, s)
    }
    gl.linkProgram(program)
    const wait = () => {
      if (!gl.isProgram(program)) return
      if (slow && !gl.getProgramParameter(program, slow.COMPLETION_STATUS_KHR)) return void requestAnimationFrame(wait)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
      gl.useProgram(program)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Int8Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 2, gl.BYTE, false, 0, 0)
      at = Object.fromEntries(NAMES.map((n) => [n, gl.getUniformLocation(program, n)])) as typeof at
    }
    requestAnimationFrame(wait)
  }
  build()
  // The system takes the canvas back when another app needs the card: it is asked for again, and everything on it is new.
  const gone = (e: Event) => (e.preventDefault(), (at = undefined))
  canvas.addEventListener("webglcontextlost", gone)
  canvas.addEventListener("webglcontextrestored", build)
  return {
    ready: () => !!at,
    resize(w, h, k) {
      dpr = k
      const [cw, ch] = [Math.round(w * k), Math.round(h * k)]
      if (canvas.width !== cw || canvas.height !== ch) Object.assign(canvas, { width: cw, height: ch })
    },
    begin() {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.disable(gl.SCISSOR_TEST)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    },
    draw(heads, b, dark) {
      if (!at) return
      // Turning round, a bubble's shadow goes first and is back after.
      const [w, h] = [canvas.width, canvas.height], shade = b ? Math.cos(b.yaw) ** 4 : 0
      // Only the part with something on it is worked out.
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
      const grow = (x: number, y: number, rx: number, ry: number) => ((x0 = Math.min(x0, x - rx)), (y0 = Math.min(y0, y - ry)), (x1 = Math.max(x1, x + rx)), (y1 = Math.max(y1, y + ry)))
      for (const a of heads) {
        if (!a || a.show <= 0.002) continue
        grow(a.x, a.y, a.r * 1.6, a.r * 1.6)
        if (a.prop) grow(a.prop.x, a.prop.y, a.prop.unit * 72, a.prop.unit * 72)
      }
      const [hw, hh] = BOX
      if (b && b.show > 0.002) grow(b.x, b.y + 8 * shade * b.unit, (Math.hypot(hw, hh * 0.5) + 18 + 34 * shade) * b.unit, (Math.hypot(hh, hw * 0.32) + 18 + 34 * shade) * b.unit)
      if (x1 <= x0) return
      const [sx, sy] = [Math.max(0, Math.floor(x0 * dpr)), Math.max(0, Math.floor(h - y1 * dpr))]
      const [sw, sh] = [Math.min(w, Math.ceil(x1 * dpr)) - sx, Math.min(h, Math.ceil(h - y0 * dpr)) - sy]
      if (sw <= 0 || sh <= 0) return
      const pair = [heads[0] ?? NOBODY, heads[1] ?? NOBODY], eyes = pair.flatMap((a) => a.eyes), u = b ?? NOTHING
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(sx, sy, sw, sh)
      gl.uniform2f(at.uRes, w, h)
      gl.uniform1f(at.uDpr, dpr)
      gl.uniform3fv(at.uDark, [dark, dark, dark])
      gl.uniform4f(at.uDraw, b ? 1 : 0, shade, 0, 0)
      gl.uniform4fv(at.uHead, pair.flatMap((a) => [a.x, a.y, a.r, a.show]))
      gl.uniform4fv(at.uBody, pair.flatMap((a) => [a.sx, a.sy, 0, a.lean + a.roll]))
      gl.uniform4fv(at.uEyeA, eyes.flatMap((e) => [e.w / 2, e.h / 2, e.bend, e.tilt]))
      gl.uniform4fv(at.uEyeB, eyes.flatMap((e, i) => [i % 2 ? e.x : -e.x, e.y, e.lid, e.slant]))
      gl.uniformMatrix3fv(at.uLook, false, pair.flatMap((a) => toLocal(a.yaw, a.pitch, a.roll)))
      gl.uniform4f(at.uBub, u.x, u.y, u.unit, u.show)
      gl.uniformMatrix3fv(at.uBubRot, false, toLocal(u.yaw, 0, u.roll))
      gl.uniform4f(at.uBox, ...BOX)
      gl.uniform4f(at.uTail, -1, 1, 0, u.kind)
      gl.uniform4f(at.uDots, u.dots, ...u.hop)
      gl.uniform4fv(at.uProp, pair.flatMap(({ prop: o }) => (o ? [o.x, o.y, o.unit, o.show] : [0, 0, 1, 0])))
      gl.uniformMatrix3fv(at.uPropRot, false, pair.flatMap(({ prop: o }) => toLocal(o?.yaw ?? 0, 0, o?.roll ?? 0)))
      gl.uniform4fv(at.uPropCol, pair.flatMap(({ prop: o }) => (o ? [...PAINT[o.kind][0].map((v, i) => v + (PAINT[o.kind][1][i] - v) * dark), o.kind] : [0, 0, 0, 0])))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    drop() {
      canvas.removeEventListener("webglcontextlost", gone)
      canvas.removeEventListener("webglcontextrestored", build)
      gl.getExtension("WEBGL_lose_context")?.loseContext()
    },
  }
}
