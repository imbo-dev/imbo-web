import type { AccountRef, Activity, AgentRef, Change, Channels, Conversation, FileRef, Folder, Forward, Group, Job, Member, Message, ModelOffers, MyAgent, Ran, Receipt, Spawn, TopicDraft } from "@/data/contract"
import { ApiError, type DataLayer, type Named } from "@/data/layer"
import { hear } from "@/data/online"
import { effortOn } from "@/lib/model"
import { admin } from "./admin"
import { chart } from "./chart"
import { helpersOf } from "./helpers"
import { modelFor, OFFERS, runs } from "./models"
import { enter } from "./scenes"
import { build, DEVICES, DIRS, file, ME, PEOPLE, PLACES, ref, TEXTS, type World } from "./world"

// A server made of the page's own memory, for looking at the pages without one: VITE_USE_MOCK=1. `?scene=d-topic` opens
// the prototype's scene of that name (scenes.ts); `&theme=dark&lang=en` as there.

const w: World = build()
const now = () => new Date().toISOString()
const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms))
const refuse = (type: string, detail: string, status = 422) => new ApiError(status, `/errors/${type}`, detail)
// Without saying for how long, or it would go out again by itself.
const tooMany = () => new ApiError(429, "/errors/rate-limited", "一分钟内发得太多，歇一下再发")

/** Every answer takes a moment, and there is none while the world is `down`. */
async function answer<T>(make: () => T | Promise<T>, ms?: number): Promise<T> {
  await wait(ms)
  if (w.net === "hangs") return new Promise(() => {})
  hear(w.net !== "down")
  if (w.net === "down") throw new ApiError(0, "unknown", "Imbo didn't answer.")
  return structuredClone(await make())
}

let told: ((c: Change) => void) | undefined, acting: ((a: Activity) => void) | undefined, ran: ((r: Ran) => void) | undefined
const tell = (area: Change["area"], conversation?: number, group?: number) => setTimeout(() => told?.({ area, conversation, group }), 30)
/** Whether a channel of a group, or the one a topic is in, is for me. */
const isFor = (c: Conversation): boolean => {
  const home = c.channel === undefined ? c : w.chats.find((x) => x.id === c.channel), me = w.groups.find((g) => g.id === c.group)?.members.find((m) => m.id === ME.id)
  return !home?.viewers || !!me && me.role !== "member" || home.viewers.includes(ME.id)
}
const chat = (id: number) => {
  const c = w.chats.find((x) => x.id === id)
  if (!c || !isFor(c)) throw refuse("not-found", "It isn't there any more.", 404)
  return c
}
const group = (id: number) => {
  const g = w.groups.find((x) => x.id === id)
  if (!g) throw refuse("not-member", "You're not in this group.", 403)
  return g
}
const mine = (id: string) => {
  const a = w.agents.find((x) => x.id === id) ?? w.helpers.find((x) => x.id === id)
  if (!a) throw refuse("not-found", "It isn't there any more.", 404)
  return a
}
const current = (sessions: string[]) => {
  const old = w.agents.filter((a) => sessions.includes(a.id) && w.old.includes(a.device_id!)).map((a) => a.id)
  if (old.length) throw new ApiError(409, "/errors/session-outdated", "Update Imbo there first.", undefined, undefined, undefined, old)
}
/** A group's own numbers, from its channels. */
const counted = (g: Group): Group => {
  const all = w.chats.filter((c) => c.group === g.id && !c.archived && c.notify !== "none" && isFor(c))
  return { ...g, unread: all.reduce((n, c) => n + c.unread, 0), at: all.reduce((n, c) => n + c.at, 0) }
}
const page = (all: Message[], { before, after, limit = 50 }: { before?: number; after?: number; limit?: number } = {}) => {
  const l = all.filter((m) => (before === undefined || m.id < before) && (after === undefined || m.id > after))
  return after === undefined ? { messages: l.slice(-limit), has_more: l.length > limit } : { messages: l.slice(0, limit), has_more: l.length > limit }
}

const uploads = new Map<string, { ref: FileRef; blob: Blob }>()
const filesOf = (ids: string[]) => ids.flatMap((id) => uploads.get(id)?.ref ?? w.messages.flatMap((m) => m.files).find((f) => f.id === id) ?? [])
const named = (l: Named[] = []) => l.map((x) => ("session" in x ? { session: x.session, name: [...w.agents, ...w.groups.flatMap((g) => g.members.flatMap((m) => m.sessions))].find((a) => a.id === x.session)?.title ?? "" } : { account: x.account, name: Object.values(PEOPLE).find((p) => p.id === x.account)?.name ?? "" }))
const nameOf = (c: Conversation): Message["conversation"] => ({ kind: c.kind, id: c.id, title: c.title, channel: c.channel, name: c.name, peer: c.peer, group: c.group ? { id: c.group, name: group(c.group).name } : undefined })
let last = Math.max(...w.messages.map((m) => m.id))
const seen = new Map<string, Message>()
/** Says it once, however often it is sent. */
function say(cid: string, m: Partial<Message> & Pick<Message, "body" | "conversation">) {
  const old = seen.get(cid)
  if (old) return old
  const it: Message = { id: ++last, from: { account_id: ME.id, name: w.account.name, via: "web" }, created_at: now(), reply_to: String(ME.id), files: [], from_me: true, mentions: [], ...m }
  seen.set(cid, it)
  w.messages.push(it)
  const c = w.chats.find((x) => x.id === m.conversation.id)
  if (c) Object.assign(c, { last: it, messages: c.messages === undefined ? undefined : c.messages + 1, read_up_to: it.id, unread: 0, at: 0 })
  if (c?.root) {
    const root = w.messages.find((x) => x.id === c.root)
    if (root) root.topic = { ...root.topic!, messages: c.messages! + 1, last_at: it.created_at }
  }
  tell("messages", m.conversation.id, c?.group)
  tell(c?.group ? "channels" : "conversations", undefined, c?.group)
  return it
}
const quoted = (id?: number, text?: string): Message["quote"] => {
  const m = w.messages.find((x) => x.id === id)
  return m && { id: m.id, from_name: m.from.agent?.title ?? m.from.name, preview: m.body.replace(/[`*#]/g, "").slice(0, 80) || m.files[0]?.name, text }
}
/** Those that never come while `slow`. */
const slowly = <T,>(make: () => T) => (w.slow ? new Promise<T>(() => {}) : answer(make))
const never = <T,>() => new Promise<T>(() => {})
/** What a computer has to pick from. */
const offered = (make: () => ModelOffers) =>
  w.offers === "hangs"
    ? never<ModelOffers>()
    : answer(() => {
        if (w.offers === "silent") throw new ApiError(503, "/errors/unavailable", "The computer didn't answer.", undefined, "silent")
        return make()
      }, 260)
/** What the server answers a client: a conversation with who is in it. */
const whole = (c: Conversation) => c
const inGroup = (id: number): Channels => {
  const all = w.chats.filter((c) => c.group === id && isFor(c))
  const channels = all.filter((c) => c.kind === "channel"), sessions = w.heard(id)
  // One of mine that listens somewhere in it is of the group from then on.
  sessions.push(...w.agents.filter((a) => channels.some((c) => c.listening?.includes(a.id)) && !sessions.some((x) => x.id === a.id)).map((a) => w.sess(`my:${a.id}`)))
  return { sections: w.sections[id] ?? [], channels: [...channels.filter((c) => !c.archived), ...channels.filter((c) => c.archived)], topics: all.filter((c) => c.kind === "topic" && c.state === "open"), sessions, takes_viewers: true }
}
/** Whom a channel is for, with the line it leaves there about that. */
function show(c: Conversation, viewers: number[] | null) {
  const g = group(c.group!), sees = () => g.members.filter((m) => m.role !== "member" || !c.viewers || c.viewers.includes(m.id)), was = sees(), had = c.viewers
  c.viewers = viewers ?? undefined
  const now = sees(), more = now.filter((m) => !was.includes(m)), out = was.filter((m) => !now.includes(m))
  const line = (kind: string, seen: NonNullable<Message["event"]>["seen"], who: Member[]) => who.length && say(crypto.randomUUID(), { body: "", conversation: nameOf(c), event: { kind, by: { account: ME.id, name: ME.name }, accounts: who.map((m) => ({ account: m.id, name: m.name })), sessions: [], seen } })
  line("pulled", viewers ? "added" : "shared", more)
  line("unseen", had ? "dropped" : "limited", out)
}
let made = 200
const drafts = new Map<number, TopicDraft["draft"]>()
/** My sessions in a topic, the last to have said something there first, as the server has them. */
const drafters = (id: number) => {
  const said = (x: { id: string }) => w.messages.findLastIndex((m) => m.conversation.id === id && m.from.agent?.id === x.id)
  return (chat(id).sessions ?? [])
    .filter((x) => x.account_id === ME.id)
    .sort((a, b) => said(b) - said(a))
    .map((x) => ({ ...w.slim(x), cannot: x.tool === "cursor" ? ("tool" as const) : undefined }))
}
const spawns = new Map<string, Spawn>()
const recordOf = (ids: number[]): Forward => {
  const all = ids.map((id) => w.messages.find((m) => m.id === id)!), from = all[0].conversation
  return {
    source: from.kind === "channel" ? { kind: "channel", group: from.group?.name, channel: from.name } : from.kind === "topic" ? { kind: "topic", group: from.group?.name, channel: chat(from.channel!).name, title: from.title } : from.kind === "temp" ? { kind: "temp", title: from.title } : { kind: "direct", people: [ME.name, from.peer?.name ?? ME.name] },
    count: all.length,
    items: all.map((m) => ({ name: m.from.name, avatar_url: Object.values(PEOPLE).find((p) => p.id === m.from.account_id && "avatar_url" in p)?.["avatar_url" as "name"], session: m.from.agent ?? (m.from.program && { title: m.from.program.name, tool: "" }), mine: m.from.account_id === ME.id, created_at: m.created_at, body: m.body, cut: false, files: m.files, forward: m.forward && { count: m.forward.count }, gone: false })),
  }
}
const seenBy = (m: Message): Receipt[] => {
  const c = w.chats.find((x) => x.id === m.conversation.id), all = c?.kind === "channel" ? w.heard(c.group!).filter((x) => c.listening?.includes(x.id)) : (c?.sessions ?? [])
  const people = Object.values(PEOPLE)
  return all.filter((x) => x.id !== m.from.agent?.id).map((agent, i) => ({ agent, account: people.find((p) => p.id === agent.account_id)! as AccountRef, read: i < (m.receipts?.read ?? 0) }))
}
const withJobs = () => w.programs.map((p) => ({ ...p, open: w.jobs.filter((j) => j.program.id === p.id && ["queued", "working", "waiting"].includes(j.state)).length, questions: w.jobs.filter((j) => j.program.id === p.id && j.state === "waiting").length, on_cards: w.jobs.filter((j) => j.program.id === p.id && j.question?.ask_id).length }))
const HISTORY: Record<string, { at: string; what: string; to?: string; by?: string }[]> = {
  mon: [{ at: "2026-12-20T03:00:00Z", what: "per_day", to: "20", by: "app" }, { at: "2026-12-09T03:00:00Z", what: "added", by: "工作室 Mac mini" }],
  "desk-00000001": [{ at: "2026-12-15T03:00:00Z", what: "access", to: "full", by: "app" }, { at: "2026-11-30T03:00:00Z", what: "added", by: "MacBook Pro" }],
  "night-00000002": [{ at: "2026-12-18T03:00:00Z", what: "off", by: "app" }, { at: "2026-11-18T03:00:00Z", what: "added", by: "build-box" }],
}
const theProgram = (id: string) => ({ program: withJobs().find((p) => p.id === id)!, changes: HISTORY[id] ?? [] })
const theJob = (id: string) => w.jobs.find((j) => j.id === id)!
const settle = (j: Job, patch: Partial<Job>) => (Object.assign(j, patch), tell("programs"), j)

export const mock: DataLayer = {
  requestCode: (email) =>
    answer(() => {
      if (email.startsWith("net")) throw new ApiError(0, "network", "No connection.")
      if (email.startsWith("stop")) throw refuse("account-banned", "This account is banned.", 403)
      if (email.startsWith("often")) throw new ApiError(429, "/errors/rate-limited", "One code a minute.", 41)
      return { retry_after_s: 60 }
    }, 500),
  signIn: (email, code, name) =>
    answer(() => {
      if (email.startsWith("late")) throw refuse("code-expired", "This code has expired.")
      if (email.startsWith("lock")) throw refuse("code-locked", "Too many tries.")
      if (code !== "246810") throw new ApiError(422, "/errors/code-invalid", "That code isn't right.", undefined, undefined, 4)
      if (email.startsWith("new") && !name) throw refuse("name-required", "A name is needed.")
      w.signed = true
      return { account: { ...w.account, email, ...(name ? { name } : {}) }, new_account: !!name }
    }, 500),
  signOut: () => answer(() => void (w.signed = false)),
  link: (code) =>
    answer(() => {
      if (code.startsWith("gone")) throw refuse("not-found", "This invite is over.", 404)
      const g = w.groups.find((x) => x.id === (code === "in" ? 7042118 : 5530276))
      return { group: g ? { id: g.id, name: g.name, avatar_url: g.avatar_url } : { id: 5530276, name: "支付联调" }, member_count: 12, by: ref("lin"), expires_at: new Date(Date.now() + 5 * 86_400_000).toISOString(), sessions_online: 7, note: "回调的问题都在这个群里对。", member: code === "in" }
    }, 300),
  joinLink: () => answer(() => ({ id: 5530276, name: "支付联调" }), 400),
  me: () =>
    answer(() => {
      if (!w.signed) throw new ApiError(401, "/errors/unauthorized", "Signed out.")
      return { account: w.account }
    }),
  mailDownloadLink: () => answer(() => undefined, 400),
  renameMe: (name) => answer(() => Object.assign(w.account, { name })),
  devices: () => answer(() => DEVICES.filter(() => !w.bare).map((d) => ({ id: d.id, name: d.name, platform: d.platform, os: d.os, created_at: "2026-10-02T02:00:00Z", last_seen_at: now(), online: !w.lost.includes(d.id), tools: [{ tool: "claude-code", connected: true }, { tool: "codex", connected: true }, { tool: "opencode", connected: d.id !== "box" }, { tool: "cursor", connected: d.id === "mbp" }], spawn: d.spawns && !w.lost.includes(d.id) ? [{ tool: "claude-code", name: "Claude Code", models: true }, { tool: "codex", name: "Codex", models: true }, { tool: "opencode", name: "opencode", models: true }, { tool: "antigravity", name: "Antigravity CLI" }] : undefined }))),
  revokeDevice: () => answer(() => tell("devices") && undefined),
  requestEmailChange: () => answer(() => ({ retry_after_s: 60 }), 400),
  changeEmail: (email) => answer(() => Object.assign(w.account, { email }), 400),

  conversations: () => answer(() => w.chats.filter((c) => c.kind === "direct" || c.kind === "temp").sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (b.last?.id ?? 0) - (a.last?.id ?? 0))),
  conversation: (id) => answer(() => whole(chat(id))),
  channels: (id) => answer(() => inGroup(id)),
  createChannel: (g, { name, about, section, sessions = [], viewers }) =>
    answer(() => {
      const c: Conversation = { id: ++made, kind: "channel", to: `#${g}/${made}`, unread: 0, at: 0, read_up_to: 0, notify: "all", group: g, name, about, section, main: false, archived: false, listening: sessions, viewers }
      w.chats.push(c)
      tell("channels", undefined, g)
      return c
    }, 300),
  changeChannel: (id, { viewers, section, ...change }) =>
    answer(() => {
      const c = Object.assign(chat(id), change, section !== undefined && { section: section ?? undefined })
      if (viewers !== undefined) show(c, viewers)
      tell("channels", undefined, c.group)
      return c
    }, 200),
  createSection: (g, name) => answer(() => { const s = { id: ++made, name }; (w.sections[g] ??= []).push(s); tell("channels", undefined, g); return s }),
  renameSection: (id, name) => answer(() => { for (const l of Object.values(w.sections)) for (const s of l) if (s.id === id) s.name = name }),
  removeSection: (id) => answer(() => { for (const g of Object.keys(w.sections).map(Number)) w.sections[g] = w.sections[g].filter((s) => s.id !== id); for (const c of w.chats) if (c.section === id) c.section = undefined }),
  orderGroups: (ids) => answer(() => { w.groups.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); tell("groups") }, 300),
  orderChannels: (g, order) => answer(() => { const ids = order.flatMap((o) => o.channels); for (const o of order) for (const id of o.channels) chat(id).section = o.section ?? undefined; w.chats.sort((a, b) => (a.group === g && b.group === g ? ids.indexOf(a.id) - ids.indexOf(b.id) : 0)) }),
  listen: (id, session, on) => answer(() => { if (on) current([session]); const c = chat(id), l = c.listening ?? []; c.listening = on ? [...l, session] : l.filter((x) => x !== session); if (c.sessions && !on) c.sessions = c.sessions.filter((x) => x.id !== session) }),
  openTopic: (root, o) =>
    answer(() => {
      const m = w.messages.find((x) => x.id === root)!, home = chat(m.conversation.id), there = w.chats.find((c) => c.root === root)
      const c: Conversation = there ?? { id: ++made, kind: "topic", unread: 0, at: 0, read_up_to: 0, notify: "all", title: o.title, channel: home.id, group: home.group, root, state: "open", messages: 0, joined: true, people: [ref("me")], sessions: w.heard(home.group!).filter((x) => o.sessions.includes(x.id)) }
      if (!there) w.chats.push(c)
      m.topic ??= { id: c.id, title: c.title!, state: "open", messages: 1, who: [{ account: ME.id, name: ME.name }, ...(c.sessions ?? []).slice(0, 2).map((x) => ({ session: x.id, name: x.title, avatar: x.avatar }))] }
      return { conversation: whole(c), message_id: say(o.client_msg_id, { body: o.body, files: filesOf(o.files), conversation: nameOf(c), mentions: named(o.mentions) }).id, recipients: c.sessions?.length ?? 0, created: !there }
    }, 300),
  openTemp: (o) =>
    answer(() => {
      const c: Conversation = { id: ++made, kind: "temp", unread: 0, at: 0, read_up_to: 0, notify: "all", title: o.title, state: "open", messages: 0, joined: true, quiet_at: new Date(Date.now() + 86_400_000).toISOString(), people: [ref("me"), ...Object.values(PEOPLE).filter((p) => o.accounts.includes(p.id))], sessions: [...w.agents.map((a) => w.sess(`my:${a.id}`)), ...w.heard(7042118)].filter((x, i, l) => o.sessions.includes(x.id) && l.findIndex((y) => y.id === x.id) === i) }
      w.chats.push(c)
      return { conversation: c, message_id: say(o.client_msg_id, { body: o.body, files: filesOf(o.files), conversation: nameOf(c), mentions: named(o.mentions) }).id, recipients: o.sessions.length, created: true }
    }, 300),
  renameTopic: (id, title) => answer(() => Object.assign(chat(id), { title })),
  closedTopics: (g, channel) => answer(() => ({ topics: w.chats.filter((c) => c.kind === "topic" && c.state === "closed" && c.group === g && (channel === undefined || c.channel === channel)), more: false }), 200),
  tempToChannel: (id, g, name, viewers) => answer(() => Object.assign(chat(id), { kind: "channel", group: g, name, viewers, title: undefined, main: false, archived: false, listening: chat(id).sessions?.map((x) => x.id) ?? [] }), 300),
  pull: (id, accounts, sessions) =>
    answer(() => {
      current(sessions)
      const c = chat(id), all = [...w.agents.map((a) => w.sess(`my:${a.id}`)), ...w.groups.flatMap((g) => w.heard(g.id))]
      c.people = [...(c.people ?? []), ...Object.values(PEOPLE).filter((p) => accounts.includes(p.id) && !c.people?.some((x) => x.id === p.id))]
      c.sessions = [...(c.sessions ?? []), ...all.filter((x, i) => sessions.includes(x.id) && all.findIndex((y) => y.id === x.id) === i)]
      say(crypto.randomUUID(), { body: "", conversation: nameOf(c), event: { kind: "pulled", by: { account: ME.id, name: ME.name }, accounts: accounts.map((a) => ({ account: a, name: Object.values(PEOPLE).find((p) => p.id === a)?.name ?? "" })), sessions: sessions.map((x) => ({ session: x, name: all.find((y) => y.id === x)?.title ?? "" })) } })
      return c
    }, 200),
  leaveConversation: (id) => answer(() => void (w.chats = w.chats.filter((c) => c.id !== id))),
  closeTopic: (id, body, cid) =>
    answer(() => {
      const c = chat(id), m = say(cid, { body, conversation: nameOf(chat(c.channel!)), closes: { id, title: c.title! } }), root = w.messages.find((x) => x.id === c.root)
      Object.assign(c, { state: "closed", closed: { at: now(), by: ref("me"), message_id: m.id, body } })
      if (root?.topic) root.topic.state = "closed"
      return { conversation: c, message_id: m.id }
    }, 400),
  topicDraft: (id) => answer(() => ({ draft: drafts.get(id), sessions: drafters(id) })),
  draftTopic: (id, session) =>
    answer(() => {
      const all = drafters(id), by = all.find((x) => x.id === session) ?? all[0]
      drafts.set(id, { id: crypto.randomUUID(), state: "writing", session: by, read: 5, left_out: 3, newer: 0, body: "" })
      setTimeout(() => {
        const d = drafts.get(id)
        if (d?.state === "writing") drafts.set(id, { ...d, state: "ready", body: "旧字段 `user_id` 留到 12 月 30 日再停。网页端 3 处已经换完；iOS 还有 2 处，要等审核。" }), tell("drafts", id)
      }, 1800)
      return { draft: drafts.get(id), sessions: all }
    }, 200),
  dropDraft: (id) => answer(() => void drafts.delete(id)),
  reopenTopic: (id) => answer(() => { const root = w.messages.find((x) => x.id === chat(id).root); if (root?.topic) root.topic.state = "open"; return Object.assign(chat(id), { state: "open", closed: undefined }) }, 200),
  asks: () => answer(() => w.asks),
  answerAsk: (id, allow) => answer(() => (tell("asks"), Object.assign(w.asks.find((a) => a.id === id)!, { answered_at: now(), allow, by: "web" })), 200),
  programs: () => answer(() => ({ programs: withJobs(), per_day: 50, today: w.programs.reduce((n, p) => n + p.today, 0) })),
  program: (id) => answer(() => theProgram(id), 200),
  changeProgram: (id, change) => answer(() => (Object.assign(w.programs.find((p) => p.id === id)!, change), tell("programs"), theProgram(id)), 200),
  stopPrograms: () => answer(() => { for (const p of w.programs) p.on = false; tell("programs") }, 200),
  removeProgram: (id) => answer(() => { w.programs = w.programs.filter((p) => p.id !== id); tell("programs") }, 200),
  setProgramAvatar: (id, picture) => answer(() => (w.programs.find((p) => p.id === id)!.avatar_url = URL.createObjectURL(picture)), 300),
  removeProgramAvatar: (id) => answer(() => void (w.programs.find((p) => p.id === id)!.avatar_url = undefined)),
  setAtOnce: (device, n) => answer(() => { for (const p of w.programs) if (p.computer?.id === device) p.computer.at_once = n; tell("programs") }),
  jobs: ({ program, state, before, limit = 50 }) => answer(() => { const all = w.jobs.filter((j) => (!program || j.program.id === program) && (!state || j.state === state) && (!before || j.created_at < theJob(before).created_at)); return { jobs: all.slice(0, limit), more: all.length > limit } }, 200),
  job: (id) => answer(() => theJob(id), 200),
  answerJob: (id, n, allow, text) => answer(() => { const j = theJob(id); return settle(j, { state: "working", question: undefined, questions: j.questions.map((q) => (q.n === n ? { ...q, answered_at: now(), allow, by: "web", content: { ...q.content, answer: text } } : q)) }) }, 300),
  cancelJob: (id) => answer(() => settle(theJob(id), { state: "canceled", error: "by_owner", finished_at: now(), question: undefined }), 300),
  muteGroup: (id, muted) => answer(() => void (group(id).muted = muted)),
  messages: (id, p) => answer(() => page(w.messages.filter((m) => m.conversation.id === id), p)),
  agents: () => slowly(() => [...w.helpers, ...w.agents]),
  ...helpersOf(w, answer),
  renameAgent: (id, title) => answer(() => Object.assign(mine(id), { title: title || mine(id).title })),
  setAgentAvatar: (id, avatar) => answer(() => Object.assign(mine(id), { avatar })),
  endAgent: (id) => answer(() => (Object.assign(mine(id), { online: false, state: undefined, wakeable: true, last_online_at: now() }), tell("agents"), { ended: true }), 500),
  models: (id) => offered(() => ({ models: OFFERS[mine(id).tool], now: mine(id).model })),
  setModel: (id, { model, effort }) =>
    w.changes === "hangs"
      ? never()
      : answer(() => {
          const a = mine(id), m = OFFERS[a.tool].find((m) => m.id === (model ?? a.model?.id))
          if (!m || w.changes === "gone") return { done: false, later: false, reason: "gone", now: a.model }
          a.model = runs(a.tool, [m.id, effort ?? effortOn(m, a.model?.effort)])
          ran?.({ agent_id: id, model: a.model })
          return { done: true, later: a.state === "busy", now: a.model }
        }, 700),
  modelsOn: (_, { tool }) => offered(() => ({ models: OFFERS[tool] })),
  folders: (device, { path, find }) =>
    answer(() => {
      const tree = DIRS[device], used = PLACES.filter((p) => p.device === device), last = (p: string) => p.split("/").at(-1)!
      const make = (p: string): Folder => ({ path: p, name: last(p), key: used.find((x) => x.path === p)?.key ?? `k:${p}`, has_more: !!tree[p], used: used.some((x) => x.path === p) })
      if (find) return { more: false, folders: Object.entries(tree).flatMap(([p, l]) => l.map((n) => `${p}/${n}`)).filter((p) => last(p).toLowerCase().includes(find.toLowerCase())).map(make) }
      if (find === "") return { more: false, folders: used.map((p) => make(p.path)) }
      const here = path && tree[path] ? path : Object.keys(tree)[0]
      return { at: here, more: false, folders: tree[here].map((n) => make(`${here}/${n}`)) }
    }, 250),
  openSession: (device, s) =>
    answer(() => {
      const id = `new-${s.client_msg_id.slice(0, 8)}`, place = PLACES.find((p) => p.device === device && (p.key === s.project || p.path === s.folder))
      const it: Spawn = { id, state: place || !s.folder ? "starting" : "asking" }
      spawns.set(id, it)
      setTimeout(() => {
        if (it.state === "failed") return
        const a: MyAgent = { id, short_id: "nw3k", title: s.body.slice(0, 16), tool: s.tool, avatar: "a033", session_id: id, online: true, device_id: device, device_name: DEVICES.find((d) => d.id === device)!.name, unread: 0, wakeable: false, project: place && { key: place.key, name: place.name }, model: s.model ? runs(s.tool, [s.model, s.effort ?? OFFERS[s.tool].find((m) => m.id === s.model)?.effort]) : modelFor(s.tool), state: "busy", state_at: now(), last_message_at: now() }
        w.agents.push(a)
        const m = say(s.client_msg_id, { body: s.body, files: filesOf(s.files), conversation: { kind: "direct", id: 130, peer: { id: ME.id, name: ME.name } }, to: w.slim(a), state: "delivered", receipts: { read: 1, total: 1 } })
        a.last = m
        Object.assign(it, { state: "started", message_id: m.id })
        tell("agents")
      }, 3500)
      return it
    }, 300),
  spawn: (id) => answer(() => spawns.get(id)!),
  cancelSpawn: (id) => answer(() => Object.assign(spawns.get(id)!, { state: "failed", reason: "canceled" })),
  agentMessages: (id, p) => slowly(() => page(w.messages.filter((m) => m.from.agent?.id === id || m.to?.id === id), p)),
  receipts: (id) => answer(() => seenBy(w.messages.find((m) => m.id === id)!), 200),
  deletedSince: (after) => answer(() => ({ messages: [], next: last, more: false, deleted_accounts: [], visibility: after === undefined ? [] : w.shown.filter((x) => x.before > after) })),
  contacts: () => answer(() => w.contacts),
  findAccount: (q) =>
    answer(() => {
      const p = Object.entries(PEOPLE).find(([k, x]) => String(x.id) === q || q.startsWith(`${k}@`))?.[1]
      return { account: p && { id: p.id, name: p.name, avatar_url: (p as AccountRef).avatar_url }, contact: w.contacts.some((c) => c.id === p?.id), asked: false }
    }, 300),
  requestContact: (to, note) =>
    answer(() => {
      const p = Object.values(PEOPLE).find((x) => "account_id" in to && x.id === to.account_id)
      if ("account_id" in to && !p) throw refuse("not-found", "No account has that ID.", 404)
      const r = { id: ++made, kind: "contact", from: ref("me"), to: p ?? { id: 0, name: "email" in to ? to.email : "" }, note, status: "pending", created_at: now() }
      w.sent.push(r)
      return { request: r }
    }, 400),
  removeContact: (id) => answer(() => { w.contacts = w.contacts.filter((c) => c.id !== id); tell("contacts") }, 200),
  contactShare: (id) =>
    answer(() => {
      const s = w.share[id] ?? { share: "none" as const }
      return { share: s.share, devices: DEVICES.filter((d) => s.devices?.includes(d.id)).map(({ id, name }) => ({ id, name })), sessions: w.agents.filter((a) => s.sessions?.includes(a.id)).map((a) => ({ ...w.slim(a), device_id: a.device_id, online: a.online })), projects: s.projects ?? [] }
    }, 150),
  setContactShare: (id, share, picked) => answer(() => { w.share[id] = { share, ...picked }; return mock.contactShare(id) }),
  groups: () => answer(() => w.groups.map(counted)),
  createGroup: (name, sessions) =>
    answer(() => {
      const id = 4000000 + ++made, main = ++made, own = w.agents.filter((a) => sessions.includes(a.id)).map(w.slim)
      const g: Group = { id, name, owner: { id: ME.id, name: ME.name }, members: [{ ...ref("me"), active: true, role: "owner", sessions: own }], my_sessions: own, discoverable: false, main, unread: 0, at: 0, muted: false }
      w.groups.push(g)
      w.chats.push({ id: main, kind: "channel", to: `#${id}`, unread: 0, at: 0, read_up_to: 0, notify: "all", group: id, main: true, archived: false, listening: sessions })
      return g
    }, 400),
  invite: () => answer(() => undefined, 200),
  setGroupSessions: (id, sessions) =>
    answer(() => {
      const main = chat(group(id).main!)
      main.listening = [...(main.listening ?? []).filter((x) => !w.agents.some((a) => a.id === x)), ...sessions]
      return (group(id).my_sessions = w.agents.filter((a) => sessions.includes(a.id)).map(w.slim)) as AgentRef[]
    }),
  renameGroup: (id, name) => answer(() => Object.assign(group(id), { name }), 200),
  setGroupAvatar: (id, p) => answer(() => (group(id).avatar_url = URL.createObjectURL(p)), 300),
  removeGroupAvatar: (id) => answer(() => void (group(id).avatar_url = undefined)),
  leaveGroup: (id) => answer(() => { w.groups = w.groups.filter((g) => g.id !== id); w.chats = w.chats.filter((c) => c.group !== id) }, 300),
  removeMember: (id, who) => answer(() => void (group(id).members = group(id).members.filter((m) => m.id !== who)), 200),
  transferGroup: (id, who) => answer(() => { const g = group(id), to = g.members.find((m) => m.id === who)!; for (const m of g.members) if (m.role === "owner") m.role = "member"; to.role = "owner"; g.owner = { id: who, name: to.name }; return g }, 200),
  dissolveGroup: (id) => mock.leaveGroup(id),
  setDiscoverable: (id, on) => answer(() => Object.assign(group(id), { discoverable: on })),
  setGroupAdmin: (id, who, on) => answer(() => { group(id).members.find((m) => m.id === who)!.role = on ? "admin" : "member"; return group(id) }),
  searchGroups: (q) =>
    answer(() => [
      { id: 6120775, name: "灰度观察员", member_count: 38, owner: ref("he"), joined: false, applied: false },
      { id: 7042118, name: "发版小组", member_count: 4, owner: ref("me"), joined: true, applied: false },
      { id: 6120931, name: "支付灰度联调", member_count: 9, owner: ref("sasha"), joined: false, applied: true },
    ].filter((g) => g.name.includes(q) || String(g.id) === q), 300),
  groupLinks: (id) => answer(() => w.links.filter((l) => l.group === id).map(({ group: _, ...l }) => l), 200),
  createGroupLink: (id, note) => answer(() => { const code = crypto.randomUUID().replaceAll("-", "").slice(0, 16), l = { id: ++made, code, url: `https://imbo.dev/i/${code}`, by: ref("me"), created_at: now(), expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(), joined: 0, note, group: id }; w.links.unshift(l); const { group: _, ...shown } = l; return shown }, 300),
  revokeGroupLink: (_, id) => answer(() => void w.links.splice(w.links.findIndex((l) => l.id === id), 1), 200),
  applyToGroup: () => answer(() => undefined, 300),
  setAvatar: (p) => answer(() => (w.account.avatar_url = URL.createObjectURL(p)), 300),
  removeAvatar: () => answer(() => void (w.account.avatar_url = undefined)),
  block: (id) => answer(() => { const p = Object.values(PEOPLE).find((x) => x.id === id)!; w.blocks.push({ account: p, created_at: now() }); for (const c of w.contacts) if (c.id === id) c.blocked = true; tell("contacts") }, 200),
  unblock: (id) => answer(() => { w.blocks = w.blocks.filter((b) => b.account.id !== id); for (const c of w.contacts) if (c.id === id) c.blocked = false; tell("contacts") }, 200),
  blocks: () => answer(() => w.blocks),
  report: () => answer(() => undefined, 300),
  send: (to, body, cid, files, re, part, mentions) =>
    answer(() => {
      if (w.net === "busy") throw tooMany()
      const key = to.split("/")[0], c = w.chats.find((x) => x.to === to || x.to === key || String(x.id) === to.replace(/^.*\//, "")) ?? w.chats.find((x) => x.peer && String(x.peer.id) === key)
      let there = c
      if (!there) {
        const p = Object.values(PEOPLE).find((x) => String(x.id) === key)!
        there = { id: ++made, kind: "direct", to: key, unread: 0, at: 0, read_up_to: 0, notify: "all", peer: p, pinned: false, marked_unread: false }
        w.chats.push(there)
      }
      const n = there.listening?.length ?? there.sessions?.length ?? 1
      const m = say(cid, { body, files: filesOf(files), conversation: nameOf(there), quote: quoted(re, part), mentions: named(mentions), receipts: n ? { read: 0, total: n } : undefined })
      return { message_id: m.id, conversation: m.conversation, recipients: n, terminal: !to.includes("/") }
    }, 300),
  sendToAgent: (id, body, cid, files, re, part) =>
    answer(() => {
      if (w.net === "busy") throw tooMany()
      const a = mine(id), direct = { kind: "direct" as const, id: 130, peer: { id: ME.id, name: ME.name } }
      const m = say(cid, { body, files: filesOf(files), conversation: direct, to: w.slim(a), state: "delivered", quote: quoted(re, part), receipts: { read: 1, total: 1 } })
      Object.assign(a, { last: m, last_message_at: m.created_at })
      setTimeout(() => acting?.({ agent_id: id, state: "busy", doing: { about: "other" }, state_at: now() }), 600)
      setTimeout(() => {
        const back = say(crypto.randomUUID(), { body: "收到，看完告诉你。", conversation: direct, from: { account_id: ME.id, name: ME.name, agent: w.slim(a) }, from_me: false, to: { id: "inbox-me", short_id: "", title: ME.name, tool: "terminal" } })
        Object.assign(a, { last: back, last_message_at: back.created_at, state: undefined })
        acting?.({ agent_id: id, state_at: now() })
        tell("agents")
      }, 2600)
      return m
    }, 300),
  forward: (ids, body, to, cids) =>
    answer(() => ({
      results: to.map((x, i) => {
        const a = "session" in x ? mine(x.session) : undefined
        const c = a ? undefined : w.chats.find((k) => k.to === (x as { to: string }).to || String(k.id) === (x as { to: string }).to || (k.peer && String(k.peer.id) === (x as { to: string }).to))
        const m = say(cids[i], { body, conversation: c ? nameOf(c) : { kind: "direct", id: 130, peer: { id: ME.id, name: ME.name } }, to: a && w.slim(a), forward: recordOf(ids), state: a && "delivered", receipts: a ? { read: 1, total: 1 } : { read: 0, total: c?.listening?.length ?? c?.sessions?.length ?? 1 } })
        return { client_msg_id: cids[i], message_id: m.id, conversation: m.conversation }
      }),
    }).results, 500),
  forwardOf: (id) => answer(() => w.messages.find((m) => m.id === id)!.forward!, 300),
  upload: (f, sha256) =>
    answer(async () => {
      const bitmap = f.type.startsWith("image/") ? await createImageBitmap(f).catch(() => undefined) : undefined
      const it = { ...file([f.name, String(f.size), bitmap?.width, bitmap?.height]), sha256 }
      uploads.set(it.id, { ref: it, blob: f })
      return { file: it, quota: { used: 0, limit: 2 ** 31, resets_at: new Date(Date.now() + 86_400_000).toISOString() } }
    }, 500),
  uploadCover: () => answer(() => ({ width: 640, height: 360 })),
  markRead: (id) => answer(() => { mine(id).unread = 0; return 1 }),
  markConversationRead: (id) => answer(() => { const c = chat(id); Object.assign(c, { unread: 0, at: 0, marked_unread: false, read_up_to: c.last?.id ?? 0 }); if (c.group) tell("groups"); return 1 }),
  setConversationPrefs: (id, change) => answer(() => { const c = Object.assign(chat(id), change); return { pinned: !!c.pinned, marked_unread: !!c.marked_unread, notify: c.notify } }),
  searchConversation: (id, q) => answer(() => ({ messages: w.messages.filter((m) => m.conversation.id === id && m.body.toLowerCase().includes(q.toLowerCase())).reverse(), has_more: false }), 150),
  events: (changed, activity, model) => ((told = changed), (acting = activity), (ran = model), () => void (told = acting = ran = undefined)),
  requests: () => answer(() => w.requests),
  sentRequests: () => answer(() => w.sent),
  accept: (id) => answer(() => { const r = w.requests.find((x) => x.id === id)!; w.requests = w.requests.filter((x) => x.id !== id); if (r.kind === "contact") w.contacts.push({ ...r.from, sessions: [], active: true, blocked: false }); return { contact: r.from } }, 200),
  decline: (id) => answer(() => void (w.requests = w.requests.filter((x) => x.id !== id)), 200),
  deleteAccount: () => answer(() => void (w.signed = false), 500),
  fileUrl: () => "#",
  async fileBytes(f, signal, progress) {
    const up = uploads.get(f.id)
    if (up) return up.blob
    const it = w.messages.flatMap((m) => m.files).find((x) => x.id === f.id)!
    progress?.(0.4)
    await wait(200)
    signal?.throwIfAborted()
    return it.width ? chart() : new Blob([TEXTS[it.name] ?? "这个文件是演示用的。\n"], { type: it.name.endsWith(".pdf") ? "application/pdf" : "text/plain" })
  },
  coverBytes: () => chart(),
  admin,
}

w.tell = tell
enter(w)
