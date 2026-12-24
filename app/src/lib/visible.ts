// Characters nobody can see, and ones that turn the rest of the line around: written out, so what is on screen is
// what is really there. The same two steps as the command line's `visible` and `unseen` (imbo/src/adapters/mod.rs),
// kept in step with them.

/** Can't be seen on its own, or turns what follows around. Line breaks and tabs can. */
function unseen(c: string) {
  const n = c.codePointAt(0)!
  if (c === "\n" || c === "\t") return false
  if (n === 0xad || n === 0x61c || n === 0x115f || n === 0x1160 || n === 0x180e) return true
  if (n === 0x200b || n === 0x200e || n === 0x200f) return true
  if (n >= 0x2028 && n <= 0x202e) return true
  if (n >= 0x2060 && n <= 0x206f) return true
  if (n === 0x3164 || n === 0xfeff || n === 0xffa0) return true
  if (n >= 0xe0000 && n <= 0xe007f) return true
  return n < 0x20 || (n >= 0x7f && n <= 0x9f)
}
const ascii = (c?: string) => c === undefined || c.codePointAt(0)! < 0x80
const mark = (c: string) => `⟨U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}⟩`

/**
 * Written out, every character of `text` that can't be seen or that turns the rest around: for a name, a file name, a
 * command, a question or a note, which someone reads to tell one thing from another, or to allow it.
 */
export function visible(text: string): string {
  if (!/[\p{Cc}\p{Cf}\u00AD\u115F\u1160\u180E\u200B\u2028-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0]/u.test(text)) return text
  const all = Array.from(text)
  const flag = inFlag(all)
  return all
    .map((c, i) => {
      // Emoji and several scripts are written with the joiners; next to an ASCII character they join nothing.
      const joinsNothing = (c === "\u200C" || c === "\u200D") && (ascii(all[i - 1]) || ascii(all[i + 1]))
      return (unseen(c) || joinsNothing) && !flag[i] ? mark(c) : c
    })
    .join("")
}

/**
 * Which characters belong to a flag — 🏴 and the tag letters that say which one, up to the tag that ends it
 * (🏴󠁧󠁢󠁥󠁮󠁧󠁿, 🏴󠁧󠁢󠁳󠁣󠁴󠁿). The same tags anywhere else hide text, and are written out.
 */
function inFlag(all: string[]): boolean[] {
  const keep = all.map(() => false)
  const tag = (c?: string) => c !== undefined && c >= "\u{E0020}" && c <= "\u{E007E}"
  for (let i = 0; i < all.length; i++) {
    if (all[i] !== "\u{1F3F4}") continue
    let end = i + 1
    while (tag(all[end])) end++
    if (end === i + 1 || all[end] !== "\u{E007F}") continue
    for (let n = i; n <= end; n++) keep[n] = true
    i = end
  }
  return keep
}

/** What someone reads to tell one thing from another, or to allow it: all of it written out. */
const NAMED = new Set(["name", "title", "path", "from_name", "device_name", "tool_title", "project_name", "folder", "question", "command", "task", "note", "answer", "why", "reason", "text", "preview", "label", "email"])
/** Their own writing, where only what turns the rest around is written out. */
const WRITTEN = new Set(["body"])

/**
 * Everything that came from outside, with the characters nobody can see written out: names, file names, commands,
 * questions and notes in full (`visible`), what someone wrote in a message only where it turns the rest around
 * (`readable`). Walks what the server and the made-up data both hand over, so neither gets to the screen unread.
 */
export function shown<T>(from: T): T {
  if (typeof from === "string") return from as T
  if (!from || typeof from !== "object") return from
  if (Array.isArray(from)) {
    from.forEach((x, i) => (from[i] = shown(x)))
    return from
  }
  for (const [k, v] of Object.entries(from)) {
    if (typeof v === "string") {
      if (NAMED.has(k)) (from as Record<string, unknown>)[k] = visible(v)
      else if (WRITTEN.has(k)) (from as Record<string, unknown>)[k] = readable(v)
    } else shown(v)
  }
  return from
}

/** Only what turns the rest around, and control characters: for a message body, where the rest is someone's own writing. */
export function readable(text: string): string {
  return Array.from(text)
    .map((c) => {
      const n = c.codePointAt(0)!
      const turns = (n >= 0x202a && n <= 0x202e) || (n >= 0x2066 && n <= 0x2069) || n === 0x200e || n === 0x200f || n === 0x61c
      const control = c !== "\n" && c !== "\t" && (n < 0x20 || (n >= 0x7f && n <= 0x9f))
      return turns || control ? mark(c) : c
    })
    .join("")
}
