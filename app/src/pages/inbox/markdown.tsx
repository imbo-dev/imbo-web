import { Fragment, memo, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react"
import { Square, SquareCheck } from "lucide-react"
import { Lexer, Tokenizer, type MarkedToken, type Token, type Tokens } from "marked"
import { t } from "@/i18n"
import { cn } from "@/lib/cn"
import { langOf } from "@/lib/format"
import { addressAt } from "@/lib/links"

// A message's text as Markdown, the same as in the App. marked only reads the text into tokens (GFM, a line break
// wherever the text has one); this file draws each token as an element, so nothing in a message is ever parsed as
// HTML: a tag shows as written, and a link or an image opens only an http:// or https:// address. Text with no Markdown
// in it shows as plain text does: the same lines, its spaces kept, one line's space where it has a blank line.

/**
 * RULE-022 in place of marked's own bare addresses: an http:// or https:// address is one link from end to end, so a
 * `_` or `*` in it starts no emphasis; www. and bare email addresses stay text. A Lexer ties itself to its tokenizer, so
 * each one gets a new one.
 */
class Addresses extends Tokenizer {
  url(src: string): Tokens.Link | undefined {
    const url = addressAt(src)
    return url ? { type: "link", raw: url, href: url, title: null, text: url, tokens: [{ type: "text", raw: url, text: url }] } : undefined
  }
}

const lex = (body: string) => Lexer.lex(body, { gfm: true, breaks: true, tokenizer: new Addresses() })

type Lowlight = (typeof import("@/lib/highlight"))["lowlight"]
let lowlight: Lowlight | undefined
let loading: Promise<Lowlight> | undefined
/** highlight.js's common languages, a file of their own: fetched once, when a code block first names its language. */
const load = () => (loading ??= import("@/lib/highlight").then((m) => (lowlight = m.lowlight)))

/** lowlight's tree as spans under highlight.js's class names, which index.css gives the brand's syntax colors. */
const paint = (nodes: ReturnType<Lowlight["highlight"]>["children"]): ReactNode[] =>
  nodes.map((n, i) =>
    n.type === "element" ? (
      <span key={i} className={(n.properties.className as string[]).join(" ")}>
        {paint(n.children)}
      </span>
    ) : n.type === "text" ? (
      n.value
    ) : null
  )

/**
 * For a block that scrolls sideways when it is too wide. While it does, it takes keyboard focus under `name`, so the
 * arrow keys scroll it; while it fits, the Tab key doesn't stop on it.
 */
function useSideScroll<T extends HTMLElement>(name: string) {
  const ref = useRef<T>(null)
  const [scrolls, setScrolls] = useState(false)
  useEffect(() => {
    const el = ref.current!
    const sized = new ResizeObserver(() => setScrolls(el.scrollWidth > el.clientWidth))
    sized.observe(el)
    return () => sized.disconnect()
  }, [])
  // `data-hscroll`: what the page probe reads, so it doesn't report a block made to scroll sideways as overflowing.
  return { ref, ...(scrolls && { tabIndex: 0, role: "region" as const, "aria-label": name, "data-hscroll": "intended" }) }
}

/**
 * A code block: the code type on the sunken surface, the same colors on either side, never wrapped. When the fence
 * names a language highlight.js knows, by name or alias, its words take their colors once lowlight is here; before
 * that, and with no language or one it doesn't know, the code is plain. The colors change no size.
 */
function Code({ text, lang, right }: { text: string; lang?: string; right: boolean }) {
  const region = useSideScroll<HTMLPreElement>(t("Code block"))
  // The first word after the fence is the language: "ts", "rust title=main.rs".
  const name = lang?.split(/\s/)[0]
  const [low, setLow] = useState(lowlight)
  useEffect(() => {
    // Not fetched, as when offline: the code stays plain.
    if (name && !low) void load().then(setLow, () => {})
  }, [name, low])
  const tree = useMemo(() => (name && low?.registered(name) ? low.highlight(name, text) : undefined), [low, name, text])
  return (
    // The focus ring goes inside the block, its own width in from the edge: around the block or on its edge, on my
    // side, it would run into the bubble, which is the ring's color.
    <pre
      {...region}
      className={cn(
        "scroll-x focus-ring rounded-sm bg-muted px-3 py-2 font-(family-name:--semantic-typography-code-font-family) text-code whitespace-pre text-foreground [--focus-ring-offset:calc(var(--focus-ring-width)*-2)]",
        // Others' bubbles are the sunken surface too: a hairline marks the block's edge there.
        !right && "border-(length:--semantic-layout-hairline) border-input"
      )}
    >
      <code className="font-[family-name:inherit]">{tree ? paint(tree.children) : text}</code>
    </pre>
  )
}

const ALIGN = { left: "text-left", center: "text-center", right: "text-right" }
/** border.strong: border.subtle is the color of the bubble itself. */
const CELL = "border-(length:--semantic-layout-hairline) border-input px-2 py-1"

/** A table keeps each cell on one line and scrolls sideways when that is wider than the bubble. */
function Table({ table, right }: { table: Tokens.Table; right: boolean }) {
  const region = useSideScroll<HTMLDivElement>(t("Table"))
  const align = (cell: Tokens.TableCell) => (cell.align ? ALIGN[cell.align] : "text-start")
  return (
    <div {...region} className="scroll-x focus-ring [--focus-ring-color:currentColor]">
      <table className="border-collapse whitespace-pre">
        <thead>
          <tr>
            {table.header.map((cell, i) => (
              <th key={i} scope="col" className={cn(CELL, "font-semibold", align(cell))}>
                {inline(cell.tokens, right)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, i) => (
                <td key={i} className={cn(CELL, align(cell))}>
                  {inline(cell.tokens, right)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** A task list item's box, read-only: an icon where the bullet would be. */
function Box({ checked }: { checked: boolean }) {
  const Icon = checked ? SquareCheck : Square
  return <Icon size={16} role="img" aria-label={checked ? t("Done") : t("Not done")} className="-ms-5 me-1 inline-block align-text-bottom" />
}

/** Text and its marks. `inLink`: already inside a link, where an image is its description and no second link. */
function inline(tokens: Token[], right: boolean, inLink = false): ReactNode[] {
  return tokens.map((token, i) => {
    const tok = token as MarkedToken
    switch (tok.type) {
      case "text":
        // As written: marked's `text` has &#35; turned into # by now, and nothing else on this page reads it that way.
        return tok.raw
      case "escape":
        return tok.text
      case "br":
        // marked takes the next line's indent into the break; it is shown, so an indented line stays indented.
        return (
          <Fragment key={i}>
            <br />
            {tok.raw.slice(tok.raw.indexOf("\n") + 1)}
          </Fragment>
        )
      case "strong":
        return (
          <strong key={i} className="font-semibold">
            {inline(tok.tokens, right, inLink)}
          </strong>
        )
      case "em":
        return <em key={i}>{inline(tok.tokens, right, inLink)}</em>
      case "del":
        return <del key={i}>{inline(tok.tokens, right, inLink)}</del>
      case "codespan":
        return (
          // A layer of the text's own color, faint, which shows on every bubble: others' bubbles are the sunken surface
          // itself, and on my side that surface is the bubble's opposite.
          <code
            key={i}
            className="rounded-sm bg-[color-mix(in_oklab,currentColor_calc(var(--semantic-state-focus-opacity)*100%),transparent)] px-1 py-0.5 font-(family-name:--semantic-typography-code-font-family) text-code"
          >
            {tok.text}
          </code>
        )
      case "checkbox":
        return <Box key={i} checked={tok.checked} />
      case "link":
      case "image": {
        // Any other kind of address, javascript: or a path on this site, leaves the whole link as written.
        if (!/^https?:\/\//i.test(tok.href)) return tok.raw
        // An image is never loaded: it is a link to it, under its description, or its address when it has none.
        const text = tok.type === "link" ? inline(tok.tokens, right, true) : tok.text || tok.href
        if (inLink) return <Fragment key={i}>{text}</Fragment>
        return (
          <a
            key={i}
            href={tok.href}
            target="_blank"
            rel="noopener noreferrer"
            className={cn("focus-ring rounded-sm underline underline-offset-4", right ? "text-(--semantic-color-text-link-on-action)" : "text-(--semantic-color-text-link)")}
          >
            {text}
          </a>
        )
      }
      default:
        // An HTML tag, and anything else there is no drawing for: as written.
        return tok.raw
    }
  })
}

/** One line of body text between the blocks in an element (index.css). */
const APART = "space-y-(--md-gap)"

/** The last block that isn't blank space. */
const lastBlock = (tokens: Token[]) => tokens.findLastIndex((x) => x.type !== "space")

/** Whether the text ends in a run of words a line can carry on from: not a code block, a table, a rule or a checkbox. */
function endsInWords(tokens: Token[]): boolean {
  const tok = tokens[lastBlock(tokens)] as MarkedToken | undefined
  if (!tok) return false
  if (tok.type === "blockquote") return endsInWords(tok.tokens)
  if (tok.type === "list") return endsInWords(tok.items.at(-1)?.tokens ?? [])
  return !["code", "table", "hr", "checkbox"].includes(tok.type)
}

/** Whether `body` drawn as Markdown ends in words, so something can follow on its last line (`tail` in Markdown). */
export const endsInline = (body: string) => endsInWords(lex(body))

/**
 * Blocks, one under another; the element they go in sets how far apart. `tail` goes at the end of the last one, after
 * its last word; it ends in words (endsInWords).
 */
function blocks(tokens: Token[], right: boolean, tail?: ReactNode): ReactNode[] {
  const last = lastBlock(tokens)
  return tokens.map((token, i) => {
    const tok = token as MarkedToken
    const end = i === last ? tail : undefined
    switch (tok.type) {
      case "space":
        return null
      case "paragraph":
        return (
          <p key={i}>
            {inline(tok.tokens, right)}
            {end}
          </p>
        )
      case "text":
        // In a list with no blank lines an item's text is no paragraph: it runs on in the item.
        return (
          <Fragment key={i}>
            {tok.tokens ? inline(tok.tokens, right) : tok.raw}
            {end}
          </Fragment>
        )
      case "checkbox":
        return <Box key={i} checked={tok.checked} />
      case "heading": {
        // A little larger than the text at most: these are headings in a message, not on the page.
        const H = `h${tok.depth}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6"
        return (
          <H key={i} className={cn("font-semibold", tok.depth === 1 && "text-body-large")}>
            {inline(tok.tokens, right)}
            {end}
          </H>
        )
      }
      case "code":
        return <Code key={i} text={tok.text} lang={tok.lang} right={right} />
      case "blockquote":
        return (
          // The secondary text color is made for the page's surfaces; on my side the quote keeps the bubble's.
          <blockquote key={i} className={cn(APART, "border-s-2 border-input ps-3", !right && "text-muted-foreground")}>
            {blocks(tok.tokens, right, end)}
          </blockquote>
        )
      case "list": {
        const items = tok.items.map((item, j) => (
          <li key={j} className={cn(item.task && "list-none", item.loose && APART)}>
            {blocks(item.tokens, right, j === tok.items.length - 1 ? end : undefined)}
          </li>
        ))
        if (!tok.ordered)
          return (
            <ul key={i} className={cn("list-disc ps-5", tok.loose && APART)}>
              {items}
            </ul>
          )
        const start = Number(tok.start)
        return (
          // Room for the widest number and its ". ", in a font where every character is as wide as the next.
          <ol key={i} start={start} style={{ paddingInlineStart: `${String(start + items.length - 1).length + 2}ch` }} className={cn("list-decimal", tok.loose && APART)}>
            {items}
          </ol>
        )
      }
      case "table":
        return <Table key={i} table={tok} right={right} />
      case "hr":
        return <hr key={i} className="border-t-(length:--semantic-layout-hairline) border-input" />
      default:
        // An HTML block, a link's definition, and anything else there is no drawing for: as written.
        return (
          <p key={i}>
            {tok.raw.trimEnd()}
            {end}
          </p>
        )
    }
  })
}

/**
 * `right`: on my side, in the primary color, where links and inline code take the colors made for it. `tail`: drawn
 * after the last word when the text ends in words (endsInline). Anything else goes on the element that holds all of
 * the text.
 */
export const Markdown = memo(function Markdown({ body, right, tail, ...rest }: { body: string; right: boolean; tail?: ReactNode } & Omit<ComponentProps<"div">, "children">) {
  const tokens = useMemo(() => lex(body), [body])
  return (
    <div {...rest} lang={langOf(body)} className={cn("md text-body whitespace-pre-wrap wrap-anywhere", APART)}>
      {blocks(tokens, right, endsInWords(tokens) ? tail : undefined)}
    </div>
  )
})
