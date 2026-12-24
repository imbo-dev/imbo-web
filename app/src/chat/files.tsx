import { useContext, useEffect, useRef, useState } from "react"
import { Download, Play } from "lucide-react"
import type { FileRef } from "@/data/contract"
import { fetchCover, fetchFile, fetchedFile, fileExpired, mediaOf, PICTURE_SHOWN_BYTES, type ThreadKey } from "@/data/store"
import { Into } from "@/forward/said"
import { t } from "@/i18n"
import { fileSize } from "@/lib/format"
import { pictureTooBig } from "@/lib/picture"
import { useObjectUrl } from "@/lib/useObjectUrl"
import { B } from "@/ui/bits"
import { FileArt } from "@/ui/file"
import { I } from "@/ui/icons"
import { setUi, useDev } from "@/ui/state"

// What came with a message (prototype/parts/4-thread.js): pictures and videos as they look, the rest as cards. Any of
// them opens: a picture or a video among those of its chat (look.tsx), the rest among the message's own (viewer.tsx).

/** The most a picture takes in a chat, before it is cut: across and down. */
const MOST = { d: [360, 320], p: [252, 300] } as const
/** As big as it fits, and never a sliver: a very long or wide one is cut in the middle. */
function boxOf(dev: "d" | "p", w = 0, h = 0): [number, number] {
  const [mw, mh] = MOST[dev]
  if (!w || !h) return [Math.min(mw, 240), 160]
  const k = Math.min(1, mw / w, mh / h)
  return [Math.max(96, Math.round(w * k)), Math.max(56, Math.round(h * k))]
}

/** True once it is about to be seen: a picture isn't fetched for a part of the chat nobody scrolls to. */
function useNear(ref: React.RefObject<HTMLElement | null>, off: boolean) {
  const [near, setNear] = useState(off)
  useEffect(() => {
    if (near) return
    const watch = new IntersectionObserver((l) => l.some((x) => x.isIntersecting) && setNear(true), { rootMargin: "600px" })
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [near, ref])
  return near
}

/** `now`: fetched without waiting to be scrolled to. `named`: with its name below, when it is the only one. */
function Shot({ f, onOpen, onBroken, now, named }: { f: FileRef; onOpen?: () => void; onBroken: () => void; now?: boolean; named?: boolean }) {
  const dev = useDev(), ref = useRef<HTMLButtonElement>(null)
  const video = mediaOf(f) === "video", big = !video && f.size > PICTURE_SHOWN_BYTES, has = !big && (!video || !!f.cover)
  const [blob, setBlob] = useState(() => (video ? undefined : fetchedFile(f)))
  const near = useNear(ref, now || !!blob)
  const [w, h] = boxOf(dev, f.cover?.width ?? f.width, f.cover?.height ?? f.height)
  useEffect(() => {
    if (!near || !has || blob) return
    let on = true
    ;(video ? fetchCover(f) : fetchFile(f)).then((b) => on && setBlob(b), () => undefined)
    return () => void (on = false)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one file, once it is near
  }, [near, f.id])
  const url = useObjectUrl(blob)
  return (
    <button ref={ref} type="button" className="shot focus-ring" data-file={f.id} style={{ width: w }} aria-label={video ? t("Play {name}", { name: f.name }) : f.name} title={f.name} onClick={onOpen}>
      <span className="pic" style={{ aspectRatio: `${w} / ${h}` }}>
        {url && <img src={url} alt="" draggable={false} onError={onBroken} />}
        {video && (
          <span className="play">
            <I of={Play} size={22} fill="currentColor" />
          </span>
        )}
        {(big || video) && <time>{fileSize(f.size)}</time>}
      </span>
      {named && <small>{f.name}</small>}
    </button>
  )
}

/** One of the rest: its kind's page, its name and how big it is. */
export function FileCard({ f, onOpen }: { f: FileRef; onOpen?: () => void }) {
  if (fileExpired(f))
    return (
      <div className="filecard is-old">
        <FileArt name={f.name} />
        <span>
          <b title={f.name}>{f.name}</b>
          <small>{t("Over 7 days old, it's gone")}</small>
        </span>
      </div>
    )
  return (
    <B cls="filecard" onClick={onOpen}>
      <FileArt name={f.name} />
      <span>
        <b title={f.name}>{f.name}</b>
        <small>{fileSize(f.size)}</small>
      </span>
      <I of={Download} size={16} />
    </B>
  )
}

/** What is drawn as what it is: a picture, or a video, by its cover if it has one. One that says it is too big to open is a card, as the desktop does it. */
export const shows = (f: FileRef) => !!mediaOf(f) && !pictureTooBig((mediaOf(f) === "video" ? f.cover : f) ?? {})
/** What can be shown of a file without playing it, and isn't too much to fetch unasked. */
const drawn = (f: FileRef) => shows(f) && (mediaOf(f) === "video" ? !!f.cover : f.size <= PICTURE_SHOWN_BYTES)
/** Fetches what these show of themselves, for a picture that is drawn once: done when all are here, or never will be. */
export const fetchDrawn = (files: FileRef[]) => Promise.allSettled(files.filter((f) => !fileExpired(f) && drawn(f)).map((f) => (mediaOf(f) === "video" ? fetchCover(f) : fetchFile(f))))

/** `k`, `id`: the chat and the message they are in. `still`: in a picture to share, nothing opens, and what can't be shown goes by its name. In a record that is open they can be opened. */
export function Files({ files, still: shown, k, id }: { files: FileRef[]; still?: boolean; k?: ThreadKey; id: number }) {
  const still = !useContext(Into) && shown
  const open = files.filter((f) => !fileExpired(f))
  const view = (f: FileRef) => setUi({ view: { files: open, i: open.indexOf(f), at: mediaOf(f) && !broken.includes(f.id) ? { key: k, id } : undefined } })
  // What turns out not to be a picture goes with the rest.
  const [broken, setBroken] = useState<string[]>([])
  const seen = (f: FileRef) => !broken.includes(f.id) && (still ? !fileExpired(f) && drawn(f) : shows(f)), shots = files.filter(seen), rest = files.filter((f) => !seen(f))
  return (
    <>
      {shots.length > 0 && (
        <div className={`shots ${shots.length > 1 ? "is-many" : ""}`}>
          {shots.map((f) => (
            <Shot key={f.id} f={f} now={still} named={shots.length === 1} onBroken={() => setBroken((l) => [...l, f.id])} onOpen={still ? undefined : () => view(f)} />
          ))}
        </div>
      )}
      {rest.length > 0 && (
        <div className="files">
          {rest.map((f) => (
            <FileCard key={f.id} f={f} onOpen={still ? undefined : () => view(f)} />
          ))}
        </div>
      )}
    </>
  )
}
