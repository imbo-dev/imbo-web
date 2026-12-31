import { useSyncExternalStore } from "react"
import type { FileRef, Message } from "@/data/contract"
import { messageOf } from "@/data/layer"
import { onForget, type ThreadKey } from "@/data/store"
import type { Opened } from "@/lib/picture"
import { goUp, groupPath, placeOf } from "@/lib/router"

// How the page itself stands: what is unfolded, which menu or dialog is open, what is being picked. It is one object, as
// the server's data is (data/store.ts), because a change of either is drawn from the top: ui/move.tsx measures the screen
// before and after and slides what moved.

/** A dialog on a wide window, a sheet from the bottom on a phone. */
export type Sheet =
  | { name: "plus" }
  | { name: "new-session"; device?: string; project?: { key: string; name: string } }
  | { name: "temp" }
  // `seen`: at who it is for, as a page of the form or alone.
  | { name: "channel"; group: number; section?: number; id?: number; seen?: "page" | "alone"; back?: Sheet }
  | { name: "section"; group: number; id?: number }
  | { name: "face"; agent: string }
  | { name: "rename"; agent: string }
  | { name: "reach"; agent: string }
  | { name: "image"; key: ThreadKey; ids: number[] }
  | { name: "forward"; key: ThreadKey; ids: number[] }
  | { name: "record"; message: Message }
  | { name: "report"; account: number; person: string; group?: number }
  | { name: "share"; account: number }
  | { name: "email" }
  | { name: "delete-account" }
  | { name: "bring"; id: number; q?: string; back?: Sheet }
  // On a phone only (ON_PHONES).
  | { name: "chat"; id: number }
  | { name: "message"; key: ThreadKey; message: Message }
  | { name: "part"; key: ThreadKey; message: Message }
  | { name: "channel-menu"; id: number }
  | { name: "session-menu"; agent: string }
  | { name: "model"; agent: string }
  | { name: "hears"; id: number }
  | { name: "mate"; id: number; session: string }
  | { name: "send-to"; key: ThreadKey }
/** Those of a phone alone: a wide window has a menu or a column in their place. */
export const ON_PHONES: readonly Sheet["name"][] = ["plus", "chat", "message", "part", "channel-menu", "session-menu", "model", "hears", "mate", "send-to"]

export type Ui = {
  look: "light" | "dark" | "auto"
  /** The text in bubbles. */
  size: "s" | "m" | "l" | "xl"
  filter: "all" | "wait" | "busy"
  /** Where each part of the rail was left: `sessions`, `chats`, or a group's number. `main`: the last of them all; `group`: the group a phone shows. */
  last: Record<string, string>
  /** The column right of a channel, and what it shows. */
  members: boolean
  side: "who" | "topics" | "files"
  /** The column right of a session. */
  info: boolean
  /** In a window too narrow for both, the chat the right column lies over. */
  over: ThreadKey | null
  /** The address where a narrow window shows the list instead of what is open. */
  list: string | null
  /** The one menu open, by name, and where it was opened when that is under the pointer. */
  menu: { name: string; x?: number; y?: number } | null
  palette: string | null
  sheet: Sheet | null
  /** Looking for something in a chat. */
  seek: { key: ThreadKey; q: string; hits: number[]; at?: number; busy?: boolean } | null
  /** Picking messages; `out`: the ticks are sliding away. */
  pick: { key: ThreadKey; ids: number[]; out?: boolean } | null
  /** The sessions named in what is being written, a line each: only they get it. */
  named: Partial<Record<ThreadKey, string>>
  /** What a topic's wrap-up says so far. */
  wrap: { id: number; text: string } | null
  /**
   * What is looked at over the page: a message's files, one after another. `at`: a picture or a video, among all of its
   * chat's; which chat, when it is one that is open, and which message. `under`: a sheet opened from it lies over it.
   */
  view: { files: FileRef[]; i: number; at?: { key?: ThreadKey; id: number }; under?: boolean } | null
  /** A picture picked for someone, while the square of it that is used is chosen. `round`: a person's. `busy`: `use` is at it, and it stays open. */
  crop: { of: Opened; round: boolean; use: (picture: Blob) => unknown; busy?: boolean } | null
  /** Long messages shown whole. */
  long: Record<number, boolean>
  /** What was just copied, for its tick. */
  copied: unknown
  /** The session that is asked about before it ends. */
  ending: string | null
  /** The dialog open has something filled in: a click beside it doesn't close it. */
  dirty: boolean
  /** The message to go to and light up, once. */
  jump: { key: ThreadKey; id: number } | null
  /** One line that says what went wrong, or what was done, for a while. */
  toast: { text: string; tone: "error" | "success" | "warning" | "gone"; act?: { name: string; run: () => void } } | null
}

const KEPT = "imbo.page", KEEPS = ["look", "size", "members", "info", "last"] as const
type Kept = Partial<Pick<Ui, (typeof KEEPS)[number]>>
function kept(): Kept {
  try {
    return JSON.parse(localStorage.getItem(KEPT) ?? "{}")
  } catch {
    return {}
  }
}

let ui: Ui = {
  look: "auto",
  size: "m",
  filter: "all",
  last: {},
  members: true,
  side: "who",
  info: false,
  over: null,
  list: null,
  menu: null,
  palette: null,
  sheet: null,
  seek: null,
  pick: null,
  named: {},
  wrap: null,
  view: null,
  crop: null,
  long: {},
  copied: null,
  ending: null,
  dirty: false,
  jump: null,
  toast: null,
  ...kept(),
}
const listeners = new Set<() => void>()
export const getUi = () => ui
onForget(() => setUi({ last: {}, named: {}, long: {}, seek: null, pick: null, wrap: null, view: null, crop: null, palette: null, copied: null }))
export const useUi = () => useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), getUi)
export function setUi(change: Partial<Ui> | ((u: Ui) => Partial<Ui>)) {
  const patch = typeof change === "function" ? change(ui) : change
  ui = { ...ui, ...patch }
  if (KEEPS.some((k) => k in patch))
    try {
      localStorage.setItem(KEPT, JSON.stringify(Object.fromEntries(KEEPS.map((k) => [k, ui[k]]))))
    } catch {
      // A browser that keeps nothing still has it for this visit.
    }
  listeners.forEach((l) => l())
}

export const toggleMenu = (name: string, at?: { x: number; y: number }) => setUi({ menu: ui.menu?.name === name ? null : { name, ...at } })
export const closeMenu = () => ui.menu && setUi({ menu: null })
export const openSheet = (sheet: Sheet) => setUi({ sheet, menu: null, palette: null, dirty: false })
/** Closes it; on a phone one that was opened from another goes back to that. */
export const closeSheet = () => setUi(({ sheet }) => ({ sheet: (band() === "phone" && sheet && "back" in sheet && sheet.back) || null, dirty: false }))
/** What was asked for in it is done: it closes, unless it was closed by then and another one is open. */
export const doneWith = (sheet: Sheet) => ui.sheet === sheet && closeSheet()
/** Not while the square is on its way to the server. */
export function closeCrop() {
  const { crop } = ui
  if (!crop || crop.busy) return
  setUi({ crop: null })
  crop.of.close()
}
/** Out of picking: the box is back first, and the ticks slide away. */
export function unpick() {
  const { pick } = getUi()
  if (!pick || pick.out) return
  setUi({ pick: { ...pick, out: true } })
  setTimeout(() => getUi().pick?.out && setUi({ pick: null }), 240)
}
/** Out of the settings, back to what they were opened over; a group's, to that group. */
export function shutSet() {
  const main = ui.last.main, group = placeOf(location.pathname)?.group
  goUp(group !== undefined && (!main || placeOf(main)?.group !== group) ? (ui.last[group] ?? groupPath(group)) : (main ?? "/sessions"))
}
let leaving: ReturnType<typeof setTimeout> | undefined
/** Over 15 characters of Chinese or 40 letters; a sentence with both counts them together. */
const isLong = (text: string) => [...text].reduce((n, x) => n + (x > "\u2e7f" ? 8 : 3), 0) > 120
export function toast(text: string, tone: NonNullable<Ui["toast"]>["tone"] = "error", act?: NonNullable<Ui["toast"]>["act"]) {
  setUi({ toast: { text, tone, act } })
  clearToast(act ? 5000 : isLong(text) ? 4000 : 2200)
}
/** Takes away what is said after `ms`, unless this is called again; without `ms`, it stays. */
export function clearToast(ms?: number) {
  clearTimeout(leaving)
  if (ms !== undefined) leaving = setTimeout(() => setUi({ toast: null }), ms)
}
/** Runs it, and says so when it is refused; whether it went through. */
export const attempt = (run: () => unknown) =>
  Promise.resolve()
    .then(run)
    .then(
      () => true,
      (e: unknown) => (toast(messageOf(e)), false),
    )

/** Copies `text`; `k` is what shows the tick for 1.4 s. */
export async function copy(k: unknown, text: string | Blob) {
  try {
    await (typeof text === "string" ? navigator.clipboard.writeText(text) : navigator.clipboard.write([new ClipboardItem({ [text.type]: text })]))
  } catch {
    return false
  }
  setUi({ copied: k })
  setTimeout(() => ui.copied === k && setUi({ copied: null }), 1400)
  return true
}

// ── Light and dark ───────────────────────────────────────────────────────────

const dark = matchMedia("(prefers-color-scheme: dark)")
dark.addEventListener("change", () => setUi({}))
export const themeOf = (u: Ui): "light" | "dark" => (u.look === "auto" ? (dark.matches ? "dark" : "light") : u.look)

// ── Wide or narrow ───────────────────────────────────────────────────────────

/** Under 700 px it is the phone's layout; up to 820 the list and the chat take turns; up to 1100 the right column lies over the chat. */
let width = innerWidth
const resized = new Set<() => void>()
addEventListener("resize", () => {
  const band = bandOf(width)
  width = innerWidth
  if (bandOf(width) !== band) resized.forEach((l) => l())
})
export type Band = "phone" | "small" | "mid" | "full"
const bandOf = (w: number): Band => (w < 700 ? "phone" : w < 820 ? "small" : w < 1100 ? "mid" : "full")
export const band = () => bandOf(width)
export const useBand = () => useSyncExternalStore((l) => (resized.add(l), () => void resized.delete(l)), band)
/** Which of the two layouts is drawn: `d` wide, `p` a phone's. */
export type Dev = "d" | "p"
export const useDev = (): Dev => (useBand() === "phone" ? "p" : "d")

/** The column right of a chat. Beside it once it is wanted; where it would cover the chat it opens for that chat only. */
export const besideShown = (u: Ui, part: "members" | "info", key: ThreadKey) => (band() === "full" ? u[part] : u.over === key)
export const showBeside = (part: "members" | "info", key: ThreadKey, on = true) => setUi(band() === "full" ? { [part]: on } : { over: on ? key : null })
