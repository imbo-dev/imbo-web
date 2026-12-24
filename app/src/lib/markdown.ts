import type { Token, Tokens } from "marked"
import { level, Reader } from "./reader"

// RULE-026: a message's text is read as Markdown when it's shown, with the same parser and options as the App. Nothing in
// it is run or fetched: HTML tags stay as written, and what the bubble draws comes from these tokens alone.

const read = new Map<string, Token[]>()
const KEPT = 400
/** Nothing but code: it is drawn by itself, without a bubble. */
export const onlyCode = (body: string) => /^\s*(```|~~~)/.test(body) && blocksOf(body).every((b) => b.type === "code" || b.type === "space")
/** How many lines of code it has. */
export const codeLines = (body: string) => blocksOf(body).reduce((n, b) => (b.type === "code" ? n + (b as Tokens.Code).text.split("\n").length : n), 0)

/**
 * The message's blocks: paragraphs, headings, lists, quotes, code, tables and rules. A line break in a paragraph stays one.
 * `names`: whom it names; each @ and name of theirs in its words is a token of its own, `mention`.
 */
export function blocksOf(body: string, names: string[] = []): Token[] {
  const key = [body, ...names].join("\n@")
  const was = read.get(key)
  if (was) return was
  let all: Token[] = new Reader().lex(body)
  if (tooMany(all)) {
    const text = level(body)
    all = [{ type: "paragraph", raw: text, text, tokens: [{ type: "text", raw: text, text, escaped: false }] }]
  }
  const now = names.length ? naming(all, names) : all
  if (read.size >= KEPT) read.delete(read.keys().next().value!)
  read.set(key, now)
  return now
}

/** Drawing more pieces than this (blocks, items, cells, lines of code, bold words…), or more items in one list, takes Safari seconds. A real 1 MB file has half as many. */
export const PIECES = 60_000
const ITEMS = 5000
function tooMany(tokens: Token[]) {
  let left = PIECES
  const fits = (list: Token[]): boolean =>
    list.every((tk) => {
      if (tk.type === "text" && !("tokens" in tk && tk.tokens)) return true
      left -= tk.type === "code" ? tk.text.split("\n").length : 1
      if (left < 0) return false
      if (tk.type === "table") return [(tk as Tokens.Table).header, ...(tk as Tokens.Table).rows].every((r) => (left -= r.length) >= 0 && r.every((x) => fits(x.tokens)))
      if (tk.type === "list") return (tk as Tokens.List).items.length <= ITEMS && fits((tk as Tokens.List).items)
      return !("tokens" in tk && tk.tokens) || fits(tk.tokens)
    })
  return !fits(tokens)
}
/** Whether it is shown as it was written: it has too much in it to draw, or reading it took too long (reader.ts). */
export function asWritten(body: string) {
  const [one, more] = blocksOf(body)
  return !more && one?.type === "paragraph" && one.tokens?.length === 1 && one.tokens[0].raw === level(body) && body.includes("\n")
}

/**
 * A message's text on one line without Markdown's marks, for a list's row or a quote: no more than `limit` letters of it.
 * Read from its start alone, so a long one costs no more than a short one.
 */
export function plain(body: string, limit = 160): string {
  const out: string[] = []
  const say = (tokens: Token[]) => {
    for (const tk of tokens) {
      if (tk.type === "space" || tk.type === "hr" || tk.type === "checkbox") continue
      const parts = tk.type === "table" ? [(tk as Tokens.Table).header, ...(tk as Tokens.Table).rows].flat() : tk.type === "list" ? (tk as Tokens.List).items : undefined
      if (parts) {
        for (const x of parts) {
          say(x.tokens)
          out.push(" ")
        }
      } else if (tk.type === "br") out.push(" ")
      else if ("tokens" in tk && tk.tokens) say(tk.tokens)
      else out.push(tk.type === "code" || tk.type === "codespan" || tk.type === "escape" || (tk.type === "image" && tk.text) ? tk.text : tk.raw)
      if (ENDS.has(tk.type) || (tk.type === "text" && "tokens" in tk)) out.push(" ")
    }
  }
  say(new Reader().lex(body.slice(0, limit * 3)))
  return [...out.join("").replace(/\s+/g, " ").trim()].slice(0, limit).join("")
}
const ENDS = new Set(["paragraph", "heading", "blockquote", "code"])
/** A mark that opens or closes code, in words whose line breaks are spaces. */
const FENCE = /(?:^| )(?:`{3,}|~{3,})[^\s`~]*(?= |$)/
/**
 * What a reply shows of what it answers. The server has the start of it on one line, which may end before its code does:
 * every second piece between the marks is code, shown as it is. A part taken from across bold words has only one side of
 * their marks: that isn't shown.
 */
export function quoted(q: { text?: string; preview?: string }) {
  const words = q.text ?? q.preview ?? "", pieces = words.includes("\n") ? [words] : words.split(FENCE)
  const said = (line: string) => (line.split("**").length % 2 ? line : line.replace("**", ""))
  return pieces.map((x, i) => (i % 2 ? x.replace(/\s+/g, " ").trim() : said(plain(x)))).filter(Boolean).join(" ")
}

/**
 * Where `text` has an @name, the way the App finds one: an @ at the start or after anything but a letter, digit, ., +,
 * - or _, then one of `names`, in any case; the longest wins, and a name ending in a letter or digit can't run on into
 * another one, - or _ (RULE-015).
 */
export function namesAt(text: string, names: string[]) {
  const all = [...new Set(names.map((n) => n.toLowerCase()))].filter(Boolean)
  const spans: [number, number][] = []
  for (const m of text.matchAll(/(?:^|[^\w.+-])@/g)) {
    const from = m.index + m[0].length
    let best = 0
    for (const n of all) {
      if (text.slice(from, from + n.length).toLowerCase() !== n) continue
      if (/[A-Za-z0-9]$/.test(n) && /^[A-Za-z0-9_-]/.test(text.slice(from + n.length))) continue
      best = Math.max(best, n.length)
    }
    if (best) spans.push([from - 1, from + best])
  }
  return spans
}

function naming(tokens: Token[], names: string[]): Token[] {
  const cell = (x: Tokens.TableCell) => ({ ...x, tokens: naming(x.tokens, names) })
  return tokens.flatMap((tk): Token[] => {
    if (tk.type === "list") return [{ ...tk, items: (tk as Tokens.List).items.map((x) => ({ ...x, tokens: naming(x.tokens, names) })) }]
    if (tk.type === "table") return [{ ...tk, header: (tk as Tokens.Table).header.map(cell), rows: (tk as Tokens.Table).rows.map((r) => r.map(cell)) }]
    if ("tokens" in tk && tk.tokens) return [{ ...tk, tokens: naming(tk.tokens, names) }]
    if (tk.type !== "text") return [tk]
    const out: Token[] = []
    let at = 0
    const words = (from: number, to: number, type: string) => to > from && out.push({ type, raw: tk.raw.slice(from, to), text: tk.raw.slice(from, to) })
    for (const [from, to] of namesAt(tk.raw, names)) {
      words(at, from, "text")
      words(from, to, "mention")
      at = to
    }
    words(at, tk.raw.length, "text")
    return at ? out : [tk]
  })
}

export const isDiff = (lang?: string) => /^(diff|patch)\b/i.test(lang?.trim() ?? "")
