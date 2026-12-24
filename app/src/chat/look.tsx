import { useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from "react"
import { flushSync } from "react-dom"
import { Check, ChevronLeft, ChevronRight, Download, Forward, Pause, Play, Share, X, type LucideIcon } from "lucide-react"
import type { FileRef, Message } from "@/data/contract"
import { fetchCover, fetchedFile, loadOlder, mediaOf, PICTURE_SHOWN_BYTES, whoOf, type State } from "@/data/store"
import { t } from "@/i18n"
import { dateTime, fileSize } from "@/lib/format"
import { useObjectUrl } from "@/lib/useObjectUrl"
import { Key } from "@/ui/bits"
import { useTrap } from "@/ui/frame"
import { calm } from "@/ui/glide"
import { I } from "@/ui/icons"
import { openSheet, setUi, type Dev, type Ui } from "@/ui/state"
import { shows } from "./files"
import { asFile, share, useFile } from "./viewer"

// Looking at a picture or a video of a chat (prototype/parts/i-look.js): black over the whole window, the keys in a row
// below, and before and after it the ones that came before and after it in the chat. It grows out of the small one in its
// message and goes back into it. A finger takes it along: to the side to the next, down to close it. Documents, and what
// is looked at from one, are viewer.tsx's.

const EASE = "cubic-bezier(.22,1,.36,1)"
/** A finger this fast, in pixels a millisecond, goes on or closes it however short the way was. */
const FLICK = 0.3, FLUNG = 0.5
/** A swipe as short as this goes on as well: what is read of its speed is often too low. One that ends this near to where it began never does. */
const SWIPE_MS = 250, NOWHERE = 10
/** Pulled down this far it closes. */
const DOWN = 120
/** So far a finger moves before it is clear which way it goes. */
const SLACK = 8
/** A second press this soon makes it a double one: until then a press closes nothing. */
const TWICE_MS = 260
const CLOSER = 2.5, MOST = { d: 8, p: 4 }
/** Two fingers that let go of it below this leave it as it was. */
const HARDLY = 1.1
/** So far past its edge a picture is still taken along, as `over` grows. */
const heavy = (over: number) => (Math.sign(over) * Math.abs(over) * 0.55) / (1 + Math.abs(over) / 400)
/** While it plays, the keys go when nothing was touched for so long. */
const REST_MS = 3000
/** What is here sooner than this is just there: how far it is isn't said. */
const SOON_MS = 300

type Looked = NonNullable<Ui["view"]>
/** One to look at, and the message it came with when that is in the chat that is open. */
type Item = { f: FileRef; m?: Message }
const keyOf = (x: Item) => `${x.m?.id ?? ""}/${x.f.id}`
/** Those of the chat, as far back as it is loaded; of a record or of what isn't sent yet only that message's own. */
function itemsOf(s: State, v: Looked): Item[] {
  const l = v.at?.key && s.threads[v.at.key], all = l && l.status === "ready" ? l.data.messages : []
  if (!all.some((m) => m.id === v.at?.id)) return v.files.filter(shows).map((f) => ({ f }))
  return all.flatMap((m) => (m.enc ? [] : m.files.filter(shows).map((f) => ({ f, m }))))
}

const shut = () => setUi({ view: null })

/** The small one in its message, while enough of it is in sight. */
function smallOf(x: Item) {
  for (const shot of document.querySelectorAll<HTMLElement>(`${x.m ? `[data-msg="${x.m.id}"] ` : ""}.shot[data-file="${CSS.escape(x.f.id)}"]`)) {
    const pic = shot.querySelector<HTMLElement>(".pic")!, a = pic.getBoundingClientRect(), roll = shot.closest(".thread, .pscroll, .scroll")?.getBoundingClientRect()
    const top = Math.max(a.top, roll?.top ?? 0), low = Math.min(a.bottom, roll?.bottom ?? innerHeight)
    if (a.width && low - top >= a.height * 0.4) return { pic, a, named: !!pic.nextElementSibling }
  }
}
/** How the large one stands to look like the small one: moved, scaled, and cut as that is cut. None when there is no way there. */
function from(z: HTMLElement, x: Item): Keyframe | null {
  const small = calm() ? undefined : smallOf(x), w = z.offsetWidth, h = z.offsetHeight
  if (!small || !w || !h) return null
  const { a, named } = small, b = z.closest(".look-p")!.getBoundingClientRect(), n = Math.max(a.width / w, a.height / h), r = 12 / n
  return {
    transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${n})`,
    clipPath: `inset(${(h - a.height / n) / 2}px ${(w - a.width / n) / 2}px round ${r}px ${r}px ${named ? "0 0" : `${r}px ${r}px`})`,
  }
}
const WHOLE = "inset(0px 0px round 0px 0px 0px 0px)"

type Film = { on: boolean; at: number; of: number }
const REEL: Film = { on: false, at: 0, of: 0 }
const minutes = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`

const RoundKey = ({ icon, label, cls = "look-k", onClick }: { icon: ReactNode; label: string; cls?: string; onClick: () => void }) => (
  <button type="button" className={`${cls} focus-ring`} aria-label={label} title={label} onClick={onClick}>
    {icon}
  </button>
)
const icon = (of: LucideIcon, size = 18) => <I of={of} size={size} />

type SlideProps = { x: Item; j: number; dev: Dev; asked: boolean; broken: boolean; save: (f: FileRef) => void; onAsk: () => void; onHere: () => void; onBroken: () => void; onEnd: () => void; onFilm: (f: Partial<Film>) => void }
/** One of them: what it looks like once it is here, and until then what there is to say. Those beside the one that is looked at are ready for it. */
function Slide({ x: { f }, j, dev, asked, broken, save, onAsk, onHere, onBroken, onEnd, onFilm }: SlideProps) {
  const video = mediaOf(f) === "video", on = j === 0
  const [got, setGot] = useFile(f, asked || (f.size <= PICTURE_SHOWN_BYTES && (on || (!video && Math.abs(j) < 2))))
  const blob = got.kind === "here" ? got.blob : undefined, url = useObjectUrl(blob)
  const [cover, setCover] = useState<Blob>(), poster = useObjectUrl(cover)
  const [size, setSize] = useState(() => (f.cover ?? (f.width && f.height ? f : undefined)) as { width: number; height: number } | undefined)
  // The one in the message is there already: the way out of it starts with that, and not with nothing.
  const [first] = useState(() => (video ? undefined : smallOf({ f })?.pic.querySelector("img")?.src)), [gone, setGone] = useState(false)
  const film = useRef<HTMLVideoElement>(null), [late, setLate] = useState(false), coming = got.kind === "fetch"
  useEffect(() => {
    if (!coming) return
    const id = setTimeout(() => setLate(true), SOON_MS)
    return () => (clearTimeout(id), setLate(false))
  }, [coming])
  useEffect(() => {
    if (!video || !f.cover) return
    let here = true
    fetchCover(f).then((b) => here && setCover(b), () => undefined)
    return () => void (here = false)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one file
  }, [f.id])
  useEffect(() => {
    if (blob) onHere()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- told once
  }, [blob])
  // Gone past, it stops where it starts; come to, how long it is was told while it was beside.
  useEffect(() => {
    const el = film.current
    if (!el) return
    if (on) return onFilm({ of: Number.isFinite(el.duration) ? el.duration : 0 })
    el.pause()
    el.currentTime = 0
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as it comes and goes
  }, [on])
  const own = first && !gone ? first : url, src = broken ? undefined : video ? (blob ? url : poster) : own
  const note = broken ? (
    <div className="look-n">
      <b>{video ? t("This video can't play here") : t("Can't show this kind of file")}</b>
      <Key look="plain" onClick={() => save(f)}>
        <I of={Download} size={18} />
        {t("Save to Downloads")}
      </Key>
    </div>
  ) : got.kind === "error" ? (
    <div className="look-n" role="alert">
      <b>{got.why}</b>
      <Key look="plain" onClick={() => setGot({ kind: "fetch", share: 0 })}>
        {t("Try again")}
      </Key>
    </div>
  ) : got.kind === "wait" && f.size > PICTURE_SHOWN_BYTES ? (
    <div className="look-n">
      <b>{f.name}</b>
      <small>{fileSize(f.size)}</small>
      <Key look="plain" onClick={onAsk}>
        {video ? t("Load video") : t("Load picture")}
      </Key>
    </div>
  ) : got.kind === "fetch" && late && !own ? (
    <div className="look-n" role={on ? "status" : undefined}>
      <b>{t("Downloading… {percent}%", { percent: Math.floor(got.share * 100) })}</b>
      <i className="look-l">
        <i style={{ width: `${got.share * 100}%` }} />
      </i>
    </div>
  ) : undefined
  return (
    <>
      {src && (
        <div className={`look-z ${note ? "is-dim" : ""}`} title={dev === "d" ? f.name : undefined} style={size && ({ "--r": size.width / size.height, "--max": `${size.width}px` } as CSSProperties)}>
          {video && blob ? (
            <video
              ref={film}
              src={src}
              poster={poster}
              playsInline
              autoPlay={asked}
              preload="auto"
              aria-label={f.name}
              onLoadedMetadata={(e) => e.currentTarget.videoWidth && setSize({ width: e.currentTarget.videoWidth, height: e.currentTarget.videoHeight })}
              onDurationChange={(e) => onFilm({ of: Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0 })}
              onTimeUpdate={(e) => onFilm({ at: e.currentTarget.currentTime })}
              onPlay={() => onFilm({ on: true })}
              onPause={() => onFilm({ on: false })}
              onEnded={onEnd}
              onError={onBroken}
            />
          ) : (
            <img
              src={src}
              alt={f.name}
              draggable={false}
              onLoad={(e) => video || setSize({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
              onError={() => (src === first ? setGone(true) : video ? setCover(undefined) : onBroken())}
            />
          )}
        </div>
      )}
      {note}
    </>
  )
}

/** How far a video is, which can be dragged and moved with the arrows. */
function Line({ film: { at, of }, seek }: { film: Film; seek: (to: number) => void }) {
  const [held, setHeld] = useState(false)
  const put = (e: PointerEvent<HTMLElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    seek(Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * of)
  }
  return (
    <i
      className={`look-l focus-ring ${held ? "is-held" : ""}`}
      role="slider"
      tabIndex={0}
      aria-label={t("Progress")}
      aria-valuemin={0}
      aria-valuemax={Math.round(of)}
      aria-valuenow={Math.round(at)}
      aria-valuetext={minutes(at)}
      onPointerDown={(e) => {
        if (!of) return
        e.currentTarget.setPointerCapture(e.pointerId)
        setHeld(true)
        put(e)
      }}
      onPointerMove={(e) => held && put(e)}
      onLostPointerCapture={() => setHeld(false)}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -5, ArrowRight: 5 }[e.key]
        if (!by || !of) return
        e.stopPropagation()
        seek(Math.max(0, Math.min(of, at + by)))
      }}
    >
      <i style={{ width: of ? `${(at / of) * 100}%` : 0 }} />
    </i>
  )
}

/** Tab stays inside while it is open; the focus is back where it was as soon as it goes. */
function Hold({ of }: { of: RefObject<HTMLElement | null> }) {
  useTrap(of, false)
  return null
}

type Spot = { x: number; y: number }
type Hand = { id: number; x: number; y: number; from: number; way: "" | "x" | "y" | "pan" | "pinch" | "none"; dx: number; dy: number; since: number; x0: number; lately: { at: number; x: number; y: number }[] }

function Room({ s, dev, view: v, out, onGone }: { s: State; dev: Dev; view: Looked; out: boolean; onGone: () => void }) {
  const box = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null)
  const items = itemsOf(s, v), i = Math.max(0, items.findIndex((x) => x.f.id === v.files[v.i].id && (!x.m || x.m.id === v.at!.id))), x: Item = items[i] ?? { f: v.files[v.i] }
  const { f, m } = x, video = mediaOf(f) === "video", track = dev === "p" || matchMedia("(pointer: coarse)").matches
  /** The video that was asked for, by the press that opened it or by its key: it is fetched and plays. */
  const [asked, setAsked] = useState<string | null>(f.id)
  const [way, setWay] = useState<"" | "is-side" | "is-down">("")
  const [film, setFilm] = useState(REEL), [bare, setBare] = useState(false), [touched, touch] = useReducer((n: number) => n + 1, 0)
  const [saved, setSaved] = useState(false), [, again] = useReducer((n: number) => n + 1, 0)
  const [bad, setBad] = useState<string[]>([])
  const here = !!fetchedFile(f), reel = video && here && !bad.includes(f.id)

  const reels = () => box.current!.querySelector<HTMLVideoElement>(".is-on video")
  const play = (on: boolean) => {
    const el = reels()
    if (!el) return setAsked(f.id)
    if (!on) return el.pause()
    if (el.ended) el.currentTime = 0
    void el.play().catch(() => undefined)
  }
  const turn = (d: number) => {
    const to = items[i + d]
    if (!to) return
    reset()
    setAsked(null)
    setFilm(REEL)
    setBare(false)
    setSaved(false)
    setUi({ view: to.m ? { files: to.m.files, i: to.m.files.indexOf(to.f), at: { key: v.at!.key, id: to.m.id } } : { ...v, i: v.files.indexOf(to.f) } })
  }

  // ── Coming, going, and what is around it ───────────────────────────────────
  useLayoutEffect(() => {
    const z = box.current!.querySelector<HTMLElement>(".is-on .look-z"), way = z && from(z, x)
    if (z) z.animate(way ? [way, { transform: "none", clipPath: WHOLE }] : [{ opacity: 0 }, { opacity: 1 }], { duration: way ? 340 : 160, easing: way ? EASE : "ease-out" })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it opens
  }, [])
  useLayoutEffect(() => {
    if (!out) return
    const el = box.current!, z = el.querySelector<HTMLElement>(".is-on .look-z"), way = z && from(z, x), ms = way ? 280 : 200
    reels()?.pause()
    reset(ms)
    if (z) z.animate(way ? [{ transform: getComputedStyle(z).transform, clipPath: WHOLE }, way] : [{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: EASE, fill: "forwards" })
    for (const e of el.querySelectorAll(way ? ".look-b, .look-f, .look-go, .look-play" : ".look-b, .look-f, .look-go, .look-play, .is-on .look-n")) e.animate([{ opacity: getComputedStyle(e).opacity }, { opacity: 0 }], { duration: 200, easing: "ease-out", fill: "forwards" })
    const id = setTimeout(onGone, ms)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it closes
  }, [out])
  // The small one is where it came from and goes back to: until then its place is empty.
  const at = keyOf(x)
  useLayoutEffect(() => {
    const all = [...document.querySelectorAll<HTMLElement>(`${m ? `[data-msg="${m.id}"] ` : ""}.shot[data-file="${CSS.escape(f.id)}"] .pic > *`)]
    all.forEach((e) => e.toggleAttribute("data-away", true))
    return () => all.forEach((e) => e.removeAttribute("data-away"))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the one that is looked at
  }, [at])
  // Two from the oldest one that is loaded, another page of the chat comes; up to ten, while there is none in what came.
  const l = v.at?.key && s.threads[v.at.key], oldest = l && l.status === "ready" ? l.data.messages[0]?.id : undefined, pages = useRef({ at, n: 0 })
  useEffect(() => {
    if (pages.current.at !== at) pages.current = { at, n: 0 }
    if (m && i < 2 && pages.current.n++ < 10) void loadOlder(v.at!.key!)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each that is looked at, and for each page
  }, [at, oldest])
  useEffect(() => {
    if (out) return
    const meta = document.querySelector("meta[name=theme-color]"), was = meta?.getAttribute("content")
    meta?.setAttribute("content", "#000000")
    return () => void (was && meta?.setAttribute("content", was))
  }, [out])
  useEffect(() => {
    if (out) return
    const key = (e: KeyboardEvent) => {
      if (document.querySelector(".scrim")) return
      touch()
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (d) turn(d)
      else if (e.key === " " && video && !(e.target as Element).closest("button")) e.preventDefault(), play(!film.on)
    }
    addEventListener("keydown", key)
    return () => removeEventListener("keydown", key)
  })
  // Left for another tab or another app, it stops.
  useEffect(() => {
    const away = () => document.hidden && reels()?.pause()
    document.addEventListener("visibilitychange", away)
    return () => document.removeEventListener("visibilitychange", away)
  }, [])
  // Whoever is on the keys with the keyboard keeps them.
  useEffect(() => {
    if (!film.on || bare) return
    const id = setTimeout(() => (box.current!.querySelector(".look-f :focus-visible") ? touch() : setBare(true)), REST_MS)
    return () => clearTimeout(id)
  }, [film.on, bare, touched])
  useEffect(() => {
    if (!saved) return
    const id = setTimeout(() => setSaved(false), 1600)
    return () => clearTimeout(id)
  }, [saved])

  // ── Closer ─────────────────────────────────────────────────────────────────
  const near = useRef({ k: 1, x: 0, y: 0 }), hands = useRef(new Map<number, Spot>()), hand = useRef<Hand>(null), moved = useRef(false)
  const pic = () => box.current?.querySelector<HTMLElement>(".is-on .look-z > img")
  /** `free` while a finger has it: past its edge it gets heavier, and `settle` brings it back. */
  const put = (k: number, x: number, y: number, ms = 0, free = false) => {
    const el = pic()
    if (!el) return
    // An edge goes no further in than the window's own; what fits stays in the middle.
    const w = stage.current!, z = Math.min(MOST[dev], Math.max(1, k)), most = (a: number, b: number) => Math.max(0, (a * z - b) / 2)
    const held = (n: number, m: number) => Math.max(-m, Math.min(m, n)), mx = most(el.offsetWidth, w.offsetWidth), my = most(el.offsetHeight, w.offsetHeight)
    near.current = free ? { k: z, x, y } : { k: z, x: held(x, mx), y: held(y, my) }
    const [ax, ay] = [held(x, mx), held(y, my)], [bx, by] = free ? [ax + heavy(x - ax), ay + heavy(y - ay)] : [ax, ay]
    el.style.transition = ms && !calm() ? `transform ${ms}ms ${EASE}` : "none"
    el.style.transform = z > 1 || bx || by ? `translate(${bx}px, ${by}px) scale(${z})` : ""
    stage.current!.style.cursor = z > 1 ? "grab" : ""
  }
  const reset = (ms = 0) => near.current.k > 1 && put(1, 0, 0, ms)
  /** Closer by `by`; what was under one point of the window comes under the other. */
  const zoom = (by: number, at: Spot, { to = at, ms, free }: { to?: Spot; ms?: number; free?: boolean } = {}) => {
    const { k, x, y } = near.current, b = stage.current!.getBoundingClientRect(), z = Math.min(MOST[dev], Math.max(1, k * by)), mid = (p: Spot) => [p.x - b.left - b.width / 2, p.y - b.top - b.height / 2]
    const [ax, ay] = mid(at), [bx, by_] = mid(to)
    put(z, bx - ((ax - x) * z) / k, by_ - ((ay - y) * z) / k, ms, free)
  }
  useEffect(() => {
    const el = box.current!
    const wheel = (e: WheelEvent) => (e.preventDefault(), zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)), { x: e.clientX, y: e.clientY }))
    el.addEventListener("wheel", wheel, { passive: false })
    return () => el.removeEventListener("wheel", wheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it only reads refs
  }, [])

  // ── A finger on it ─────────────────────────────────────────────────────────
  const last = useRef<{ at: number; x: number; y: number; timer: number }>(undefined)
  useEffect(() => () => clearTimeout(last.current?.timer), [])
  const tap = (e: PointerEvent) => {
    if (video) return void (reel && (setBare(!bare), touch()))
    // Beside a key and under it a finger meant the key.
    if (dev === "p" && e.clientY > box.current!.querySelector(".look-r")!.getBoundingClientRect().top - 6) return
    const was = last.current
    clearTimeout(was?.timer)
    if (was && e.timeStamp - was.at < TWICE_MS && Math.hypot(e.clientX - was.x, e.clientY - was.y) < 30) {
      last.current = undefined
      return near.current.k > 1 ? put(1, 0, 0, 200) : zoom(CLOSER, { x: e.clientX, y: e.clientY }, { ms: 200 })
    }
    last.current = { at: e.timeStamp, x: e.clientX, y: e.clientY, timer: near.current.k > 1 ? 0 : window.setTimeout(shut, TWICE_MS) }
  }
  const drag = (names: Record<string, number>) => Object.entries(names).forEach(([k, n]) => box.current!.style.setProperty(k, k === "--k" ? `${n}` : `${n}px`))
  // Anywhere but on the keys. The one in the middle of a video is in the way of a finger that takes it along: it goes along from there too.
  const down = (e: PointerEvent<HTMLElement>) => {
    const on = e.target as Element, mid = on.closest(".look-play")
    if (e.button || out || (!mid && on.closest("button, .look-t"))) return
    moved.current = false
    ;(mid ?? e.currentTarget).setPointerCapture(e.pointerId)
    hands.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (hands.current.size === 2 && !hand.current?.way && pic()) hand.current!.way = "pinch"
    if (hands.current.size > 1) return
    // Taken hold of before it stands still, it goes on from there.
    const slide = box.current!.querySelector(".is-on")
    hand.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: track && slide ? new DOMMatrix(getComputedStyle(slide).transform).m41 : 0, way: "", dx: 0, dy: 0, since: e.timeStamp, x0: e.clientX, lately: [] }
  }
  const move = (e: PointerEvent<HTMLElement>) => {
    const h = hand.current, was = hands.current.get(e.pointerId)
    if (!h || !was) return
    const now = { x: e.clientX, y: e.clientY }
    hands.current.set(e.pointerId, now)
    if (h.way === "pinch" || (h.way === "pan" && hands.current.size > 1)) {
      const other = [...hands.current].find(([id]) => id !== e.pointerId)?.[1]
      const mid = (p: Spot) => ({ x: (p.x + other!.x) / 2, y: (p.y + other!.y) / 2 }), wide = (p: Spot) => Math.max(1, Math.hypot(p.x - other!.x, p.y - other!.y))
      if (other) zoom(wide(now) / wide(was), mid(was), { to: mid(now), free: true })
      return
    }
    if (e.pointerId !== h.id) return
    const note = (x: number, y: number) => (h.lately = [...h.lately.filter((p) => e.timeStamp - p.at < 80), { at: e.timeStamp, x, y }])
    if (h.way === "pan") return note(now.x - h.x, now.y - h.y), put(near.current.k, near.current.x + now.x - was.x, near.current.y + now.y - was.y, 0, track)
    if (!h.way) {
      const [x, y] = [now.x - h.x, now.y - h.y]
      if (Math.hypot(x, y) < SLACK) return
      h.way = near.current.k > 1 ? "pan" : !track ? "none" : Math.abs(x) * 1.5 > Math.abs(y) ? "x" : "y"
      Object.assign(h, now)
      if (h.way === "x") flushSync(() => setWay("is-side")), drag({ "--x": h.from })
      if (h.way === "y") flushSync(() => setWay("is-down"))
      return
    }
    if (h.way === "none") return
    h.dx = now.x - h.x
    h.dy = now.y - h.y
    note(h.dx, h.dy)
    if (h.way === "x") {
      const x = h.from + h.dx
      return drag({ "--x": items[i - Math.sign(x)] ? x : x * 0.3 })
    }
    drag({ "--zx": h.dx, "--zy": Math.max(0, h.dy), "--k": Math.min(1, Math.max(0, h.dy) / 420) })
  }
  const up = (e: PointerEvent<HTMLElement>) => {
    const h = hand.current
    if (!hands.current.delete(e.pointerId) || !h || hands.current.size) return
    hand.current = null
    const stopped = e.type === "pointercancel"
    moved.current = !!h.way
    if (!h.way) return stopped || (e.target as Element).closest(".look-play") ? undefined : tap(e)
    const p = h.lately[0], ms = Math.max(1, e.timeStamp - (p?.at ?? 0))
    if (h.way === "pinch" || h.way === "pan") {
      const { k, x, y } = near.current, on = h.way === "pan" && track && p && !stopped ? 160 / ms : 0
      return k < HARDLY ? put(1, 0, 0, 200) : put(k, x + (e.clientX - h.x - (p?.x ?? 0)) * on, y + (e.clientY - h.y - (p?.y ?? 0)) * on, 320)
    }
    if (h.way === "none") return
    const vx = p ? (h.dx - p.x) / ms : 0, vy = p ? (h.dy - p.y) / ms : 0
    // It stays where it was pulled to, and goes from there.
    if (h.way === "y" && !stopped && (h.dy > DOWN || vy > FLUNG)) return shut()
    // The way the finger went; let go of slowly, what is over more than half of the window.
    const x = h.from + h.dx, went = Math.sign(e.clientX - h.x0), back = Math.sign(vx) === -went
    const swept = h.way === "x" && !stopped && Math.abs(e.clientX - h.x0) >= NOWHERE && !back && (Math.abs(vx) > FLICK || e.timeStamp - h.since < SWIPE_MS)
    const d = swept ? -went : h.way === "x" && !stopped && !(back && Math.abs(vx) > FLICK) && Math.abs(x) > stage.current!.offsetWidth / 2 ? -Math.sign(x) : 0
    // First what it is to go to, then the finger's part of it: so it goes on from where the finger left it.
    flushSync(() => (setWay(""), d && turn(d)))
    drag({ "--x": 0, "--zx": 0, "--zy": 0, "--k": 0 })
  }

  const save = (f: FileRef) => {
    const url = URL.createObjectURL(fetchedFile(f)!)
    Object.assign(document.createElement("a"), { href: url, download: f.name }).click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    setSaved(true)
  }
  const forward = () => (reels()?.pause(), setUi({ view: { ...v, under: true } }), openSheet({ name: "forward", key: v.at!.key!, ids: [m!.id] }))
  const close = <RoundKey icon={icon(X)} label={t("Close")} onClick={shut} />
  const said = t("{name}, item {n}", { name: [f.name, m && whoOf(s, m), m && dateTime(m.created_at)].filter(Boolean).join(", "), n: i + 1 })
  return (
    <div
      ref={box}
      className={`look on-${dev} ${track ? "is-track" : ""} ${way} ${bare ? "is-bare" : ""} ${out ? "is-out" : ""} ${v.under ? "is-under" : ""}`}
      data-theme="dark"
      role="dialog"
      aria-modal="true"
      aria-label={said}
      tabIndex={-1}
      inert={out}
      onPointerDown={down}
      onPointerMove={(e) => (move(e), reel && e.pointerType === "mouse" && (setBare(false), touch()))}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {!out && <Hold of={box} />}
      <i className="look-b" />
      <span className="sr" role="status">
        {said}
      </span>
      <div ref={stage} className="look-s">
        {(items.length ? items : [x]).map(
          (x, n) =>
            Math.abs(n - i) <= (track ? 2 : 1) && (
              <div key={keyOf(x)} className={`look-p ${n === i ? "is-on" : ""} ${mediaOf(x.f) === "video" ? "is-video" : ""}`} style={{ "--j": n - i } as CSSProperties} inert={n !== i}>
                <Slide x={x} j={n - i} dev={dev} asked={n === i && asked === x.f.id} onAsk={() => setAsked(x.f.id)} broken={bad.includes(x.f.id)} save={save} onHere={again} onBroken={() => setBad((b) => [...b, x.f.id])} onEnd={() => setBare(false)} onFilm={(p) => n === i && setFilm((f) => ({ ...f, ...p }))} />
              </div>
            ),
        )}
      </div>
      {/* Pressed with a key, `detail` is 0. */}
      {reel && (
        <button type="button" className={`look-play focus-ring ${film.on ? "" : "is-shown"}`} aria-label={t("Play")} inert={film.on} onClick={(e) => (moved.current && e.detail ? undefined : play(true))}>
          <I of={Play} size={28} />
        </button>
      )}
      {dev === "d" && items[i - 1] && <RoundKey icon={icon(ChevronLeft, 20)} label={t("Previous")} cls="look-k look-go is-prev" onClick={() => turn(-1)} />}
      {dev === "d" && items[i + 1] && <RoundKey icon={icon(ChevronRight, 20)} label={t("Next")} cls="look-k look-go is-next" onClick={() => turn(1)} />}
      <footer className={`look-f ${reel ? "is-film" : ""}`} inert={bare} onPointerDown={touch}>
        {saved && (
          <span className="look-say is-in" role="status">
            {t("Saved to Downloads")}
          </span>
        )}
        {reel && (
          <div className="look-t">
            <button type="button" className="focus-ring" aria-label={film.on ? t("Pause") : t("Play")} onClick={() => play(!film.on)}>
              <I of={film.on ? Pause : Play} size={20} />
            </button>
            <time>{minutes(film.at)}</time>
            <Line film={film} seek={(to) => (Object.assign(reels() ?? {}, { currentTime: to }), setFilm({ ...film, at: to }), touch())} />
            <time>{film.of ? minutes(film.of) : ""}</time>
          </div>
        )}
        <div className="look-r">
          {dev === "p" && (
            <>
              {close}
              <i className="grow" />
            </>
          )}
          {m && v.at?.key && <RoundKey icon={icon(Forward)} label={t("Forward")} onClick={forward} />}
          {here && <RoundKey icon={icon(saved ? Check : Download)} label={t("Save to Downloads")} onClick={() => save(f)} />}
          {here && navigator.canShare?.({ files: [asFile(f)] }) && <RoundKey icon={icon(Share)} label={t("Share")} onClick={() => void share(f)} />}
          {dev === "d" && close}
        </div>
      </footer>
    </div>
  )
}

/** Over the page while a picture or a video is looked at, and until it has gone back to where it came from. */
export function Look({ s, u, dev }: { s: State; u: Ui; dev: Dev }) {
  const now = u.view?.at ? u.view : null
  const [kept, keep] = useState<{ view: Looked; n: number; out: boolean } | null>(null)
  if (now && (kept?.view !== now || kept.out)) keep({ view: now, n: (kept?.n ?? 0) + (!kept || kept.out ? 1 : 0), out: false })
  else if (!now && kept && !kept.out) keep({ ...kept, out: true })
  return kept && <Room key={kept.n} s={s} dev={dev} view={kept.view} out={kept.out} onGone={() => keep((k) => (k?.out ? null : k))} />
}
