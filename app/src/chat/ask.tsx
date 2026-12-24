import { useCallback, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react"
import { CircleCheck, CircleX, Clock } from "lucide-react"
import type { Ask as Asked, MyAgent } from "@/data/contract"
import { answerAsk } from "@/data/store"
import { t } from "@/i18n"
import { widthOf } from "@/lib/chars"
import { YesNo } from "@/ui/bits"
import { I } from "@/ui/icons"
import { attempt } from "@/ui/state"

// What a session asks before it does it (prototype/parts/8-message.js): a command to run, files to change, or a few words.
// Answered on the card, which then says in a line what came of it;
// a card again, without keys, while its tool wants the answer in its own window all the same.

/** A command or a list this long shows its start until all of it is asked for. */
const LINES = 8
/** What is said along with it shows this many lines until all of it is asked for. */
const SAID = 4
const FILES = 6
/** Where a file is: what doesn't fit goes from the folders at its start. The one it is in and its name always show, as there can be the same name in two. */
function Path({ of }: { of: string }) {
  const end = /[^\\/]*[\\/]?[^\\/]*$/.exec(of)![0]
  return (
    <span className="nod-path" title={of} style={{ "--end": `${widthOf(end)}ch` } as CSSProperties}>
      <span>{of.slice(0, -end.length)}</span>
      {end}
    </span>
  )
}
const countOf = (a: Asked) => (a.content.files?.length ?? 0) + (a.content.more ?? 0)

const More = ({ open, label, hidden, onClick }: { open: boolean; label: string; hidden?: boolean; onClick: () => void }) => (
  <button type="button" className="nod-more focus-ring" aria-expanded={open} hidden={hidden} onClick={onClick}>
    {label}
  </button>
)

/**
 * A command's lines. A browser would also break them after a slash or a dash, and `rm -rf /tmp/x` could end in a slash:
 * only a space takes a word to the next line, and one longer than that is cut where the line ends. What goes on is set in by four, more than a line of its own would be.
 */
const Lines = ({ of }: { of: string[] }) =>
  of.map((l, i) => (
    <span key={i} className="cmd-l">
      {l.split(/(\s+)/).map((w, n) => (/^\s*$/.test(w) ? w : <span key={n} className={n || w.length < 20 ? "cmd-w" : "cmd-w is-first"}>{w}</span>))}
      {i < of.length - 1 && "\n"}
    </span>
  ))
/** What a card asks for may be folded, and isn't allowed before all of it was shown: what hears whether it is, and what the keys get for it. */
export function useFolded() {
  const [all, setAll] = useState<Record<string, boolean>>({}), id = useId(), folded = Object.values(all).includes(true)
  const onFold = useCallback((what: string, is: boolean) => setAll((x) => ({ ...x, [what]: is })), [])
  // Not there before it is known, or it would open as the card comes.
  const why = Object.keys(all).length > 0 && (
    <div className={`nod-why ${folded ? "is-open" : ""}`} inert={!folded}>
      <small id={id}>{t("There's more. Show it all before allowing it.")}</small>
    </div>
  )
  return [onFold, { off: folded ? id : undefined, why }] as const
}
type Folds = { onFold?: (what: string, folded: boolean) => void }

/**
 * A command (`code`), or what is said with it. What makes it long is the lines it takes here, so they are counted again
 * when it gets wider or narrower. `lines`: how many show before it is asked for in full.
 */
export function Long({ text, code, lines = LINES, onFold }: { text: string; code?: boolean; lines?: number } & Folds) {
  const Box = code ? "pre" : "p", what = code ? "command" : "words"
  const box = useRef<HTMLSpanElement>(null), [long, setLong] = useState<boolean>(), [all, setAll] = useState(false)
  useLayoutEffect(() => {
    const el = box.current!, count = () => el.scrollHeight > (lines + 0.5) * parseFloat(getComputedStyle(el).lineHeight), key = el.nextElementSibling as HTMLElement
    const is = count()
    // Folded at once and not only when it is drawn again: what the messages over the card make room for is measured right after this.
    if (is && !all && key.hidden) (el.style.maxHeight = `${lines}lh`), (key.hidden = false)
    setLong(is)
    const watch = new ResizeObserver(() => setLong(count()))
    watch.observe(el)
    return () => watch.disconnect()
  }, [text, lines, all])
  useLayoutEffect(() => {
    if (long !== undefined) onFold?.(what, long && !all)
  }, [long, all, onFold, what])
  return (
    <Box className={code ? undefined : "is-text"} data-grow={long ? String(all) : undefined}>
      <span ref={box} className="cmd" style={long && !all ? { maxHeight: `${lines}lh` } : undefined}>
        {code ? <Lines of={text.split("\n")} /> : text}
      </span>
      <More open={all} label={all ? t("Show less") : t("Show all|lines")} hidden={!long} onClick={() => setAll(!all)} />
    </Box>
  )
}
function Edits({ files, more = 0, onFold }: { files: NonNullable<Asked["content"]["files"]>; more?: number } & Folds) {
  const [all, setAll] = useState(false), long = files.length > FILES
  useLayoutEffect(() => onFold?.("files", long && !all), [long, all, onFold])
  return (
    <ul data-grow={long ? String(all) : undefined}>
      {(all ? files : files.slice(0, FILES)).map((f, i) => (
        <li key={i}>
          <Path of={f.path} />
          {f.added !== undefined && <i className="p">+{f.added}</i>}
          {!!f.removed && <i className="m">−{f.removed}</i>}
        </li>
      ))}
      {long && (
        <li>
          <More open={all} label={all ? t("Show less") : t("Show all {n} files", { n: files.length })} onClick={() => setAll(!all)} />
        </li>
      )}
      {more > 0 && (
        <li>
          <small>{more === 1 ? t("and 1 more file") : t("and {n} more files", { n: more })}</small>
        </li>
      )}
    </ul>
  )
}

/** Who asks, and what for. Its words can be 15,000 characters: folded, they can't push the command and the keys out of sight. Reading them isn't what the answer turns on, so they don't hold the keys back. */
const Asks = ({ a, x, title, onFold }: { a: Asked; x?: MyAgent; title: string } & Folds) => (
  <>
    <header>
      <b>{title}</b>
      <small>{[x?.project?.name, x?.device_name].filter(Boolean).join(" · ")}</small>
    </header>
    {!!a.content.command && <Long code text={a.content.command} onFold={onFold} />}
    {!!a.content.files?.length && <Edits files={a.content.files} more={a.content.more} onFold={onFold} />}
    {!!a.content.text && <Long text={a.content.text} lines={SAID} />}
  </>
)

function Open({ a, x }: { a: Asked; x?: MyAgent }) {
  const [busy, setBusy] = useState(false), n = countOf(a), [onFold, held] = useFolded()
  const answer = async (allow: boolean) => {
    setBusy(true)
    await attempt(() => answerAsk(a.id, allow))
    setBusy(false)
  }
  return (
    <div className="nod notice is-info is-in" key="open">
      <Asks a={a} x={x} title={a.about === "command" ? t("Wants to run a command") : a.about === "edit" ? (n === 1 ? t("Wants to change 1 file") : t("Wants to change {n} files", { n })) : t("Has something to ask")} onFold={onFold} />
      {!!a.content.why && <Long text={a.content.why} lines={SAID} />}
      {a.partial && <p className="is-warn">{t("Too long to show it all here. Read it on the computer before allowing it.")}</p>}
      <footer>
        <YesNo yes={t("Allow")} no={t("Don't allow")} busy={busy} only={a.partial ? "no" : undefined} {...held} onYes={() => void answer(true)} onNo={() => void answer(false)} />
      </footer>
    </div>
  )
}

/** Its tool asks the same again in its own window, and only takes the answer there. */
const There = ({ a, x }: { a: Asked; x?: MyAgent }) => (
  <div className="nod notice is-warning is-in" key="there">
    <Asks a={a} x={x} title={t("Needs your OK at the computer")} />
    <p>{t("This time it only takes an answer in its own window.")}</p>
  </div>
)

function Done({ a }: { a: Asked }) {
  const first = a.content.command?.split("\n")[0], n = countOf(a)
  return (
    <div className="nod is-done" key="done">
      <I of={!a.answered_at ? Clock : a.allow ? CircleCheck : CircleX} size={16} />
      <span>
        {!a.answered_at ? t("Nobody answered in time: ") : a.allow ? t("You allowed: ") : t("You didn't allow: ")}
        {first !== undefined ? (
          <code title={first}>
            {first}
            {a.content.command !== first && "…"}
          </code>
        ) : a.about === "edit" ? (
          n === 1 ? t("change 1 file") : t("change {n} files", { n })
        ) : (
          a.content.text
        )}
        {a.answered_at && !a.allow && t(". Tell it what to do instead")}
      </span>
    </div>
  )
}

/** `there`: over here, and now it waits for the same at the computer (lib/there.ts). */
export const Ask = ({ a, x, there }: { a: Asked; x?: MyAgent; there?: boolean }) => (there ? <There a={a} x={x} /> : a.answered_at || a.ended_at ? <Done a={a} /> : <Open a={a} x={x} />)
