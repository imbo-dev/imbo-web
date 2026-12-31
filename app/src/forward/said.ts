import { createContext } from "react"
import type { Token, Tokens } from "marked"
import type { Kind, Subject } from "@/chat/subject"
import type { Contact, Forward, Message } from "@/data/contract"
import { isMe, mediaKind, type State, type ThreadKey } from "@/data/store"
import { t } from "@/i18n"
import { blocksOf, plain } from "@/lib/markdown"

// A chat's record passed on (prototype/parts/9-share.js): where it is from, and what each message in it says in a line.

export type Said = Forward["items"][number]
/** Set inside a record that is open: a record in it is pressed to go on to that one, and its files can be opened. */
export const Into = createContext<((m: Message) => void) | undefined>(undefined)

/** The chat a record is from, by the names it had then; `after`: as it reads after "From". */
export function whence({ kind, group = "", channel, title, people = [], sessions }: Forward["source"], after = false) {
  if (kind === "channel" || kind === "topic") return `${group} # ${channel || t("General")}${kind === "topic" && title ? ` · ${title}` : ""}`
  if (kind === "temp") return title ? t("Huddle “{title}”", { title }) : t("Huddle")
  const [a, b] = people
  if (kind === "session") return sessions?.length ? t("{name}'s conversation with {sessions}", { name: a, sessions: sessions.join(t(", ")) }) : t("{name}'s notices", { name: a })
  if (b) return t("{a} and {b}'s chat", { a, b })
  if (after) return a ? t("a chat with {name}", { name: a }) : t("a conversation")
  return a ? t("Chat with {name}", { name: a }) : t("A conversation")
}
function sourceOf(s: State, { kind, name, group, channel, c }: Subject): Forward["source"] {
  const me = s.account!.name
  if (kind === "g") return { kind: "channel", group: group?.name, channel: c?.name }
  if (kind === "t") return { kind: "topic", group: group?.name, channel: channel?.name, title: c?.title }
  if (kind === "h") return { kind: "temp", title: c?.title }
  return kind === "p" ? { kind: "direct", people: [me, name] } : { kind: "session", people: [me], sessions: [name] }
}
/** The record these messages of a chat become when they are passed on. */
export const recordOf = (s: State, sub: Subject, messages: Message[]): Forward => ({
  source: sourceOf(s, sub),
  count: messages.length,
  items: messages.map((m) => ({ name: m.from.name, session: m.from.agent ?? (m.from.program && { title: m.from.program.name, tool: "" }), mine: isMe(s, m.from.account_id), created_at: m.created_at, body: m.body, cut: false, files: m.files, forward: m.forward, gone: false })),
})

export const inner = (n: number) => (n === 1 ? t("[Forwarded] 1 message") : t("[Forwarded] {n} messages", { n }))
const nameOf = (x: Said) => (x.gone ? t("Deleted account") : x.name)
export const whose = (x: Said) => x.session?.title ?? (x.mine ? t("You") : nameOf(x))
/** More than this of a message never fits the lines it has. */
const LONG = 400
const goneText = () => t("Account deleted · Message hidden")
const blockOf = (tk: Token) =>
  tk.type === "code"
    ? t("[Code] {name}", { name: (tk as Tokens.Code).lang ?? "" }).trim()
    : tk.type === "table"
      ? t("[Table]")
      : tk.type === "list"
        ? (tk as Tokens.List).items.map((x) => plain(x.text)).join(t(", "))
        : plain(tk.raw)
/** One of its messages in a line: the words in a row, and by name what isn't words. */
export function gistOf(x: Said) {
  if (x.gone) return goneText()
  return [...blocksOf(x.body.slice(0, LONG)).map(blockOf), ...x.files.map(({ name }) => (mediaKind(name) === "image" ? t("[Picture] {name}", { name }) : t("[File] {name}", { name }))), x.forward && inner(x.forward.count)].filter(Boolean).join(" ")
}

/**
 * A record as a chat to look at. Whoever isn't me has no number in it, so each gets one that is nobody's, and is known by it
 * in the `s` that goes with it. Between me and one session of mine it looks as that session's own page does.
 */
export function stage(s: State, f: Forward): { s: State; k: ThreadKey; kind: Kind; list: Message[] } {
  const others: Said[] = []
  const numberOf = (x: Said) => {
    if (x.mine) return s.account!.id
    const at = others.findIndex((y) => y.name === x.name && y.avatar_url === x.avatar_url)
    return -(at < 0 ? others.push(x) : at + 1)
  }
  const list = f.items.map((x, i): Message => {
    const account = numberOf(x)
    return {
      id: i + 1,
      from: { account_id: account, name: nameOf(x), ...(x.session?.tool ? { agent: { id: `${account}/${x.session.title}`, short_id: "", ...x.session } } : x.session && { program: { id: x.session.title, name: x.session.title } }) },
      conversation: { kind: "channel", id: 0 },
      body: x.gone ? `*${goneText()}*` : x.cut ? `${x.body}…` : x.body,
      created_at: x.created_at,
      reply_to: "",
      files: x.files,
      from_me: false,
      mentions: [],
      forward: x.forward && { source: { kind: "direct" }, count: x.forward.count, items: [] },
    }
  })
  const held = new Set(list.flatMap((m) => m.from.agent?.id ?? [])), alone = !others.length && held.size === 1 && !list.some((m) => m.from.program)
  const contacts = others.map(({ name, avatar_url }, i) => ({ id: -(i + 1), name, avatar_url, active: true, sessions: [] }))
  return { s: { ...s, contacts: { status: "ready", data: contacts as unknown as Contact[] } }, k: alone ? `a:${[...held][0]}` : "c:0", kind: alone ? "s" : "g", list }
}
