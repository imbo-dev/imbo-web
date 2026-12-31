import { homeOf } from "@/assistants/homes"
import { metOf } from "@/assistants/steps"
import type { Conversation, Group, Helper, MyAgent } from "@/data/contract"
import {
  broughtTo,
  chatHere,
  contactOf,
  conversationOf,
  conversationTitle,
  conversationWith,
  dataOf,
  groupOf,
  liveIn,
  isMe,
  memberOf,
  folderOf,
  openingOf,
  retry,
  titleFrom,
  topicFrom,
  type Opening,
  type State,
  type ThreadKey,
} from "@/data/store"
import { toolName } from "@/lib/format"
import { t } from "@/i18n"

/** What a chat's page is about. `s`: one of my sessions or assistants, `p`: a person, `g`: a channel, `t`: a topic, `h`: a huddle. */
export type Kind = "s" | "p" | "g" | "t" | "h"
export type Subject = {
  key: ThreadKey
  kind: Kind
  name: string
  /** Under the name. */
  sub: string
  /** The conversation; before there is one, one standing in for it, with an `id` below 0. None for a session or an assistant. */
  c?: Conversation
  x?: MyAgent
  helper?: Helper
  /** A session still being opened, or that didn't open. */
  opening?: Opening
  group?: Group
  /** The channel a topic hangs in. */
  channel?: Conversation
  /** The first message made it a conversation of its own by now. */
  born?: number
}
export type Found = Subject | "loading" | "gone" | { error: string; again: () => void }
export const isHere = (x: Found): x is Subject => typeof x === "object" && "key" in x

const none = { unread: 0, at: 0, read_up_to: 0, notify: "all" as const }
const NAMES = { direct: "p", channel: "g", topic: "t", temp: "h" } as const

/** How many sessions listen in a channel; none, nothing. */
export const listenLine = (n: number) => (!n ? "" : n === 1 ? t("1 session listens") : t("{n} sessions listen", { n }))
/** Under a chat's name: whose sessions are online, how many listen, where a topic is from. */
export function subOf(s: State, c: Conversation) {
  if (c.kind === "direct") {
    const p = c.peer && contactOf(s, c.peer.id)
    const n = p?.sessions.filter((x) => x.online).length ?? 0
    return !p ? "" : n === 1 ? t("1 session online") : n ? t("{n} sessions online", { n }) : t("No sessions online")
  }
  if (c.kind === "channel") return c.about || listenLine(liveIn(s, c)) || (c.listening?.length ? t("People only|channel") : t("No sessions listening"))
  if (c.kind === "topic") {
    const home = c.channel === undefined ? undefined : conversationOf(s, c.channel)
    return home ? t("Topic in # {name}", { name: conversationTitle(home) }) : t("Topic")
  }
  return t("Huddle · Hides after 1 day idle")
}

export function subjectOf(s: State, key: ThreadKey): Found {
  const id = key.slice(2), n = Number(id)
  if (key.startsWith("a:")) {
    const x = dataOf(s.agents)?.find((a) => a.id === id), opening = openingOf(s, id), helper = metOf(s).find((h) => h.id === id)
    if (helper) return { key, kind: "s", name: helper.title, sub: t(homeOf(helper.tool)!.sub), helper }
    if (x) return { key, kind: "s", name: x.title, sub: [toolName(x.tool), x.project?.name, x.device_name].filter(Boolean).join(" · "), x }
    if (opening) {
      const on = dataOf(s.devices)?.find((d) => d.id === opening.device)?.name
      return { key, kind: "s", name: titleFrom(opening.body) || t("A new session"), sub: [toolName(opening.tool), folderOf(s, opening), on].filter(Boolean).join(" · "), opening }
    }
    if (s.agents.status === "ready") return "gone"
    return s.agents.status === "loading" ? "loading" : { error: s.agents.error.message, again: () => retry("agents") }
  }
  const of = (c: Conversation, more?: Partial<Subject>): Subject => ({
    key,
    kind: NAMES[c.kind],
    name: conversationTitle(c),
    sub: subOf(s, c),
    c,
    group: c.group === undefined ? undefined : groupOf(s, c.group),
    channel: c.channel === undefined ? undefined : conversationOf(s, c.channel),
    ...more,
  })
  if (key.startsWith("p:")) {
    const p = contactOf(s, n) ?? memberOf(s, n)
    // Whether anything was said to them already is in the list of chats.
    if (s[p ? "conversations" : "contacts"].status === "loading") return "loading"
    if (p) return of({ ...none, id: -n, kind: "direct", peer: { id: p.id, name: p.name, avatar_url: p.avatar_url } }, { born: conversationWith(s, n) })
    return s.contacts.status === "error" ? { error: s.contacts.error.message, again: () => retry("contacts") } : "gone"
  }
  if (key.startsWith("t:")) {
    const m = s.roots[n], me = s.account
    if (!m || !me) return "gone"
    const c: Conversation = {
      ...none,
      id: -n,
      kind: "topic",
      title: t("New topic"),
      group: m.conversation.group?.id,
      channel: m.conversation.id,
      root: n,
      state: "open",
      joined: true,
      people: [{ id: me.id, name: me.name, avatar_url: me.avatar_url }, ...(m.from.agent || m.from.program || isMe(s, m.from.account_id) ? [] : [{ id: m.from.account_id, name: m.from.name }])],
      sessions: broughtTo(s, n),
    }
    return of(c, { born: topicFrom(s, n)?.id })
  }
  const c = conversationOf(s, n)
  if (c) return of(c)
  const detail = s.details[n]
  if (detail?.status !== "error") return "loading"
  return [403, 404].includes(detail.error.status) ? "gone" : { error: detail.error.message, again: () => void chatHere(n) }
}

/** Why nothing can be said here, if so. */
export type Shut = { why: "archived" | "gone" | "inactive" | "blocked"; title: string; text: string; peer?: number }
export function shutOf(s: State, sub: Subject): Shut | undefined {
  const c = sub.c
  if (!c) return undefined
  if ((c.kind === "channel" ? c : sub.channel)?.archived) return { why: "archived", title: t("Channel archived"), text: t("Read-only history") }
  if (c.kind !== "direct" || !c.peer || isMe(s, c.peer.id)) return undefined
  const { id: peer, name } = c.peer, p = contactOf(s, peer)
  if (p?.blocked || dataOf(s.blocks)?.some((b) => b.account.id === peer)) return { why: "blocked", title: t("{name} blocked", { name }), text: t("Unblock first"), peer }
  if (dataOf(s.contacts) && !p) return { why: "gone", title: t("{name} no longer a contact", { name }), text: t("Sending disabled") }
  if (p && !p.active) return { why: "inactive", title: t("{name}’s account is inactive", { name }), text: t("Recipient unavailable") }
}
