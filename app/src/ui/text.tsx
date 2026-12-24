/** @jsxImportSource react */
import { Fragment, memo, useEffect, useState, type ReactNode } from "react"
import { Check } from "lucide-react"
import type { Token, Tokens } from "marked"
import { blocksOf, isDiff, PIECES } from "@/lib/markdown"
import { address, elsewhere, inviteIn, opens } from "@/lib/opens"
import type { Run } from "@/lib/highlight"
import { t } from "@/i18n"
import { readable } from "@/lib/visible"
import { Copied } from "./bits"
import { I } from "./icons"
import { copy } from "./state"

// A message's words, read as Markdown (RULE-026) and drawn with the bubble's own styles (styles/parts.css). A picture
// written in Markdown isn't fetched: it is a link named by what describes it. The words are drawn by `marked` and `Said`
// alone, which write out what turns them around, so this file makes its elements with React's own (ui/jsx has another way).

/** `mark`: what is being looked for, in lower case. `gap`: room at the very end for the time, which stands on the last line. */
/** `folded`: only the start of it is seen. The Tab key passes by what is in it: come to further down, that would scroll "Show more" away. */
type Look = { mark?: string; gap?: boolean; folded?: boolean }

const marked = (raw: string, mark?: string): ReactNode => {
  const text = readable(raw)
  if (!mark || !text.toLowerCase().includes(mark)) return text
  const out: ReactNode[] = [], hay = text.toLowerCase()
  let at = 0
  for (let i = hay.indexOf(mark); i >= 0; i = hay.indexOf(mark, at)) {
    out.push(text.slice(at, i), <mark key={i}>{text.slice(i, i + mark.length)}</mark>)
    at = i + mark.length
  }
  out.push(text.slice(at))
  return out
}
/** What a link's words say, for where it goes to be held against. */
const saidBy = (tokens: Token[]): string => tokens.map((tk) => ("tokens" in tk && tk.tokens ? saidBy(tk.tokens) : tk.type === "escape" || tk.type === "codespan" ? tk.text : tk.raw)).join("")

function inline(tokens: Token[] = [], look: Look, inLink = false): ReactNode[] {
  const { mark } = look
  const drawn = tokens.map((tk, i): ReactNode => {
    switch (tk.type) {
      case "text": {
        // As written: marked's `text` has &#35; turned into # by now.
        const text = "tokens" in tk && tk.tokens ? inline(tk.tokens, look, inLink) : marked(tk.raw, mark)
        return typeof text === "string" ? text : <Fragment key={i}>{text}</Fragment>
      }
      case "escape":
        return <Fragment key={i}>{marked(tk.text, mark)}</Fragment>
      case "br":
        // The parser takes the next line's indent into the break.
        return "\n" + tk.raw.slice(tk.raw.indexOf("\n") + 1)
      case "strong":
        return <b key={i}>{inline(tk.tokens, look, inLink)}</b>
      case "em":
        return <Fragment key={i}>{inline(tk.tokens, look, inLink)}</Fragment>
      case "del":
        return <del key={i}>{inline(tk.tokens, look, inLink)}</del>
      case "mention":
        return (
          <span key={i} className="at">
            {marked(tk.raw, mark)}
          </span>
        )
      case "checkbox":
        return null
      case "codespan":
        return <code key={i}>{marked(tk.text, mark)}</code>
      case "link":
      case "image": {
        const { href } = tk as Tokens.Link | Tokens.Image, url = opens(href)
        if (!url) return marked(tk.raw, mark)
        const text = tk.type === "image" ? marked(tk.text || href, mark) : inline(tk.tokens, look, true)
        if (inLink) return <Fragment key={i}>{text}</Fragment>
        // Where it goes is told over it, and beside it when its words are another address: a phone has nothing to hover with.
        const said = tk.type === "image" ? tk.text || href : saidBy(tk.tokens ?? []), other = elsewhere(said, url), code = inviteIn(url)
        return (
          <Fragment key={i}>
            <a href={code ? `/i/${code}` : url.href} target={url.protocol === "mailto:" ? undefined : "_blank"} rel="noreferrer noopener" title={address(said, url)} className="focus-ring" tabIndex={look.folded ? -1 : undefined}>
              {text}
            </a>
            {other && <span className="t-goes"> → {other}</span>}
          </Fragment>
        )
      }
    }
    return <Fragment key={i}>{marked(tk.raw, mark)}</Fragment>
  })
  // Words and breaks in a row are one text: Safari takes seconds over thousands of short ones side by side.
  const out: ReactNode[] = []
  for (const x of drawn) {
    const last = out.at(-1)
    if (typeof x === "string" && typeof last === "string") out[out.length - 1] = last + x
    else out.push(x)
  }
  return out
}

const PAINT: Partial<Record<string, string>> = { keyword: "k", string: "s", number: "n", title: "t", type: "t", comment: "c", strong: "" }
/** The colors come with a file of their own the first time there is code to color. */
function useRuns(code: string, lang?: string) {
  const [runs, setRuns] = useState<Run[]>([{ text: code }])
  useEffect(() => {
    let on = true
    if (!lang) setRuns([{ text: code }])
    else void import("@/lib/highlight").then((h) => { const runs = h.runsOf(code, lang); if (on) setRuns(runs.length > PIECES ? [{ text: code }] : runs) }, () => undefined)
    return () => void (on = false)
  }, [code, lang])
  return runs
}
/** The runs cut into lines; a file with too many of them stays in one piece. */
const linesOf = (runs: Run[]) => {
  const lines: Run[][] = [[]]
  for (const r of runs)
    r.text.split("\n").forEach((text, i) => {
      if (i) lines.push([])
      if (text) lines.at(-1)!.push({ ...r, text })
    })
  return lines.length > PIECES ? [runs] : lines
}
export function Code({ code, lang, mark, folded }: { code: string; lang?: string } & Look) {
  const [name = "", file] = lang?.trim().split(/\s+/) ?? []
  const diff = isDiff(lang), k = `code:${code}`
  const lines = linesOf(useRuns(readable(code), lang)), whole = lines.length === 1 && code.includes("\n")
  return (
    <div className="code">
      <header>
        {readable(file ?? name)}
        <button type="button" className="focus-ring" tabIndex={folded ? -1 : undefined} aria-label={t("Copy code")} title={t("Copy code")} onClick={(e) => (e.stopPropagation(), copy(k, code))}>
          <Copied k={k} size={13} />
        </button>
      </header>
      <pre tabIndex={folded ? -1 : 0}>
        {lines.map((line, i) => (
          <span key={i} className={whole ? "is-whole" : diff ? ({ "-": "del", "+": "add" }[line[0]?.text[0] ?? ""] ?? "") : ""}>
            {line.map((r, j) => (r.paint && PAINT[r.paint] ? <span key={j} className={PAINT[r.paint]}>{marked(r.text, mark)}</span> : <Fragment key={j}>{marked(r.text, mark)}</Fragment>))}
            {"\n"}
          </span>
        ))}
      </pre>
    </div>
  )
}

const gapEnd = <i className="t-gap" />
function blocks(tokens: Token[], look: Look): ReactNode[] {
  const list = tokens.filter((tk) => tk.type !== "space")
  return list.map((tk, i) => {
    const gap = look.gap && i === list.length - 1
    switch (tk.type) {
      case "heading": {
        const H = `h${Math.min(tk.depth, 3)}` as "h1" | "h2" | "h3"
        return <H key={i}>{inline(tk.tokens, look)}</H>
      }
      case "code":
        return <Code key={i} code={tk.text} lang={tk.lang} mark={look.mark} folded={look.folded} />
      case "blockquote":
        return <blockquote key={i}>{blocks(tk.tokens ?? [], { ...look, gap: false })}</blockquote>
      case "hr":
        return <hr key={i} />
      case "list":
        return <List key={i} list={tk as Tokens.List} look={{ ...look, gap }} />
      case "table": {
        const { header, rows, align } = tk as Tokens.Table
        const cell = (x: Tokens.TableCell, j: number, H: "th" | "td") => (
          <H key={j} style={align[j] ? { textAlign: align[j] } : undefined}>
            {inline(x.tokens, look)}
          </H>
        )
        return (
          <div key={i} className="t-scroll" tabIndex={look.folded ? -1 : 0}>
            <table>
              <thead>
                <tr>{header.map((x, j) => cell(x, j, "th"))}</tr>
              </thead>
              <tbody>
                {rows.map((r, n) => (
                  <tr key={n}>{r.map((x, j) => cell(x, j, "td"))}</tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }
    }
    // A paragraph; and what isn't Markdown the page draws (an HTML tag) as it was written.
    return (
      <p key={i}>
        {"tokens" in tk && tk.tokens ? inline(tk.tokens, look) : marked(tk.raw.replace(/\n+$/, ""), look.mark)}
        {gap && gapEnd}
      </p>
    )
  })
}
function List({ list, look }: { list: Tokens.List; look: Look }) {
  const tasks = list.items.some((x) => x.task)
  const items = list.items.map((x, i) => {
    const gap = look.gap && i === list.items.length - 1
    // A tight item's words are a line of text; anything else in it is a block of its own.
    const plain = x.tokens.filter((tk) => tk.type !== "space" && tk.type !== "checkbox")
    const words = plain.map((tk, j) =>
      tk.type === "text" || (tk.type === "paragraph" && plain.length === 1) ? <Fragment key={j}>{"tokens" in tk && tk.tokens ? inline(tk.tokens, look) : marked(tk.raw, look.mark)}</Fragment> : <Fragment key={j}>{blocks([tk], { ...look, gap: false })}</Fragment>,
    )
    return (
      <li key={i} className={x.checked ? "is-on" : undefined}>
        {tasks && <b>{x.checked && <I of={Check} size={12} w={3} />}</b>}
        {tasks ? <span>{words}</span> : words}
        {gap && gapEnd}
      </li>
    )
  })
  return list.ordered ? <ol start={list.start || 1}>{items}</ol> : <ul className={tasks ? "todo" : undefined}>{items}</ul>
}

/** A line of what someone said, or the start of it, where it isn't drawn as a message: in a list, over a reply. */
export const Said = ({ children }: { children: string }) => <>{readable(children)}</>

/** `names`: whom it names, so each @ of theirs stands out. */
export const Text = memo(function Text({ body, names, ...look }: { body: string; names?: string[] } & Look) {
  return <>{blocks(blocksOf(body, names), look)}</>
}, (a, b) => a.body === b.body && a.mark === b.mark && a.gap === b.gap && a.folded === b.folded && a.names?.join() === b.names?.join())
/** Whether the time can stand on its last line: it ends in words, not in code, a table or a rule. */
export function endsInWords(body: string, names?: string[]) {
  const last = blocksOf(body, names).findLast((tk) => tk.type !== "space")
  if (last?.type === "list") {
    const x = (last as Tokens.List).items.at(-1)?.tokens.filter((tk) => tk.type !== "space" && tk.type !== "checkbox")
    return x?.length === 1 && (x[0].type === "text" || x[0].type === "paragraph")
  }
  return !!last && !["heading", "code", "blockquote", "hr", "table"].includes(last.type)
}
