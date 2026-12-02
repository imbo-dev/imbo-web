import { createContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react"
import { ChevronLeft, ChevronRight, Download, Play, Share2, X } from "lucide-react"
import { Dialog as DialogPrimitive } from "radix-ui"
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import type { FileRef } from "@/data/contract"
import { messageOf } from "@/data/layer"
import { PICTURE_SHOWN_BYTES, fetchedFile, fetchFile, fileUrl, mediaOf } from "@/data/store"
import { t } from "@/i18n"
import { cn } from "@/lib/cn"
import { fileSize } from "@/lib/format"
import { useObjectUrl } from "@/lib/useObjectUrl"

// The lightbox (DESIGN.md §13「网页工作台」, RULE-020, RULE-021): a picture or video from a message over the dimmed page,
// with the file's name, which of how many, its buttons and Close along the top. Previous and Next, the arrow keys and a
// swipe go through every picture and video in the chat's messages loaded so far, greyed out at either end; on phones the
// two buttons sit at the bottom. A picture over 10 MB and a video download once asked to, saying how far they got, and
// can be stopped; the one that was opened starts at once. A message's picture or video opens it (messages.tsx); what's
// inside mounts each time it opens, Esc closes it and focus goes back to what opened it.

/** The pictures and videos of the messages on screen, in order, for the lightbox to go through. */
export const ChatMedia = createContext<FileRef[]>([])

/** The name on one line: what doesn't fit is cut before the extension, which stays whole. */
function FileName({ name }: { name: string }) {
  const dot = name.lastIndexOf(".")
  const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""]
  return (
    <span className="flex min-w-0 whitespace-nowrap" title={name}>
      <span className="min-w-0 truncate">{stem}</span>
      <span className="flex-none">{ext}</span>
    </span>
  )
}

/** A line in the middle of the window, with what to do next under it. */
function Notice({ text, alert, children }: { text: string; alert?: boolean; children: ReactNode }) {
  return (
    <div role={alert ? "alert" : undefined} className="flex size-full flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="max-w-sm text-body text-pretty text-foreground">{text}</p>
      {children}
    </div>
  )
}

/** Toolbar buttons: icon and word, the icon alone on phones. */
const BAR_BUTTON = "text-foreground max-sm:w-8 max-sm:px-0"
/**
 * Previous and Next: round raised buttons on the page's popover surface. At either end they grey out with
 * aria-disabled, which keeps focus on them; a disabled button would drop it.
 */
const STEP = "pointer-events-auto size-10 rounded-full border-(length:--semantic-layout-hairline) border-border bg-popover text-foreground shadow-raised"

/** Where one file of the lightbox is: not asked for yet, coming in (how much), here, or failed. */
type Got = { kind: "wait" } | { kind: "fetch"; percent: number } | { kind: "blob"; blob: Blob } | { kind: "error"; error: unknown }

/** Fetches `f` while it is shown and `asked`; leaving it, or Cancel, stops the download. */
function useFile(f: FileRef, start: boolean) {
  const [got, setGot] = useState<Got>(() => {
    const blob = fetchedFile(f)
    return blob ? { kind: "blob", blob } : start ? { kind: "fetch", percent: 0 } : { kind: "wait" }
  })
  const fetching = got.kind === "fetch"
  useEffect(() => {
    if (!fetching) return
    const stop = new AbortController()
    fetchFile(f, stop.signal, (share) => setGot({ kind: "fetch", percent: Math.floor(share * 100) })).then(
      (blob) => setGot({ kind: "blob", blob }),
      (error) => stop.signal.aborted || setGot({ kind: "error", error })
    )
    return () => stop.abort()
  }, [fetching, f.id])
  return { got, setGot }
}

/**
 * The picture fits the window, a small one at its own size; the wheel, a pinch or a double-click zooms in, and dragging
 * moves it while zoomed. A click on the space around the picture closes it; one that ends a drag doesn't. `scale`: how
 * far it is zoomed, so a swipe only turns the page when it isn't.
 */
function Picture({ f, url, scale, onClose, onBroken }: { f: FileRef; url: string; scale: { current: number }; onClose: () => void; onBroken: () => void }) {
  // With reduced motion a double-click jumps to the new size instead of growing to it.
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches
  const down = useRef({ x: 0, y: 0 })
  const picture = useRef<HTMLImageElement>(null)
  return (
    // Esc and Close stay the keyboard's ways out; this only adds the pointer's.
    <div
      data-testid="file-viewer-stage"
      className="size-full"
      onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
      onClick={(e) => {
        // The zoom layer takes the clicks meant for the picture, so where the picture is decides; its box follows the zoom.
        const r = picture.current?.getBoundingClientRect()
        const onPicture = !!r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
        if (onPicture || Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > 4) return
        onClose()
      }}
    >
      <TransformWrapper minScale={1} maxScale={8} doubleClick={{ mode: "toggle", step: 1, animationTime: still ? 0 : 180 }} onTransform={(_, st) => (scale.current = st.scale)}>
        <TransformComponent wrapperStyle={{ width: "100%", height: "100%" }} contentStyle={{ width: "100%", height: "100%", alignItems: "center", justifyContent: "center" }}>
          <img ref={picture} src={url} alt={f.name} draggable={false} onError={onBroken} className="max-h-full max-w-full object-contain" />
        </TransformComponent>
      </TransformWrapper>
    </div>
  )
}

/** Downloading: how far, the bar, and Cancel, which stops it and goes back to asking. */
function Downloading({ percent, onCancel }: { percent: number; onCancel: () => void }) {
  const label = useId()
  return (
    <div className="flex size-full flex-col items-center justify-center gap-4 p-6">
      <p id={label} className="text-body text-foreground tabular-nums">
        {t("Downloading… {percent}%", { percent })}
      </p>
      <Progress value={percent} aria-labelledby={label} data-testid="file-viewer-progress" className="w-64 max-w-full" />
      <Button variant="outline" onClick={onCancel}>
        {t("Cancel")}
      </Button>
    </div>
  )
}

/** One picture or video in the lightbox, from asking for it to showing or playing it. */
function Slide({ f, opened, url, got, setGot, scale, onClose }: { f: FileRef; opened: boolean; url?: string; got: Got; setGot: (g: Got) => void; scale: { current: number }; onClose: () => void }) {
  const video = mediaOf(f) === "video"
  const [broken, setBroken] = useState(false)
  const download = (
    <Button asChild>
      <a href={url ?? fileUrl(f)} download={f.name}>
        <Download size={16} aria-hidden="true" />
        {t("Download")}
      </a>
    </Button>
  )
  if (got.kind === "wait")
    return (
      <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center">
        {video ? (
          <Button size="icon" aria-label={`${t("Play {name}", { name: f.name })}, ${fileSize(f.size)}`} onClick={() => setGot({ kind: "fetch", percent: 0 })} className="size-14 rounded-full">
            {/* Optical centering: a play triangle's weight sits left of its box, so it moves 2px right. */}
            <Play size={22} aria-hidden="true" className="ml-0.5" />
          </Button>
        ) : (
          <Button variant="outline" size="lg" onClick={() => setGot({ kind: "fetch", percent: 0 })}>
            <Download size={16} aria-hidden="true" />
            {t("Load picture")}
          </Button>
        )}
        <p className="text-caption tabular-nums text-muted-foreground">{fileSize(f.size)}</p>
      </div>
    )
  if (got.kind === "fetch") return <Downloading percent={got.percent} onCancel={() => setGot({ kind: "wait" })} />
  if (got.kind === "error")
    return (
      <Notice text={messageOf(got.error)} alert>
        <Button variant="outline" onClick={() => setGot({ kind: "fetch", percent: 0 })}>
          {t("Try again")}
        </Button>
      </Notice>
    )
  if (!url) return null
  if (broken) return <Notice text={video ? t("This video can't play here. Download it to open it in another app.") : t("This picture can't be shown here.")} alert>{download}</Notice>
  return video ? (
    <video data-testid="file-viewer-video" src={url} controls autoPlay={opened} playsInline onError={() => setBroken(true)} className="block size-full object-contain" />
  ) : (
    <Picture f={f} url={url} scale={scale} onClose={onClose} onBroken={() => setBroken(true)} />
  )
}

/**
 * The lightbox over a chat, opened on `start` (a file ID) among `items`; `onClose` closes it from a click beside the
 * picture. Goes in a Dialog the message holds; which file it shows starts over each time it opens.
 */
export function Lightbox({ items, start, onClose }: { items: FileRef[]; start: string; onClose: () => void }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="dialog-scrim fixed inset-0 z-(--semantic-layout-z-index-overlay) bg-(--semantic-color-surface-scrim)" />
      <Pages items={items} start={start} onClose={onClose} />
    </DialogPrimitive.Portal>
  )
}

/**
 * The lightbox's panel: which file is shown, and the ways to the one before or after it. It mounts as the lightbox
 * opens, so it starts on `start` each time, and gives focus back to what had it then: the Dialog has no Trigger of its
 * own to give it to.
 */
function Pages({ items, start, onClose }: { items: FileRef[]; start: string; onClose: () => void }) {
  const [opener] = useState(() => document.activeElement)
  const list = items.some((x) => x.id === start) ? items : []
  const [index, setIndex] = useState(() => Math.max(0, list.findIndex((x) => x.id === start)))
  const n = list.length
  const f = list[index]
  // How far the picture shown is zoomed: a swipe only turns the page when it isn't. A new file starts unzoomed.
  const scale = useRef(1)
  const swipe = useRef<{ x: number; y: number }>(undefined)
  const go = (step: number) => {
    const next = Math.min(n - 1, Math.max(0, index + step))
    if (next === index) return
    scale.current = 1
    setIndex(next)
  }
  return (
    <DialogPrimitive.Content
      data-testid="file-viewer"
      aria-describedby={undefined}
      onCloseAutoFocus={(e) => {
        e.preventDefault()
        if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
      }}
      // A second scrim over the overlay's: with no blur (brand/ has no backdrop-filter), one alone leaves the page
      // behind too clear under the file's name and buttons.
      className="viewer fixed inset-0 z-(--semantic-layout-z-index-modal) flex flex-col bg-(--semantic-color-surface-scrim) text-foreground outline-none"
      onKeyDown={(e) => {
        // A video's own controls keep the arrow keys for seeking.
        if (e.target instanceof HTMLVideoElement || n < 2) return
        if (e.key === "ArrowLeft") go(-1)
        else if (e.key === "ArrowRight") go(1)
      }}
      onTouchStart={(e) => (swipe.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : undefined)}
      onTouchEnd={(e) => {
        const from = swipe.current
        swipe.current = undefined
        if (!from || scale.current > 1.01 || n < 2) return
        const dx = e.changedTouches[0].clientX - from.x
        const dy = e.changedTouches[0].clientY - from.y
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1)
      }}
    >
      <Item key={f.id} f={f} opened={f.id === start} at={index} n={n} scale={scale} onClose={onClose} />
      {n > 1 && (
        <div className="pointer-events-none absolute inset-x-0 top-14 bottom-0 z-10 flex items-center justify-between px-4 max-sm:items-end max-sm:justify-center max-sm:gap-6 max-sm:pb-6">
          <Button variant="ghost" size="icon" aria-label={t("Previous")} aria-disabled={index === 0} onClick={() => go(-1)} className={STEP}>
            <ChevronLeft size={20} aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" aria-label={t("Next")} aria-disabled={index === n - 1} onClick={() => go(1)} className={STEP}>
            <ChevronRight size={20} aria-hidden="true" />
          </Button>
        </div>
      )}
    </DialogPrimitive.Content>
  )
}

/** The bar and the stage for the file shown; a new one mounts for each file, which stops what the last one fetched. */
function Item({ f, opened, at, n, scale, onClose }: { f: FileRef; opened: boolean; at: number; n: number; scale: { current: number }; onClose: () => void }) {
  const video = mediaOf(f) === "video"
  const { got, setGot } = useFile(f, opened || (!video && f.size <= PICTURE_SHOWN_BYTES))
  const blob = got.kind === "blob" ? got.blob : undefined
  const url = useObjectUrl(blob)
  const file = useMemo(() => blob && new File([blob], f.name, { type: blob.type }), [blob, f.name])
  // Share only where the browser can hand a picture to other apps.
  const canShare = !video && !!file && !!navigator.canShare?.({ files: [file] })
  const share = () =>
    navigator.share({ files: [file!], title: f.name }).catch((e: Error) => e.name !== "AbortError" && toast.error(t("Couldn't share the image. Download it instead.")))
  return (
    <>
      <header className="relative z-20 flex h-14 flex-none items-center gap-1 pr-2 pl-4">
        <DialogPrimitive.Title className="mr-2 flex min-w-0 flex-1 items-baseline gap-3 text-body-strong">
          <FileName name={f.name} />
          {n > 1 && <span className="flex-none text-caption tabular-nums text-muted-foreground">{t("{n} of {total}", { n: at + 1, total: n })}</span>}
        </DialogPrimitive.Title>
        {canShare && (
          <Button variant="ghost" onClick={share} className={BAR_BUTTON}>
            <Share2 size={16} aria-hidden="true" />
            <span className="max-sm:sr-only">{t("Share")}</span>
          </Button>
        )}
        <Button asChild variant="ghost" className={BAR_BUTTON}>
          <a href={url ?? fileUrl(f)} download={f.name}>
            <Download size={16} aria-hidden="true" />
            <span className="max-sm:sr-only">{t("Download")}</span>
          </a>
        </Button>
        <DialogPrimitive.Close asChild>
          <Button variant="ghost" size="icon" aria-label={t("Close")} data-testid="file-viewer-close" className="text-foreground">
            <X size={20} aria-hidden="true" />
          </Button>
        </DialogPrimitive.Close>
      </header>
      <div className={cn("relative min-h-0 flex-1 pb-8", n > 1 && "sm:px-20 max-sm:pb-20")}>
        <Slide f={f} opened={opened} url={url} got={got} setGot={setGot} scale={scale} onClose={onClose} />
      </div>
    </>
  )
}
