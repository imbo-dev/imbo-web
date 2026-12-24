import { Lexer, Tokenizer, type Token, type Tokens, type TokensList } from "marked"
import { addressAt } from "./links"

// The way into marked, the same file on the web and in the App (RULE-026). Whatever is in a message or a file someone sent,
// reading it comes to an end soon, with the memory there is: marks may only stand so deep in one another, and what makes
// marked go over the same words again and again is shown as it was written.

/** How many quotes, lists and runs of bold, emphasis and struck-out words stand inside one another; a mark past that is the character it is. */
const DEEP = 10
/** How many letters may be gone through for each there is, and for a text of any length. What people write takes a sixth of it at most. */
const TIMES = 25, LEAST = 600_000
/** How long reading may take in all, in milliseconds: for a text of any length, and for each letter of it. Meant for what isn't counted here. */
const LONGEST = 500, EACH = 0.001
/** Plain words are taken in pieces of so many letters: marked looks ahead from every one of them, as far as the text goes. */
const PIECE = 256, SPACES = /^ {256,}/
/** A paragraph with more of these than this is words only: before its first word is read, marked looks from each of them to its end. */
const MOST = { "[": 1000, "`": 4000 }
/** In a tag marked tries every way to share out a run of spaces, so one with this many isn't a tag. */
const GAP = /\s{320}/

/** How many marks may stand on one letter: hundreds of them reach over whoever is named above. Vietnamese has two, Hebrew and Arabic up to four. */
const STACK = 4
/** What a letter can carry: marks, and what nobody sees, which doesn't end the letter. */
const CARRIED = /[\p{M}\u00AD\u061C\u115F\u1160\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0\u{E0000}-\u{E0FFF}]{5,}/gu
/** The marks that aren't counted: nobody sees them (joiners, variants), or, in Tibetan, Burmese and Tai Tham, a letter often has more of them and they don't pile up. */
const FREE = /[^\p{M}]|[\u034F\u180B-\u180F\uFE00-\uFE0F\u{E0100}-\u{E01EF}\u0F00-\u0FFF\u1000-\u109F\uA9E0-\uA9FF\uAA60-\uAA7F\u1A20-\u1AAF]/u
/** `text` with no more than STACK marks on any letter. */
export const level = (text: string) =>
  text.replace(CARRIED, (all) => {
    let high = 0
    return [...all].filter((c) => FREE.test(c) || ++high <= STACK).join("")
  })

class Marks extends Tokenizer {
  /** How many are open around what is read now. */
  deep = 0
  /** How many letters may still be gone through, and until when. */
  left = 0
  until = 0
  /** Whether there is a run of spaces that no tag has. */
  gaps = false
  /** Where the next line of = or - is that makes a heading of the one over it, counted from the end; below 0 there is none. */
  under = 0
  /** How long the quote is that is being read, while it isn't what stands in it. */
  quote = 0
  spend(n: number) {
    if ((this.left -= n) < 0) throw new Error("read over and over")
  }
  /** Asked at every step: `space` comes first among blocks, `escape` in the words of one, and Reader has it asked in a list. */
  clock() {
    if (Date.now() > this.until) throw new Error("read for too long")
  }
  override space(src: string) {
    this.clock()
    return super.space(src)
  }
  override escape(src: string) {
    this.clock()
    return super.escape(src)
  }
  private inside<T>(go: () => T): T | undefined {
    if (this.deep === DEEP) return undefined
    this.deep++
    try {
      return go()
    } finally {
      this.deep--
    }
  }
  /** At a line without its `>` a quote puts together all that comes after and reads that again. */
  private again(src: string) {
    if (this.quote) this.spend(src.length)
  }
  override blockquote(src: string) {
    this.again(src)
    const all = this.rules.block.blockquote.exec(src), was = this.quote
    if (!all) return undefined
    this.quote = all[0].length
    try {
      return this.inside(() => super.blockquote(src))
    } finally {
      this.quote = was
    }
  }
  override list(src: string) {
    this.again(src)
    // One in another on one line: marked takes them off one by one and looks through what is left each time.
    if (this.rules.block.list.test(src)) this.spend((/^(?: {0,3}(?:[*+-]|\d{1,9}[.)]|>)[ \t]*)*/.exec(src)![0].length ** 2) / 16)
    // A quote goes on with the list it ends in. The words before the quote don't come into that, or marked has no list there and throws.
    const { state } = this.lexer, before = state.lastToken
    if (this.quote) state.lastToken = undefined
    try {
      return this.inside(() => super.list(src))
    } finally {
      if (this.quote) state.lastToken = before
    }
  }
  /** Rows are filled up to the width of the head: a table of more cells than letters is mostly made of those. */
  override table(src: string) {
    const found = this.rules.block.table.exec(src)
    if (!found) return undefined
    const cells = found[1].split("|").length * ((found[3] ?? "").split("\n").length + 1)
    const got = cells > Math.max(2500, found[0].length) ? undefined : super.table(src)
    // Lines that look like one and aren't are gone through to the end again from the next of them.
    if (!got) this.spend(found[0].length)
    return got
  }
  /** In a list marked looks for it from every line there is. */
  override lheading(src: string) {
    if (this.under >= src.length) {
      const at = src.search(/\n {0,3}(?:=+|-+) *(?:\n|$)/)
      this.under = at < 0 ? -1 : src.length - at
    }
    return this.under < 0 ? undefined : super.lheading(src)
  }
  /** For where it ends, the rest of its paragraph is gone through, mark by mark. */
  private run<T>(src: string, before: string | undefined, opens: RegExp, go: () => T): T | undefined {
    const got = this.inside(go)
    if (!got && opens.test(src) && !(src[0] === "_" && /[\p{L}\p{N}]/u.test(before ?? ""))) this.spend(src.length)
    return got
  }
  /** The words the last * and _ that can end a run were looked for in, and where those are. */
  private ends = { of: "", "*": -1, _: -1 }
  /** Whether one that can end a run comes after this one: in 「**结论：**后面」 the second ** can't, for a mark comes before it and a letter after. */
  private closes(src: string, masked: string) {
    const mark = src[0]
    if (mark !== "*" && mark !== "_") return true
    if (this.ends.of !== masked) {
      const last = (all: RegExp) => [...masked.matchAll(all)].reduce((at, m) => (m[2] && /^[^~\P{P}]|^[^~\P{S}]/u.test(m[1]) ? at : m.index + m[0].length), -1)
      this.ends = { of: masked, "*": last(/([^\s*])\*+(?=([\p{L}\p{N}])?)/gu), _: last(/([^\s_])_+(?=([\p{L}\p{N}])?)/gu) }
    }
    return this.ends[mark] > masked.length - src.length + 1
  }
  override emStrong(src: string, masked: string, before?: string) {
    if (!this.closes(src, masked)) return undefined
    return this.run(src, before, /^(?:\*+|_+)\S/, () => super.emStrong(src, masked, before))
  }
  override del(src: string, masked: string, before?: string) {
    return this.run(src, before, /^~+\S/, () => super.del(src, masked, before))
  }
  private tagged<T>(src: string, go: () => T): T | undefined {
    if (this.gaps && /^ {0,3}<[a-z/]/i.test(src)) {
      const end = src.indexOf(">"), head = end < 0 ? src : src.slice(0, end)
      this.spend(head.length)
      if (GAP.test(head)) return undefined
    }
    return go()
  }
  override html(src: string) {
    return this.tagged(src, () => super.html(src))
  }
  override tag(src: string) {
    const got = this.tagged(src, () => super.tag(src))
    // The end of <!-- and <? is looked for as far as the text goes.
    if (!got && /^<[!?]/.test(src)) this.spend(src.length)
    return got
  }
  /** The next mark or address ends it at the latest; no more than 64 letters stand before the @ of one. */
  override inlineText(src: string) {
    const gap = SPACES.exec(src)
    if (gap) return { type: "text", raw: gap[0], text: gap[0], escaped: this.lexer.state.inRawBlock } as Tokens.Text
    const from = /^(?:`+|~+|)/.exec(src)![0].length || 1, piece = src.slice(0, from + PIECE), next = piece.slice(from).search(/[\\<!\[`*~_]|http|ftp:|www\./i)
    return super.inlineText(next < 0 ? piece : piece.slice(0, from + next + 65))
  }
  /** RULE-022 in place of GFM's own bare addresses. One is taken whole, so the _ and * in it aren't emphasis. */
  override url(src: string): Tokens.Link | undefined {
    const url = addressAt(src)
    return url ? { type: "link", raw: url, href: url, title: null, text: url, tokens: [{ type: "text", raw: url, text: url, escaped: false }] } : undefined
  }
}

export class Reader extends Lexer {
  private marks: Marks
  private around = new WeakMap<Token[], number>()
  constructor() {
    const marks = new Marks()
    super({ gfm: true, breaks: true, tokenizer: marks })
    this.marks = marks
    // At every line of a list, and for every one that opens another on its line, marked takes one of these up.
    const { other } = marks.rules, asked = (is: RegExp) => ({ get: () => (marks.clock(), is) })
    marks.rules = { ...marks.rules, other: Object.create(other, { leadingSpaceTab: asked(other.leadingSpaceTab), nestedBlockMarker: asked(other.nestedBlockMarker) }) }
  }
  override lex(src: string): TokensList {
    src = level(src)
    this.marks.left = Math.max(LEAST, src.length * TIMES)
    this.marks.gaps = GAP.test(src)
    this.marks.until = Date.now() + LONGEST + src.length * EACH
    try {
      return super.lex(src)
    } catch {
      const text: Token = { type: "text", raw: src, text: src, escaped: false }
      return Object.assign([{ type: "paragraph", raw: src, text: src, tokens: [text] }], { links: {} })
    }
  }
  override blockTokens(src: string, tokens?: Token[], clipped?: boolean): TokensList {
    const { marks } = this, was = marks.quote, under = marks.under
    // It goes on in parts, one for every line without its `>`, and each time the lines that are left are copied.
    marks.spend(src.length + was / 256)
    marks.quote = 0
    marks.under = Infinity
    try {
      return super.blockTokens(src, tokens as TokensList | undefined, clipped) as TokensList
    } finally {
      marks.quote = was
      marks.under = under
    }
  }
  /** Words wait until every block is read: how deep they stand waits with them. */
  override inline(src: string, tokens: Token[] = []) {
    this.around.set(tokens, this.marks.deep)
    return super.inline(src, tokens)
  }
  override inlineTokens(src: string, tokens: Token[] = []) {
    const { marks } = this, was = marks.deep
    marks.spend(src.length)
    if (Object.entries(MOST).some(([mark, n]) => src.split(mark).length > n)) {
      tokens.push({ type: "text", raw: src, text: src, escaped: false })
      return tokens
    }
    marks.deep = this.around.get(tokens) ?? was
    try {
      return super.inlineTokens(src, tokens)
    } finally {
      marks.deep = was
    }
  }
}
