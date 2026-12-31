import { HOMES, homeOf } from "@/assistants/homes"
import type { Grant, Helper, Message } from "@/data/contract"
import { ApiError, type DataLayer } from "@/data/layer"
import { at, ME, type World } from "./world"

// Assistants in other clouds (prototype/parts/3-dot-demo.js): the ones the scenes have, and what the server does about them.

const refuse = (detail: string, status = 404, reason?: string) => new ApiError(status, status === 404 ? "/errors/not-found" : "/errors/invalid-request", detail, undefined, reason)
type Of = Partial<Omit<Helper, "assistant">> & { assistant?: Partial<Helper["assistant"]> }

/** One that is connected, unless it says otherwise. */
export function addHelper(w: World, tool: string, { assistant, ...more }: Of = {}): Helper {
  const home = homeOf(tool)!, n = w.helpers.filter((h) => h.tool === tool).length, id = more.id ?? `${home.path}${n + 1}`
  const h: Helper = {
    id,
    short_id: id,
    session_id: id,
    title: n ? `${home.mate} ${n + 1}` : home.mate,
    tool,
    online: false,
    device_id: null,
    unread: 0,
    wakeable: false,
    ...more,
    assistant: { address: `https://api.imbo.dev/mcp/${home.path}`, added: true, allowed: true, ready: true, ready_at: at("-9 10:00"), denied: false, lost: false, heard_at: at("14:07"), asks: "all", sessions: [], projects: [], open_to_sessions: false, ...assistant },
  }
  w.helpers.push(h)
  return h
}
/** One that isn't yet: how far it got. */
export const begun = (w: World, tool: string, step: 1 | 2 | 3, more: Partial<Helper["assistant"]> = {}) =>
  addHelper(w, tool, { assistant: { added: step > 1, allowed: step > 2, ready: false, ready_at: undefined, heard_at: undefined, ...more } })

/** What this browser knows of it (`Ties` of the store): the row that offers to connect one is closed, unless it is offered. */
export const ties = (w: World, { offer, sent, said }: { offer?: boolean; sent?: "here" | "computer" | "none" | "mail"; said?: string } = {}) => {
  const id = w.helpers.at(-1)?.id ?? ""
  localStorage.setItem(`imbo.helpers.${ME.id}`, JSON.stringify({ off: !offer, sent: sent ? { [id]: sent === "none" ? { by: "computer" } : { by: sent, on: "MacBook Pro" } } : {}, said: said ? { [id]: at(said) } : {} }))
}
/** All its steps are done. */
export function finish(w: World) {
  Object.assign(w.helpers.at(-1)!.assistant, { added: true, allowed: true, ready: true, ready_at: at("14:08") })
  w.tell("agents")
}

let id = 5000
const direct: Message["conversation"] = { kind: "direct", id: 130, peer: { id: ME.id, name: ME.name } }
/** What I said to it (`me`), what it said to me, or to a session of mine (`ask`) and that one back (`answer`). */
export function talk(w: World, h: Helper, ...lines: [who: "me" | "it" | { ask: string } | { answer: string }, time: string, body: string, more?: Partial<Message>][]) {
  for (const [who, time, body, more] of lines) {
    const its = typeof who === "object" && w.agents.find((a) => a.id === ("ask" in who ? who.ask : who.answer))!, back = typeof who === "object" && "answer" in who
    const from = who === "me" ? undefined : its && back ? its : h
    const m: Message = {
      id: ++id,
      from: { account_id: ME.id, name: ME.name, via: from ? undefined : "web", agent: from && w.slim(from) },
      from_me: !from,
      conversation: direct,
      body,
      created_at: time.includes("T") ? time : at(time),
      reply_to: "",
      files: [],
      mentions: [],
      to: who === "me" || back ? w.slim(h) : its ? w.slim(its) : { id: "inbox-me", short_id: "", title: ME.name, tool: "terminal" },
      ...(who === "me" && { state: "delivered" }),
      ...((who === "me" || (its && !back)) && { receipts: { read: 1, total: 1 } }),
      ...more,
    }
    w.messages.push(m)
    Object.assign(h, { last: m, last_message_at: m.created_at })
  }
}

/** The part of the server's API for them. */
export function helpersOf(w: World, answer: <T>(make: () => T | Promise<T>, ms?: number) => Promise<T>) {
  const one = (id: string) => {
    const h = w.helpers.find((x) => x.id === id)
    if (!h) throw refuse("No such assistant.")
    return h
  }
  const put = (id: string, change: Partial<Helper["assistant"]>) => {
    const h = one(id)
    Object.assign(h.assistant, change)
    w.tell("agents")
    return h
  }
  const grantIs = (id: string): Grant => {
    const g = w.grants[id]
    if (!g) throw refuse("This request is over. Start again from the assistant.")
    return g
  }
  return {
    connectAssistant: (of) =>
      answer(() => {
        const begun = "id" in of ? one(of.id) : (w.helpers.find((h) => h.tool === of.tool && !h.assistant.allowed && !h.assistant.gone) ?? addHelper(w, of.tool, { assistant: { added: false, allowed: false, ready: false, ready_at: undefined, heard_at: undefined } }))
        return put(begun.id, { denied: false })
      }, 300),
    changeAssistant: (id, change) => answer(() => put(id, change), 200),
    hookAssistant: (id, url, key) =>
      answer(() => {
        if (!url.startsWith("https://api2.cursor.sh/")) throw refuse("The webhook's address is wrong.", 400, "url")
        if (!key.startsWith("whk_")) throw refuse("The key is wrong.", 400, "key")
        if (url.endsWith("?away")) throw refuse("The webhook didn't answer. Try again shortly.", 400, "unreachable")
        return put(id, { ready: true, ready_at: new Date().toISOString(), gone: undefined, hook: { url } })
      }, 1400),
    disconnectAssistant: (id) => answer(() => put(id, { gone: "person", gone_at: new Date().toISOString(), added: true, allowed: false, ready: false }), 300),
    assistantOnComputer: () => answer(() => "MacBook Pro", 300),
    mailAssistantLink: () => answer(() => undefined, 300),
    grant: (id) => answer(() => grantIs(id)),
    answerGrant: (id, allow) =>
      answer(() => {
        const { tool } = grantIs(id)
        delete w.grants[id]
        const h = w.helpers.find((x) => x.tool === tool && !x.assistant.allowed) ?? begun(w, tool, 2)
        return { redirect: `${location.origin}/?code=demo`, agent: put(h.id, allow ? { allowed: true, denied: false } : { denied: true }) }
      }, 300),
  } satisfies Partial<DataLayer>
}
/** Someone asks to be let in, at `/allow/<path>`. */
export const asksIn = (path: string, expected = true) => (w: World) => {
  const { tool } = HOMES.find((h) => h.path === path)!
  begun(w, tool, 2)
  w.grants[path] = { tool, back: "chatgpt.com", expected }
}
