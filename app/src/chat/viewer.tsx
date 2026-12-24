import { useEffect, useRef, useState, type ReactNode } from "react"
import { ChevronLeft, ChevronRight, Download, Play, Share, X } from "lucide-react"
import type { FileRef } from "@/data/contract"
import { messageOf } from "@/data/layer"
import { fetchedFile, fetchFile, fileUrl, mediaOf, PICTURE_SHOWN_BYTES, previewOf, typeOf } from "@/data/store"
import { t } from "@/i18n"
import { fileSize } from "@/lib/format"
import { asWritten } from "@/lib/markdown"
import { pictureTooBig } from "@/lib/picture"
import { useObjectUrl } from "@/lib/useObjectUrl"
import { Ghost, Key } from "@/ui/bits"
import { FileArt } from "@/ui/file"
import { useTrap } from "@/ui/frame"
import { I } from "@/ui/icons"
import { setUi, toast, type Dev, type Ui } from "@/ui/state"
import { Code, Text } from "@/ui/text"

// Looking at a message's files, one after another, over the whole window: documents the browser can show and text, and the
// pictures and videos beside them. Anything else can be saved. A picture or a video that is opened itself is look.tsx's.

const shut = () => setUi({ view: null })
const step = (d: number) => setUi((u) => (u.view && u.view.files[u.view.i + d] ? { view: { ...u.view, i: u.view.i + d } } : {}))

/** What it shows as; none for what only another program opens. */
const showsAs = (f: FileRef) => (mediaOf(f) === "video" && !pictureTooBig(f.cover ?? {}) ? "video" : mediaOf(f) === "image" && !pictureTooBig(f) ? "image" : undefined) ?? previewOf(f)
/** Said of a picture or a cover that says it has more pixels than there is memory to open them in, which nothing here reads. */
const tooBig = (f: FileRef) => !!mediaOf(f) && pictureTooBig(mediaOf(f) === "video" ? (f.cover ?? {}) : f)

/** As a file for the phone's own sheet of apps; without its bytes, to see whether that takes such a file. */
export const asFile = (f: FileRef, blob?: Blob) => new File(blob ? [blob] : [], f.name, { type: typeOf(f) })
export async function share(f: FileRef) {
  try {
    await navigator.share({ files: [asFile(f, fetchedFile(f) ?? (await fetchFile(f)))] })
  } catch (e) {
    if ((e as Error).name !== "AbortError") toast(t("Couldn't share it. Save it, then send the file."))
  }
}

type Got = { kind: "wait" } | { kind: "fetch"; share: number } | { kind: "here"; blob: Blob } | { kind: "error"; why: string }
/** Fetched while it is looked at, once `start` is so; going on to another stops it. A big picture and a video wait to be asked for. */
export function useFile(f: FileRef, start: boolean) {
  const [got, setGot] = useState<Got>(() => {
    const blob = fetchedFile(f)
    return blob ? { kind: "here", blob } : start ? { kind: "fetch", share: 0 } : { kind: "wait" }
  })
  const on = got.kind === "fetch"
  useEffect(() => {
    if (start) setGot((was) => (was.kind === "wait" ? { kind: "fetch", share: 0 } : was))
  }, [start])
  useEffect(() => {
    if (!on) return
    const stop = new AbortController()
    fetchFile(f, stop.signal, (share) => setGot({ kind: "fetch", share })).then(
      (blob) => setGot({ kind: "here", blob }),
      (e) => stop.signal.aborted || setGot({ kind: "error", why: messageOf(e) }),
    )
    return () => stop.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one file, once asked for
  }, [on, f.id])
  return [got, setGot] as const
}

const MOST = 8
/** Fits the window; the wheel, two fingers and a double click bring it closer, and then it can be dragged. */
function Picture({ f, url, far, onBroken }: { f: FileRef; url: string; far: { current: boolean }; onBroken: () => void }) {
  const ref = useRef<HTMLImageElement>(null), at = useRef({ k: 1, x: 0, y: 0 }), hands = useRef(new Map<number, { x: number; y: number }>())
  const put = (k: number, x: number, y: number, slow = false) => {
    const el = ref.current!, z = Math.min(MOST, Math.max(1, k))
    // Never dragged off: an edge goes no further in than the picture's own overhang.
    const [mx, my] = [(el.offsetWidth * (z - 1)) / 2, (el.offsetHeight * (z - 1)) / 2]
    at.current = { k: z, x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) }
    far.current = z > 1.01
    el.style.transition = slow ? "transform .2s var(--semantic-motion-easing-enter)" : "none"
    el.style.transform = `translate(${at.current.x}px, ${at.current.y}px) scale(${z})`
    el.style.cursor = z > 1 ? "grab" : "zoom-in"
  }
  /** Closer by `by` about a point of the window, which stays where it is. */
  const zoom = (by: number, px: number, py: number, slow?: boolean) => {
    const { k, x, y } = at.current, b = ref.current!.parentElement!.getBoundingClientRect(), z = Math.min(MOST, Math.max(1, k * by))
    const [cx, cy] = [px - b.left - b.width / 2, py - b.top - b.height / 2]
    put(z, cx - ((cx - x) * z) / k, cy - ((cy - y) * z) / k, slow)
  }
  useEffect(() => {
    const el = ref.current!.parentElement!
    const wheel = (e: WheelEvent) => (e.preventDefault(), zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX, e.clientY))
    el.addEventListener("wheel", wheel, { passive: false })
    return () => el.removeEventListener("wheel", wheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it only reads refs
  }, [])
  return (
    <img
      ref={ref}
      src={url}
      alt={f.name}
      draggable={false}
      onError={onBroken}
      onDoubleClick={(e) => (at.current.k > 1 ? put(1, 0, 0, true) : zoom(2.5, e.clientX, e.clientY, true))}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        hands.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      }}
      onPointerMove={(e) => {
        const all = hands.current, was = all.get(e.pointerId)
        if (!was) return
        const now = { x: e.clientX, y: e.clientY }
        const other = [...all].find(([id]) => id !== e.pointerId)?.[1]
        all.set(e.pointerId, now)
        if (other) return zoom(Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y)), (now.x + other.x) / 2, (now.y + other.y) / 2)
        if (at.current.k > 1) put(at.current.k, at.current.x + now.x - was.x, at.current.y + now.y - was.y)
      }}
      onLostPointerCapture={(e) => void hands.current.delete(e.pointerId)}
    />
  )
}

/** The file's own words. */
function Words({ f, blob }: { f: FileRef; blob: Blob }) {
  const [text, setText] = useState<string>()
  useEffect(() => {
    let on = true
    void blob.text().then((x) => on && setText(x))
    return () => void (on = false)
  }, [blob])
  if (text === undefined) return null
  const ext = f.name.split(".").at(-1)!.toLowerCase()
  if (["md", "markdown"].includes(ext) && !asWritten(text))
    return (
      <article className="v-doc is-pop">
        <Text body={text} />
      </article>
    )
  return (
    <article className="v-doc is-code is-pop">
      <Code code={text.replace(/\n$/, "")} lang={["txt", "log"].includes(ext) ? undefined : ext} />
    </article>
  )
}

const None = ({ f, say, children }: { f: FileRef; say: string; children?: ReactNode }) => (
  <div className="v-none is-pop">
    <FileArt name={f.name} />
    <b>{say}</b>
    {children}
  </div>
)

function Slide({ f, far, opened }: { f: FileRef; far: { current: boolean }; opened: boolean }) {
  const as = showsAs(f), [broken, setBroken] = useState(false)
  const [got, setGot] = useFile(f, !!as && (opened || (as !== "video" && f.size <= PICTURE_SHOWN_BYTES)))
  const blob = got.kind === "here" ? got.blob : undefined
  const url = useObjectUrl(as === "text" ? undefined : blob)
  const save = <span>{t("Save it and open it in another app.")}</span>
  if (!as || broken)
    return (
      <None f={f} say={tooBig(f) ? t("Couldn't read the picture") : t("Can't show this kind of file")}>
        {save}
      </None>
    )
  if (got.kind === "wait")
    return (
      <None f={f} say={fileSize(f.size)}>
        <Key look="plain" onClick={() => setGot({ kind: "fetch", share: 0 })}>
          <I of={as === "video" ? Play : Download} size={16} />
          {as === "video" ? t("Play") : t("Load picture")}
        </Key>
      </None>
    )
  if (got.kind === "fetch")
    return (
      <div className="v-wait" role="status">
        <span>{t("Downloading… {percent}%", { percent: Math.floor(got.share * 100) })}</span>
        <i style={{ "--done": got.share } as React.CSSProperties} />
      </div>
    )
  if (got.kind === "error")
    return (
      <None f={f} say={got.why}>
        <Key look="plain" onClick={() => setGot({ kind: "fetch", share: 0 })}>
          {t("Try again")}
        </Key>
      </None>
    )
  if (as === "text") return <Words f={f} blob={got.blob} />
  if (!url) return null
  if (as === "video") return <video className="v-img" src={url} controls autoPlay={opened} playsInline onError={() => setBroken(true)} />
  if (as === "image")
    return (
      <div className="v-img is-pop">
        <Picture f={f} url={url} far={far} onBroken={() => setBroken(true)} />
      </div>
    )
  // A page someone sent runs nothing and reaches nothing: no scripts, no forms, no address of its own.
  return <iframe className="v-page is-pop" src={url} title={f.name} sandbox={as === "page" ? "" : undefined} />
}

export function Viewer({ dev, view: v }: { dev: Dev; view: NonNullable<Ui["view"]> }) {
  const ref = useRef<HTMLDivElement>(null), far = useRef(false), from = useRef<{ x: number; y: number }>(null)
  const [first] = useState(v.files[v.i].id)
  useTrap(ref, false)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (d && !(e.target instanceof HTMLVideoElement)) step(d)
    }
    addEventListener("keydown", key)
    return () => removeEventListener("keydown", key)
  }, [])
  const f = v.files[v.i], n = v.files.length
  return (
    <div
      ref={ref}
      className={`viewer on-${dev}`}
      role="dialog"
      aria-modal="true"
      aria-label={f.name}
      tabIndex={-1}
      onClick={(e) => !far.current && (e.target as Element).matches(".v-body, div.v-img") && shut()}
      onTouchStart={(e) => (from.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null)}
      onTouchEnd={(e) => {
        const a = from.current, b = e.changedTouches[0]
        from.current = null
        if (!a || far.current) return
        const [x, y] = [b.clientX - a.x, b.clientY - a.y]
        if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(y) * 1.5) step(x < 0 ? 1 : -1)
        else if (y > 90 && y > Math.abs(x) * 1.5) shut()
      }}
    >
      <header>
        <span>
          <b title={f.name}>{f.name}</b>
          <small>{[fileSize(f.size), n > 1 && `${v.i + 1} / ${n}`].filter(Boolean).join(" · ")}</small>
        </span>
        {dev === "p" && navigator.canShare?.({ files: [asFile(f)] }) && (
          <Ghost label={t("Share…")} onClick={() => void share(f)}>
            <I of={Share} size={18} />
          </Ghost>
        )}
        <a className="ghost state-layer focus-ring" href={fileUrl(f)} download={f.name} aria-label={t("Download")} title={t("Download")}>
          <I of={Download} size={18} />
        </a>
        <Ghost label={t("Close")} onClick={shut}>
          <I of={X} size={20} />
        </Ghost>
      </header>
      <div className="v-body" key={f.id}>
        <Slide f={f} far={far} opened={f.id === first} />
      </div>
      {v.i > 0 && (
        <button type="button" className="v-go is-l focus-ring" aria-label={t("Previous")} onClick={() => step(-1)}>
          <I of={ChevronLeft} size={22} />
        </button>
      )}
      {v.i < n - 1 && (
        <button type="button" className="v-go is-r focus-ring" aria-label={t("Next")} onClick={() => step(1)}>
          <I of={ChevronRight} size={22} />
        </button>
      )}
    </div>
  )
}
