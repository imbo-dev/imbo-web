import { useRef, type KeyboardEvent } from "react"
import { Paperclip, RotateCw, X } from "lucide-react"
import { addFiles } from "@/chat/composer"
import type { FileRef } from "@/data/contract"
import { detach, mediaKind, reupload, type Attachment, type State, type ThreadKey } from "@/data/store"
import { t } from "@/i18n"
import { fileSize } from "@/lib/format"
import { useOwnPicture } from "@/lib/useObjectUrl"
import { Atts, FileName, Ghost, nthOf, Oops } from "@/ui/bits"
import { FileArt } from "@/ui/file"
import { I } from "@/ui/icons"

// The first words of a session or a huddle that isn't there yet, and the files that go with them. The files wait under a
// key of the form's own, as a chat's wait under the chat's.

const byTouch = () => matchMedia("(pointer: coarse)").matches
/** Files let go over a form go with it. */
export const dropsOn = (k: ThreadKey) => ({
  onDragOver: (e: React.DragEvent) => e.dataTransfer.types.includes("Files") && e.preventDefault(),
  onDrop: (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes("Files")) return
    e.preventDefault()
    addFiles(k, [...e.dataTransfer.files])
  },
})
/** Those that are up, and whether one isn't yet, or can't go. */
export function filesOf(s: State, k: ThreadKey) {
  const all = s.attachments[k] ?? []
  return { up: all.flatMap((a) => a.file ?? []), waits: all.some((a) => !a.file) }
}
export const clearFiles = (s: State, k: ThreadKey) => s.attachments[k]?.forEach((a) => detach(k, a.key))

function Att({ a, nth, onAgain, onDrop }: { nth: string; a: Pick<Attachment, "name" | "size" | "error"> & { blob?: File; file?: unknown }; onAgain?: () => void; onDrop: () => void }) {
  const own = mediaKind(a.name) === "image" ? a.blob : undefined, { src, heavy } = useOwnPicture(own), pic = !!own && !heavy
  return (
    <span className={`att ${pic ? "is-pic" : ""} ${a.error ? "is-bad" : ""}`} role="listitem" title={a.error ?? a.name}>
      {pic ? (
        src && <img src={src} alt={a.name} draggable={false} />
      ) : (
        <>
          <FileArt name={a.name} />
          <span>
            <FileName name={a.name} />
            <small>{a.error ?? fileSize(a.size)}</small>
          </span>
        </>
      )}
      <span className="sr">{nth}</span>
      {!a.file && !a.error && <i className="bar-up" role="status" aria-label={t("Uploading…")} />}
      {a.error && (
        <button type="button" className="att-again focus-ring" aria-label={t("Upload {name} again", { name: a.name })} onClick={onAgain}>
          <I of={RotateCw} size={15} w={2} />
        </button>
      )}
      <button type="button" className="att-x focus-ring" aria-label={t("Remove {name}", { name: a.name })} onClick={onDrop}>
        <I of={X} size={13} w={2.25} />
      </button>
    </span>
  )
}

type Props = { s: State; k: ThreadKey; text: string; rows: number; place: string; busy: boolean; onText: (text: string) => void; onGo: () => void; had?: FileRef[]; onHad?: (left: FileRef[]) => void }
/** `had`: files that are on the server already. */
export function First({ s, k, text, rows, place, busy, onText, onGo, had = [], onHad }: Props) {
  const picker = useRef<HTMLInputElement>(null), files = s.attachments[k] ?? [], n = had.length + files.length
  const onKey = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229 || e.key !== "Enter" || e.shiftKey || byTouch()) return
    e.preventDefault()
    onGo()
  }
  return (
    <>
      <label className="well focus-ring is-field make-text has-clip">
        <textarea
          data-first=""
          rows={rows}
          placeholder={place}
          aria-label={t("First message")}
          value={text}
          readOnly={busy}
          onChange={(e) => onText(e.target.value)}
          onKeyDown={onKey}
          onPaste={(e) => {
            // A table copied from a spreadsheet comes with a picture of itself: its words win.
            if (!e.clipboardData.files.length || e.clipboardData.types.includes("text/plain")) return
            e.preventDefault()
            addFiles(k, [...e.clipboardData.files])
          }}
        />
        <Ghost label={t("Attach")} onClick={() => picker.current!.click()}>
          <I of={Paperclip} size={17} />
        </Ghost>
      </label>
      <input ref={picker} type="file" multiple hidden onChange={(e) => (addFiles(k, [...(e.target.files ?? [])]), (e.target.value = ""))} />
      <Atts n={n}>
        {had.map((f, i) => (
          <Att key={f.id} nth={nthOf(i, n)} a={{ ...f, file: f }} onDrop={() => onHad!(had.filter((x) => x !== f))} />
        ))}
        {files.map((a, i) => (
          <Att key={a.key} nth={nthOf(had.length + i, n)} a={a} onAgain={() => reupload(k, a.key)} onDrop={() => detach(k, a.key)} />
        ))}
      </Atts>
      <Oops>{files.find((a) => a.error)?.error}</Oops>
    </>
  )
}
