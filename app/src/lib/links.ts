// RULE-022: an address starts with http:// or https:// and runs to a space, a line break or the first character outside
// ASCII, so one written straight into Chinese text stops at the Chinese.
const ADDRESS = /^https?:\/\/[^\s<>"\u0080-\uFFFF]+/i
const CLOSING: Record<string, string> = { ")": "(", "]": "[", "}": "{" }

/** Drops what ends a sentence rather than the address: final . , ; : ! ? ' and a closing bracket that opens nowhere in it. */
function trimEnd(url: string) {
  const count = (c: string) => url.split(c).length - 1
  /** By how many each closing one is ahead of those that open. */
  const over: Record<string, number> = {}
  let end = url.length
  for (; end; end--) {
    const last = url[end - 1], open = CLOSING[last]
    if (".,;:!?'".includes(last)) continue
    if (!open || (over[last] ??= count(last) - count(open)) <= 0) break
    over[last]--
  }
  return url.slice(0, end)
}

/** The http:// or https:// address `src` starts with, if it starts with one. */
export function addressAt(src: string) {
  const m = ADDRESS.exec(src)
  if (!m) return undefined
  const url = trimEnd(m[0])
  return /^https?:\/\/$/i.test(url) ? undefined : url
}
