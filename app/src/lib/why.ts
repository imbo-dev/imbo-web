import { t, type Key } from "@/i18n"

// What a computer or the server says about why a session didn't open: one English sentence (FLOW-WAKE). These are all
// that Imbo itself says, in the order they are tried; the app and the desktop app have the same ones.
const SAID = [
  "The computer didn't answer.",
  "The tool didn't answer.",
  "It takes a newer version of the tool.",
  "The model can't be changed from here.",
  "It lists no models.",
  "It didn't come online within 30 seconds.",
  "No record of this session on that computer.",
  "Its folder {path} is gone.",
  "It's open in a window that isn't connected to Imbo.",
  "It's being opened in a terminal window.",
  "Opening sessions is off on that computer.",
  "Imbo can't open this tool's sessions.",
  "Claude Code isn't installed where Imbo can find it.",
  "Claude Code doesn't trust the folder {path} yet; open Claude Code there once.",
  "Claude Code couldn't open it: claude didn't finish within 20 seconds.",
  "Claude Code couldn't open it: {error}",
  "Codex isn't on PATH.",
  "Codex's server didn't start within 20 seconds.",
  "Codex's server didn't start: {error}",
  "Imbo couldn't open it: {error}",
] as const satisfies readonly Key[]

/** The computer calls itself "this computer"; to whoever reads it here it is that one. */
const known = SAID.map((key) => ({ key, like: new RegExp(`^${key.replace("that computer", "this computer").replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{(\w+)\}/g, "(?<$1>.+)")}$`, "s") }))

/** `detail` in the page's language; what a tool says itself stays as it is. */
export function whyOf(detail: string) {
  for (const { key, like } of known) {
    const m = like.exec(detail)
    if (m) return t(key, m.groups)
  }
  return detail
}
