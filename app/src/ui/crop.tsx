import { useEffect, useReducer, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { Minus, Plus, RotateCcw } from "lucide-react"
import { messageOf } from "@/data/layer"
import { t } from "@/i18n"
import { CLOSEST, fresh, held, heldZoom, settled, turned, wayOf, zoomAt, zoomed, type Look } from "@/lib/frame"
import { cutPicture, openPicture, opensHeic } from "@/lib/picture"
import { B, Fold, Ghost, Key } from "./bits"
import { Modal, useTrap } from "./frame"
import { I } from "./icons"
import { closeCrop, getUi, setUi, type Dev, type Ui } from "./state"

// Picking a picture for a person, a group or a program, and choosing the square of it that is used (RULE-AVATAR-001,
// prototype/parts/k-crop.js).

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"]
/**
 * The key that picks one: `ask` opens the browser's own window for files, `input` goes beside the key, `why` says that a
 * file can't be one. What is picked is adjusted at once, and `use` gets the square; when that is refused it can be tried again.
 */
export function usePicture(use: (picture: Blob) => unknown, round = false) {
  const ref = useRef<HTMLInputElement>(null), [heic, setHeic] = useState(false), [busy, setBusy] = useState(false), [bad, setBad] = useState(false)
  useEffect(() => void opensHeic().then(setHeic), [])
  const open = async (file: File) => {
    setBusy(true)
    setBad(false)
    try {
      setUi({ crop: { of: await openPicture(file), round, use } })
    } catch {
      setBad(true)
    }
    setBusy(false)
  }
  return {
    busy,
    ask: () => ref.current!.click(),
    why: !bad
      ? undefined
      : heic
        ? t("This file can't be used as a picture. Choose a JPEG, PNG, WebP, GIF or HEIC image.")
        : t("This file can't be used as a picture. Choose a JPEG, PNG, WebP or GIF image."),
    input: (
      <input
        ref={ref}
        type="file"
        hidden
        accept={[...TYPES, ...(heic ? ["image/heic", "image/heif"] : [])].join()}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ""
          if (file) void open(file)
        }}
      />
    ),
  }
}

const STEP = 1.25
/** How far an arrow moves it, in sides of the frame. */
const NUDGE = 0.03
/** Two taps this soon and this near each other put it back: Safari has no double click for fingers here. */
const TWICE = { ms: 320, px: 24 }
type Held = Look & { live?: boolean }
const times = (z: number) => t("{n}×", { n: z.toFixed(1) })

export function Crop({ dev, crop }: { dev: Dev; crop: NonNullable<Ui["crop"]> }) {
  const { of, round, use, busy } = crop, short = Math.min(of.width, of.height)
  const [look, set] = useReducer((now: Held, next: (now: Held) => Held) => (getUi().crop?.busy ? now : next(now)), undefined, (): Held => fresh())
  const [why, setWhy] = useState<string>(), [said, say] = useState("")
  const go = (next: (now: Look) => Look, live = false) => set((now) => ({ ...settled(of, next(now)), live }))
  const zoom = (by: number) => go((now) => zoomed(now, Math.min(CLOSEST, Math.max(1, now.z * by))))
  /** By a key, which says how near it is now. */
  const step = (by: number) => (zoom(by), say(times(Math.min(CLOSEST, Math.max(1, look.z * by)))))
  const done = async () => {
    if (busy) return
    // Signed out in the meantime, it is gone.
    const put = (busy: boolean) => getUi().crop?.of === of && setUi({ crop: { ...crop, busy } })
    put(true)
    setWhy(undefined)
    try {
      await use(await cutPicture(of, look))
      put(false)
      closeCrop()
    } catch (e) {
      put(false)
      setWhy(messageOf(e))
    }
  }

  const stage = useRef<HTMLDivElement>(null)
  /** A point of the window, in sides of the frame from its middle. */
  const spot = (x: number, y: number) => {
    const b = stage.current!.querySelector(".crop-f")!.getBoundingClientRect()
    return [(x - b.left) / b.width - 0.5, (y - b.top) / b.width - 0.5] as const
  }
  useEffect(() => {
    const el = stage.current!, about = (e: MouseEvent, by: number) => (e.preventDefault(), go((now) => zoomed(now, Math.min(CLOSEST, Math.max(1, now.z * by)), ...spot(e.clientX, e.clientY)), true))
    const wheel = (e: WheelEvent) => about(e, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)))
    // Safari tells of two fingers on a trackpad in its own way.
    let last = 1
    const from = (e: Event) => (e.preventDefault(), (last = 1)), pinch = (e: Event) => {
      const { scale } = e as MouseEvent & { scale: number }
      if (!hands.current.size) about(e as MouseEvent, scale / last)
      last = scale
    }
    el.addEventListener("wheel", wheel, { passive: false })
    el.addEventListener("gesturestart", from)
    el.addEventListener("gesturechange", pinch)
    return () => {
      el.removeEventListener("wheel", wheel)
      el.removeEventListener("gesturestart", from)
      el.removeEventListener("gesturechange", pinch)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one picture as long as it is open
  }, [])

  // One finger moves it, two bring it nearer about the middle of them; as each comes or goes, it starts again from there.
  const hands = useRef(new Map<number, readonly [number, number]>()), from = useRef({ look, x: 0, y: 0, far: 0 }), tap = useRef({ at: 0, x: 0, y: 0 })
  const read = () => {
    const all = [...hands.current.values()], n = all.length, sum = (i: 0 | 1) => all.reduce((a, p) => a + p[i], 0) / n
    return { x: sum(0), y: sum(1), far: n > 1 ? Math.hypot(all[0][0] - all[1][0], all[0][1] - all[1][1]) : 0 }
  }
  const begin = (at: Look) => (from.current = { look: at, ...read() })
  const down = (e: PointerEvent<HTMLElement>) => {
    if (e.button || busy) return
    e.currentTarget.setPointerCapture(e.pointerId)
    hands.current.set(e.pointerId, spot(e.clientX, e.clientY))
    begin(look)
    const { at, x, y } = tap.current, again = e.timeStamp - at < TWICE.ms && Math.hypot(e.clientX - x, e.clientY - y) < TWICE.px
    if (hands.current.size === 1 && again) go(fresh)
    tap.current = { at: hands.current.size > 1 || again ? 0 : e.timeStamp, x: e.clientX, y: e.clientY }
  }
  const move = (e: PointerEvent<HTMLElement>) => {
    if (!hands.current.has(e.pointerId)) return
    hands.current.set(e.pointerId, spot(e.clientX, e.clientY))
    if (Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) > TWICE.px) tap.current.at = 0
    const a = from.current, b = read(), near = a.far && b.far ? zoomed(a.look, heldZoom((a.look.z * b.far) / a.far), a.x, a.y) : a.look
    set(() => ({ ...held(of, { ...near, x: near.x + b.x - a.x, y: near.y + b.y - a.y }), live: true }))
  }
  const up = (e: PointerEvent<HTMLElement>) => {
    if (!hands.current.delete(e.pointerId)) return
    if (hands.current.size) begin(look)
    else go((now) => now)
  }

  const key = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const at = e.target as HTMLElement, slides = at.matches("input"), by = (x: number, y: number) => () => go((now) => ({ ...now, x: now.x + x, y: now.y + y }))
    const run = {
      "+": () => step(STEP),
      "=": () => step(STEP),
      "-": () => step(1 / STEP),
      Enter: at.closest("button") ? undefined : () => void done(),
      ArrowLeft: slides ? () => zoom(1 / STEP) : by(-NUDGE, 0),
      ArrowRight: slides ? () => zoom(STEP) : by(NUDGE, 0),
      ArrowUp: slides ? () => zoom(STEP) : by(0, -NUDGE),
      ArrowDown: slides ? () => zoom(1 / STEP) : by(0, NUDGE),
    }[e.key]
    if (!run) return
    e.preventDefault()
    e.stopPropagation()
    run()
  }

  const way = wayOf(Math.min(CLOSEST, Math.max(1, look.z))), small = look.z <= 1.001, near = look.z >= CLOSEST - 0.001, title = t("Adjust picture")
  const vars = { "--w": of.width / short, "--h": of.height / short, "--x": look.x, "--y": look.y, "--z": look.z, "--t": look.turns } as React.CSSProperties
  const seen = (
    <div ref={stage} className={`crop-s ${look.live ? "is-live" : ""}`} style={vars} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={() => go(fresh)}>
      <img src={of.url} alt="" draggable={false} />
      <i className={`crop-f ${round ? "is-round" : ""}`} />
    </div>
  )
  // Not `disabled` at an end: the key that was just pressed would lose the focus, and the arrows with it.
  const slide = (size: number) => (
    <div className="crop-z">
      <Ghost label={t("Zoom out")} aria-disabled={small} onClick={() => small || step(1 / STEP)}>
        <I of={Minus} size={size} />
      </Ghost>
      <input type="range" className="focus-ring" min={0} max={1} step="any" aria-label={t("Zoom|slider")} aria-valuetext={times(look.z)} style={{ "--p": way } as React.CSSProperties} value={way} onChange={(e) => { const z = zoomAt(+e.target.value); go((now) => zoomed(now, z), true) }} />
      <Ghost label={t("Zoom in")} aria-disabled={near} onClick={() => near || step(STEP)}>
        <I of={Plus} size={size} />
      </Ghost>
    </div>
  )
  const turn = () => go(turned)
  const keys = (
    <footer>
      <Key look="plain" disabled={busy} onClick={closeCrop}>
        {t("Cancel|crop")}
      </Key>
      {dev === "p" && (
        <B cls="look-k" aria-label={t("Rotate left")} onClick={turn}>
          <I of={RotateCcw} size={20} />
        </B>
      )}
      <Key busy={busy} onClick={() => void done()}>
        {t("Use this|picture")}
      </Key>
    </footer>
  )
  const oops = (
    <Fold open={!!why}>
      <p className="crop-w" role="alert">
        {why}
      </p>
    </Fold>
  )
  const now = (
    <span className="sr" role="status">
      {said}
    </span>
  )
  return dev === "d" ? (
    <Modal title={title} cls="is-crop" onClose={closeCrop}>
      <div className="crop on-d" data-first tabIndex={-1} onKeyDown={key}>
        {seen}
        <div className="crop-r">
          {slide(18)}
          <Ghost label={t("Rotate left")} onClick={turn}>
            <I of={RotateCcw} size={18} />
          </Ghost>
        </div>
        {oops}
        {keys}
        {now}
      </div>
    </Modal>
  ) : (
    <Whole title={title} onKeyDown={key}>
      {seen}
      <h2>{title}</h2>
      <div className="crop-b">
        {oops}
        {slide(22)}
        {keys}
      </div>
      {now}
    </Whole>
  )
}
/** On a phone: over the whole screen and black, like looking at a picture. */
function Whole({ title, ...it }: { title: string; onKeyDown: (e: KeyboardEvent) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useTrap(ref, false)
  return <div ref={ref} className="crop on-p" data-theme="dark" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} {...it} />
}
