import { useState } from "react"
import { Bot, Check, Copy, Hash, SquareTerminal } from "lucide-react"
import { pictureSrc } from "@/data/store"
import { t } from "@/i18n"
import { cn } from "@/lib/cn"
import { ago } from "@/lib/format"
import { useCopy } from "@/lib/useCopy"
import antigravity from "@/assets/logos/antigravity-color.svg?raw"
import claudeCode from "@/assets/logos/claudecode-color.svg?raw"
import cursor from "@/assets/logos/cursor.svg?raw"
import minimax from "@/assets/logos/minimax-color.svg?raw"
import openai from "@/assets/logos/openai.svg?raw"
import opencode from "@/assets/logos/opencode.svg?raw"
import zai from "@/assets/logos/zai.svg?raw"

const AVATAR_SIZES = { sm: "size-6 text-caption", md: "size-8", lg: "size-10 text-body", xl: "size-16 text-heading3" }

/** LobeHub marks (src/assets/logos, MIT) without their size and title, so the box sizes them and nothing shows on hover. */
const mark = (svg: string) => svg.replace(/<title>.*?<\/title>/, "").replace(/ (width|height)="1em"/g, "")

// Server `tool` values → product marks, as in the App. Codex shows the OpenAI mark, ZCode the Z.ai mark; Claude Code,
// MiniMax and Antigravity keep their own colors, the rest follow the text color.
const MARKS: Record<string, string> = {
  "claude-code": mark(claudeCode),
  codex: mark(openai),
  cursor: mark(cursor),
  opencode: mark(opencode),
  "minimax-code": mark(minimax),
  zcode: mark(zai),
  antigravity: mark(antigravity),
}

/**
 * Round avatar on the selected surface (brand/examples/source/product.css .avatar), 24 to 64 px. A person or group
 * with a picture (`src`, the API's `avatar_url`) shows it cropped round; without one, or when it doesn't load, the
 * first letter of `label`. A session shows its product's mark (`tool`), or a bot for a tool this page doesn't know; a
 * terminal its icon.
 */
export function Avatar({ kind, label, size = "md", src, tool }: { kind: "agent" | "terminal" | "group" | "person"; label?: string; size?: keyof typeof AVATAR_SIZES; src?: string; tool?: string }) {
  const url = pictureSrc(src)
  const [broken, setBroken] = useState<string>()
  const Icon = { agent: Bot, terminal: SquareTerminal, group: Hash, person: null }[kind]
  const box = cn("inline-grid flex-none place-items-center overflow-hidden rounded-full bg-accent text-label text-foreground", AVATAR_SIZES[size])
  const svg = kind === "agent" && tool ? MARKS[tool] : undefined
  if (url && broken !== url && (kind === "person" || kind === "group"))
    return <img src={url} alt="" aria-hidden="true" draggable={false} onError={() => setBroken(url)} className={cn(box, "object-cover")} />
  // Marks and icons at the brand's icon sizes: 16 up to a 32 px circle, 20 in larger ones.
  const big = size === "lg" || size === "xl"
  if (svg) return <span aria-hidden="true" data-tool={tool} className={cn(box, big ? "[&>svg]:size-5" : "[&>svg]:size-4")} dangerouslySetInnerHTML={{ __html: svg }} />
  return (
    <span aria-hidden="true" className={box}>
      {Icon ? <Icon size={big ? 20 : 16} /> : label?.slice(0, 1).toUpperCase()}
    </span>
  )
}

/**
 * A product's mark at text size, no circle (RULE-040 route lines): the session's tool, a bot for a tool this page has no
 * mark for, the terminal icon for an inbox.
 */
export function Mark({ tool }: { tool?: string }) {
  const svg = tool ? MARKS[tool] : undefined
  if (svg) return <span aria-hidden="true" data-tool={tool} className="inline-grid size-4 flex-none place-items-center [&>svg]:size-4" dangerouslySetInnerHTML={{ __html: svg }} />
  const Icon = !tool || tool === "terminal" ? SquareTerminal : Bot
  return <Icon size={16} aria-hidden="true" className="flex-none" />
}

/** A session shows its product's mark; a terminal inbox, or no tool, the terminal icon. */
export const agentAvatar = (tool?: string) => (!tool || tool === "terminal" ? "terminal" : "agent")

// Outlined caption tag (product.css .tag); `tone="ok"` is the success color with its icon, never color alone.
export function Tag({ children, tone, title }: { children: React.ReactNode; tone?: "ok" | "warn"; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-5 flex-none items-center gap-1 rounded-sm border-(length:--semantic-layout-hairline) px-2 text-caption whitespace-nowrap",
        tone === "ok" ? "border-current text-(--semantic-color-feedback-success)" : tone === "warn" ? "border-current text-(--semantic-color-feedback-warning)" : "border-input text-muted-foreground"
      )}
    >
      {children}
    </span>
  )
}

/**
 * A session's presence as a word in a caption line: Online in the success color with its check, never color alone, or
 * when it was last seen. Plain text everywhere, so it isn't taken for a tag or a button.
 */
export function Presence({ s }: { s: { online: boolean; last_online_at?: string } }) {
  if (s.online)
    return (
      <span className="inline-flex flex-none items-center gap-1 text-caption whitespace-nowrap text-(--semantic-color-feedback-success)">
        <Check size={16} aria-hidden="true" />
        {t("Online")}
      </span>
    )
  return <span className="flex-none text-caption whitespace-nowrap text-(--semantic-color-text-tertiary)">{s.last_online_at ? t("Seen {when}", { when: ago(s.last_online_at) }) : t("Offline")}</span>
}

/** Thin 10 px divider between items on one line (instead of a middle dot). */
export const Sep = () => <span aria-hidden="true" className="h-2.5 w-(--semantic-layout-hairline) flex-none bg-border" />

/**
 * "Mia" + "orders-api": the server's sender label, as two pieces. In a group the session leads: "orders-api" + "#Mia".
 * On one line the account name gives way first, down to a few letters, so the session's name, which tells sessions
 * apart, is kept longest. `wrap`: nothing is cut; a name too long for the line breaks, and the account name goes under
 * the session's when they don't fit side by side.
 */
export function SessionName({ owner, title, strong, group, wrap }: { owner: string; title: string; strong?: boolean; group?: boolean; wrap?: boolean }) {
  const cut = wrap ? "wrap-anywhere" : "truncate"
  const session = <span className={cn("min-w-0", cut, strong ? "text-body-strong" : "text-body", !group && "text-muted-foreground")}>{title}</span>
  const person = <span className={cn("min-w-[3ch] shrink-[999]", cut, strong && !group ? "text-body-strong" : "text-body", group && "text-muted-foreground")}>{group ? `#${owner}` : owner}</span>
  return (
    <span className={cn("flex min-w-0 items-baseline", wrap ? "flex-wrap gap-x-2" : "gap-2")}>
      {group ? session : person}
      {group ? person : session}
    </span>
  )
}

export function CopyId({ id, label = t("Copy account ID") }: { id: string; label?: string }) {
  const { copied, copy } = useCopy()
  return (
    <button
      type="button"
      onClick={() => copy(id)}
      className="state-layer focus-ring inline-flex h-6 items-center gap-1.5 rounded-sm px-1.5 font-(family-name:--semantic-typography-code-font-family) text-code tabular-nums text-foreground"
      aria-label={`${label} ${id}`}
    >
      {id}
      {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" className="text-muted-foreground" />}
      <span aria-live="polite" className="sr-only">{copied ? t("Copied") : ""}</span>
    </button>
  )
}

/** A shell command with a copy button; a long command wraps instead of pushing its container wider. */
export function Command({ text }: { text: string }) {
  const { copied, copy } = useCopy()
  return (
    <div className="flex items-start gap-2 rounded-md border-(length:--semantic-layout-hairline) border-border bg-muted py-2 pr-2 pl-3 text-left">
      <code className="min-w-0 flex-1 py-0.5 font-(family-name:--semantic-typography-code-font-family) text-code wrap-anywhere text-foreground">{text}</code>
      <button
        type="button"
        onClick={() => copy(text)}
        aria-label={t("Copy command")}
        className="state-layer focus-ring inline-grid size-6 flex-none place-items-center rounded-sm text-muted-foreground"
      >
        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        <span aria-live="polite" className="sr-only">{copied ? t("Copied") : ""}</span>
      </button>
    </div>
  )
}
