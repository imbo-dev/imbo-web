import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react"
import { Archive, Ban, Paperclip, UserX, type LucideIcon } from "lucide-react"
import { HelperHush } from "@/assistants/talk"
import { keepDraft, loadThread, unblock, type State } from "@/data/store"
import { t } from "@/i18n"
import { OpeningFoot } from "@/new/opening"
import { Failed, Key, Offline, Slot, Swap, useHeight } from "@/ui/bits"
import { Guard } from "@/ui/guard"
import { I } from "@/ui/icons"
import { attempt, setUi, toast, type Dev, type Ui } from "@/ui/state"
import { addFiles, Composer } from "./composer"
import { closed, footOf, Working } from "./foot"
import { PickBar, SeekBar } from "./pick"
import { shutOf, type Shut, type Subject } from "./subject"
import { shows, Thread } from "./thread"

// A chat under its header: what is said, and at its foot one thing at a time: the box, or what takes its place.

const WHY: Record<Shut["why"], LucideIcon> = { archived: Archive, blocked: Ban, gone: UserX, inactive: UserX }
/** In place of the box when nothing can be said from here: why, and what opens it again when I can do that here. */
function Stopped({ shut }: { shut: Shut }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="stopped notice is-warning is-in">
      <I of={WHY[shut.why]} size={18} />
      <span>
        <b>{shut.title}</b>
        {shut.text}
      </span>
      {shut.why === "blocked" && (
        <Key look="plain" sm busy={busy} onClick={() => (setBusy(true), void attempt(() => unblock(shut.peer!)).then(() => setBusy(false)))}>
          {t("Unblock")}
        </Key>
      )}
    </div>
  )
}

/** On a phone the box and what takes its place are not equally tall: they grow into each other, and with what stands over the words (`over`). */
function Dock({ k, over, children }: { k: string; over: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useHeight(box, CLIP)
  return (
    <div className="dock" ref={box} data-grow={`${k}/${over}`}>
      <Swap k={k}>{children}</Swap>
    </div>
  )
}
const CLIP: Keyframe = { overflow: "clip" }

/** Files dragged over the chat: they go with the next message. Text dragged is the browser's. */
function useDrop(on: boolean, take: (files: File[]) => void) {
  const [over, setOver] = useState(false)
  // Entering and leaving fire for every element crossed: at 0 the drag has left the chat.
  const depth = useRef(0)
  const files = (e: DragEvent) => on && e.dataTransfer.types.includes("Files")
  const out = () => ((depth.current = 0), setOver(false))
  return {
    over,
    on: {
      onDragEnter: (e: DragEvent) => files(e) && (depth.current++, setOver(true)),
      onDragLeave: (e: DragEvent) => files(e) && --depth.current <= 0 && out(),
      onDragOver: (e: DragEvent) => {
        if (!files(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = "copy"
      },
      onDrop: (e: DragEvent) => {
        if (!files(e)) return
        e.preventDefault()
        out()
        const all = [...e.dataTransfer.items].filter((i) => i.kind === "file"), folders = all.filter((i) => i.webkitGetAsEntry()?.isDirectory)
        if (folders.length) toast(t("Files only"), "warning")
        take(all.filter((i) => !folders.includes(i)).flatMap((i) => i.getAsFile() ?? []))
      },
    },
  }
}

/** Said where nothing was said yet; a closed session says so here, one whose computer can't be reached says that at its foot. */
function emptyOf(s: State, { kind, name, x }: Subject) {
  if (kind === "p") return t("Messages go to {name}", { name })
  if (kind !== "s") return t("No messages")
  if (x?.online !== false) return t("Busy · Delivered after this turn")
  if (closed(s, x)) return x.wakeable ? t("Closed. Send to reopen.") : t("Closed · Messages queued")
}

type Shown = { s: State; u: Ui; sub: Subject; dev: Dev; head?: ReactNode; dock?: { k: string; node: ReactNode }; listed?: boolean; branches?: boolean; slim?: boolean }
/** One that can't be drawn says so under its own name, and all around it goes on. */
export const Talk = (x: Shown) => (
  <Guard
    lost={(again) => (
      <div className="t-box">
        <div className="mem-none is-failed is-mid">
          <Failed why={t("Page failed to load")} again={() => (void loadThread(x.sub.key), again())} />
        </div>
      </div>
    )}
  >
    <Said {...x} />
  </Guard>
)
/**
 * `head`: over what is said; `dock`: what stands at the foot in place of the box, `k` telling one from another. `listed`:
 * who gets what is said stands beside it. `branches`: topics can be opened from its messages. `slim`: in the narrow column, beside a chat that says it is offline.
 */
function Said({ s, u, sub, dev, head, dock, listed, branches, slim }: Shown) {
  const { key, opening, helper } = sub, shut = shutOf(s, sub), phone = dev === "p", [filled, setFilled] = useState(0)
  const picking = u.pick?.key === key && !u.pick.out, seeking = u.seek?.key === key
  const says = !shut && !opening && !(sub.c?.kind === "topic" && sub.c.state === "closed")
  const drop = useDrop(says && !helper, (files) => addFiles(key, files))
  // Left, what was looked for or picked here is over.
  useEffect(() => () => setUi((x) => ({ seek: x.seek?.key === key ? null : x.seek, pick: x.pick?.key === key ? null : x.pick })), [key])
  /** Words picked for me to say go into the box, which begins anew with them. */
  const fill = (text: string) => (keepDraft(key, text), setFilled((n) => n + 1))
  const at = picking
    ? { k: "pick", node: <PickBar s={s} u={u} sub={sub} /> }
    : shut
      ? { k: "shut", node: <Stopped shut={shut} /> }
      : opening
        ? undefined
        : (dock ?? { k: "say", node: <Composer key={filled} s={s} u={u} sub={sub} dev={dev} listed={listed} /> })
  const seek = seeking && <SeekBar s={s} u={u} sub={sub} keep={(m) => !m.event && shows(s, key, m) && (!key.startsWith("a:") || [m.from.agent?.id, m.to?.id].includes(key.slice(2)))} />
  return (
    <div className="talk" {...drop.on}>
      {phone ? (
        <>
          <Slot on={seeking}>{seek}</Slot>
          <Slot on={s.offline}>
            <Offline sends />
          </Slot>
        </>
      ) : (
        <>
          {seek}
          {s.offline && !slim && <Offline sends />}
        </>
      )}
      {head}
      <Thread s={s} u={u} sub={sub} dev={dev} slim={slim} says={says} branches={branches} empty={helper ? helper.assistant.ready && <HelperHush s={s} h={helper} fill={fill} /> : emptyOf(s, sub)} foot={(bare) => (opening ? [opening.spawn?.state, <OpeningFoot s={s} o={opening} dev={dev} />] : sub.x ? [footOf(s, sub.x, bare), <Working s={s} x={sub.x} bare={bare} />] : [])} />
      {at && (phone ? <Dock k={at.k} over={`${s.replying[sub.key]?.id}/${s.attachments[sub.key]?.length ?? 0}`}>{at.node}</Dock> : <div key={at.k}>{at.node}</div>)}
      {drop.over && (
        <div className="drop">
          <span className="is-pop">
            <I of={Paperclip} size={26} />
            <b>{t("Drop to attach")}</b>
            <small>{t("To {name}", { name: (sub.kind === "g" ? "# " : "") + sub.name })}</small>
          </span>
        </div>
      )}
    </div>
  )
}
