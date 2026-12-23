import { fragment, vertex } from "./shader"

// Two characters and a speech bubble on one canvas, drawn by a shader (site/src/gl/stage.ts, for a canvas that is always in
// sight). Positions are CSS pixels from the canvas's top left.

export type Head = {
  x: number
  y: number
  r: number
  /** Turned right, up; radians. `lean`: how far its eyes tilt to the right. */
  yaw: number
  pitch: number
  lean: number
  /** Squeezed and stretched. */
  sx: number
  sy: number
  /** How much of each face, 0 to 1; none is awake. */
  blink: number
  done: number
  offline: number
  show: number
}
/** `unit`: pixels to one unit, the bubble being 92 × 58 of them. `dots`: the size of its three dots; `hop`: how high each is. */
export type Bubble = { x: number; y: number; unit: number; yaw: number; dots: number; hop: [number, number, number]; show: number }

const NOBODY: Head = { x: 0, y: 0, r: 100, yaw: 0, pitch: 0, lean: 0, sx: 1, sy: 1, blink: 0, done: 0, offline: 0, show: 0 }
const NOTHING: Bubble = { x: 0, y: 0, unit: 1, yaw: 0, dots: 1, hop: [0, 0, 0], show: 0 }
/** Half its width and height, its corner, half its depth, in its units. */
const BOX = [46, 29, 27, 13.5] as const

/** Column-major 3 × 3 that turns a direction of the world into one of the thing itself. */
function toLocal(yaw: number, pitch = 0) {
  const [cy, sy, cx, sx] = [Math.cos(yaw), Math.sin(yaw), Math.cos(-pitch), Math.sin(-pitch)]
  return [cy, sy * sx, sy * cx, 0, cx, -sx, -sy, cy * sx, cy * cx]
}

const NAMES = ["uRes", "uDpr", "uDark", "uDraw", "uHead", "uBody", "uFace", "uLook", "uBub", "uBubRot", "uBox", "uTail", "uDots"] as const

export type Stage = {
  /** The shader is compiled and the canvas is there: it can be drawn on. */
  ready: () => boolean
  resize: (w: number, h: number, dpr: number) => void
  /** `dark`: how dark what they stand on is; `shade`: how much of the bubble's shadow. */
  draw: (heads: (Head | undefined)[], b: Bubble | null, dark: number, shade: number) => void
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
    draw(heads, b, dark, shade) {
      if (!at) return
      const [w, h] = [canvas.width, canvas.height]
      gl.viewport(0, 0, w, h)
      gl.disable(gl.SCISSOR_TEST)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      // Only the part with something on it is worked out.
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
      const grow = (x: number, y: number, rx: number, ry: number) => ((x0 = Math.min(x0, x - rx)), (y0 = Math.min(y0, y - ry)), (x1 = Math.max(x1, x + rx)), (y1 = Math.max(y1, y + ry)))
      for (const a of heads) if (a && a.show > 0.002) grow(a.x, a.y, a.r * 1.5, a.r * 1.5)
      const [hw, hh] = BOX
      if (b && b.show > 0.002) grow(b.x, b.y + 8 * shade * b.unit, (Math.hypot(hw, hh * 0.5) + 18 + 34 * shade) * b.unit, (Math.hypot(hh, hw * 0.32) + 18 + 34 * shade) * b.unit)
      if (x1 <= x0) return
      const [sx, sy] = [Math.max(0, Math.floor(x0 * dpr)), Math.max(0, Math.floor(h - y1 * dpr))]
      const [sw, sh] = [Math.min(w, Math.ceil(x1 * dpr)) - sx, Math.min(h, Math.ceil(h - y0 * dpr)) - sy]
      if (sw <= 0 || sh <= 0) return
      const pair = [heads[0] ?? NOBODY, heads[1] ?? NOBODY], u = b ?? NOTHING
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(sx, sy, sw, sh)
      gl.uniform2f(at.uRes, w, h)
      gl.uniform1f(at.uDpr, dpr)
      gl.uniform3fv(at.uDark, [dark, dark, dark])
      gl.uniform2f(at.uDraw, b ? 1 : 0, b ? shade : 0)
      gl.uniform4fv(at.uHead, pair.flatMap((a) => [a.x, a.y, a.r, a.show]))
      gl.uniform4fv(at.uBody, pair.flatMap((a) => [a.sx, a.sy, 0, 0]))
      gl.uniform4fv(at.uFace, pair.flatMap((a) => [a.blink, a.done, a.offline, a.lean]))
      gl.uniformMatrix3fv(at.uLook, false, pair.flatMap((a) => toLocal(a.yaw, a.pitch)))
      gl.uniform4f(at.uBub, u.x, u.y, u.unit, u.show)
      gl.uniformMatrix3fv(at.uBubRot, false, toLocal(u.yaw))
      gl.uniform4f(at.uBox, ...BOX)
      gl.uniform4f(at.uTail, -1, 1, 0, 0)
      gl.uniform4f(at.uDots, u.dots, ...u.hop)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    drop() {
      canvas.removeEventListener("webglcontextlost", gone)
      canvas.removeEventListener("webglcontextrestored", build)
      gl.getExtension("WEBGL_lose_context")?.loseContext()
    },
  }
}
