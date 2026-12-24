/** The words that are selected. Firefox says there are none when a pointer selected them on a page that can't be selected around them. */
export const wordsIn = (sel: Selection) => sel.toString() || sel.getRangeAt(0).toString()

/** What a line starts with that isn't drawn as text, the address of a link, and the marks around words. */
const MARKS = /^[ \t]*(?:[-*+>]|\d+[.)]|#+)(?: \[[ xX]\])?[ \t]+|\]\([^)\s]*\)|[\s*_~`|\\[\]:-]/my
/** The stretch of `body` that reads as `shown` once it's drawn: what's selected across bold words or a link is without their marks. */
function writtenAs(body: string, shown: string) {
  const words = shown.trim()
  if (body.includes(words)) return words
  const want = words.replace(/\s+/g, "")
  for (let from = body.indexOf(want[0]); from >= 0; from = body.indexOf(want[0], from + 1)) {
    let at = from, n = 0
    while (n < want.length && at < body.length) {
      if (body[at] === want[n]) {
        n++
        at++
        continue
      }
      MARKS.lastIndex = at
      const mark = MARKS.exec(body)
      if (!mark) break
      at += mark[0].length
    }
    if (n === want.length) return body.slice(from, at)
  }
}

/**
 * The part of `body` a reply quotes, from what was selected in it as it's drawn (API-015 `quote_text`): as `body` has it,
 * since the server only takes a part of the body, and its first 500 characters; none when nothing or all of it was selected.
 */
export function partOf(body: string, selected = "") {
  const part = selected.trim() && writtenAs(body, selected)
  return part && part !== body.trim() ? Array.from(part).slice(0, 500).join("") : undefined
}
