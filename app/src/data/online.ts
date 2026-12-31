import { z } from "zod"
import * as c from "./contract"
import { currentLang, t } from "@/i18n"
import { ApiError, noAnswer, worded, type DataLayer } from "./layer"
import { API } from "./server"

// imbo-server's browser API, with the session cookie. Every body is parsed with its contract schema.

/**
 * On every request: this page knows channels, messages from programs, and assistants; without it the server answers as it did before there were any. And the
 * page's language, which its mails are written in: it can be another than the browser's.
 */
const always = () => ({ "imbo-api": "4", "accept-language": currentLang() === "zh" ? "zh-CN" : "en" })

let heard: ((answered: boolean) => void) | undefined
/** Told after each request whether the server answered it, whatever it said. */
export const onHeard = (l: (answered: boolean) => void) => void (heard = l)
export const hear = (answered: boolean) => heard?.(answered)

/** A refusal's problem+json: its `type`, and the server's `detail` to show, in the page's language. */
function refused(r: Response, json: unknown) {
  const p = c.problem.safeParse(json)
  const retry = Number(r.headers.get("retry-after")) || undefined
  // Answered, but by what stands in front of the server: the connection is fine.
  return new ApiError(r.status, p.success ? p.data.type : "unknown", (p.success && worded(p.data.type, p.data.detail ?? p.data.title)) || t("Server unavailable. Retry later."), retry, p.data?.reason, p.data?.attempts_left, p.data?.sessions, p.data?.detail)
}
/** `timeout`: it was on its way for `ANSWER_MS`, and the server may have done what it says. */
const lost = (e?: unknown) => new ApiError(0, e instanceof DOMException && e.name === "TimeoutError" ? "timeout" : "network", noAnswer())

/** How long an answer may take, to its end; what carries a picture or a file takes as long as it takes. */
const ANSWER_MS = 30_000
/** All that a page can still be sending as it goes is 64 KB, or the browser sends none of it: a long message waits in the page's own box. */
const SMALL = 2_000

/** What came, and what is in it. A body cut off on the way is no answer, not a wrong one. */
async function ask(path: string, how: RequestInit) {
  try {
    const r = await fetch(API + path, how)
    const json: unknown = r.status === 204 ? undefined : await r.json().catch((e) => {
      if (r.ok) throw e
    })
    return { r, json }
  } catch (e) {
    throw lost(e)
  }
}

/** What stands in front of the server answers with these when the server itself doesn't. */
const byServer = ({ r, json }: Awaited<ReturnType<typeof ask>>) => ![502, 503, 504].includes(r.status) || c.problem.safeParse(json).success

/** `body` goes as JSON, except a Blob (a picture or a file), which goes as is with its own type, or `headers` when given. */
async function call<T extends z.ZodType>(schema: T, method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<z.infer<T>> {
  const raw = body instanceof Blob, sent = body === undefined || raw ? undefined : JSON.stringify(body)
  const how: RequestInit = {
    method,
    credentials: "include",
    // What was just changed gets there though the page is reloaded or closed.
    keepalive: method !== "GET" && !raw && (sent?.length ?? 0) < SMALL,
    headers: { ...always(), ...(headers ?? (body === undefined ? {} : { "content-type": raw ? body.type : "application/json" })) },
    body: raw ? body : sent,
    signal: raw ? undefined : AbortSignal.timeout(ANSWER_MS),
  }
  // Asking can be done twice, and so can what the server does only once however often it comes; both have the same time together.
  const twice = method === "GET" || !!sent?.includes('"client_msg_id":')
  const came = ask(path, how)
  const { r, json } = await (twice
    ? came.then(
        (it) => (byServer(it) ? it : new Promise((r) => setTimeout(r, 1000)).then(() => ask(path, how))),
        (e: ApiError) => (e.type === "network" ? ask(path, how) : Promise.reject(e)),
      )
    : came
  ).catch((e: ApiError) => (hear(false), Promise.reject(e)))
  hear(byServer({ r, json }))
  if (!r.ok) throw refused(r, json)
  const parsed = schema.safeParse(json)
  if (!parsed.success) {
    if (import.meta.env.DEV) console.error(`${method} ${path} doesn't match src/data/contract.ts:\n${z.prettifyError(parsed.error)}`)
    throw new ApiError(r.status, "contract", t("Incompatible response. Refresh."))
  }
  return parsed.data
}
/** The bytes at an address, with the session cookie like every other call. */
async function bytes(path: string, signal?: AbortSignal) {
  let r: Response
  try {
    r = await fetch(API + path, { credentials: "include", headers: always(), signal })
  } catch (e) {
    throw signal?.aborted ? e : lost()
  }
  if (!r.ok) throw refused(r, await r.json().catch(() => undefined))
  return r
}

const get = <T extends z.ZodType>(schema: T, path: string) => call(schema, "GET", path)
const query = (p: Record<string, string | number | undefined> = {}) => {
  const said = Object.entries(p).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)]]))
  return said.length ? `?${new URLSearchParams(said)}` : ""
}
const none = z.undefined()
const any = z.unknown()

export const online = {
  requestCode: (email) => call(c.codeSent, "POST", "/v1/auth/code", { email }),
  signIn: (email, code, name) => call(c.webLogin, "POST", "/v1/web/session", { email, code, name }),
  signOut: () => call(none, "DELETE", "/v1/web/session"),
  link: (code) => get(c.linkPreview, `/v1/links/${encodeURIComponent(code)}`),
  joinLink: async (code) => (await call(c.linkJoined, "POST", `/v1/links/${encodeURIComponent(code)}/join`, {})).group,
  me: () => get(c.me, "/v1/me"),
  mailDownloadLink: () => call(none, "POST", "/v1/me/download-link"),
  renameMe: async (name) => (await call(c.renamed, "PATCH", "/v1/me", { name })).account,
  devices: async () => (await get(c.devices, "/v1/devices")).devices,
  revokeDevice: (id) => call(none, "DELETE", `/v1/devices/${encodeURIComponent(id)}`),
  requestEmailChange: (email) => call(c.codeSent, "POST", "/v1/me/email/code", { email }),
  changeEmail: async (email, code) => (await call(c.emailChanged, "POST", "/v1/me/email", { email, code })).account,
  conversations: async () => (await get(c.conversations, "/v1/conversations")).conversations,
  messages: (id, page) => get(c.messagesPage, `/v1/conversations/${id}/messages${query(page)}`),
  conversation: async (id) => (await get(c.oneConversation, `/v1/conversations/${id}`)).conversation,
  channels: (group) => get(c.channels, `/v1/groups/${group}/channels`),
  createChannel: async (group, channel) => (await call(c.oneConversation, "POST", `/v1/groups/${group}/channels`, channel)).conversation,
  changeChannel: async (id, change) => (await call(c.oneConversation, "PATCH", `/v1/channels/${id}`, change)).conversation,
  createSection: async (group, name) => (await call(c.sectionOne, "POST", `/v1/groups/${group}/sections`, { name })).section,
  renameSection: async (id, name) => void (await call(any, "PATCH", `/v1/sections/${id}`, { name })),
  removeSection: (id) => call(none, "DELETE", `/v1/sections/${id}`),
  orderGroups: (groups) => call(none, "PUT", "/v1/groups/order", { groups }),
  orderChannels: (group, order) => call(none, "PUT", `/v1/groups/${group}/channels/order`, { order }),
  listen: async (id, session, on) => {
    const path = `/v1/conversations/${id}/sessions/${encodeURIComponent(session)}`
    await (on ? call(c.oneConversation, "PUT", path) : call(none, "DELETE", path))
  },
  openTopic: (message, o) => call(c.opened, "POST", "/v1/topics", { message, ...o }),
  openTemp: (o) => call(c.opened, "POST", "/v1/temps", o),
  renameTopic: async (id, title) => (await call(c.oneConversation, "PATCH", `/v1/topics/${id}`, { title })).conversation,
  closedTopics: (group, channel, before) => get(c.closedTopics, `/v1/groups/${group}/topics${query({ channel, state: "closed", before })}`),
  tempToChannel: async (id, group, name, viewers) => (await call(c.oneConversation, "POST", `/v1/temps/${id}/channel`, { group, name, viewers })).conversation,
  pull: async (id, accounts, sessions) => (await call(c.oneConversation, "POST", `/v1/conversations/${id}/pull`, { accounts, sessions })).conversation,
  leaveConversation: (id) => call(none, "DELETE", `/v1/conversations/${id}/people/me`),
  closeTopic: (id, body, client_msg_id) => call(c.topicClosed, "POST", `/v1/topics/${id}/close`, { body, client_msg_id }),
  topicDraft: (id) => get(c.topicDraft, `/v1/topics/${id}/draft`),
  draftTopic: (id, session, client_msg_id) => call(c.topicDraft, "POST", `/v1/topics/${id}/draft`, { session, client_msg_id }),
  dropDraft: (id) => call(none, "DELETE", `/v1/topics/${id}/draft`),
  reopenTopic: async (id) => (await call(c.oneConversation, "POST", `/v1/topics/${id}/reopen`)).conversation,
  asks: async () => (await get(c.asks, "/v1/asks")).asks,
  answerAsk: async (id, allow) => (await call(c.answeredAsk, "POST", `/v1/asks/${encodeURIComponent(id)}/answer`, { allow })).ask,
  programs: () => get(c.programs, "/v1/programs"),
  program: (id) => get(c.programPage, `/v1/programs/${id}`),
  changeProgram: (id, change) => call(c.programPage, "PATCH", `/v1/programs/${id}`, change),
  stopPrograms: async () => void (await call(any, "POST", "/v1/programs/off")),
  removeProgram: (id) => call(none, "DELETE", `/v1/programs/${id}`),
  setProgramAvatar: async (id, picture) => (await call(c.avatarSet, "PUT", `/v1/programs/${id}/avatar`, picture)).avatar_url,
  removeProgramAvatar: (id) => call(none, "DELETE", `/v1/programs/${id}/avatar`),
  setAtOnce: async (id, at_once) => void (await call(any, "PUT", `/v1/programs/computers/${encodeURIComponent(id)}`, { at_once })),
  jobs: (of) => get(c.jobs, `/v1/programs/jobs${query(of)}`),
  job: async (id) => (await get(c.jobOne, `/v1/programs/jobs/${id}`)).job,
  answerJob: async (id, n, allow, answer) => (await call(c.jobOne, "POST", `/v1/programs/jobs/${id}/answer`, { n, allow, content: answer ? { answer } : {} })).job,
  cancelJob: async (id) => (await call(c.jobOne, "POST", `/v1/programs/jobs/${id}/cancel`)).job,
  muteGroup: async (id, muted) => void (await call(any, "PUT", `/v1/groups/${id}/mute`, { muted })),
  agents: async () => (await get(c.myAgents, "/v1/agents")).agents,
  renameAgent: async (id, title) => (await call(c.agentRenamed, "PUT", `/v1/agents/${encodeURIComponent(id)}/title`, { title })).agent,
  setAgentAvatar: async (id, avatar) => (await call(c.agentRenamed, "PUT", `/v1/agents/${encodeURIComponent(id)}/avatar`, { avatar })).agent,
  connectAssistant: async (of) => (await call(c.agentRenamed, "POST", "/v1/assistants", of)).agent,
  changeAssistant: async (id, change) => (await call(c.agentRenamed, "PATCH", `/v1/assistants/${encodeURIComponent(id)}`, change)).agent,
  hookAssistant: async (id, url, key) => (await call(c.agentRenamed, "PUT", `/v1/assistants/${encodeURIComponent(id)}/hook`, { url, key })).agent,
  disconnectAssistant: async (id) => (await call(c.agentRenamed, "POST", `/v1/assistants/${encodeURIComponent(id)}/disconnect`)).agent,
  assistantOnComputer: async (id) => (await call(c.assistantComputer, "POST", `/v1/assistants/${encodeURIComponent(id)}/computer`)).computer,
  mailAssistantLink: (id) => call(none, "POST", `/v1/assistants/${encodeURIComponent(id)}/email`),
  grant: (id) => get(c.grant, `/v1/assistants/grants/${encodeURIComponent(id)}`),
  answerGrant: (id, allow) => call(c.grantAnswer, "POST", `/v1/assistants/grants/${encodeURIComponent(id)}/${allow ? "allow" : "deny"}`),
  endAgent: (id) => call(c.ending, "POST", `/v1/agents/${encodeURIComponent(id)}/end`),
  models: (id) => get(c.modelOffers, `/v1/agents/${encodeURIComponent(id)}/models`),
  setModel: (id, pick) => call(c.modelAnswer, "POST", `/v1/agents/${encodeURIComponent(id)}/model`, pick),
  folders: (device, at) => call(c.folders, "POST", `/v1/devices/${encodeURIComponent(device)}/folders`, at),
  modelsOn: (device, at) => call(c.modelOffers, "POST", `/v1/devices/${encodeURIComponent(device)}/models`, at),
  openSession: async (device, s) => (await call(c.spawnOne, "POST", `/v1/devices/${encodeURIComponent(device)}/sessions`, s)).spawn,
  spawn: async (id) => (await get(c.spawnOne, `/v1/spawns/${encodeURIComponent(id)}`)).spawn,
  cancelSpawn: async (id) => (await call(c.spawnOne, "DELETE", `/v1/spawns/${encodeURIComponent(id)}`)).spawn,
  agentMessages: (id, page) => get(c.messagesPage, `/v1/agents/${encodeURIComponent(id)}/messages${query(page)}`),
  receipts: async (id) => (await get(c.receipts, `/v1/messages/${id}/receipts`)).receipts,
  deletedSince: (after) => get(c.newMessages, `/v1/messages${query({ after, limit: 1 })}`),
  // With their sessions seen in the last 7 days, which a chat can also send to (FLOW-WEB-CHAT S2).
  contacts: async () => (await get(c.contacts, "/v1/contacts?offline=true")).contacts,
  findAccount: (q) => get(c.found, `/v1/accounts/find?q=${encodeURIComponent(q)}`),
  requestContact: (to, note) => call(c.contactRequested, "POST", "/v1/contacts/requests", { ...to, note }),
  removeContact: (id) => call(none, "DELETE", `/v1/contacts/${id}`),
  contactShare: (id) => get(c.contactShare, `/v1/contacts/${id}/share`),
  setContactShare: (id, share, picked) => call(c.contactShare, "PUT", `/v1/contacts/${id}/share`, share === "chosen" ? { share, ...picked } : { share }),
  groups: async () => (await get(c.groups, "/v1/groups")).groups,
  createGroup: async (name, sessions) => (await call(c.groupCreated, "POST", "/v1/groups", { name, sessions })).group,
  invite: async (id, account_id) => void (await call(c.invited, "POST", `/v1/groups/${id}/invites`, { account_id })),
  setGroupSessions: async (id, sessions) => (await call(c.groupSessions, "PUT", `/v1/groups/${id}/sessions`, { sessions })).my_sessions,
  renameGroup: async (id, name) => (await call(c.groupCreated, "PATCH", `/v1/groups/${id}`, { name })).group,
  setGroupAvatar: async (id, picture) => (await call(c.avatarSet, "PUT", `/v1/groups/${id}/avatar`, picture)).avatar_url,
  removeGroupAvatar: (id) => call(none, "DELETE", `/v1/groups/${id}/avatar`),
  leaveGroup: (id) => call(none, "DELETE", `/v1/groups/${id}/members/me`),
  removeMember: (id, account) => call(none, "DELETE", `/v1/groups/${id}/members/${account}`),
  transferGroup: async (id, account_id) => (await call(c.groupCreated, "PUT", `/v1/groups/${id}/owner`, { account_id })).group,
  dissolveGroup: (id) => call(none, "DELETE", `/v1/groups/${id}`),
  setDiscoverable: async (id, discoverable) => (await call(c.groupCreated, "PATCH", `/v1/groups/${id}`, { discoverable })).group,
  setGroupAdmin: async (id, account_id, on) => (await call(c.groupCreated, on ? "PUT" : "DELETE", `/v1/groups/${id}/admins/${account_id}`)).group,
  searchGroups: async (q) => (await get(c.groupHits, `/v1/groups/search?q=${encodeURIComponent(q)}`)).groups,
  applyToGroup: async (id, note) => void (await call(c.invited, "POST", `/v1/groups/${id}/join-requests`, { note: note || undefined })),
  groupLinks: async (id) => (await get(c.groupLinks, `/v1/groups/${id}/links`)).links,
  createGroupLink: async (id, note) => (await call(c.groupLinkOne, "POST", `/v1/groups/${id}/links`, { note: note || undefined })).link,
  revokeGroupLink: (id, link) => call(none, "DELETE", `/v1/groups/${id}/links/${link}`),
  setAvatar: async (picture) => (await call(c.avatarSet, "PUT", "/v1/me/avatar", picture)).avatar_url,
  removeAvatar: () => call(none, "DELETE", "/v1/me/avatar"),
  block: async (account_id) => void (await call(c.blockCreated, "POST", "/v1/blocks", { account_id })),
  unblock: (id) => call(none, "DELETE", `/v1/blocks/${id}`),
  blocks: async () => (await get(c.blocks, "/v1/blocks")).blocks,
  report: async (account_id, reason, note, group_id) => void (await call(c.reported, "POST", "/v1/reports", { account_id, reason, note, group_id })),
  send: (to, body, client_msg_id, files, quote?, quote_text?, mentions?) => call(c.sent, "POST", "/v1/messages", { to, body, client_msg_id, files, quote, quote_text, mentions }),
  sendToAgent: async (id, body, client_msg_id, files, quote?, quote_text?) =>
    (await call(c.sentToAgent, "POST", `/v1/agents/${encodeURIComponent(id)}/messages`, { body, client_msg_id, files, quote, quote_text })).message,
  forward: async (messages, body, to, client_msg_ids) =>
    (await call(c.forwarded, "POST", "/v1/forwards", { messages, body: body || undefined, to: to.map((t, i) => ({ ...t, client_msg_id: client_msg_ids[i] })) })).results,
  forwardOf: async (id, at?) => (await get(c.forwardOne, `/v1/messages/${id}/forward${at ? `?at=${at}` : ""}`)).forward,
  uploadCover: (id, jpeg) => call(c.coverSet, "PUT", `/v1/files/${encodeURIComponent(id)}/cover`, jpeg),
  upload: (file, sha256) =>
    call(c.uploaded, "POST", "/v1/files", file, {
      "content-type": "application/octet-stream",
      "imbo-file-name": encodeURIComponent(file.name),
      "imbo-file-sha256": sha256,
    }),
  markRead: async (id, up_to) => (await call(c.marked, "POST", `/v1/agents/${encodeURIComponent(id)}/read`, { up_to })).marked,
  markConversationRead: async (id, up_to) => (await call(c.marked, "POST", `/v1/conversations/${id}/read`, { up_to })).marked,
  setConversationPrefs: (id, change) => call(c.conversationPrefs, "POST", `/v1/conversations/${id}/prefs`, change),
  searchConversation: (id, q) => get(c.messagesPage, `/v1/conversations/${id}/search?q=${encodeURIComponent(q)}`),
  events: (changed, activity, ran) => {
    // Same host as every other call: through the dev server's proxy, or api.imbo.dev, which gets the session cookie too.
    const url = `${API ? API.replace(/^http/, "ws") : `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`}/v1/events?api=2`
    const waits = [1, 2, 5, 10, 30]
    let ws: WebSocket | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let tries = 0
    let over = false
    const open = () => {
      ws = new WebSocket(url)
      ws.onopen = () => {
        // What changed before it was up was never told.
        changed({ area: "all" })
        tries = 0
      }
      ws.onmessage = (e) => {
        let frame: unknown
        try {
          frame = JSON.parse(e.data)
        } catch {
          return
        }
        const p = c.changed.safeParse(frame)
        if (p.success) return changed(p.data)
        const a = c.activity.safeParse(frame)
        if (a.success) return activity(a.data)
        const r = c.ran.safeParse(frame)
        if (r.success) ran(r.data)
      }
      // Also when it couldn't connect at all.
      ws.onclose = (e) => {
        if (over) return
        // 4401: the sign-in ended. Fetching again finds that out and signs this page out, which closes this for good.
        if (e.code === 4401) return changed({ area: "all" })
        timer = setTimeout(open, waits[Math.min(tries++, waits.length - 1)] * 1000)
      }
    }
    open()
    return () => {
      over = true
      clearTimeout(timer)
      ws?.close()
    }
  },
  requests: async () => (await get(c.requests, "/v1/requests?include=join")).requests,
  sentRequests: async () => (await get(c.requests, "/v1/requests?direction=out&include=join")).requests,
  accept: (id) => call(c.accepted, "POST", `/v1/requests/${id}/accept`, {}),
  decline: async (id) => void (await call(c.declined, "POST", `/v1/requests/${id}/decline`)),
  deleteAccount: () => call(none, "DELETE", "/v1/account", { confirm: "DELETE" }),
  // The response carries Content-Disposition: attachment, so a plain link downloads it.
  fileUrl: (f) => `${API}/v1/files/${encodeURIComponent(f.id)}`,
  // Read piece by piece when someone watches how far it got: the share of Content-Length, or of the size the message
  // gave when there's none.
  fileBytes: async (f, signal, progress) => {
    const r = await bytes(`/v1/files/${encodeURIComponent(f.id)}`, signal)
    try {
      if (!progress || !r.body) return await r.blob()
      const total = Number(r.headers.get("content-length")) || f.size
      const reader = r.body.getReader()
      const parts: Uint8Array<ArrayBuffer>[] = []
      for (let got = 0; ; ) {
        const { done, value } = await reader.read()
        if (done) return new Blob(parts)
        parts.push(value)
        got += value.length
        progress(Math.min(1, got / total))
      }
    } catch (e) {
      throw signal?.aborted ? e : lost()
    }
  },
  coverBytes: async (f) => (await bytes(`/v1/files/${encodeURIComponent(f.id)}/cover`)).blob(),
  admin: {
    reports: (status, page) => get(c.reportsPage, `/v1/admin/reports?status=${status}&page=${page}`),
    report: async (id) => (await get(c.reportOne, `/v1/admin/reports/${id}`)).report,
    resolve: (id, action) => call(c.resolved, "POST", `/v1/admin/reports/${id}/resolve`, { action }),
    accounts: (q, page) => get(c.adminAccountsPage, `/v1/admin/accounts?${new URLSearchParams({ ...(q && { q }), page: String(page) })}`),
    ban: (id) => call(c.banned, "POST", `/v1/admin/accounts/${id}/ban`),
    unban: async (id) => (await call(c.adminAccountOne, "DELETE", `/v1/admin/accounts/${id}/ban`)).account,
    deleteAccount: (id) => call(none, "DELETE", `/v1/admin/accounts/${id}`, { confirm: "DELETE" }),
    stats: () => get(c.stats, "/v1/admin/stats"),
  },
} satisfies DataLayer
