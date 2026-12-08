import { Fragment, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from "react"
import { ArrowDown, ArrowRight, CircleAlert, CircleCheck, Clock, Copy, Download, FileText, Play, Reply } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/cn"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu"
import { Dialog } from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { agentAvatar, Avatar, Mark, Sep, Tag } from "@/components/bits"
import { FileIcon, type FileArt, type FileHue } from "@/components/FileIcon"
import { SenderName, unblockNow } from "./safety"
import type { FileRef, Message, Receipt, Via } from "@/data/contract"
import { type ApiError } from "@/data/layer"
import {
  bringIn,
  contactOf,
  dataOf,
  discard,
  fetchCover,
  fetchedFile,
  fetchFile,
  fileExpired,
  fileUrl,
  isMe,
  loadOlder,
  mediaOf,
  photoOf,
  PICTURE_SHOWN_BYTES,
  receiptsOf,
  recipientOf,
  replyTo,
  resend,
  resendTo,
  type Outgoing,
  type Quote,
  type State,
  type Thread,
  type ThreadKey,
} from "@/data/store"
import { t } from "@/i18n"
import { clock, dayLabel, fileSize, langOf, sameDay } from "@/lib/format"
import { useFollow } from "@/lib/useFollow"
import { useObjectUrl } from "@/lib/useObjectUrl"
import { endsInline, Markdown } from "./markdown"
import { ChatMedia, Lightbox } from "./viewer"

// Messages as bubbles (DESIGN.md §13「网页工作台」). Mine and my sessions' are on the right with no picture; everyone
// else's on the left after the sender's picture: a session's product mark, or the picture of whoever sent it in person.
// A group of messages starts with its route line over the first bubble (RULE-040): "orders-api → checkout", "→ inbox",
// "Mia · billing"; beside a message's foot, how many of those it went to have read it (RULE-041).

export const DownloadLink = ({ f }: { f: FileRef }) => (
  <Button asChild variant="ghost" size="icon">
    <a href={fileUrl(f)} download={f.name} aria-label={t("Download {name}", { name: f.name })}>
      <Download size={16} aria-hidden="true" />
    </a>
  </Button>
)

type Kind = { art: FileArt; hue: FileHue; word: () => string }
/** RULE-035: what kind of file a name is, by its extension: the card's icon, its hue, and the word after its size. */
const KINDS: [extensions: string[], kind: Kind][] = [
  [["pdf"], { art: "file-pdf", hue: "red", word: () => t("PDF") }],
  [["csv", "tsv", "xls", "xlsx", "numbers", "ods"], { art: "file-sheet", hue: "green", word: () => t("Spreadsheet") }],
  [["ppt", "pptx", "key", "odp"], { art: "file-slides", hue: "orange", word: () => t("Presentation") }],
  [["doc", "docx", "pages", "rtf", "odt"], { art: "file-text", hue: "blue", word: () => t("Document") }],
  [["zip", "tar", "gz", "tgz", "bz2", "xz", "7z", "rar"], { art: "file-archive", hue: "yellow", word: () => t("Archive") }],
  [["png", "jpg", "jpeg", "gif", "webp", "avif", "heic", "heif", "svg", "bmp", "tif", "tiff"], { art: "file-image", hue: "cyan", word: () => t("Image") }],
  [["mp3", "wav", "m4a", "aac", "flac", "ogg", "oga", "opus", "aif", "aiff"], { art: "file-audio", hue: "pink", word: () => t("Audio") }],
  [["mp4", "mov", "webm", "mkv", "avi", "m4v"], { art: "file-video", hue: "purple", word: () => t("Video") }],
  [
    ["json", "jsonl", "js", "jsx", "mjs", "cjs", "ts", "tsx", "py", "rb", "go", "rs", "java", "kt", "swift", "c", "h", "cpp", "cs", "php", "sh", "sql", "html", "htm", "css", "scss", "xml", "yml", "yaml", "toml"],
    { art: "file-code", hue: "cyan", word: () => t("Source code") },
  ],
  [["txt", "md", "markdown", "log", "ini"], { art: "file-text", hue: "blue", word: () => t("Text") }],
]
export const kindOf = (name: string): Kind | undefined => {
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : ""
  return KINDS.find(([extensions]) => extensions.includes(ext))?.[1]
}

/**
 * A file as a card: its kind's icon, its name, size and kind, and download until it expires. `lead` takes the icon's
 * place; `action` sits before the download.
 */
function FileCard({ f, lead, action }: { f: FileRef; lead?: ReactNode; action?: ReactNode }) {
  const expired = fileExpired(f)
  const kind = kindOf(f.name)
  return (
    <li className={cn("flex items-center gap-3 rounded-lg border-(length:--semantic-layout-hairline) border-border bg-card py-2 pr-2", lead ? "pl-2" : "pl-3")}>
      {lead ?? <FileIcon art={kind?.art ?? "file"} hue={kind?.hue} className="size-8 flex-none" />}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body wrap-anywhere text-foreground">{f.name}</span>
        <span className="flex flex-wrap items-center gap-x-2 text-caption text-muted-foreground">
          {fileSize(f.size)}
          {kind && (
            <>
              <Sep />
              {kind.word()}
            </>
          )}
          {expired && (
            <>
              <Sep />
              {t("Files are kept 7 days")}
            </>
          )}
        </span>
      </span>
      {expired ? (
        <Tag>{t("Expired")}</Tag>
      ) : (
        <>
          {action}
          <DownloadLink f={f} />
        </>
      )}
    </li>
  )
}

/**
 * RULE-020: a picture up to 10 MB shows in the message by itself, a bigger one once Load image has fetched it; clicking
 * it opens it full screen. One that can't be fetched or doesn't decode stays a file card. The box keeps one shape from
 * the start, so the thread doesn't move when the picture arrives.
 */
function usePicture(f: FileRef) {
  // "wait": over 10 MB, not asked for yet.
  const [got, setGot] = useState<Blob | "wait" | "fetch" | "failed">(() => fetchedFile(f) ?? (f.size <= PICTURE_SHOWN_BYTES ? "fetch" : "wait"))
  const url = useObjectUrl(got instanceof Blob ? got : undefined)
  useEffect(() => {
    if (got !== "fetch") return
    let live = true
    fetchFile(f).then(
      (blob) => live && setGot(blob),
      () => live && setGot("failed")
    )
    return () => {
      live = false
    }
  }, [got, f.id])
  return { got, setGot, url }
}

/**
 * RULE-020, RULE-021: the box for a picture alone or a video's cover, in the shape the server gave, held between 1:2 and
 * 2:1 and at most 256 px wide and 320 px high. None without a size, where a picture keeps 4:3.
 */
function frameOf(size?: { width?: number; height?: number }) {
  if (!size?.width || !size.height) return undefined
  const ratio = Math.min(2, Math.max(0.5, size.width / size.height))
  return { width: Math.round(Math.min(256, 320 * ratio)), ratio }
}

/** Under a picture alone or a video's cover: its name, size and download. */
const Caption = ({ f }: { f: FileRef }) => (
  <div className="flex items-center gap-2">
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="text-caption wrap-anywhere text-foreground">{f.name}</span>
      <span className="text-caption text-muted-foreground">{fileSize(f.size)}</span>
    </span>
    <DownloadLink f={f} />
  </div>
)

function Picture({ f, right }: { f: FileRef; right: boolean }) {
  const shown = f.size <= PICTURE_SHOWN_BYTES
  const { got, setGot, url } = usePicture(f)
  const [open, setOpen] = useState(false)
  const frame = frameOf(f)
  // The box keeps the server's shape whatever the picture turns out to be; one that differs is cropped to it.
  const shape = frame ? { aspectRatio: frame.ratio } : undefined

  if (got === "failed") return <FileCard f={f} />
  if (!(got instanceof Blob) && !shown && !frame)
    return (
      <FileCard
        f={f}
        action={
          <Button variant="secondary" size="sm" data-testid={`file-load-${f.id}`} aria-disabled={got === "fetch"} onClick={() => setGot("fetch")}>
            {got === "fetch" ? t("Loading…") : t("Load image")}
          </Button>
        }
      />
    )
  return (
    <li style={frame && { width: frame.width }} className={cn("flex max-w-full flex-col gap-1.5", !frame && "w-64", right && "self-end")}>
      {url && got instanceof Blob ? (
        <>
          <button
            type="button"
            data-testid={`file-thumb-${f.id}`}
            onClick={() => setOpen(true)}
            style={shape}
            className={cn(
              "state-layer focus-ring w-full cursor-zoom-in overflow-hidden rounded-lg border-(length:--semantic-layout-hairline) border-border bg-muted",
              !frame && "aspect-4/3"
            )}
          >
            <img src={url} alt={f.name} draggable={false} onError={() => setGot("failed")} className="size-full object-cover" />
          </button>
          <Dialog open={open} onOpenChange={setOpen}>
            <ChatLightbox f={f} onClose={() => setOpen(false)} />
          </Dialog>
        </>
      ) : got === "wait" ? (
        // Over 10 MB with a size: the box is there before anything is fetched.
        <span data-testid={`file-frame-${f.id}`} style={shape} className="grid w-full place-items-center rounded-lg border-(length:--semantic-layout-hairline) border-border bg-muted">
          <Button variant="secondary" size="sm" data-testid={`file-load-${f.id}`} onClick={() => setGot("fetch")}>
            {t("Load image")}
          </Button>
        </span>
      ) : (
        <span aria-hidden="true" data-testid={`file-frame-${f.id}`} style={shape} className={cn("block w-full overflow-hidden rounded-lg", !frame && "aspect-4/3")}>
          <span className="skeleton block size-full" />
        </span>
      )}
      <Caption f={f} />
    </li>
  )
}

/** Width of the grid a message's pictures sit in when there are two or more, and the gap between them (RULE-020). */
const GRID = 240
const GRID_GAP = 4

/**
 * One picture of several, a square in the grid with no name or size: up to 10 MB it shows by itself, a bigger one once
 * clicked; clicking it then opens it full screen, where its name and Download are. One that can't be fetched or doesn't
 * decode shows a file icon and downloads.
 */
function Tile({ f, side }: { f: FileRef; side: number }) {
  const { got, setGot, url } = usePicture(f)
  const [open, setOpen] = useState(false)
  const box = "state-layer focus-ring grid place-items-center overflow-hidden rounded-lg border-(length:--semantic-layout-hairline) border-border bg-muted"
  const style = { width: side, height: side }
  if (got === "fetch" || (got instanceof Blob && !url))
    return (
      <li style={style} className="overflow-hidden rounded-lg">
        <span aria-hidden="true" className="skeleton block size-full" />
      </li>
    )
  if (got instanceof Blob && url)
    return (
      <li style={style}>
        <button type="button" data-testid={`file-thumb-${f.id}`} onClick={() => setOpen(true)} className={cn(box, "size-full cursor-zoom-in")}>
          <img src={url} alt={f.name} draggable={false} onError={() => setGot("failed")} className="size-full object-cover" />
        </button>
        <Dialog open={open} onOpenChange={setOpen}>
          <ChatLightbox f={f} onClose={() => setOpen(false)} />
        </Dialog>
      </li>
    )
  return (
    <li style={style}>
      {got === "wait" ? (
        <button type="button" data-testid={`file-load-${f.id}`} aria-label={`${t("Load image")}, ${f.name}, ${fileSize(f.size)}`} onClick={() => setGot("fetch")} className={cn(box, "size-full text-muted-foreground")}>
          <Download size={20} aria-hidden="true" />
        </button>
      ) : (
        <a href={fileUrl(f)} download={f.name} aria-label={t("Download {name}", { name: f.name })} className={cn(box, "size-full text-muted-foreground")}>
          <FileText size={20} aria-hidden="true" />
        </a>
      )}
    </li>
  )
}

/** Two or more pictures as squares: two a row when there are two or four, otherwise three. `right`: on my side. */
function Pictures({ files, right }: { files: FileRef[]; right: boolean }) {
  const across = files.length === 2 || files.length === 4 ? 2 : 3
  const side = Math.floor((GRID - GRID_GAP * (across - 1)) / across)
  return (
    <li className={cn("flex", right && "self-end")}>
      <ul className="flex flex-wrap" style={{ gap: GRID_GAP, width: side * across + GRID_GAP * (across - 1) }}>
        {files.map((f) => (
          <Tile key={f.id} f={f} side={side} />
        ))}
      </ul>
    </li>
  )
}

/** The lightbox opened on `f`, going through the chat's pictures and videos; on its own where the chat isn't around. */
function ChatLightbox({ f, onClose }: { f: FileRef; onClose: () => void }) {
  const media = useContext(ChatMedia)
  return <Lightbox items={media.some((x) => x.id === f.id) ? media : [f]} start={f.id} onClose={onClose} />
}

/**
 * RULE-021: a video with a cover is the cover in its own shape (as a picture alone) with a play button; without one, or
 * when the cover can't be fetched, a card with a play button. Either opens it full screen to download and play.
 */
function Video({ f, right }: { f: FileRef; right: boolean }) {
  const [open, setOpen] = useState(false)
  const frame = frameOf(f.cover)
  const [cover, setCover] = useState<Blob | "failed">()
  const url = useObjectUrl(cover instanceof Blob ? cover : undefined)
  useEffect(() => {
    if (!frame) return
    let live = true
    fetchCover(f).then(
      (blob) => live && setCover(blob),
      () => live && setCover("failed")
    )
    return () => {
      live = false
    }
  }, [f.id, !!frame])
  const player = (
    <Dialog open={open} onOpenChange={setOpen}>
      <ChatLightbox f={f} onClose={() => setOpen(false)} />
    </Dialog>
  )
  if (!frame || cover === "failed")
    return (
      <FileCard
        f={f}
        lead={
          <>
            <Button size="icon" data-testid={`file-video-${f.id}`} aria-label={t("Play {name}", { name: f.name })} onClick={() => setOpen(true)} className="size-10 rounded-full">
              {/* Optical centering: a play triangle's weight sits left of its box, so it moves 2px right. */}
              <Play size={16} aria-hidden="true" className="ml-0.5" />
            </Button>
            {player}
          </>
        }
      />
    )
  return (
    <li style={{ width: frame.width }} className={cn("flex max-w-full flex-col gap-1.5", right && "self-end")}>
      <button
        type="button"
        data-testid={`file-video-${f.id}`}
        aria-label={t("Play {name}", { name: f.name })}
        onClick={() => setOpen(true)}
        style={{ aspectRatio: frame.ratio }}
        className="state-layer focus-ring relative grid w-full place-items-center overflow-hidden rounded-lg border-(length:--semantic-layout-hairline) border-border bg-muted"
      >
        {url ? (
          <img src={url} alt="" draggable={false} onError={() => setCover("failed")} className="absolute inset-0 size-full object-cover" />
        ) : (
          <span aria-hidden="true" className="skeleton absolute inset-0" />
        )}
        <span aria-hidden="true" className="relative grid size-10 place-items-center rounded-full bg-primary text-primary-foreground">
          {/* Optical centering, as on the card's button. */}
          <Play size={16} className="ml-0.5" />
        </span>
      </button>
      {player}
      <Caption f={f} />
    </li>
  )
}

/**
 * `right`: the message is on my side, where a picture lines up on the right too. Two or more pictures go first, in a
 * grid; the rest follow as they came.
 */
function Attachments({ files, right, className }: { files: FileRef[]; right: boolean; className?: string }) {
  const pictures = files.filter((f) => mediaOf(f) === "image")
  const grid = pictures.length > 1
  return (
    <ul className={cn("flex max-w-sm flex-col gap-2", className)}>
      {grid && <Pictures files={pictures} right={right} />}
      {files.map((f) => {
        const media = mediaOf(f)
        if (media === "image") return grid ? null : <Picture key={f.id} f={f} right={right} />
        if (media === "video") return <Video key={f.id} f={f} right={right} />
        return <FileCard key={f.id} f={f} />
      })}
    </ul>
  )
}

/** Sent by me in person: from this page, the App or a terminal. My sessions' messages aren't. */
export const mine = (s: State, m: Message) => isMe(s, m.from.account_id) && !m.from.agent
/** On my side of a thread, the right: what I sent in person and what my sessions sent (DESIGN.md §13「网页工作台」). */
export const mySide = (s: State, m: Message) => isMe(s, m.from.account_id)

/**
 * Where a message sent in person came from (ADR-056), as it leads a chat list row's preview ("App: …") and after a
 * name ("Mia | App", a hairline between), as share images and search results write it. Messages from before `via` came
 * from a terminal.
 */
export const leadOf = (via?: Via) => (via === "app" ? t("App") : via === "web" ? t("Web") : t("Terminal"))
export const sourceOf = (via?: Via) => (via === "app" ? t("App") : via === "web" ? t("Web") : t("terminal"))
/** What follows the sender's name: its session ("orders-api"), or where it was sent in person from ("App"). */
export const afterName = (from: { agent?: { title: string }; via?: Via }) => from.agent?.title ?? sourceOf(from.via)

/** One end of a route, as drawn for the eye (Route): a session's mark and its name, or the terminal icon and "inbox". */
const End = ({ tool, title, className }: { tool?: string; title: string; className?: string }) => (
  <span aria-hidden="true" className={cn("flex min-w-0 items-center gap-1", className)}>
    <Mark tool={tool} />
    <span className="truncate">{title}</span>
  </span>
)

/**
 * RULE-040: whether a message's route line shows. Not over what I sent in person to a group: my side writes no name, so
 * there is nothing to say there that the side doesn't. Screen readers still read who sent it (`said`).
 */
const routeShown = (from: Message["from"], group: boolean, you: boolean) => !(group && you && !from.agent)

/** Where a message went, as a screen reader says it: "Mia checkout", "your inbox" or "Mia's inbox" (RULE-040). */
const toWords = (to: { owner: string; title: string; inbox: boolean; yours?: boolean }) =>
  !to.inbox ? `${to.owner} ${to.title}` : to.yours ? t("your inbox") : t("{owner}'s inbox", { owner: to.owner })

/** In a route line, who sent it: a person's name, or the session it came from where no name is written. */
const LEAD = "font-semibold text-foreground"

/**
 * RULE-040: the line over a group's first message, outside its bubble, as the App draws it. One to one: the sending
 * session, an arrow, then the session or inbox it went to; sent in person, only where it went. No names, nor App, web
 * or terminal. In a group: the person, a middle dot, then their session; sent in person, only the person, who opens
 * their profile card. My side writes no name: my session's messages have the session alone, and what I sent in person
 * has no line (routeShown). The sender is in the text's color, the rest in the secondary one. One line, no wider than
 * a bubble may be: the sender keeps up to two thirds of it and the rest is cut short, a separator staying with the part
 * before it. What it shows is hidden from screen readers, which read `said` instead: who sent it and from where, where
 * to and when.
 */
function Route({ s, from, to, group, you, said }: {
  s: State
  from: Message["from"]
  to?: { owner: string; title: string; inbox: boolean; tool?: string }
  group?: { id: number; name: string }
  you: boolean
  said: string
}) {
  const arrow = <ArrowRight size={16} aria-hidden="true" className="flex-none" />
  // Two thirds of the widest a bubble may be (Body), whatever the line's own width: with something after it.
  const sender = (more: boolean) => cn("flex min-w-0 items-center gap-2", more && "max-w-[calc(min(100cqw_-_3rem,42rem)*2/3)] flex-none")
  return (
    <div data-route className={cn("mb-1 flex max-w-full min-w-0 items-center gap-2 text-label whitespace-nowrap text-muted-foreground", you && "justify-end")}>
      <span className="sr-only">{said}</span>
      {group ? (
        <>
          {!you && (
            <span className={sender(!!from.agent)}>
              <SenderName s={s} from={from} group={group}>
                <span aria-hidden="true" className={cn("block min-w-0 truncate", LEAD)}>
                  {from.name}
                </span>
              </SenderName>
              {from.agent && <span aria-hidden="true">·</span>}
            </span>
          )}
          {from.agent && <End tool={from.agent.tool} title={from.agent.title} className={cn(you && LEAD)} />}
        </>
      ) : (
        <>
          {from.agent && (
            <span className={sender(!!to)}>
              <End tool={from.agent.tool} title={from.agent.title} className={LEAD} />
              {to && arrow}
            </span>
          )}
          {to && (
            <span className="flex min-w-0 items-center gap-2">
              {!from.agent && arrow}
              <End tool={to.inbox ? "terminal" : to.tool} title={to.inbox ? t("inbox") : to.title} />
            </span>
          )}
        </>
      )}
    </div>
  )
}

/**
 * What a screen reader says for a message's route (RULE-040, as much as RULE-030 had it say): who sent it with their
 * session or where they sent it from, where to, when.
 */
function routeWords(from: Message["from"], to: Parameters<typeof toWords>[0] | undefined, group: boolean, you: boolean, at?: string) {
  const sender = `${you ? t("You") : from.name} ${afterName(from)}`
  const time = at ? clock(at) : ""
  if (group || !to) return time ? t("{from}, {time}", { from: sender, time }) : sender
  return time ? t("{from} to {to}, {time}", { from: sender, to: toWords(to), time }) : t("{from} to {to}", { from: sender, to: toWords(to) })
}

/** A right-click on a link or on selected text opens the browser's own menu, not the message's. */
const ownMenu = (e: MouseEvent) => ((e.target instanceof Element && e.target.closest("a")) || String(getSelection() ?? "") ? e.stopPropagation() : undefined)

const pictographic = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Emoji_Component}|\u200d|\ufe0f|\s)+$/u
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" })

/** RULE-033: one to three emoji and nothing else, which show large and with no bubble. A digit, # or * counts only as a keycap. */
function emojiOnly(body: string) {
  const text = body.trim()
  if (!text || text.length > 40 || !pictographic.test(text) || /[\d#*](?!\ufe0f?\u20e3)/.test(text)) return false
  let n = 0
  for (const _ of graphemes.segment(text.replace(/\s+/g, ""))) if (++n > 3) return false
  return n > 0
}

/**
 * Whose bubble it is (DESIGN.md §13「网页工作台」): someone else's, outlined on the muted surface; mine sent in person, the
 * primary color; one of my sessions', the accent surface.
 */
type Fill = "other" | "me" | "session"
export const FILLS: Record<Fill, string> = {
  other: "border-(length:--semantic-layout-hairline) border-border bg-muted text-foreground",
  me: "bg-primary text-primary-foreground",
  session: "bg-accent text-foreground",
}
export const fillOf = (s: State, m: Message): Fill => (!mySide(s, m) ? "other" : m.from.agent ? "session" : "me")

/** A message's time and whether it is still on its way (RULE-030); none on one that was refused. */
type Time = { at?: string; sending?: boolean }

/** How wide a message gets: 42rem at most, and 3rem short of the far side, so a long one still reads as one side's. */
const WIDE = "max-w-[min(calc(100%_-_3rem),42rem)]"
/**
 * Where the bar of tools shows beside a message (Beside), the message keeps 6.5rem of the far side clear, the room the
 * read mark and the bar take there. Every message does, so one is as wide on its way as once sent, and with its mark
 * as without.
 */
const ROOM = "@min-[34rem]/msg:[@media(hover:hover)]:max-w-[min(calc(100%_-_6.5rem),42rem)]"

/**
 * A message's text, then its files, no wider than WIDE and ROOM leave it. The text is a
 * bubble drawn as Markdown, its http:// and https:// addresses underlined links that open in a new tab (RULE-022). One
 * to three emoji show large with no bubble (RULE-033), and they and files alone have their time under them. A group's
 * first message has its route line over it (RULE-040), every bubble the same shape. The read mark and the bar of tools
 * sit beside the bubble, or beside emoji and files (Beside).
 */
function Body({ body, files, fill, right, route, time, open, mark, tools }: {
  body: string
  files: FileRef[]
  fill: Fill
  right: boolean
  route?: ReactNode
  time?: Time
  open?: boolean
  mark?: ReactNode
  tools?: ReactNode
}) {
  const side = right ? "items-end" : "items-start"
  const text = !!body && !emojiOnly(body)
  // The time's line in a bubble is as tall as a line of its text, whose height goes by the text's language.
  const lang = body ? langOf(body) : undefined
  return (
    // What the bar of tools goes over where the column has no room for it beside the message.
    <div className={cn("relative flex flex-col", WIDE, ROOM, side)}>
      {route}
      <Beside right={right} mark={mark} tools={tools}>
        {text ? (
          <TextBubble body={body} fill={fill} stamp={time && <Stamp {...time} lang={lang} />} open={open} />
        ) : (
          <div className={cn("flex min-w-0 flex-col", side)}>
            {body && (
              <div data-body data-emoji className="text-heading1" onContextMenu={ownMenu}>
                {body.trim()}
              </div>
            )}
            {files.length > 0 && <Attachments files={files} right={right} className={cn(body && "mt-2")} />}
            {time && <StampUnder {...time} />}
          </div>
        )}
      </Beside>
      {text && files.length > 0 && <Attachments files={files} right={right} className="mt-2" />}
    </div>
  )
}

/**
 * `children` with the read mark (RULE-041) and the bar of tools beside it, toward the middle of the screen, along its
 * foot: the bubble's, or that of the time under emoji and files. They take none of the row's room, so the message keeps
 * its width and place as they come and go. Mark then bar, going away from the message, which is the order they are read
 * in, after the text: 16px shapes 8px apart, on one line 8px over the foot, in the room ROOM keeps empty there. Beside a
 * message taller than the pane the bar stays in view while the message is scrolled. A thread under 34rem wide has no
 * such room to spare: there the bar goes over the message's far top corner instead, clear of it and of its route line.
 */
function Beside({ right, mark, tools, children }: { right: boolean; mark?: ReactNode; tools?: ReactNode; children: ReactNode }) {
  if (!mark && !tools) return children
  return (
    <div className={cn("flex max-w-full", right && "flex-row-reverse")}>
      {children}
      {mark && (
        <div className={cn("flex w-0 flex-none self-end", right ? "justify-end" : "justify-start")}>
          <span className={cn("flex size-4 flex-none items-center justify-center", right ? "me-2" : "ms-2")}>{mark}</span>
        </div>
      )}
      {tools && (
        <div
          className={cn(
            // Over the message: from its far corner, and kept within its near edge when wider than it.
            "pointer-events-none absolute inset-x-0 bottom-full flex items-end pb-1",
            right ? "justify-end" : "justify-start",
            "@min-[34rem]/msg:static @min-[34rem]/msg:w-0 @min-[34rem]/msg:flex-none @min-[34rem]/msg:flex-col @min-[34rem]/msg:justify-end @min-[34rem]/msg:self-stretch @min-[34rem]/msg:pb-0",
            right ? "@min-[34rem]/msg:items-end" : "@min-[34rem]/msg:items-start"
          )}
        >
          <div
            className={cn(
              "flex items-center",
              // Beside: past the mark, the buttons centred on its line, so they hang a little below the foot.
              right ? "me-auto @min-[34rem]/msg:me-7" : "ms-auto @min-[34rem]/msg:ms-7",
              "@min-[34rem]/msg:sticky @min-[34rem]/msg:bottom-2 @min-[34rem]/msg:-mb-1"
            )}
          >
            {tools}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Where the rightmost word in `el` ends, measured word by word: a line's box and the spaces it ends with reach past
 * its last word.
 */
function rightmostWord(el: HTMLElement) {
  const range = document.createRange()
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let right = 0
  for (let node = walk.nextNode() as Text | null; node; node = walk.nextNode() as Text | null)
    for (const word of node.data.matchAll(/\S+/g)) {
      range.setStart(node, word.index)
      range.setEnd(node, word.index + word[0].length)
      for (const r of range.getClientRects()) right = Math.max(right, r.right)
    }
  return right
}

/** Where the last word in `el` ends, on the line it ends. */
function lastWordEnd(el: HTMLElement) {
  const range = document.createRange()
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let end = 0
  for (let node = walk.nextNode() as Text | null; node; node = walk.nextNode() as Text | null) {
    const word = [...node.data.matchAll(/\S+/g)].at(-1)
    if (!word) continue
    range.setStart(node, word.index)
    range.setEnd(node, word.index + word[0].length)
    end = [...range.getClientRects()].at(-1)?.right ?? end
  }
  return end
}

/** Bubbles waiting to be fitted (RULE-036), and the column each sits in, which is watched for a change of width. */
const unfitted = new Set<HTMLElement>()
const bubbleIn = new WeakMap<Element, HTMLElement>()
let fitting = false
/**
 * Fits every bubble waiting, together: all widths cleared, then all lines read, then all widths set, so the page lays
 * out once rather than once a bubble. Runs before the frame is drawn.
 */
function fitAll() {
  fitting = false
  const boxes = [...unfitted].filter((b) => b.isConnected)
  unfitted.clear()
  // Measured at the widest the bubble may be, so the lines break as they would there.
  for (const b of boxes) b.style.width = "100%"
  const widths = boxes.map((b) => {
    const text = b.querySelector<HTMLElement>("[data-body]")!
    if (text.querySelector("pre, table")) return undefined
    const left = text.getBoundingClientRect().left
    // The time after the last word: kept on that line when it fits there, else on a line of its own.
    const stamp = text.querySelector<HTMLElement>("[data-stamp]")
    const room = stamp ? stamp.getBoundingClientRect().width + parseFloat(getComputedStyle(stamp).marginLeft) : 0
    const after = stamp ? lastWordEnd(stamp.parentElement!) - left + room : 0
    const tail = !stamp ? 0 : after <= text.getBoundingClientRect().width ? after : room
    const widest = Math.max(rightmostWord(text) - left, tail)
    return widest > 0 && widest < text.clientWidth - 1 ? Math.ceil(widest) + b.offsetWidth - text.clientWidth : undefined
  })
  boxes.forEach((b, i) => (b.style.width = widths[i] === undefined ? "" : `${widths[i]}px`))
}
const fitSoon = (box: HTMLElement) => {
  unfitted.add(box)
  if (!fitting) {
    fitting = true
    queueMicrotask(fitAll)
  }
}
/** The width each column was fitted at: a column that only grows or shrinks in height, as a picture or a fold does, changes no line. */
const fittedAt = new WeakMap<Element, number>()
const columns = new ResizeObserver((entries) => {
  for (const e of entries) {
    const box = bubbleIn.get(e.target)
    if (!box || fittedAt.get(e.target) === e.contentRect.width) continue
    fittedAt.set(e.target, e.contentRect.width)
    fitSoon(box)
  }
})

/**
 * RULE-036: text that wraps takes a bubble only as wide as its widest line, where CSS alone would keep the widest the
 * bubble may be. Measured from the lines as drawn, again when the pane changes width or the fonts arrive; text with a
 * code block or a table, which scroll sideways, keeps the CSS width.
 */
function TextBubble({ body, fill, stamp, open }: { body: string; fill: Fill; stamp?: ReactNode; open?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = ref.current!
    // The row's column, whose width doesn't follow the bubble's.
    const column = box.closest("[data-column]")!
    bubbleIn.set(column, box)
    columns.observe(column)
    fitSoon(box)
    void document.fonts.ready.then(() => box.isConnected && fitSoon(box))
    return () => columns.unobserve(column)
  }, [body])
  return (
    <div ref={ref} className={cn("flow-root min-w-0 rounded-lg px-3.5 py-2.5", FILLS[fill])}>
      <Folded body={body} right={fill === "me"} open={open} stamp={stamp} />
    </div>
  )
}

/** RULE-034: text taller than this many lines shows its first `FOLD_TO` lines until Show more. */
const FOLD_OVER = 16
const FOLD_TO = 10

/**
 * A message's text, folded when it is long (RULE-034). `open`: jumped to, say from a quote or a search, so it shows
 * whole. Its height is measured as drawn, wraps and code blocks and all, and again when the pane changes width; the
 * fold hides what is below it rather than clipping it, so the full height can still be measured. `stamp` follows the
 * last word when the text ends in words and isn't long, else it goes on a line of its own under the text.
 */
function Folded({ body, right, open, stamp }: { body: string; right: boolean; open?: boolean; stamp?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [long, setLong] = useState(false)
  const [shown, setShown] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current!
    // The text's own height, to the foot of its last block, so the same text at the same width always folds the same.
    // Not its scrollHeight: that counts the time hanging under a full last line, which folding moves out of the text,
    // so the text would fold and unfold every frame.
    const measure = () => {
      const last = el.lastElementChild
      const tall = last ? last.getBoundingClientRect().bottom - el.getBoundingClientRect().top : 0
      setLong(tall > parseFloat(getComputedStyle(el).lineHeight) * FOLD_OVER)
    }
    measure()
    const sized = new ResizeObserver(measure)
    sized.observe(el)
    return () => sized.disconnect()
  }, [body])
  if (open && long && !shown) setShown(true)
  const folded = long && !shown
  const inLine = !long && endsInline(body)
  return (
    <>
      <Markdown
        ref={ref}
        body={body}
        right={right}
        tail={inLine ? stamp : undefined}
        data-body
        data-folded={folded || undefined}
        onContextMenu={ownMenu}
        // Its last line shown fades out, so it reads as cut short rather than ended.
        style={folded ? { maxHeight: `${FOLD_TO}lh`, overflow: "hidden", maskImage: "linear-gradient(to bottom, #000 calc(100% - 1lh), transparent)" } : undefined}
      />
      {long && (
        <Button variant="link" size="sm" aria-expanded={shown} onClick={() => setShown(!shown)} className="mt-1 text-current">
          {shown ? t("Show less") : t("Show more")}
        </Button>
      )}
      {!inLine && stamp}
    </>
  )
}

/** RULE-030: a message more than this long after the one before it starts a new group, heading and all. */
const RUN_GAP = 5 * 60_000

/** Who sent a message and from where: one of their sessions, or in person from a terminal, the App or the web page. */
const senderKey = (from: Message["from"]) => `${from.account_id}:${from.agent ? `a:${from.agent.id}` : (from.via ?? "terminal")}`

/**
 * RULE-030: `m` joins the group `prev` is in, so it shows no heading or picture of its own: the same sender from the
 * same session or source, to the same session or inbox, on the same day, under 5 minutes after it.
 */
export const continues = (prev: Message | undefined, m: Message) =>
  !!prev &&
  senderKey(prev.from) === senderKey(m.from) &&
  prev.to?.id === m.to?.id &&
  sameDay(prev.created_at, m.created_at) &&
  Date.parse(m.created_at) - Date.parse(prev.created_at) < RUN_GAP


/**
 * A message's row: the sender's picture before it on the left, mine after it on the right. `flash`: just jumped to.
 * `cont`: it carries on the group above (RULE-030), so it sits closer to it. The rest goes on the row, so a context
 * menu trigger can wrap it.
 */
function Row({
  right,
  picture,
  children,
  id,
  flash,
  onFlashed,
  cont,
  className,
  ...rest
}: { right: boolean; picture: ReactNode; children: ReactNode; id?: number; flash?: boolean; onFlashed?: () => void; cont?: boolean } & Omit<ComponentProps<"article">, "id" | "children">) {
  return (
    <article
      {...rest}
      data-message={id}
      data-cont={cont || undefined}
      onAnimationEnd={flash ? onFlashed : undefined}
      className={cn("group/row relative -ms-2 -me-(--bleed) flex gap-3 rounded-lg ps-2 pe-(--bleed)", cont && "-mt-3", flash && "reply-flash", className)}
    >
      {!right && picture}
      {/* A container for what is sized by the widest a message may be (Route). */}
      <div data-column className={cn("@container flex min-w-0 flex-1 flex-col", right ? "items-end" : "items-start")}>
        {children}
      </div>
      {right && picture}
    </article>
  )
}

/**
 * Under a reply, what it answers: "Mia: the build fails", or the passage it answers, which jumps to that message; when I
 * can't see it, a line that says so and does nothing (FLOW-REPLY S6).
 */
function Quoted({ q, onOpen }: { q: Quote; onOpen?: (id: number) => void }) {
  if (q.from_name === undefined)
    return <p className="mt-1 max-w-full text-caption text-(--semantic-color-text-tertiary)">{t("The original message is no longer visible")}</p>
  return (
    <button
      type="button"
      data-testid={`quote-${q.id}`}
      onClick={() => onOpen?.(q.id)}
      className={cn("state-layer focus-ring mt-1 -mx-1 truncate rounded-sm px-1 text-left text-caption text-(--semantic-color-text-tertiary)", WIDE)}
    >
      {t("{name}: {text}", { name: q.from_name, text: q.text ?? q.preview ?? "" })}
    </button>
  )
}

/** A session's mark; sent in person, the sender's own picture, wherever they sent it from. */
export const SenderAvatar = ({ s, from, size }: { s: State; from: Message["from"]; size?: "sm" }) =>
  from.agent ? (
    <Avatar kind={agentAvatar(from.agent.tool)} tool={from.agent.tool} size={size} />
  ) : (
    <Avatar kind="person" label={from.name} src={photoOf(s, from.account_id)} size={size} />
  )

/** One line under a message, in the caption size: its delivery state or why it wasn't sent. */
function StatusLine({ icon, tone, children }: { icon: ReactNode; tone?: "error"; children: ReactNode }) {
  return (
    <div className={cn("mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-caption", tone ? "text-destructive" : "text-(--semantic-color-text-tertiary)")}>
      {icon}
      {children}
    </div>
  )
}

/**
 * RULE-041: none have read it, an empty ring; some, the ring fills up clockwise by their share; all, a disc with a check.
 * A 16px icon, its circle as wide as Lucide's at that size, like the tools beside it.
 */
function ReadIcon({ read, total }: { read: number; total: number }) {
  const id = useId()
  if (read >= total)
    return (
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <mask id={id}>
          <rect width="16" height="16" fill="#fff" />
          <path d="M4.7 8.25 7 10.45l4.3-4.8" fill="none" stroke="#000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </mask>
        <circle cx="8" cy="8" r="7.33" fill="currentColor" mask={`url(#${id})`} />
      </svg>
    )
  const turn = (read / total) * 2 * Math.PI
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.67" fill="none" stroke="currentColor" strokeWidth="1.33" />
      {read > 0 && <path d={`M8 8V4A4 4 0 ${turn > Math.PI ? 1 : 0} 1 ${8 + 4 * Math.sin(turn)} ${8 - 4 * Math.cos(turn)}Z`} fill="currentColor" />}
    </svg>
  )
}

/** One of the two halves of the list a read mark opens: the sessions and inboxes that have read the message, or haven't. */
function ReadGroup({ s, title, rows, group }: { s: State; title: string; rows: Receipt[]; group: boolean }) {
  const id = useId()
  const agents = dataOf(s.agents)
  if (!rows.length) return null
  return (
    <>
      <p id={id} className="flex items-center gap-1.5 px-2 pt-1.5 pb-1 text-caption text-muted-foreground">
        {title}
        <span className="tabular-nums">{rows.length}</span>
      </p>
      <ul aria-labelledby={id}>
        {rows.map((r) => {
          const inbox = r.agent.tool === "terminal"
          // Only my own sessions say so: whether someone else's session is online isn't mine to see here.
          const offline = !r.read && !inbox && isMe(s, r.account.id) && !!agents && !agents.some((a) => a.id === r.agent.id && a.online)
          return (
            // A row of a list in a popover: a 32px picture, a name line and a line under it, each 20px high; whole
            // names wrap rather than cut, the session's name is what tells one from another.
            <li key={r.agent.id} data-read={r.read} className="flex items-center gap-2 px-2 py-1">
              {inbox ? <Avatar kind="terminal" /> : <Avatar kind={agentAvatar(r.agent.tool)} tool={r.agent.tool} />}
              <span className="flex min-w-0 flex-1 flex-col">
                {/* Offline after the name, while it fits on its line. */}
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-body leading-5 text-foreground">
                  <span className="wrap-anywhere">{inbox ? t("{name}'s inbox", { name: r.account.name }) : group ? r.agent.title : r.account.name}</span>
                  {offline && <span className="ms-auto text-caption text-(--semantic-color-text-tertiary)">{t("Offline")}</span>}
                </span>
                {!inbox && <span className="text-caption leading-5 wrap-anywhere text-muted-foreground">{group ? `#${r.account.name}` : r.agent.title}</span>}
              </span>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** API-098, asked for when the list opens and again when the message's count moves: who hasn't read it, then who has. */
function ReadList({ s, m, read, total }: { s: State; m: Message; read: number; total: number }) {
  const [rows, setRows] = useState<Receipt[]>()
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let live = true
    receiptsOf(m.id).then(
      (r) => live && setRows(r),
      () => live && setFailed(true)
    )
    return () => void (live = false)
  }, [m.id, read, total, tries])
  if (rows)
    return (
      <div data-testid={`read-list-${m.id}`}>
        <ReadGroup s={s} title={t("Unread")} rows={rows.filter((r) => !r.read)} group={!!m.conversation.group} />
        <ReadGroup s={s} title={t("Read")} rows={rows.filter((r) => r.read)} group={!!m.conversation.group} />
      </div>
    )
  if (failed)
    return (
      <div role="alert" className="flex flex-col items-start gap-2 p-2 text-body text-muted-foreground">
        {t("Couldn't load them. Try again.")}
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setFailed(false)
            setTries(tries + 1)
          }}
        >
          {t("Try again")}
        </Button>
      </div>
    )
  return (
    <div role="status" aria-label={t("Loading")} className="flex flex-col p-2">
      {Array.from({ length: Math.min(total, 4) }, (_, i) => (
        <span key={i} className="flex h-12 items-center gap-2">
          <span className="skeleton size-8 flex-none rounded-full!" />
          <span className="flex flex-1 flex-col gap-2">
            <span className="skeleton h-3.5" style={{ width: `${70 - (i % 3) * 15}%` }} />
            <span className="skeleton h-3 w-1/3" />
          </span>
        </span>
      ))}
    </div>
  )
}

/**
 * RULE-041: beside a message at its foot (Beside), how many of the sessions and inboxes it went to have read it. It opens the list of
 * them toward the middle of the screen, away from the message (`right`: the message is on my side). What I or my
 * sessions sent always has one; what others sent, only while a session of mine hasn't read it: when the last one reads
 * it, the mark fades out, then goes.
 */
function ReadMark({ s, m, right }: { s: State; m: Message; right: boolean }) {
  const [open, setOpen] = useState(false)
  // The list, and the keyboard's place in it, stay when the last of my sessions reads the message meanwhile.
  const on = !!m.receipts && (open || isMe(s, m.from.account_id) || m.receipts.read < m.receipts.total)
  const [shown, setShown] = useState(on)
  if (on && !shown) setShown(true)
  if (!m.receipts || !shown) return null
  const { read, total } = m.receipts
  const words = total === 1 ? (read ? t("Read") : t("Unread")) : read >= total ? t("Read by all") : t("{n} of {total} read", { n: read, total })
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        data-testid={`read-mark-${m.id}`}
        data-read={read}
        data-total={total}
        aria-label={words}
        inert={!on}
        onTransitionEnd={(e) => !on && !e.pseudoElement && e.propertyName === "opacity" && setShown(false)}
        className={cn(
          "state-layer focus-ring inline-grid size-4 flex-none cursor-pointer place-items-center rounded-full text-(--semantic-color-text-tertiary) transition-opacity duration-(--semantic-motion-duration-fast) ease-(--semantic-motion-easing-standard) before:absolute before:-inset-1 pointer-coarse:before:-inset-3.5",
          !on && "opacity-0"
        )}
      >
        <ReadIcon read={read} total={total} />
      </PopoverTrigger>
      <PopoverContent
        side={right ? "left" : "right"}
        align="end"
        sideOffset={8}
        aria-label={words}
        // React passes what happens in the list on to the message, where a right click or a long press opens its menu.
        onContextMenu={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="scroll-pane max-h-72 w-64 max-w-[calc(100vw-2rem)] text-foreground"
      >
        {open && <ReadList s={s} m={m} read={read} total={total} />}
      </PopoverContent>
    </Popover>
  )
}

/**
 * What's selected in the body of the message `from` is in, trimmed and cut to 500 characters: the passage a reply
 * answers. None when the selection reaches outside that body or takes all of it (FLOW-REPLY S1), or isn't in the text
 * as it was written: across a mark Markdown took out, say, or two paragraphs. The server takes only a part of that text.
 */
function passage(from: Element, body: string) {
  const p = from.closest("article")?.querySelector("[data-body]")
  const sel = getSelection()
  if (!p || !sel || sel.isCollapsed || !sel.rangeCount) return undefined
  const r = sel.getRangeAt(0)
  if (!p.contains(r.startContainer) || !p.contains(r.endContainer)) return undefined
  const text = sel.toString().trim()
  return text && text !== body.trim() && body.includes(text) ? [...text].slice(0, 500).join("") : undefined
}

/** Under emoji or files with no text, their time (RULE-030); `sending` when it isn't saved yet, a clock. */
const StampUnder = ({ at, sending }: Time) => (
  <span className="mt-1 flex items-center gap-1 text-caption tabular-nums text-(--semantic-color-text-tertiary)">
    {at && <time aria-hidden="true" dateTime={at}>{clock(at)}</time>}
    {sending && <Clock size={16} aria-hidden="true" />}
  </span>
)

/**
 * A message's time in its bubble's bottom corner (RULE-030), after its last word when that line has room. It is a line
 * of the text tall, in the text's language (`lang`), so it sits on that line wherever it goes. The time is drawn from an
 * attribute, so it is no part of the text when that is selected or read. A message not saved yet (`sending`) has no
 * time, only a clock.
 */
function Stamp({ at, sending, lang }: Time & { lang?: string }) {
  return (
    <span data-stamp lang={lang} className="float-right ml-3 flex h-lh items-center gap-1 text-body tabular-nums">
      {at && <time aria-hidden="true" dateTime={at} data-clock={clock(at)} className="text-caption opacity-60 before:content-[attr(data-clock)]" />}
      {sending && <Clock size={16} aria-hidden="true" className="opacity-60" />}
    </span>
  )
}

/**
 * The bar beside a message (Beside) while the pointer is on it or it has focus: Reply (to the passage selected in it, if
 * any), Copy, and Select, which starts picking messages with this one. A touch screen has none: a long press opens the
 * same, the context menu. Hidden, it takes no clicks, so it never stands in the way of what is under it; a strip under
 * it keeps the pointer on the row on its way up to it from the message.
 */
function Tools({ m, onReply, onSelect }: { m: Message; onReply?: (passage?: string) => void; onSelect?: () => void }) {
  // Read as the button is pressed: some browsers drop the selection before the click.
  const picked = useRef<string>(undefined)
  return (
    <div
      className={cn(
        // Over the message, a raised bar; beside it, in the room the row keeps empty there, its icons alone.
        "relative z-10 flex items-center gap-0.5 rounded-lg border-(length:--semantic-layout-hairline) border-border bg-popover p-0.5 text-muted-foreground shadow-raised after:absolute after:inset-x-0 after:top-full after:h-1",
        "@min-[34rem]/msg:gap-0 @min-[34rem]/msg:border-0 @min-[34rem]/msg:bg-transparent @min-[34rem]/msg:p-0 @min-[34rem]/msg:shadow-none @min-[34rem]/msg:after:hidden",
        "pointer-events-none opacity-0 transition-opacity duration-(--semantic-motion-duration-fast) ease-(--semantic-motion-easing-standard) group-focus-within/row:pointer-events-auto group-focus-within/row:opacity-100 group-hover/row:pointer-events-auto group-hover/row:opacity-100 [@media(hover:none)]:hidden"
      )}
    >
      {onReply && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("Reply")}
          data-testid={`reply-${m.id}`}
          onPointerDown={(e) => (picked.current = passage(e.currentTarget, m.body))}
          onClick={(e) => {
            onReply(picked.current ?? passage(e.currentTarget, m.body))
            picked.current = undefined
          }}
        >
          <Reply size={16} aria-hidden="true" />
        </Button>
      )}
      {m.body && (
        <Button variant="ghost" size="icon-sm" aria-label={t("Copy")} onClick={() => navigator.clipboard.writeText(m.body).then(() => toast(t("Copied")))}>
          <Copy size={16} aria-hidden="true" />
        </Button>
      )}
      {onSelect && (
        <Button variant="ghost" size="icon-sm" aria-label={t("Select")} onClick={onSelect}>
          <CircleCheck size={16} aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}

/**
 * A message with no `from.agent` was sent in person, from `from.via`. Group messages have no `to`. Mine and my sessions'
 * sit on the right with no picture, everyone else's on the left after theirs. With `onReply`, a right-click or a long
 * press opens Reply and Copy, and Select with `onSelect`, as the bar over it does.
 */
export function MessageRow({
  s,
  m,
  onReply,
  onQuote,
  onSelect,
  flash,
  onFlashed,
  cont,
  picking,
}: {
  s: State
  m: Message
  onReply?: (passage?: string) => void
  onQuote?: (id: number) => void
  onSelect?: () => void
  flash?: boolean
  onFlashed?: () => void
  /** It carries on the group above it (RULE-030): no route line or picture. */
  cont?: boolean
  /** Among messages being picked: no read mark, the one ring on its row is the one that picks it. */
  picking?: boolean
}) {
  const r = recipientOf(s, m)
  const right = mySide(s, m)
  const group = m.conversation.group
  const to = r && { ...r, tool: m.to?.tool, yours: !right }
  // Reply from the menu starts once the menu has closed, so the box can take the caret: an open menu keeps focus
  // inside itself, and a closing one hands it back to the row.
  const replied = useRef(false)
  const said = routeWords(m.from, to, !!group, right, m.created_at)
  const route = !cont && routeShown(m.from, !!group, right) && <Route s={s} from={m.from} to={to} group={group} you={right} said={said} />
  const fill = fillOf(s, m)
  // Carrying on a group, the space where the picture would be stays empty.
  const picture = right ? null : cont ? <span className="w-8 flex-none" /> : <SenderAvatar s={s} from={m.from} />
  const row = (
    <Row right={right} picture={picture} id={m.id} flash={flash} onFlashed={onFlashed} cont={cont}>
      {/* With no route line, as carrying on a group, who sent it is still read out. */}
      {!route && <p className="sr-only">{said}</p>}
      <Body
        body={m.body}
        files={m.files}
        fill={fill}
        right={right}
        route={route}
        time={{ at: m.created_at }}
        open={flash}
        mark={!picking && m.receipts && <ReadMark s={s} m={m} right={right} />}
        tools={(onReply || onSelect) && <Tools m={m} onReply={onReply} onSelect={onSelect} />}
      />
      {m.quote && <Quoted q={m.quote} onOpen={onQuote} />}
      {/* API-036 `state` of what I sent one of my sessions: it will never get this one. */}
      {m.state === "canceled" && m.to && <StatusLine icon={<CircleAlert size={16} aria-hidden="true" />}>{t("Not delivered")}</StatusLine>}
    </Row>
  )
  if (!onReply) return row
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
      <ContextMenuContent
        onCloseAutoFocus={(e) => {
          if (!replied.current) return
          e.preventDefault()
          replied.current = false
          onReply?.()
        }}
      >
        <ContextMenuItem onSelect={() => (replied.current = true)}>
          <Reply size={16} aria-hidden="true" />
          {t("Reply")}
        </ContextMenuItem>
        <ContextMenuItem disabled={!m.body} onSelect={() => navigator.clipboard.writeText(m.body).then(() => toast(t("Copied")))}>
          <Copy size={16} aria-hidden="true" />
          {t("Copy")}
        </ContextMenuItem>
        {onSelect && (
          <ContextMenuItem onSelect={onSelect}>
            <CircleCheck size={16} aria-hidden="true" />
            {t("Select")}
          </ContextMenuItem>
        )}
      </ContextMenuContent>
    </ContextMenu>
  )
}

/** Refusals worth another try: no answer, over the rate limit, a server fault. The same `client_msg_id` makes it safe. */
const retryable = (e: ApiError) => e.status === 0 || e.status === 429 || e.status >= 500 || e.type === "contract"

/** Why a send was refused, in the words of FLOW-WEB-CHAT and FLOW-WEB-SEND; anything else in the server's own words. */
function refusal(e: ApiError, group: boolean, who: string) {
  switch (e.type) {
    case "/errors/body-invalid":
      return t("Messages are 1 to 32,000 characters.")
    case "/errors/rate-limited":
      return e.retryAfter ? t("Sending too fast. Try again in {n} s.", { n: e.retryAfter }) : t("Sending too fast. Wait a moment, then try again.")
    case "/errors/subscription-required":
      return t("Subscribe to send and receive again.")
    case "/errors/not-contact":
      return t("{name} is no longer your contact.", { name: who })
    case "/errors/not-member":
      return t("You're no longer in this group.")
    case "/errors/recipient-not-found":
      return group ? t("This group was dissolved.") : e.message
    case "/errors/session-not-found":
      return t("That session is gone. Send it to {name}'s inbox instead.", { name: who })
    case "/errors/recipient-inactive":
      return group ? t("No one else in this group can receive messages right now.") : t("{name}'s account is inactive, so they can't receive messages.", { name: who })
    case "/errors/blocked":
      return t("{name} doesn't accept your messages.", { name: who })
    case "/errors/unblock-first":
      return t("You blocked {name}. Unblock {name} to send messages.", { name: who })
    case "/errors/reply-not-found":
      return t("Can't find the message to reply to.")
  }
  return e.status === 0 ? t("Check your connection, then try again.") : e.message
}

/** Who an outgoing message is addressed to: my own session, the group (nobody named), or a contact's inbox or session. */
function addressee(s: State, key: ThreadKey, to: string) {
  if (key.startsWith("a:")) {
    const a = dataOf(s.agents)?.find((x) => x.id === key.slice(2))
    return { owner: s.account?.name ?? "", title: a?.title ?? "", inbox: false, tool: a?.tool }
  }
  if (to.startsWith("#")) return undefined
  const [account, short] = to.split("/")
  const p = contactOf(s, Number(account))
  const x = short ? p?.sessions.find((y) => y.short_id === short) : undefined
  return { owner: p?.name ?? account, title: short ? (x?.title ?? short) : "", inbox: !short, tool: x?.tool }
}

/**
 * What a message sent from this page goes to, the same for one on its way (`o`) and for the server's copy (`m`), so
 * one can carry on the other's group (RULE-030): my session in its own pane, a group, or a contact's inbox or session.
 */
const sentTo = (key: ThreadKey, m: Message | Outgoing) => {
  if ("cid" in m) return key.startsWith("a:") ? key.slice(2) : m.to.startsWith("#") ? "#" : m.to.includes("/") ? `s:${m.to}` : `i:${m.to}`
  if (!m.to) return "#"
  if (key.startsWith("a:")) return m.to.id
  return m.to.tool === "terminal" ? `i:${m.conversation.peer?.id}` : `s:${m.conversation.peer?.id}/${m.to.short_id}`
}

/**
 * An outgoing message carries on the group above when that is mine from this page to the same place, from today and
 * under 5 minutes ago, or is another one on its way there (RULE-030).
 */
const outgoingContinues = (key: ThreadKey, prev: Message | Outgoing | undefined, o: Outgoing, s: State) => {
  if (!prev) return false
  if ("cid" in prev) return sentTo(key, prev) === sentTo(key, o)
  return mine(s, prev) && prev.from.via === "web" && sentTo(key, prev) === sentTo(key, o) && sameDay(prev.created_at, new Date().toISOString()) && Date.now() - Date.parse(prev.created_at) < RUN_GAP
}

/** A message on its way, or refused: shown under the thread until the server's copy takes its place. */
function OutgoingRow({ s, id, o, cont }: { s: State; id: ThreadKey; o: Outgoing; cont?: boolean }) {
  const to = addressee(s, id, o.to)
  const e = o.status === "failed" ? o.error : undefined
  // Mine from this page, not sent yet, so no time on it (RULE-030).
  const me = { account_id: s.account?.id ?? 0, name: s.account?.name ?? "", via: "web" as const }
  const group = o.to.startsWith("#")
  const said = routeWords(me, to, group, true)
  const route = !cont && routeShown(me, group, true) && <Route s={s} from={me} to={to} you said={said} />
  return (
    // It fades in as it goes, where the server's copy that takes its place later doesn't.
    <Row right picture={null} cont={cont} className="animate-[fade-in_var(--semantic-motion-duration-base)_var(--semantic-motion-easing-standard)]">
      {!route && <p className="sr-only">{said}</p>}
      <Body body={o.body} files={o.files} fill="me" right route={route} time={e ? undefined : { sending: true }} />
      {o.reply && <Quoted q={o.reply} />}
      {!e ? (
        <span className="sr-only">{t("Sending…")}</span>
      ) : (
        <div role="alert" className="flex flex-col items-end">
          <StatusLine icon={<CircleAlert size={16} aria-hidden="true" />} tone="error">
            <span>{t("Not sent. {reason}", { reason: refusal(e, o.to.startsWith("#"), to?.owner ?? "") })}</span>
          </StatusLine>
          <div className="mt-1 -mr-2 flex flex-wrap justify-end gap-1">
            {retryable(e) && (
              <Button variant="ghost" size="sm" onClick={() => resend(id, o.cid)}>
                {t("Try again")}
              </Button>
            )}
            {e.type === "/errors/session-not-found" && (
              <Button variant="ghost" size="sm" onClick={() => resendTo(id, o.cid, o.to.split("/")[0])}>
                {t("Send to inbox")}
              </Button>
            )}
            {e.type === "/errors/unblock-first" && (
              <Button variant="ghost" size="sm" onClick={() => unblockNow({ id: Number(o.to.split("/")[0]), name: to?.owner ?? "" })}>
                {t("Unblock")}
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => discard(id, o.cid)}>
              {t("Discard")}
            </Button>
          </div>
        </div>
      )}
    </Row>
  )
}

function DayDivider({ at }: { at: string }) {
  return (
    <p role="separator" className="flex h-6 items-center self-center rounded-full border-(length:--semantic-layout-hairline) border-border bg-popover px-3 text-caption text-muted-foreground shadow-raised">
      {dayLabel(at)}
    </p>
  )
}

/** RULE-031: above what was unread when the pane opened, how many there were. */
function UnreadDivider({ n }: { n: number }) {
  return (
    <div role="separator" data-unread className="flex items-center gap-3 py-1 text-caption text-(--semantic-color-signal-unread)">
      <span className="h-(--semantic-layout-hairline) flex-1 bg-current" />
      <span className="text-label">{n === 1 ? t("1 unread message") : t("{n} unread messages", { n })}</span>
      <span className="h-(--semantic-layout-hairline) flex-1 bg-current" />
    </div>
  )
}

/** The thread opens on its newest 50 messages; older pages load on request, above what's shown. */
function Earlier({ id, thread }: { id: ThreadKey; thread: Thread }) {
  if (!thread.hasMore) return null
  return (
    <div className="flex flex-col items-center gap-1">
      <Button variant="ghost" size="sm" aria-disabled={thread.older === "loading"} onClick={() => loadOlder(id)}>
        {thread.older === "loading" ? t("Loading…") : t("Show earlier messages")}
      </Button>
      {thread.older === "error" && (
        <p role="alert" className="text-caption text-destructive">
          {t("Couldn't load them. Try again.")}
        </p>
      )}
    </div>
  )
}

/** Picking messages to share as an image (views.tsx ChatPane): which are picked, and what picking one does. */
export type Picking = { picked: ReadonlySet<number>; toggle: (m: Message) => void }

/** A message while picking: a click anywhere on it picks it or lets it go, and its own links and buttons rest. */
function PickRow({ s, m, pick, cont }: { s: State; m: Message; pick: Picking; cont?: boolean }) {
  const on = pick.picked.has(m.id)
  return (
    <div
      onClick={() => pick.toggle(m)}
      className={cn("state-layer -my-1.5 -ms-2 -me-(--bleed) grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-lg py-1.5 ps-2 pe-(--bleed)", cont && "-mt-4.5", on && "bg-card")}
    >
      <Checkbox
        checked={on}
        onCheckedChange={() => pick.toggle(m)}
        onClick={(e) => e.stopPropagation()}
        aria-label={`${m.from.name} ${afterName(m.from)} ${clock(m.created_at)}`}
        className="mt-1.5 size-5 rounded-full"
      />
      {/* The row closes up to the group here, around its checkbox, not inside. */}
      <div inert className="[&>article]:mt-0">
        <MessageRow s={s} m={m} cont={cont} picking />
      </div>
    </div>
  )
}

/**
 * Where a message can be replied to (FLOW-REPLY S1): while this thread's text box shows, in a chat; in a session's pane,
 * only what went between me and that session, the conversation API-043 sends in.
 */
const repliable = (s: State, id: ThreadKey, m: Message) =>
  !!s.composing[id] && (id.startsWith("c:") || (m.conversation.kind === "direct" && m.conversation.peer?.id === s.account?.id))

/**
 * A thread in its pane: its far edge ends where the header's and the text box's do, whatever the gutter takes (the
 * pane's `--edge`), and the rows reach past it only as far as the room left (`--bleed`), so the pane never scrolls
 * sideways. Groups 20px apart (RULE-030).
 */
const THREAD = "@container/msg flex flex-col gap-5 p-4 pe-(--edge) [--bleed:min(var(--spacing)*2,var(--edge))]"

/** Scrolling message list that stays on the newest message while you're at the bottom, with a day divider per day. */
/** `goTo`: a message to scroll to and flash, from outside the list (FLOW-CHAT-SEARCH S4); a new object jumps again. */
/** `onSelect`: starts picking messages with the one given (the Select tool beside a message). */
export function MessageList({ s, id, thread, label, pick, goTo, onSelect }: { s: State; id: ThreadKey; thread: Thread; label: string; pick?: Picking; goTo?: { id: number }; onSelect?: (m: Message) => void }) {
  const { messages } = thread
  const outbox = s.outbox[id] ?? []
  // Sending something follows the thread to the bottom again.
  const { ref, showJump, jump, hold } = useFollow<HTMLDivElement>(`${messages.at(-1)?.id}:${outbox.length}`, `${id}:${s.sent[id] ?? 0}`)
  const unread = s.unreadFrom[id]
  // RULE-032: what others sent after the reader left the newest message (or, opened on the unread ones, from where
  // they start), counted on Jump to latest. `left`: the newest message then.
  const [left, setLeft] = useState<number>()
  // Opened with more unread than fits below them: the pane opens on where they start, not on the newest.
  useLayoutEffect(() => {
    const pane = ref.current
    const line = pane?.querySelector<HTMLElement>("[data-unread]")
    if (!pane || !line) return
    const top = line.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop - 16
    if (top < pane.scrollHeight - pane.clientHeight) {
      hold(top)
      setLeft(unread!.id - 1)
    }
  }, [unread?.id, id])
  if (!showJump && left !== undefined) setLeft(undefined)
  if (showJump && left === undefined) setLeft(messages.at(-1)?.id ?? 0)
  const below = left === undefined ? 0 : messages.filter((m) => m.id > left && (id.startsWith("c:") ? !isMe(s, m.from.account_id) : !m.from_me)).length
  const [flash, setFlash] = useState<number>()
  // A reply's quoted line or a message found: bring it in, up to 10 pages back, then scroll to it and flash it
  // (FLOW-REPLY S6, FLOW-CHAT-SEARCH S4).
  const open = async (target: number, far = t("The original message is too far back")) => {
    if (!(await bringIn(id, target))) return void toast(far)
    requestAnimationFrame(() => {
      const el = ref.current?.querySelector(`[data-message="${target}"]`)
      el?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
      setFlash(target)
    })
  }
  useEffect(() => {
    if (goTo) void open(goTo.id, t("The message is too far back"))
  }, [goTo])
  // What the lightbox goes through: the pictures and videos of the messages loaded, in the order they show.
  const media = useMemo(
    () =>
      messages.flatMap((m) => {
        const pictures = m.files.filter((f) => mediaOf(f) === "image")
        // Two or more pictures go first, in their grid (Attachments).
        return pictures.length > 1 ? [...pictures, ...m.files.filter((f) => mediaOf(f) === "video")] : m.files.filter((f) => mediaOf(f))
      }),
    [messages]
  )
  return (
    <ChatMedia.Provider value={media}>
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={ref} tabIndex={0} aria-label={label} className="scroll-pane focus-ring min-h-0 flex-1">
        <div className={THREAD}>
          <Earlier id={id} thread={thread} />
          {messages.map((m, i) => {
            const day = i === 0 || !sameDay(messages[i - 1].created_at, m.created_at)
            const fresh = unread?.id === m.id
            const cont = !day && !fresh && continues(messages[i - 1], m)
            return (
              <Fragment key={m.id}>
                {day && <DayDivider at={m.created_at} />}
                {fresh && <UnreadDivider n={unread.n} />}
                {pick ? (
                  <PickRow s={s} m={m} pick={pick} cont={cont} />
                ) : (
                  <MessageRow
                    s={s}
                    m={m}
                    onReply={repliable(s, id, m) ? (text) => replyTo(id, m, text) : undefined}
                    onQuote={(q) => open(q)}
                    onSelect={onSelect && (() => onSelect(m))}
                    flash={flash === m.id}
                    onFlashed={() => setFlash(undefined)}
                    cont={cont}
                  />
                )}
              </Fragment>
            )
          })}
          {outbox.map((o, i) => (
            <OutgoingRow key={o.cid} s={s} id={id} o={o} cont={outgoingContinues(id, i ? outbox[i - 1] : messages.at(-1), o, s)} />
          ))}
        </div>
      </div>
      {/* Placed from a wrapper: the brand's state layer sets the button's own position. It fades in, and out quicker. */}
      <div
        className={cn(
          "absolute right-4 bottom-4 transition-[opacity,visibility] ease-(--semantic-motion-easing-standard)",
          showJump ? "duration-(--semantic-motion-duration-base)" : "invisible opacity-0 duration-(--semantic-motion-duration-fast)"
        )}
      >
        <button
          type="button"
          onClick={jump}
          className="state-layer focus-ring grid size-10 place-items-center rounded-full border-(length:--semantic-layout-hairline) border-border bg-popover text-foreground shadow-raised"
        >
          <ArrowDown size={20} aria-hidden="true" />
          <span className="sr-only">{t("Jump to latest")}</span>
          {below > 0 && (
            <span className="absolute -top-1.5 -right-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-(--semantic-color-signal-unread) px-1 text-caption leading-none font-bold tabular-nums text-(--semantic-color-signal-on-unread)">
              {below}
              <span className="sr-only"> {below === 1 ? t("new message") : t("new messages")}</span>
            </span>
          )}
        </button>
      </div>
    </div>
    </ChatMedia.Provider>
  )
}

/** What's on its way in a chat that doesn't exist yet: the first message, until the chat it makes opens. */
export function Outbox({ s, id }: { s: State; id: ThreadKey }) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div ref={ref} className="scroll-pane min-h-0 flex-1">
      <div className={THREAD}>
        {(s.outbox[id] ?? []).map((o, i, all) => (
          <OutgoingRow key={o.cid} s={s} id={id} o={o} cont={outgoingContinues(id, all[i - 1], o, s)} />
        ))}
      </div>
    </div>
  )
}

/** Header bar shared by every detail pane; `back` is the list this pane came from (shown on phones only). */
export function PaneHeader({ back, children, end }: { back: ReactNode; children: ReactNode; end?: ReactNode }) {
  return (
    <header className="flex h-14 flex-none items-center gap-3 border-b-(length:--semantic-layout-hairline) border-border px-4 max-sm:pl-2">
      {back && <span className="sm:hidden">{back}</span>}
      <div className="flex min-w-0 flex-1 items-center gap-3">{children}</div>
      {end}
    </header>
  )
}
