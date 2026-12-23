import { useSyncExternalStore } from "react"
import type { ThreadKey } from "@/data/store"

// Path-based routing: the address holds the tab, what is open and the settings page, so a refresh, a link and the
// browser's Back land on the same screen.
//
//   /sessions[/<session>]                 /chats[/<chat>[/who]]        <chat>: its number, or p<account> before its first message
//   /groups[/<group>[/<channel>[/<topic>]]]                            <topic>: its number, or t<message> before the first thing said in it
//   /groups/new  /groups/<group>/invite  /groups/<group>/settings[/<part>]
//   /contacts[/<account>]  /contacts/new
//   /settings[/<part>[/<item>…]]
//   /login  /welcome  /admin[/users|/dashboard]

const subscribe = (cb: () => void) => {
  addEventListener("popstate", cb)
  return () => removeEventListener("popstate", cb)
}
export const usePath = () => useSyncExternalStore(subscribe, () => location.pathname, () => "/")
/** The query string's parameters, read again whenever the address changes. */
export const useQuery = () => new URLSearchParams(useSyncExternalStore(subscribe, () => location.search, () => ""))

/** `from`: the page this one was opened from, so going up to it takes the browser's Back rather than one more entry. */
export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (to === location.pathname + location.search) return
  const from = opts.replace ? (history.state as { from?: string } | null)?.from : location.pathname
  history[opts.replace ? "replaceState" : "pushState"]({ from }, "", to)
  dispatchEvent(new PopStateEvent("popstate"))
}
/** Up to `to`: the browser's Back when it came from there. */
export function goUp(to: string) {
  if ((history.state as { from?: string } | null)?.from === to) history.back()
  else navigate(to, { replace: true })
}

/** Left click without modifiers stays on the page; anything else falls through to the browser. */
export function onLinkClick(e: React.MouseEvent<HTMLAnchorElement>, replace = false) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  navigate(e.currentTarget.getAttribute("href")!, { replace })
}

export type Tab = "sessions" | "groups" | "chats" | "people" | "me"
export type Place = {
  tab: Tab
  group?: number
  /** The conversation that is open. */
  key?: ThreadKey
  /** The topic open beside its channel; over it on a phone. */
  topic?: ThreadKey
  /** A contact's page. */
  person?: number
  /** From a chat on a phone: the page of who it is with. */
  who?: boolean
  /** A form with a page to itself. */
  page?: "new-group" | "new-contact" | "invite"
  /** My settings, or those of `group`: which part of them, `[]` for their front page. */
  set?: string[]
}

const number = (v?: string) => (v && /^\d{1,15}$/.test(v) ? Number(v) : undefined)
const chatKey = (v?: string): ThreadKey | undefined => {
  if (v?.[0] === "p" && number(v.slice(1))) return `p:${number(v.slice(1))!}`
  return number(v) ? `c:${number(v)!}` : undefined
}
const topicKey = (v?: string): ThreadKey | undefined => (v?.[0] === "t" && number(v.slice(1)) ? `t:${number(v.slice(1))!}` : chatKey(v))

/** What an address points to; undefined for one that isn't of the app itself. */
export function placeOf(path: string): Place | undefined {
  const [, first, a, b, ...rest] = path.split("/").map(decodeURIComponent)
  switch (first) {
    case "sessions":
      return { tab: "sessions", key: a ? `a:${a}` : undefined }
    case "chats":
      return { tab: "chats", key: chatKey(a), who: !!chatKey(a) && b === "who" }
    case "groups": {
      if (a === "new") return { tab: "groups", page: "new-group" }
      const group = number(a)
      if (b === "settings") return { tab: "groups", group, set: rest.filter(Boolean) }
      if (b === "invite") return { tab: "groups", group, page: "invite" }
      return { tab: "groups", group, key: chatKey(b), topic: topicKey(rest[0]) }
    }
    case "contacts":
      return a === "new" ? { tab: "people", page: "new-contact" } : { tab: "people", person: number(a) }
    case "settings":
      return { tab: "me", set: [a, b, ...rest].filter(Boolean) }
  }
  return undefined
}

const seg = (key: ThreadKey) => (key.startsWith("c:") ? key.slice(2) : key.replace(":", ""))
export const sessionPath = (id: string) => `/sessions/${encodeURIComponent(id)}`
export const chatPath = (key: ThreadKey) => `/chats/${seg(key)}`
export const groupPath = (group: number, channel?: ThreadKey | number, topic?: ThreadKey) =>
  `/groups/${group}${channel === undefined ? "" : `/${typeof channel === "number" ? channel : seg(channel)}`}${topic ? `/${seg(topic)}` : ""}`
export const groupSetPath = (group: number, ...part: string[]) => ["/groups", group, "settings", ...part].join("/")
export const personPath = (id: number) => `/contacts/${id}`
export const setPath = (...part: string[]) => ["/settings", ...part.map(encodeURIComponent)].join("/")

/** The page a phone shows under this one. */
export function parentOf(path: string) {
  const p = placeOf(path)
  if (!p) return "/sessions"
  if ((p.set?.length && p.tab !== "groups") || p.topic || p.who) return path.slice(0, path.lastIndexOf("/"))
  if (p.set?.[0] === "sessions") return groupSetPath(p.group!)
  if (p.tab === "groups") return p.page === "invite" ? groupSetPath(p.group!, "members") : p.group && (p.key || p.set) ? `/groups/${p.group}` : "/groups"
  return p.tab === "people" ? (p.person || p.page ? "/contacts" : "/chats") : `/${p.tab === "me" ? "settings" : p.tab}`
}
/** Where a conversation is: a group's under the group, the others among the chats. */
export function talkPath(c: { kind: string; id: number; group?: number | { id: number }; channel?: number }) {
  const g = typeof c.group === "object" ? c.group.id : c.group
  if (g === undefined || c.kind === "temp" || c.kind === "direct") return chatPath(`c:${c.id}`)
  return c.kind === "topic" && c.channel !== undefined ? groupPath(g, c.channel, `c:${c.id}`) : groupPath(g, c.id)
}
