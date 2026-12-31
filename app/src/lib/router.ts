import { useSyncExternalStore } from "react"
import type { ThreadKey } from "@/data/store"

// Path-based routing: the address holds the tab, what is open and the settings page, so a refresh, a link and the
// browser's Back land on the same screen.
//
//   /sessions[/<session>[/info]]   /connect[/<assistant>]                    <assistant>: `dot`, `grok`, `duet` for another one, else its ID
//   /chats[/<chat>[/who]]        <chat>: its number, or p<account> before its first message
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

/**
 * What the browser keeps with an entry. `n`: how many of ours came before it. `from`: the page this one was opened from,
 * so going up to it takes the browser's Back rather than one more entry. `over`: the entry of what lies over the page
 * (keepOver), which has the page's address.
 */
type Entry = { n?: number; from?: string; over?: boolean } | null
const entry = () => history.state as Entry
const nth = () => entry()?.n ?? 0

/** Set while the browser is on its way back; what is to come after that waits here. */
let after: (() => void)[] | undefined
/** What `keepOver` was told last, and where the page is that it lies over. */
let over = false
let under = 0
function back(then?: () => void) {
  after = then ? [then] : []
  history.back()
}
/** Closes what was opened last over the page; whether there was something. */
let shut = () => false
export const onBack = (run: typeof shut) => void (shut = run)
addEventListener(
  "popstate",
  (e) => {
    // Those that `navigate` sends itself aren't the browser's.
    if (!e.isTrusted) return
    const then = after
    after = undefined
    if (then) {
      then.forEach((run) => run())
      keepOver(over)
    }
    // Forward, to the entry of something that has been closed.
    else if (entry()?.over) back()
    // Safari's Back passes over what was opened under a finger that stayed, and over the page with it: for Safari nobody
    // had touched that. The page is gone back to before anyone else hears of it.
    else if (over && nth() < under) {
      e.stopImmediatePropagation()
      over = false
      after = [shut]
      history.go(under - nth())
    } else shut()
  },
  true,
)
/**
 * While something lies over the page (`on`) it has an entry of its own, so the browser's Back closes that and the page
 * stays; closed another way, its entry goes.
 */
export function keepOver(on: boolean) {
  over = on
  if (after || !!entry()?.over === on) return
  if (!on) return back()
  under = nth()
  history.pushState({ ...entry(), n: under + 1, over: true }, "")
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (to === location.pathname + location.search) return
  if (after) return void after.push(() => navigate(to, opts))
  if (entry()?.over && opts.replace) return back(() => navigate(to, opts))
  // What lay over the page is left with it: its entry becomes the new page's.
  const instead = entry()?.over || opts.replace
  history[instead ? "replaceState" : "pushState"]({ n: nth() + (instead ? 0 : 1), from: opts.replace ? entry()?.from : location.pathname }, "", to)
  dispatchEvent(new PopStateEvent("popstate"))
}
/** What this page was opened from. */
export const cameFrom = () => entry()?.from
/** Up to `to`: the browser's Back when it came from there. */
export function goUp(to: string) {
  if (after) after.push(() => goUp(to))
  else if (entry()?.over) back(() => goUp(to))
  else if (entry()?.from === to) back()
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
  /** From a chat on a phone: the page of who, or which assistant, it is with. */
  who?: boolean
  /** A form with a page to itself. */
  page?: "new-group" | "new-contact" | "invite" | "connect"
  /** The assistant that is being connected; without it, which one is asked. */
  assistant?: string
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
      return { tab: "sessions", key: a ? `a:${a}` : undefined, who: !!a && b === "info" }
    case "connect":
      return { tab: "sessions", page: "connect", assistant: a || undefined }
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
  if (p.page === "connect") {
    // Its steps are opened from many places, and are gone back from to there.
    const from = cameFrom()
    return from && (/^\/(sessions|settings)(\/|$)/.test(from) || (p.assistant && from === "/connect")) ? from : "/sessions"
  }
  // An assistant's details are opened from my settings too.
  if (p.who && p.tab === "sessions" && cameFrom()?.startsWith("/settings")) return cameFrom()!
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
