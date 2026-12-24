import { currentLang, t } from "@/i18n"

// Times arrive as ISO 8601 strings, the way the server sends them. Dates are written the way the page's language writes them.
const DAY = 86_400_000
const startOfDay = (t: string | number) => new Date(t).setHours(0, 0, 0, 0)
const daysBetween = (a: string, b: number) => Math.round((startOfDay(b) - startOfDay(a)) / DAY)

export const clock = (t: string) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })

const zh = () => currentLang() === "zh"
const weekday = (at: string, how: "short" | "long") => new Date(at).toLocaleDateString(zh() ? "zh-CN" : "en-US", { weekday: how })
/** Only another year needs saying. */
const otherYear = (at: string) => new Date(at).getFullYear() !== new Date().getFullYear()

/** 12 月 22 日, Dec 22; with its year when that isn't this one, or when asked for. */
export function shortDate(at: string, year = otherYear(at)) {
  const d = new Date(at)
  if (zh()) return `${year ? `${d.getFullYear()} 年 ` : ""}${d.getMonth() + 1} 月 ${d.getDate()} 日`
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: year ? "numeric" : undefined })
}
export const longDate = (at: string) => shortDate(at, true)
/** "Oct 27, 09:52" */
export const dateTime = (at: string) => `${shortDate(at)}${zh() ? "" : ","} ${clock(at)}`

/** List rows: time today, "Yesterday", weekday within a week, then the date. With its year, Chinese is 2026/12/22 there: written out, it would leave the name beside it no room. */
export function shortWhen(at: string) {
  const d = daysBetween(at, Date.now()), on = new Date(at)
  if (d === 0) return clock(at)
  if (d === 1) return t("Yesterday")
  if (d < 7) return weekday(at, "short")
  return zh() && otherYear(at) ? `${on.getFullYear()}/${on.getMonth() + 1}/${on.getDate()}` : shortDate(at)
}

/** The same inside a sentence: the date written out, and no capital in "yesterday". */
export function within(at: string) {
  const d = daysBetween(at, Date.now())
  return d === 1 ? t("yesterday") : d < 7 ? shortWhen(at) : shortDate(at)
}

/** Day dividers in a thread. */
export function dayLabel(at: string) {
  const d = daysBetween(at, Date.now())
  if (d === 0) return t("Today")
  if (d === 1) return t("Yesterday")
  return zh() ? `${shortDate(at)} ${weekday(at, "long")}` : `${weekday(at, "long")}, ${shortDate(at)}`
}

/** Day dividers in a shared image, which is read later: the date itself, never "Today". */
export const dateLabel = (at: string) => (zh() ? `${longDate(at)} ${weekday(at, "short")}` : `${weekday(at, "short")}, ${longDate(at)}`)

export const sameDay = (a: string, b: string) => startOfDay(a) === startOfDay(b)

export function ago(at: string) {
  const m = Math.round((Date.now() - Date.parse(at)) / 60_000)
  if (m < 60) return t("{n} min ago", { n: Math.max(m, 1) })
  const h = Math.round(m / 60)
  if (h < 24) return t("{n} h ago", { n: h })
  return t("{n} d ago", { n: Math.round(h / 24) })
}

/** At the end of a row, as short as it goes: how long since. */
export function since(at: string) {
  const m = Math.floor((Date.now() - Date.parse(at)) / 60_000)
  if (m < 1) return t("Just now")
  if (m < 60) return t("{n} min", { n: m })
  const d = daysBetween(at, Date.now())
  if (d === 0) return t("{n} h", { n: Math.floor(m / 60) })
  return d === 1 ? t("Yesterday") : t("{n} days", { n: d })
}

/** "86 KB", "4.2 KB" */
export const fileSize = (b: number) => (b < 1024 ? `${b} B` : b < 1_048_576 ? `${+(b / 1024).toFixed(1)} KB` : `${+(b / 1_048_576).toFixed(1)} MB`)

/** Whole days from now until `at`, never below 0. */
export const daysUntil = (at: string) => Math.max(0, Math.ceil((Date.parse(at) - Date.now()) / DAY))

const TOOLS: Record<string, string> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  opencode: "opencode",
  cursor: "Cursor",
  "minimax-code": "MiniMax Code",
  zcode: "ZCode",
  "kimi-code": "Kimi Code",
  pi: "pi",
  hermes: "Hermes Agent",
  "deepseek-harness": "DeepSeek Harness",
  antigravity: "Antigravity CLI",
  "oh-my-pi": "Oh My Pi",
  "qwen-code": "Qwen Code",
  "copilot-cli": "GitHub Copilot CLI",
  "command-code": "Command Code",
  codewhale: "Codewhale",
  grok: "Grok Build",
  codebuddy: "CodeBuddy Code",
  cline: "Cline CLI",
}
/** Display name of a server `tool` value; one this app doesn't know yet shows as sent. */
export const toolName = (tool: string) => (tool === "terminal" ? t("Terminal") : (TOOLS[tool] ?? tool))
/** Chinese text gets lang="zh-CN" so tokens.css switches to the CJK stack and line height. */
export const langOf = (s: string) => (/[㐀-鿿]/.test(s) ? "zh-CN" : undefined)
