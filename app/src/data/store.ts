import { useSyncExternalStore } from "react"
import { kindOf } from "@/lib/file-kind"
import { picking, type ModelChoice } from "@/lib/model"
import { partOf } from "@/lib/part"
import { videoCover } from "@/lib/picture"
import type { Accepted, Account, AccountRef, Activity, AgentRef, Ask, Block, Change, Channels, Contact, ContactShare, Conversation, ConversationPrefs, Device, FileRef, Group, GroupHit, Helper, InReplyTo, Member, Message, Model, ModelPick, MyAgent, Program, Ran, Receipt, ReportReason, Request, SentRequest, ShareLevel, Spawn, Uploaded, TopicDraft } from "./contract"
import { ApiError, messageOf, noAnswer, type DataLayer, type HelperChange, type Named, type Page, type Picked, type Start } from "./layer"
import { onHeard, online } from "./online"
import { t } from "@/i18n"

// The only module components read data from. It loads what the page shows from the server, keeps it in one state object,
// and while the page is visible fetches again what the server says changed (FLOW-LIVE); it also refreshes the lists and an
// open chat every 10 s, an open session with the session list every 3 s; a page shown again catches up at once
// (docs/DESIGN.md「网页的界面状态」), but a group's channels only once it is opened. A 401 anywhere goes back to sign-in.

/** The mock build shows made-up data and has its own controls (src/mock). */
export const demo = import.meta.env.VITE_USE_MOCK === "1" ? import("@/mock") : undefined
let api: DataLayer = online

export type Load<T> = { status: "loading" } | { status: "error"; error: ApiError } | { status: "ready"; data: T }
export type Thread = { messages: Message[]; hasMore: boolean; older: "idle" | "loading" | "error" }
/**
 * `c:<conversation ID>` for a chat, a channel, a topic or a huddle; `a:<agent ID>` for everything one of my sessions sent
 * and received; `p:<account ID>` for a chat with a contact before its first message, and `t:<message ID>` for a topic before
 * the first thing said in it: nothing to fetch, and sending moves it to the conversation it starts.
 */
export type ThreadKey = `c:${number}` | `a:${string}` | `p:${number}` | `t:${number}`
/** Nothing of it is on the server yet. */
const unborn = (key: ThreadKey) => key.startsWith("p:") || key.startsWith("t:")
/**
 * A message this App is sending or couldn't send. Retrying reuses `cid` (`client_msg_id`), so the server stores it
 * once. `id` is the server's message number once stored; the entry goes away when that message is in the thread.
 * `inReplyTo`: the message it replies to; a retry still replies to it.
 */
export type Outgoing = {
  cid: string
  to: string
  body: string
  files: FileRef[]
  status: "sending" | "failed"
  /** How often it was too soon for the server, and goes out again by itself. */
  soon?: number
  /** When it was sent from this App, the time on its route line until the server's copy takes its place. */
  at: string
  error?: ApiError
  id?: number
  inReplyTo?: InReplyTo
  /** Whom it names, by ID. */
  mentions?: Named[]
  /** A topic's or a huddle's first message: who is in it from the start. */
  opens?: { sessions: string[]; accounts: number[]; title?: string }
}
/** A file for the next message in a thread: uploading, uploaded (`file`), or not uploaded (`error`, said for people). */
export type Attachment = { key: string; blob: File; name: string; size: number; file?: FileRef; error?: string }
/** A session being opened on a computer. `spawn` is missing until the server took it; `id` is then the session's own. `model`: the one picked for it. */
export type Opening = Omit<Start, keyof ModelPick> & { model?: ModelChoice; device: string; at: string; spawn?: Spawn; error?: ApiError; attached: FileRef[] }

export type State = {
  /** undefined until /v1/me answers, null when signed out. */
  account: Account | null | undefined
  /** This sign-in made the account: the welcome steps come next. */
  isNew: boolean
  /** The server didn't answer the last request: what is sent waits until it does. */
  offline: boolean
  /** /v1/me didn't answer as the page opened; it can be tried again. */
  bootError?: ApiError
  /** Direct chats and huddles; a group's are in `channels`. */
  conversations: Load<Conversation[]>
  agents: Load<MyAgent[]>
  /** My assistants in other clouds, in the server's order. They come with my sessions, and aren't among them. */
  helpers: Helper[]
  contacts: Load<Contact[]>
  groups: Load<Group[]>
  /** Per group, its channels and open topics. */
  channels: Partial<Record<number, Load<Channels>>>
  /** The group the Channels tab shows; the first one until one is picked. */
  group?: number
  /** The sections of my groups folded away in this browser. */
  folded: number[]
  /** The folders my sessions stand under (`spotKey`), as left in this browser: folded away, and with their idle ones shown. The newest are last. */
  spots: Spots
  ties: Ties
  /** Conversations asked for one by one, with who is in them: topics, and any that no list has. */
  details: Partial<Record<number, Load<Conversation>>>
  /** The message each topic was opened from, or will be: it's in the channel, not among the topic's own. */
  roots: Partial<Record<number, Message>>
  /** What my sessions wait for me to allow, and the latest settled, newest first. */
  asks: Ask[]
  programs: Program[]
  /** How many jobs all programs together may hand over in a day, and have. */
  jobsToday: { per_day: number; today: number }
  /** Goes up when something about programs or their jobs changed: what shows them asks again. */
  jobsAt: number
  /** Why the programs didn't come, until they do. */
  programsWhy?: string
  /** Everyone I blocked (API-060). */
  blocks: Load<Block[]>
  /** The sessions being opened from here, and those that didn't open, with what was said to them first. */
  openings: Opening[]
  /** Per session, the model picked for it that it hasn't answered yet. */
  picks: Partial<Record<string, ModelChoice>>
  /** Contact requests, group invitations and requests to join my groups waiting for me (API-009 `include=join`). */
  requests: Request[]
  /** Contact requests I sent that are still waiting (API-009 `direction=out`). */
  sentRequests: SentRequest[]
  /** Groups I asked to join that haven't answered. */
  joinRequests: Request[]
  /** The computers signed in to this account with imbo login (API-006). */
  devices: Load<Device[]>
  /** Per contact, which of my sessions they can see (API-081); fetched when their page opens. */
  shares: Partial<Record<number, Load<ContactShare>>>
  /** Where the message whose read list is open went, and which of those have read it (API-098). */
  receipts: Partial<Record<number, Load<Receipt[]>>>
  /** Per topic whose wrap-up is open here, my draft of it and who can write one. */
  topicDrafts: Partial<Record<number, TopicDraft>>
  threads: Partial<Record<ThreadKey, Load<Thread>>>
  outbox: Partial<Record<ThreadKey, Outgoing[]>>
  /** Files attached to the message being written, per thread (FLOW-WEB-SEND S3, FLOW-WEB-CHAT S3). */
  attachments: Partial<Record<ThreadKey, Attachment[]>>
  /** How many messages this App has sent per thread; the message list goes back to the bottom when it grows. */
  sent: Partial<Record<ThreadKey, number>>
  /** Per thread, the message the next one replies to, shown over the box until it's sent or let go (FLOW-REPLY S1). */
  replying: Partial<Record<ThreadKey, InReplyTo>>
  /** Per thread, its unsent text as the chat list shows it, brought up to date when the chat closes. */
  drafted: Partial<Record<ThreadKey, string>>
  /** The chats taken off this browser's list, each with the ID of its last message then (0: it had none); see `chatsShown`. */
  removed: Partial<Record<number, number>>
  /** Per direct chat, the short ID of the peer's session it sends to; none is the peer's terminal inbox (FLOW-WEB-CHAT S2). */
  sendTo: Partial<Record<number, string>>
  /**
   * Per thread, where what was unread when it opened starts (RULE-031): that message, and how many there were. Gone
   * when the thread closes.
   */
  unreadFrom: Partial<Record<ThreadKey, { id: number; n: number }>>
}

const LOADING = { status: "loading" } as const
const ready = <T>(data: T) => ({ status: "ready", data }) as const
const fresh = (account: Account | null | undefined, isNew = false): State => ({
  account,
  isNew,
  offline: false,
  conversations: LOADING,
  agents: LOADING,
  helpers: [],
  contacts: LOADING,
  groups: LOADING,
  channels: {},
  folded: [],
  spots: { shut: [], more: [] },
  ties: { sent: {}, said: {} },
  details: {},
  roots: {},
  asks: [],
  programs: [],
  jobsToday: { per_day: 50, today: 0 },
  jobsAt: 0,
  blocks: LOADING,
  openings: [],
  picks: {},
  requests: [],
  sentRequests: [],
  joinRequests: [],
  devices: LOADING,
  shares: {},
  receipts: {},
  topicDrafts: {},
  threads: {},
  outbox: {},
  attachments: {},
  sent: {},
  replying: {},
  drafted: {},
  removed: {},
  sendTo: {},
  unreadFrom: {},
})

let state = fresh(undefined)
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  const { outbox, account } = state
  state = { ...state, ...patch }
  if (patch.outbox && account && account.id === state.account?.id) keepOutbox(outbox)
  listeners.forEach((l) => l())
}
export const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l))
export const useStore = () => useSyncExternalStore(subscribe, () => state)
export const getState = () => state

const foreground = () => !document.hidden

const asApiError = (e: unknown) => {
  if (e instanceof ApiError) return e
  console.error(e)
  return new ApiError(0, "unknown", noAnswer())
}

/**
 * What this browser keeps of an account between visits: how its lists are folded, what was being written and what hasn't
 * gone out, and `settled`, up to where it did away with what the server says is gone.
 */
type Kept = { settled?: number; group?: number; folded?: number[]; removed?: Record<number, number>; drafts?: Record<string, string>; outbox?: State["outbox"] }
const keptKey = () => `imbo.kept.${state.account?.id}`
function kept(): Kept {
  try {
    return JSON.parse(localStorage.getItem(keptKey()) ?? "{}")
  } catch {
    return {}
  }
}
function keep(patch: Kept) {
  try {
    localStorage.setItem(keptKey(), JSON.stringify({ ...kept(), ...patch }))
  } catch {
    // A browser that keeps nothing still has it for this visit.
  }
}

type Spots = { shut: string[]; more: string[] }
/**
 * A folder on one of my computers; without its name, so what is left in this browser after a sign-out tells nobody anything.
 * Each computer has keys of its own for its folders, and keeps them when it signs in again; its number is a new one then.
 */
export const spotKey = (a: Pick<MyAgent, "device_id" | "project">) => a.project?.key ?? `${a.device_id}`
const spotsKey = () => `imbo.spots.${state.account?.id}`
function keptSpots(): Spots {
  try {
    return { shut: [], more: [], ...JSON.parse(localStorage.getItem(spotsKey()) ?? "{}") }
  } catch {
    return { shut: [], more: [] }
  }
}
/** Folds a folder of my sessions away (`shut`), or shows its idle ones (`more`), or back. Of the folders that are gone, the newest 200 are remembered. */
export function foldSpot(how: keyof Spots, key: string) {
  const was = state.spots[how], here = new Set(dataOf(state.agents)?.map(spotKey)), next = was.includes(key) ? was.filter((x) => x !== key) : [...was, key]
  const old = new Set(next.filter((x) => !here.has(x)).slice(0, -200)), spots = { ...state.spots, [how]: next.filter((x) => !old.has(x)) }
  set({ spots })
  try {
    localStorage.setItem(spotsKey(), JSON.stringify(spots))
  } catch {
    // A browser that keeps nothing still has it for this visit.
  }
}

/**
 * What this browser knows of the assistants I connect. `off`: the row that offers to was closed. Per assistant, `sent`: how
 * its first step was gone off to from here, with the name of the computer that goes on with it; `said`: when the words for
 * it were copied here.
 */
export type Ties = { off?: boolean; sent: Record<string, { by: "here" | "computer" | "mail"; on?: string }>; said: Record<string, string> }
const tiesKey = () => `imbo.helpers.${state.account?.id}`
function keptTies(): Ties {
  try {
    return { sent: {}, said: {}, ...JSON.parse(localStorage.getItem(tiesKey()) ?? "{}") }
  } catch {
    return { sent: {}, said: {} }
  }
}
function tie(change: (was: Ties) => Partial<Ties>) {
  const was = keptTies(), ties = { ...was, ...change(was) }
  set({ ties })
  try {
    localStorage.setItem(tiesKey(), JSON.stringify(ties))
  } catch {
    // A browser that keeps nothing still has it for this visit.
  }
}
// It is allowed in a tab of its own, which the one with its steps hears of.
addEventListener("storage", (e) => state.account && e.key === tiesKey() && set({ ties: keptTies() }))
export const closeOffer = () => tie(() => ({ off: true }))
/** Once one is connected all this is over: gone again, it is begun anew. */
function untie(helpers: Helper[]) {
  const over = ([id]: [string, unknown]) => helpers.some((h) => h.id === id && h.assistant.ready), left = <T,>(of: Record<string, T>) => Object.fromEntries(Object.entries(of).filter((x) => !over(x)))
  if ([state.ties.sent, state.ties.said].some((x) => Object.entries(x).some(over))) tie((was) => ({ sent: left(was.sent), said: left(was.said) }))
}
export const sentOff = (id: string, how: Ties["sent"][string]) => tie((was) => ({ sent: { ...was.sent, [id]: how } }))
/** The words for it were copied here. */
export const saidTo = (id: string) => tie((was) => ({ said: { ...was.said, [id]: new Date().toISOString() } }))

const everyOut = (all: State["outbox"]) => Object.entries(all).flatMap(([key, out]) => (out ?? []).map((o) => ({ key: key as ThreadKey, o })))
/**
 * What the server hasn't stored outlives the page: opened again, it goes out then. `was`: what waited in this page before;
 * what waits in another one of the same account stays as that one left it.
 */
function keepOutbox(was: State["outbox"]) {
  const mine = everyOut(state.outbox), known = new Set([...everyOut(was), ...mine].map(({ o }) => o.cid)), before = kept().outbox ?? {}
  const waits = [...everyOut(before).filter(({ o }) => !known.has(o.cid)), ...mine.filter(({ o }) => !o.id)]
  if (!waits.length && !Object.keys(before).length) return
  const outbox: State["outbox"] = {}
  // An Error's own words don't go into JSON by themselves.
  for (const { key, o } of waits) (outbox[key] ??= []).push({ ...o, error: o.error && { ...o.error, message: o.error.message } })
  keep({ outbox })
}
/** An answer refused before is one again, not only its words. */
const unsent = (all: State["outbox"]): State["outbox"] =>
  Object.fromEntries(Object.entries(all).map(([key, out]) => [key, out?.map((o) => ({ ...o, error: o.error && new ApiError(o.error.status, o.error.type, o.error.message, o.error.retryAfter) }))]))

const forgetters = new Set<() => void>()
/** What a part of the page has in memory of who is signed in goes as they sign out, or as somebody else signs in. */
export const onForget = (f: () => void) => void forgetters.add(f)
/** Who was signed in last while the page lives. */
let who: string | undefined
/** Takes what was kept of accounts out of this browser and of the page; `but`: not of this one. */
function forget(but?: string) {
  let others = !!who && who !== but
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith("imbo.kept.") && key !== `imbo.kept.${but}`) {
        localStorage.removeItem(key)
        others = true
      }
  } catch {
    // Nothing was kept.
  }
  if (others) forgetters.forEach((f) => f())
  who = but
}

/** Out of the account. Ended by the server because it wasn't used, the same person most likely signs in again and finds what they were writing. */
function end(gone: boolean) {
  stopPolling()
  drafts.clear()
  set(fresh(null))
  if (gone) forget()
}
/** The sign-in ended (expired, or ended elsewhere): back to the sign-in page, which returns here after. */
function expired(e: unknown) {
  if (!(e instanceof ApiError) || e.status !== 401) return false
  if (state.account) end(e.reason === "revoked")
  return true
}

// ── Lists ────────────────────────────────────────────────────────────────────

type ListKey = "conversations" | "agents" | "contacts" | "groups" | "devices" | "blocks"
const fetchers: { [K in ListKey]: () => Promise<State[K] extends Load<infer T> ? T : never> } = {
  conversations: () => api.conversations(),
  agents: () => api.agents(),
  contacts: () => api.contacts(),
  groups: () => api.groups(),
  devices: () => api.devices(),
  blocks: () => api.blocks(),
}

// Each slot counts its requests, so a slow earlier answer never overwrites a later one.
const seq: Record<string, number> = {}
const turn = (key: string) => (seq[key] = (seq[key] ?? 0) + 1)

type ChannelsKey = `channels:${number}`
const channelsKey = (group: number): ChannelsKey => `channels:${group}`
/** Asks for it and shows it. The answer: false when it was changed here since it was asked for, so that it is asked for again. */
const fetchNow = (key: Key, quiet: boolean): Promise<boolean> =>
  key === "requests" ? fetchRequests() : key === "waits" ? fetchWaits() : key === "me" ? fetchMe() : isChannels(key) ? fetchChannels(Number(key.slice("channels:".length)), quiet) : fetchList(key, quiet)
const isChannels = (key: string): key is ChannelsKey => key.startsWith("channels:")
type Key = ListKey | ChannelsKey | "requests" | "waits" | "me"
type Fetch = { done: Promise<void>; next?: Promise<void>; again: boolean }
/** The newest fetch of each list that is out, and the one after it when the list changed since. */
const out = new Map<Key, Fetch>()
/**
 * Fetches a list at once: what is out already was asked for before, and isn't shown any more. `quiet` refreshes behind
 * what's shown: no skeleton, and a failure keeps the old data.
 */
function load(key: Key, quiet = false, again = false): Promise<void> {
  const it: Fetch = {
    again,
    done: fetchNow(key, quiet).then((current) => {
      if (out.get(key) !== it) return out.get(key)?.done
      out.delete(key)
      if (!current && state.account && !changing.get(key)) void load(key, true, true)
    }),
  }
  out.set(key, it)
  return it.done
}
/** Looks whether a list changed. What is out will do: replaced by a newer one each time, a slow answer would never be shown. */
const poll = (key: Key) => out.get(key)?.done ?? load(key, true)
/** The server says that a list changed: what is out may be from before that, so another one follows it. */
function told(key: Key) {
  const it = out.get(key)
  return it ? (it.next ??= it.done.then(() => (state.account ? poll(key) : undefined))) : load(key, true)
}
/**
 * Something in a list was changed here: what is out may be from before that, and is asked for again instead of shown.
 * `once`: not a second time, as what comes in is read one after the other, and no answer would ever be shown.
 */
const outdate = (key: Key, once = false) => void ((once && out.get(key)?.again) || turn(key))
/** The same, and it is fetched. */
function mended(key: Key, once = false) {
  outdate(key, once)
  return told(key)
}
/** How many changes a list shows that the server is only being told of: an answer that comes meanwhile is from before them. */
const changing = new Map<Key, number>()
/** Tells the server of a change that is shown in these lists already, and fetches them again after it. */
async function change<T>(keys: Key[], tell: () => Promise<T>) {
  for (const key of keys) changing.set(key, (changing.get(key) ?? 0) + 1)
  try {
    return await tell()
  } finally {
    for (const key of keys) {
      changing.set(key, changing.get(key)! - 1)
      if (state.account) void mended(key)
    }
  }
}
const isOld = (key: Key, n: number) => seq[key] !== n || !!changing.get(key)
async function fetchList(key: ListKey, quiet: boolean) {
  const n = turn(key)
  const shown = state[key].status === "ready"
  if (!quiet) set({ [key]: LOADING })
  try {
    const got = await fetchers[key](), data = key === "groups" ? inOrder(got as Group[]) : key === "agents" ? asTold(got as MyAgent[], n) : got
    if (isOld(key, n)) return false
    const blocks = key === "blocks" && dataOf(state.blocks)
    if (key === "agents") showMine(data as MyAgent[], shown)
    else set({ [key]: ready(data) })
    if (blocks && idsOf(blocks) !== idsOf(data as Block[])) regroup()
    if (key === "agents" || key === "conversations") showAll()
    if (key === "groups") missingChannels()
  } catch (e) {
    if (isOld(key, n)) return false
    if (!expired(e) && (!quiet || state[key].status !== "ready")) set({ [key]: { status: "error", error: asApiError(e) } })
  }
  return true
}

async function fetchRequests() {
  const n = turn("requests")
  try {
    const [mine, sent] = await Promise.all([api.requests(), api.sentRequests()])
    if (isOld("requests", n)) return false
    set({ requests: mine, sentRequests: sent.flatMap((r) => (r.kind === "contact" && r.to ? [{ ...r, to: r.to }] : [])), joinRequests: sent.filter((r) => r.kind === "join" && r.group) })
  } catch (e) {
    expired(e)
  }
  return true
}
const loadRequests = () => load("requests")

export const retry = (key: ListKey) => load(key)

/** What each session is doing by the live connection's last word, and which list of them was the newest asked for then. */
const doings = new Map<string, { n: number; now: Pick<MyAgent, "state" | "doing" | "stuck_on" | "state_at"> }>()
/** The same for what each runs on, by that or by its answer to a pick. */
const models = new Map<string, { n: number; now: Pick<MyAgent, "model"> }>()
/** The `n`th list of my sessions, with what they do and run on by what was told since it was asked for. */
const asTold = (mine: MyAgent[], n: number) =>
  mine.map((a) => [doings, models].reduce((a, told) => ((told.get(a.id)?.n ?? -1) >= n ? { ...a, ...told.get(a.id)!.now } : a), a))
/** What is known of my sessions and not shown yet, in the order it came; `n`: the load it is shown along with. */
let later: { n: number; change: (mine: MyAgent[]) => MyAgent[] }[] = []
const stuck = (mine: MyAgent[]) => mine.flatMap((a) => (a.online && a.state === "stuck" ? a.id : [])).join()
const isHelper = (a: MyAgent): a is Helper => !!a.assistant
/** What came as my sessions, with my assistants among them. */
function showMine(all: MyAgent[], shown: boolean) {
  const sessions = all.filter((a) => !isHelper(a))
  set({ helpers: all.filter(isHelper), ...(!shown && { agents: ready(sessions) }) })
  if (shown) showAgents(() => sessions)
  untie(state.helpers)
}
/** One of my sessions or assistants. */
export const agentOf = (s: State, id: string) => dataOf(s.agents)?.find((a) => a.id === id) ?? s.helpers.find((a) => a.id === id)
/** All of both, one of them changed. */
function withAgent(id: string, change: (a: MyAgent) => MyAgent): Pick<State, "helpers"> & Partial<Pick<State, "agents">> {
  const mine = dataOf(state.agents), put = <A extends MyAgent>(a: A) => (a.id === id ? (change(a) as A) : a)
  return { helpers: state.helpers.map(put), ...(mine && { agents: ready(mine.map(put)) }) }
}
/** One that gets stuck, or no longer is, takes or gives back the count of a job that waits: it is shown along with that. */
function showAgents(change: (mine: MyAgent[]) => MyAgent[]) {
  const mine = dataOf(state.agents)
  if (!mine) return
  const agents = change(later.reduce((a, l) => l.change(a), mine))
  if (stuck(agents) !== stuck(mine) && state.programs.some((p) => p.questions)) {
    later.push({ n: (seq.waits ?? 0) + 1, change })
    return void loadWaits()
  }
  later = []
  set({ agents: ready(agents) })
}

/** Of the loads of what waits: the last shown and when, the last one my programs were wanted of, the last shown that had them. */
const waits = { shown: 0, at: 0, wanted: 0, had: 0 }
/**
 * What waits for me: what my sessions ask and, `jobs` or while one of theirs waits, my programs. A session on a card or
 * stuck counts for its job (`on_cards`). One shown before the other, the two would count twice for a moment, or not at
 * all: they change together.
 */
async function fetchWaits() {
  const n = turn("waits")
  const its = waits.wanted > waits.had
  if (its && state.programsWhy) set({ programsWhy: undefined })
  const [asks, programs] = await Promise.allSettled([api.asks(), its || state.programs.some((p) => p.questions) ? api.programs() : undefined])
  // Something changed since: the next one has that. Where the next ones keep coming, what is here is shown after a while.
  if (n < waits.shown || (n !== seq.waits && Date.now() - waits.at < 3000)) return true
  const why = programs.status === "rejected" && programs.reason
  if ((asks.status === "rejected" && expired(asks.reason)) || (why && expired(why))) return true
  Object.assign(waits, { shown: n, at: Date.now(), ...(programs.status === "rejected" || programs.value ? { had: n } : {}) })
  const got = programs.status === "fulfilled" && programs.value, mine = dataOf(state.agents), told = later.filter((l) => l.n <= n)
  later = later.filter((l) => l.n > n)
  set({
    ...(asks.status === "fulfilled" && { asks: asks.value }),
    ...(told.length && mine && { agents: ready(told.reduce((a, l) => l.change(a), mine)) }),
    ...(got && { programs: got.programs, jobsToday: { per_day: got.per_day, today: got.today }, jobsAt: state.jobsAt + (its ? 1 : 0) }),
    ...(why && !state.jobsAt && { programsWhy: messageOf(why) }),
  })
  if (told.length) showAll()
  return true
}
const loadWaits = () => load("waits")
/** The next load of what waits has my programs, too. */
const wantPrograms = () => void (waits.wanted = (seq.waits ?? 0) + 1)
export const loadPrograms = () => (wantPrograms(), loadWaits())
/**
 * My yes or no to what a session asks. Settled elsewhere first, the card says so once it's fetched again. Throws ApiError
 * when refused.
 */
export async function answerAsk(id: string, allow: boolean) {
  try {
    const ask = await api.answerAsk(id, allow)
    set({ asks: state.asks.map((a) => (a.id === id ? ask : a)) })
    // What is on its way may be from before the answer.
    waits.shown = turn("waits")
    void loadWaits()
  } catch (e) {
    if (expired(e)) return
    const err = asApiError(e)
    if (err.status === 409 || err.status === 404) return loadWaits()
    throw err
  }
}

// ── Channels ─────────────────────────────────────────────────────────────────

/** Groups whose channels may have changed since they were fetched: fetched again when next opened. */
const behind = new Set<number>()
async function fetchChannels(group: number, quiet: boolean) {
  const key = channelsKey(group)
  const n = turn(key)
  const put = (l?: Load<Channels>) => {
    const { [group]: _, ...rest } = state.channels
    set({ channels: l ? { ...rest, [group]: l } : rest })
  }
  const was = dataOf(state.channels[group] ?? LOADING)?.channels ?? []
  if (!quiet || !state.channels[group]) put(LOADING)
  // Not once the answer is here: it may be from before what was said meanwhile.
  behind.delete(group)
  try {
    const data = await api.channels(group)
    if (isOld(key, n)) return false
    // Archived ones are listed too: one that isn't there any more isn't for me now.
    lose(was.filter((c) => !data.channels.some((x) => x.id === c.id)).map((c) => c.id))
    put(ready(data))
    showAll()
  } catch (e) {
    behind.add(group)
    if (isOld(key, n)) return false
    if (expired(e)) return true
    if (e instanceof ApiError && (e.status === 403 || e.status === 404)) put()
    else if (state.channels[group]?.status !== "ready") put({ status: "error", error: asApiError(e) })
  }
  return true
}
const loadChannels = (group: number) => load(channelsKey(group), true)
export const retryChannels = (group: number) => load(channelsKey(group))
/** The channels of a group, once they are here. Throws ApiError when they can't be had. */
export async function channelsOf(group: number) {
  if (state.channels[group]?.status !== "ready") await poll(channelsKey(group))
  const l = state.channels[group]
  if (l?.status === "error") throw l.error
  return dataOf(l ?? LOADING)?.channels ?? []
}
/** What is unread in a group isn't what its channels here say. */
function moved(g: Group) {
  const { channels, topics } = dataOf(state.channels[g.id] ?? LOADING) ?? { channels: [], topics: [] }
  const heard = [...channels, ...topics].filter((c) => !c.archived && c.notify !== "none" && (c.kind === "channel" || c.joined))
  return heard.reduce((n, c) => n + c.unread, 0) !== g.unread || heard.reduce((n, c) => n + c.at, 0) !== g.at
}
/**
 * The groups this page has never seen the channels of, or where something was said since, one after the other: picking one
 * then shows them at once, and its badge counts what is in them.
 */
let filling = false
async function missingChannels() {
  if (filling) return
  filling = true
  const tried = new Set<number>()
  for (;;) {
    const next = dataOf(state.groups)?.find((g) => !tried.has(g.id) && (!state.channels[g.id] || (behind.has(g.id) && moved(g))))
    if (!next || !state.account) break
    tried.add(next.id)
    await told(channelsKey(next.id))
  }
  filling = false
}
/** The group shown on a phone's Channels tab. */
export const shownGroup = (s: State) => dataOf(s.groups)?.find((g) => g.id === s.group) ?? dataOf(s.groups)?.[0]
/** Shows a group's channels. */
export function openGroup(id: number) {
  if (state.group !== id) {
    set({ group: id })
    keep({ group: id })
  }
  if (behind.has(id)) told(channelsKey(id))
}
/** Folds a section of a group away, or opens it again. */
export function foldSection(id: number) {
  const folded = state.folded.includes(id) ? state.folded.filter((x) => x !== id) : [...state.folded, id]
  set({ folded })
  keep({ folded })
}
/** Which group a channel or a topic is in, as far as this page knows. */
const groupIdOf = (id: number) => conversationOf(state, id)?.group

/** A conversation with who is in it. */
async function loadDetail(id: number) {
  const key = `detail:${id}`
  const n = turn(key)
  try {
    const data = await api.conversation(id)
    if (seq[key] === n) set({ details: { ...state.details, [id]: ready(data) } })
    return data
  } catch (e) {
    if (seq[key] !== n || expired(e) || state.details[id]?.status === "ready") return
    set({ details: { ...state.details, [id]: { status: "error", error: asApiError(e) } } })
  }
}
/** The message a topic was opened from, from its channel. One that is gone, or not mine to see, stays away. */
async function loadRoot({ root, channel }: Pick<Conversation, "root" | "channel">) {
  if (root === undefined || channel === undefined || state.roots[root]) return
  const n = seq.roots
  const put = (m?: Message) => m?.id === root && seq.roots === n && set({ roots: { ...state.roots, [root]: m } })
  const shown = state.threads[`c:${channel}`]
  const here = shown?.status === "ready" ? shown.data.messages.find((m) => m.id === root) : undefined
  if (here) return void put(here)
  const p = await api.messages(channel, { after: root - 1, limit: 1 }).catch(expired)
  if (typeof p === "object") put(p.messages[0])
}
/** Whether a conversation a link names is here; one that couldn't be asked about counts as here. */
export async function chatHere(id: number) {
  if (conversationOf(state, id) || (await loadDetail(id))) return true
  const detail = state.details[id]
  return detail?.status === "error" && ![403, 404].includes(detail.error.status)
}

/** A new channel of a group I run; its number. Throws ApiError when refused. */
export async function createChannel(group: number, channel: { name: string; about?: string; section?: number; sessions?: string[]; viewers?: number[] }) {
  const c = await said(() => api.createChannel(group, channel))
  if (!c) return
  await loadChannels(group)
  return c.id
}
/** `section`: null for none; `viewers`: null for everyone. Archived, a channel leaves the list for everyone in the group. Throws ApiError when refused. */
export async function changeChannel(id: number, change: { name?: string; about?: string; section?: number | null; archived?: boolean; viewers?: number[] | null }) {
  if (!(await act(() => api.changeChannel(id, change)))) return
  const { section, viewers, ...rest } = change
  putChat(id, { ...rest, ...(section !== undefined && { section: section ?? undefined }), ...(viewers !== undefined && { viewers: viewers ?? undefined }) })
  const group = groupIdOf(id)
  if (group) await loadChannels(group)
}
export async function createSection(group: number, name: string) {
  const made = await said(() => api.createSection(group, name))
  if (made) await loadChannels(group)
  return made
}
export async function renameSection(group: number, id: number, name: string) {
  if (await act(() => api.renameSection(id, name))) await loadChannels(group)
}
/** Its channels stay, in no section. */
export async function removeSection(group: number, id: number) {
  if (await act(() => api.removeSection(id))) await loadChannels(group)
}
/** Puts the group's channels in another order at once, and back when the server says no. Throws ApiError. */
export async function orderChannels(group: number, order: { section: number | null; channels: number[] }[]) {
  const l = state.channels[group]
  if (l?.status !== "ready") return
  const byId = new Map(l.data.channels.map((c) => [c.id, c]))
  const channels = order.flatMap((o) => o.channels.flatMap((id) => (byId.has(id) ? [{ ...byId.get(id)!, section: o.section ?? undefined }] : [])))
  set({ channels: { ...state.channels, [group]: ready({ ...l.data, channels: [...channels, ...l.data.channels.filter((c) => c.archived)] }) } })
  await change([channelsKey(group)], () => act(() => api.orderChannels(group, order)))
}
/** The topics of a group, or of one of its channels, that are wrapped up. Throws ApiError. */
export const closedTopics = (group: number, channel?: number, before?: number) => said(() => api.closedTopics(group, channel, before))
/** Whether one of my sessions gets what is said in a channel. Throws ApiError when refused. */
export async function setListening(id: number, sessionId: string, on: boolean) {
  const before = conversationOf(state, id)?.listening
  if (!before) return
  putChat(id, { listening: on ? [...before.filter((x) => x !== sessionId), sessionId] : before.filter((x) => x !== sessionId) })
  const group = groupIdOf(id)
  try {
    await change(group ? [channelsKey(group)] : [], () => act(() => api.listen(id, sessionId, on)))
  } catch (e) {
    putChat(id, { listening: before })
    throw e
  }
}
/** Several of my sessions listen in a channel from now on. The answer: those that were refused, each with why. */
export async function listenAll(id: number, sessions: string[]) {
  const no = new Map<string, unknown>()
  await Promise.all(sessions.map((x) => act(() => api.listen(id, x, true)).catch((e: unknown) => no.set(x, e))))
  const before = conversationOf(state, id)?.listening, group = groupIdOf(id)
  if (before) putChat(id, { listening: [...new Set([...before, ...sessions.filter((x) => !no.has(x))])] })
  if (group) await loadChannels(group)
  return no
}
/** How I put my groups, while the server doesn't have it so yet. */
let wanted: number[] | undefined
const inOrder = (groups: Group[], ids = wanted) => {
  const at = new Map(ids?.map((id, i) => [id, i]))
  return ids ? groups.toSorted((a, b) => (at.get(a.id) ?? ids.length) - (at.get(b.id) ?? ids.length)) : groups
}
/**
 * My groups in this order from here on, wherever I am signed in (RULE-GROUP-ORDER-001). It goes out once the one before it
 * is taken, and only the last. Throws ApiError when refused: they are then as they were.
 */
export async function orderGroups(ids: number[]) {
  const put = (ids?: number[]) => {
    const groups = dataOf(state.groups)
    if (groups) set({ groups: ready(inOrder(groups, ids)) })
  }
  let was = dataOf(state.groups)?.map((g) => g.id)
  const busy = !!wanted
  put((wanted = ids))
  if (busy) return
  try {
    for (let sent; sent !== wanted; was = sent) {
      const next = (sent = wanted)
      if (!(await act(() => api.orderGroups(next)))) return
    }
    void mended("groups")
  } catch (e) {
    put(was)
    throw e
  } finally {
    wanted = undefined
  }
}
/** Silences a whole group for me, or lets it ring again. Throws ApiError when refused. */
export async function muteGroup(id: number, muted: boolean) {
  const put = (muted: boolean) => {
    const groups = dataOf(state.groups)
    if (groups) set({ groups: ready(groups.map((g) => (g.id === id ? { ...g, muted } : g))) })
  }
  put(muted)
  try {
    await change(["groups"], () => act(() => api.muteGroup(id, muted)))
  } catch (e) {
    put(!muted)
    throw e
  }
}

/** API-081 for one contact; `quiet` keeps what's shown while it fetches, and through a failure. */
async function loadShare(accountId: number, quiet = false) {
  const key = `share:${accountId}`
  const n = turn(key)
  const shown = state.shares[accountId]?.status === "ready"
  if (!quiet || !shown) set({ shares: { ...state.shares, [accountId]: LOADING } })
  try {
    const data = await api.contactShare(accountId)
    if (seq[key] === n) set({ shares: { ...state.shares, [accountId]: ready(data) } })
  } catch (e) {
    if (seq[key] !== n || expired(e)) return
    if (!quiet || !shown) set({ shares: { ...state.shares, [accountId]: { status: "error", error: asApiError(e) } } })
  }
}
/** A contact's page opening: what they can see, fetched again each time. */
export const openShare = (accountId: number) => loadShare(accountId, true)
export const retryShare = (accountId: number) => loadShare(accountId)

/**
 * API-098 for the message whose read list is open; what's shown stays while it is fetched again, and if that fails.
 * The count it finds goes on the message wherever it is shown, so the mark agrees with its list.
 */
export async function loadReceipts(messageId: number) {
  const key = `receipts:${messageId}`
  const n = turn(key)
  if (state.receipts[messageId]?.status !== "ready") set({ receipts: { ...state.receipts, [messageId]: LOADING } })
  try {
    const data = await api.receipts(messageId)
    if (seq[key] !== n) return
    set({ receipts: { ...state.receipts, [messageId]: ready(data) } })
    const receipts = { read: data.filter((r) => r.read).length, total: data.length }
    const behind = (m: Message) => m.id === messageId && !!m.receipts && (m.receipts.read !== receipts.read || m.receipts.total !== receipts.total)
    for (const k of Object.keys(state.threads) as ThreadKey[]) {
      const t = state.threads[k]
      if (data.length && t?.status === "ready" && t.data.messages.some(behind))
        setThread(k, ready({ ...t.data, messages: t.data.messages.map((m) => (behind(m) ? { ...m, receipts } : m)) }))
    }
  } catch (e) {
    if (seq[key] !== n || expired(e) || state.receipts[messageId]?.status === "ready") return
    set({ receipts: { ...state.receipts, [messageId]: { status: "error", error: asApiError(e) } } })
  }
}

/** The read list of this message closed. */
export function dropReceipts(messageId: number) {
  turn(`receipts:${messageId}`)
  const { [messageId]: _, ...receipts } = state.receipts
  set({ receipts })
}
/** Opening the sessions or the contacts brings presence up to date. */
export function refreshList(key: ListKey) {
  if (key === "contacts") poll("requests")
  if (key === "agents") poll("waits")
  const group = key === "groups" && shownGroup(state)
  if (group) return Promise.all([poll(key), poll(channelsKey(group.id))])
  return poll(key)
}

// ── Threads ──────────────────────────────────────────────────────────────────

/** The threads on the screen, and how many places show each: a channel and a topic of it stand side by side. */
const openKeys = new Map<ThreadKey, number>()
/** Those of them that can be seen, in as many places: not with a page or a picture over all of it. */
const inSight = new Map<ThreadKey, number>()
const showAll = () => openKeys.forEach((_, key) => markShown(key))

/** Sent messages that are now in the thread leave the outbox in the same update, so neither shows twice. */
function setThread(key: ThreadKey, t: Load<Thread>) {
  const out = state.outbox[key]
  if (t.status !== "ready" || !out?.some((o) => o.id)) return set({ threads: { ...state.threads, [key]: t } })
  const ids = new Set(t.data.messages.map((m) => m.id))
  set({ threads: { ...state.threads, [key]: t }, outbox: { ...state.outbox, [key]: out.filter((o) => !o.id || !ids.has(o.id)) } })
}
const fetchPage = (key: ThreadKey, page?: Page) => (key.startsWith("c:") ? api.messages(Number(key.slice(2)), page) : api.agentMessages(key.slice(2), page))
const NO_MESSAGES = ready<Thread>({ messages: [], hasMore: false, older: "idle" })

export async function loadThread(key: ThreadKey, quiet = false) {
  if (unborn(key)) return setThread(key, NO_MESSAGES)
  const n = turn(key)
  if (!quiet) setThread(key, LOADING)
  try {
    const p = await fetchPage(key)
    if (seq[key] !== n) return
    stale.delete(key)
    waited(key)
    setThread(key, ready({ messages: p.messages, hasMore: p.has_more, older: "idle" }))
    markShown(key)
  } catch (e) {
    if (seq[key] === n && !expired(e)) setThread(key, { status: "error", error: asApiError(e) })
  }
}

/** A message not everyone it's counted for has read (RULE-041): it may still be read, so it is asked for again. */
const unsettled = (m: Message) => !!m.receipts && m.receipts.read < m.receipts.total

/** How many pages of new messages are fetched one after the other; further behind, the thread starts again from its newest. */
const CATCH_UP = 5
/**
 * Appends what arrived after the newest message shown, and refreshes the recent messages that not everyone has read
 * (FLOW-WEB-SEND S8, RULE-041). A failed poll keeps the thread as it is. One fetch per thread at a time:
 * a call while one is out asks for another round after it, so a slow answer is never thrown away for a newer poll.
 */
const fetching = new Map<ThreadKey, boolean>()
async function newer(key: ThreadKey) {
  if (unborn(key)) return
  // It couldn't be fetched as it opened, and what is said in it since isn't seen until it is.
  if (state.threads[key]?.status === "error") return loadThread(key, true)
  if (fetching.has(key)) return void fetching.set(key, true)
  fetching.set(key, false)
  try {
    await fetchNewer(key)
  } finally {
    const again = fetching.get(key)
    fetching.delete(key)
    if (again) newer(key)
  }
}
async function fetchNewer(key: ThreadKey) {
  const t = state.threads[key]
  if (t?.status !== "ready") return
  const n = seq[key]
  const shown = t.data.messages
  const from = shown.slice(-50).find(unsettled) ?? shown.at(-1)
  let after = from && (unsettled(from) ? from.id - 1 : from.id)
  const got: Message[] = []
  let whole: Thread | undefined
  try {
    for (let pages = 0; ; ) {
      const p = await fetchPage(key, after === undefined ? undefined : { after })
      got.push(...p.messages)
      if (after === undefined || !p.has_more || !p.messages.length) break
      after = p.messages[p.messages.length - 1].id
      if (++pages < CATCH_UP) continue
      const newest = await fetchPage(key)
      if (newest.has_more && newest.messages[0].id > after) whole = { messages: newest.messages, hasMore: true, older: "idle" }
      got.push(...newest.messages)
      break
    }
  } catch (e) {
    // Not for me any more, and nobody said so while the connection was away.
    if (!expired(e) && e instanceof ApiError && e.status === 404) void wipe()
    return
  }
  const cur = state.threads[key]
  if (seq[key] !== n || cur?.status !== "ready") return
  const byId = new Map(got.map((m) => [m.id, m]))
  const seen = new Set(cur.data.messages.map((m) => m.id))
  const added = [...byId.values()].filter((m) => !seen.has(m.id))
  const moved = (m: Message) => {
    const now = byId.get(m.id)
    return !!now && marksOf(now) !== marksOf(m)
  }
  // Only what moved is replaced: a message asked for again and found as it was stays the one shown, and its row isn't drawn again.
  if (whole) setThread(key, ready(whole))
  else if (added.length || cur.data.messages.some(moved))
    setThread(key, ready({ ...cur.data, messages: [...cur.data.messages.map((m) => (moved(m) ? byId.get(m.id)! : m)), ...added] }))
  // An open read list follows its message's count.
  for (const m of cur.data.messages) {
    const now = byId.get(m.id)
    if (now && state.receipts[m.id] && (now.receipts?.read !== m.receipts?.read || now.receipts?.total !== m.receipts?.total)) void loadReceipts(m.id)
  }
  const arrived = added.some((m) => !m.from_me)
  const caughtUp = stale.delete(key)
  if (caughtUp) waited(key)
  if (arrived || caughtUp) markShown(key, arrived)
}

/** What of a message still changes once it's said. */
const marksOf = (m: Message) => JSON.stringify([m.state, m.receipts, m.topic])
/** Replaces the messages a thread shows by newer copies of the same ones, where they differ. */
function renew(key: ThreadKey, copies: Map<number, Message>) {
  const t = state.threads[key]
  if (t?.status !== "ready") return
  const now = (m: Message) => {
    const c = copies.get(m.id)
    return c && marksOf(c) !== marksOf(m) ? c : m
  }
  if (t.data.messages.some((m) => now(m) !== m)) setThread(key, ready({ ...t.data, messages: t.data.messages.map(now) }))
}
/** A topic opened from a message in an open channel went on: the message says how far it is. */
async function renewTopics(key: ThreadKey) {
  const t = state.threads[key]
  if (t?.status !== "ready" || unborn(key)) return
  const p = await fetchPage(key).catch(expired)
  if (typeof p === "object") renew(key, new Map(p.messages.map((m) => [m.id, m])))
}

/** The message number up to which this page knows who deleted their account and which channels I can see. */
let settled: number | undefined
/**
 * What someone said goes with their account (RULE-CHANNEL-010), along with what of it is quoted or passed on. The server says
 * that something went but not whose it was, so it is asked: as the page starts, when it says so, and after a time without a
 * connection. A thread with any of it is fetched again, at once if it's open and otherwise when it's opened.
 * The same answer has the channels I was let into or taken out of (RULE-SEEN-004).
 */
async function wipe() {
  const from = settled, p = await api.deletedSince(from).catch(expired)
  if (typeof p !== "object") return
  const before = new Map(p.deleted_accounts.map((d) => [d.account, d.before]))
  settled = Math.max(settled ?? 0, from === undefined ? p.next : 0, ...before.values(), ...p.visibility.map((v) => v.before))
  if (settled !== from) keep({ settled })
  if (p.visibility.length) {
    // In the order it happened: the last of one is how it is now. Out and back in while nobody looked, it is only fetched again.
    const now = [...new Map(p.visibility.map((v) => [v.conversation, v.visible]))]
    lose(now.filter(([, visible]) => !visible).map(([id]) => id))
    regain(now.filter(([, visible]) => visible).map(([id]) => id))
  }
  if (!before.size) return
  const gone = (m?: Message) => !!m && m.id < (before.get(m.from.account_id) ?? 0)
  const has = ({ data }: { data: Thread }) => {
    const here = new Map(data.messages.map((m) => [m.id, m]))
    // Whom a quote is from isn't said where the message itself isn't here.
    return data.messages.some((m) => gone(m) || m.forward || (m.quote?.from_name && (!here.has(m.quote.id) || gone(here.get(m.quote.id)))))
  }
  const hit = new Set<ThreadKey>()
  const threads: State["threads"] = {}
  for (const [key, t] of Object.entries(state.threads) as [ThreadKey, Load<Thread>][]) {
    if (t.status !== "ready" || !has(t)) threads[key] = t
    else if (openKeys.has(key)) {
      hit.add(key)
      threads[key] = ready({ ...t.data, messages: t.data.messages.filter((m) => !gone(m)) })
    }
  }
  set({ threads, roots: Object.fromEntries(Object.entries(state.roots).filter(([, m]) => !gone(m))) })
  for (const k of openKeys.keys()) {
    if (hit.has(k)) void loadThread(k, true)
    const c = k.startsWith("c:") && conversationOf(state, Number(k.slice(2)))
    if (c) void loadRoot(c)
  }
}

type Lost = { ids: Set<number>; chats: Conversation[] }
const lostListeners = new Set<(gone: Lost) => void>()
/** Called with the channels, and the topics in them, that I can't see any more; `chats`: those this page still knew. */
export const onLost = (l: (gone: Lost) => void) => (lostListeners.add(l), () => void lostListeners.delete(l))
/**
 * These channels aren't for me any more (RULE-SEEN-004), nor are the topics in them: what this browser has of them goes,
 * with what I was writing there and what hasn't gone out.
 */
function lose(ids: number[]) {
  if (!ids.length) return
  const gone = new Set(ids)
  const listed = Object.values(state.channels).flatMap((l) => dataOf(l ?? LOADING)?.topics ?? []), asked = Object.values(state.details).flatMap((l) => dataOf(l ?? LOADING) ?? [])
  for (const c of [...listed, ...asked]) if (c.channel !== undefined && gone.has(c.channel)) gone.add(c.id)
  const chats = [...gone].flatMap((id) => conversationOf(state, id) ?? [])
  const inside = (m?: Message) => !!m && gone.has(m.conversation.id)
  // A topic not opened yet hangs in the message it is from.
  const isOf = (key: string) => (key.startsWith("c:") ? gone.has(Number(key.slice(2))) : key.startsWith("t:") && inside(state.roots[Number(key.slice(2))]))
  const without = <T extends object>(all: T, is: (key: string) => boolean) => Object.fromEntries(Object.entries(all).filter(([key]) => !is(key))) as T
  const byId = (key: string) => gone.has(Number(key))
  const said = (Object.keys(state.threads) as ThreadKey[]).filter(isOf).flatMap((key) => (turn(key), dataOf(state.threads[key]!)?.messages ?? []))
  for (const { id } of said) turn(`receipts:${id}`)
  for (const f of said.flatMap((m) => m.files)) [fetched, inFlight, covers].forEach((m) => m.delete(f.id))
  for (const id of gone) turn(`detail:${id}`)
  for (const key of [...drafts.keys()].filter(isOf)) drafts.delete(key)
  keep({ drafts: Object.fromEntries(drafts) })
  // A card passed on from there says where it is from: not to me now.
  const cards = (key: ThreadKey) => dataOf(state.threads[key]!)?.messages.some((m) => m.forward && ["channel", "topic"].includes(m.forward.source.kind))
  const carry = chats.length ? (Object.keys(state.threads) as ThreadKey[]).filter((key) => !isOf(key) && cards(key)) : []
  set({
    channels: Object.fromEntries(
      Object.entries(state.channels).map(([group, l]) => [group, l?.status === "ready" ? ready({ ...l.data, channels: l.data.channels.filter((c) => !gone.has(c.id)), topics: l.data.topics.filter((c) => !gone.has(c.id)) }) : l]),
    ),
    threads: without(state.threads, (key) => isOf(key) || (carry.includes(key as ThreadKey) && !openKeys.has(key as ThreadKey))),
    details: without(state.details, byId),
    topicDrafts: without(state.topicDrafts, byId),
    receipts: without(state.receipts, (id) => said.some((m) => m.id === Number(id))),
    outbox: without(state.outbox, isOf),
    attachments: without(state.attachments, isOf),
    replying: without(state.replying, isOf),
    drafted: without(state.drafted, isOf),
    unreadFrom: without(state.unreadFrom, isOf),
    roots: Object.fromEntries(Object.entries(state.roots).filter(([, m]) => !inside(m))),
  })
  for (const key of carry) if (openKeys.has(key)) void loadThread(key, true)
  lostListeners.forEach((l) => l({ ids: gone, chats }))
}
/** I can see these now, with everything said in them so far: what the page had of them is from before, or that they weren't there. */
function regain(ids: number[]) {
  const here = new Set(ids), keys = ids.map((id): ThreadKey => `c:${id}`)
  for (const key of keys) turn(key)
  set({
    threads: Object.fromEntries(Object.entries(state.threads).filter(([key]) => !keys.includes(key as ThreadKey))),
    details: Object.fromEntries(Object.entries(state.details).filter(([id, l]) => !(here.has(Number(id)) && l?.status === "error"))),
  })
  for (const key of keys) if (openKeys.has(key)) void loadThread(key)
}

const readUpTo: Partial<Record<ThreadKey, number>> = {}
/** The threads just opened and when: the first time what one shows is counted read decides where the unread start. */
const opened = new Map<ThreadKey, number>()
/** Within this long of opening, the count in the list is what was unread when the thread opened. */
const OPENING_MS = 5_000
/** What a thread had to wait for is in, or it is seen only now: on a slow line that alone can take longer than `OPENING_MS`, so it counts from now. */
const waited = (key: ThreadKey) => void (opened.has(key) && opened.set(key, Date.now()))
/**
 * The threads that opened showing what was loaded the time before, or less than the chat list has heard of, until what
 * came in since is fetched: counted on what it shows now, the unread would start among messages already read.
 */
const stale = new Set<ThreadKey>()

/**
 * RULE-031: where the messages unread when the thread opened start. Of those others sent in a chat, or the session sent
 * in its thread, `n` were unread when the list last heard of the thread, which in a chat was at its message `upTo`: the
 * last `n` up to there are unread, and so are all that came after, which the list has not counted yet. Fewer loaded
 * than that, the first of those loaded.
 */
function markUnreadStart(key: ThreadKey, messages: Message[], n: number, upTo = Infinity) {
  // One of my sessions naming me in a channel counts too, as on the server.
  const toMe = (m: Message) => !byMe(state, m) || (!!m.from.agent && m.mentions.some((x) => x.account && isMe(state, x.account)))
  const theirs = messages.filter((m) => !m.event && (key.startsWith("c:") ? toMe(m) : !m.from_me))
  const counted = theirs.filter((m) => m.id <= upTo).length
  const first = theirs[Math.max(counted - n, 0)]
  if (first) set({ unreadFrom: { ...state.unreadFrom, [key]: { id: first.id, n: n + theirs.length - counted } } })
}
/**
 * An open chat or session counts what it shows as read, which takes it out of `imbo inbox` and the badge off the chat
 * (REQ-104, FLOW-WEB-SEND S9); not while the page is hidden. `arrived`: new messages just came in, so the
 * count in the chat or session list is not up to date yet.
 */
async function markShown(key: ThreadKey, arrived = false) {
  const t = state.threads[key]
  const chat = key.startsWith("c:")
  if (!(chat || key.startsWith("a:")) || !inSight.has(key) || !foreground() || t?.status !== "ready" || stale.has(key)) return
  const id = key.slice(2)
  const last = t.data.messages.at(-1)?.id
  const c = chat ? conversationOf(state, Number(id)) : undefined
  const unread = chat ? c?.unread || c?.marked_unread : agentOf(state, id)?.unread
  const before = readUpTo[key] ?? 0
  // The first time the thread's messages and its count are both in, what is unread decides the line, if anything does:
  // what arrives later, with the thread open, never draws one.
  const known = chat ? !!c : !!agentOf(state, id)
  const justOpened = known ? opened.get(key) : undefined
  // Reopened, a thread still shows what was loaded before: the line waits for what came in since.
  const heard = c?.last?.id
  // A chat marked unread after it was read here still has its mark to take off (FLOW-CHAT-PREFS S5).
  if (last === undefined || (last <= before && !c?.marked_unread) || (!unread && !arrived)) {
    // Nothing in it was unread as it opened: what comes from here on draws no line.
    if (last !== undefined && (last <= before ? (heard ?? 0) <= last : heard === last)) opened.delete(key)
    return
  }
  if (justOpened) {
    const opening = Date.now() - justOpened < OPENING_MS
    // The chat list has heard of a message the thread doesn't show yet: its count is of more than is here, so the line
    // waits for the thread to have it.
    if (opening && heard !== undefined && heard > last) {
      stale.add(key)
      return void newer(key)
    }
    opened.delete(key)
    const n = (chat ? c?.unread : (unread as number | undefined)) ?? 0
    if (opening) markUnreadStart(key, t.data.messages, n, heard)
  }
  readUpTo[key] = last
  try {
    if (chat) {
      await api.markConversationRead(Number(id), last)
      putRead(Number(id), true)
    } else {
      await api.markRead(id, last)
      set(withAgent(id, (a) => ({ ...a, unread: 0 })))
    }
    if (!chat) mended("agents", true)
    else if (c?.group) void Promise.all([mended(channelsKey(c.group), true), mended("groups", true)])
    else changed({ area: "lists" })
  } catch (e) {
    if (!expired(e)) readUpTo[key] = before
  }
}

/** A screen shows this thread: load it once, then keep it fresh while it stays open. Returns the cleanup. */
export function openThread(key: ThreadKey) {
  openKeys.set(key, (openKeys.get(key) ?? 0) + 1)
  if (key.startsWith("c:")) {
    const id = Number(key.slice(2))
    const c = conversationOf(state, id)
    // Who is in a topic is only in its own answer.
    if (!c || c.kind === "topic") void loadDetail(id).then((d) => !c && d && loadRoot(d))
    if (c) void loadRoot(c)
    if (c?.group && behind.has(c.group)) told(channelsKey(c.group))
  }
  opened.set(key, Date.now())
  const t = state.threads[key]
  if (t?.status === "ready") stale.add(key)
  if (!t || t.status === "error") loadThread(key)
  else if (t.status === "ready") {
    newer(key)
    markShown(key)
  }
  return () => {
    const more = openKeys.get(key)! - 1
    if (more) return void openKeys.set(key, more)
    openKeys.delete(key)
    stale.delete(key)
    opened.delete(key)
    // Gone as the thread closes, so the next time it opens draws no line before it has counted again.
    if (state.unreadFrom[key]) {
      const { [key]: _, ...rest } = state.unreadFrom
      set({ unreadFrom: rest })
    }
  }
}

/** The open thread can be seen: what is in it is read. Returns the cleanup. */
export function seeThread(key: ThreadKey) {
  inSight.set(key, (inSight.get(key) ?? 0) + 1)
  waited(key)
  markShown(key)
  return () => {
    const more = inSight.get(key)! - 1
    if (more) inSight.set(key, more)
    else inSight.delete(key)
  }
}

export async function loadOlder(key: ThreadKey) {
  const t = state.threads[key]
  if (t?.status !== "ready" || t.data.older === "loading" || !t.data.hasMore || !t.data.messages.length) return
  const before = t.data.messages[0].id, n = seq[key]
  setThread(key, ready({ ...t.data, older: "loading" }))
  try {
    const p = await fetchPage(key, { before })
    if (seq[key] !== n) return
    const cur = state.threads[key]
    if (cur?.status === "ready") setThread(key, ready({ messages: [...p.messages, ...cur.data.messages], hasMore: p.has_more, older: "idle" }))
  } catch (e) {
    const cur = state.threads[key]
    if (!expired(e) && seq[key] === n && cur?.status === "ready") setThread(key, ready({ ...cur.data, older: "error" }))
  }
}

/** The next change to the state, as when a page of older messages another caller asked for comes in. */
const nextChange = () =>
  new Promise<void>((done) => {
    const once = () => {
      listeners.delete(once)
      done()
    }
    listeners.add(once)
  })

/** Up to 10 more pages back until message `id` is in the thread (FLOW-REPLY S6); false when it isn't. */
export async function bringIn(key: ThreadKey, id: number) {
  for (let pages = 0; ; ) {
    const t = state.threads[key]
    if (t?.status !== "ready") return false
    if (t.data.messages.some((m) => m.id === id)) return true
    // Scrolling up is already fetching the page before them.
    if (t.data.older === "loading") {
      await nextChange()
      continue
    }
    if (!t.data.hasMore || pages === 10) return false
    pages++
    await loadOlder(key)
    const after = state.threads[key]
    if (after?.status === "ready" && after.data.older === "error") return false
  }
}

// ── Sending ──────────────────────────────────────────────────────────────────

const setOutbox = (key: ThreadKey, out: Outgoing[]) => set({ outbox: { ...state.outbox, [key]: out } })
const patchOut = (key: ThreadKey, cid: string, patch: Partial<Outgoing>) =>
  setOutbox(key, (state.outbox[key] ?? []).map((o) => (o.cid === cid ? { ...o, ...patch } : o)))

/**
 * Sends, then fetches the thread right away so the stored message shows in its place (FLOW-WEB-CHAT S7); to a session, the
 * session list too, which says whether sending is opening it on its computer (FLOW-WAKE).
 */
async function deliver(key: ThreadKey, o: Outgoing): Promise<"done" | "waits"> {
  try {
    const files = o.files.map((f) => f.id)
    const re = o.inReplyTo?.id
    const part = o.inReplyTo?.text
    if (key.startsWith("p:")) {
      const r = await api.send(o.to, o.body, o.cid, files, re, part, o.mentions)
      await started(key, o, r.conversation.id, r.message_id)
      return "done"
    }
    if (key.startsWith("t:")) {
      const root = Number(key.slice(2))
      const opens = o.opens!
      const r = await api.openTopic(root, { title: opens.title ?? titleFrom(o.body || o.files[0]?.name || ""), body: o.body, client_msg_id: o.cid, files, sessions: opens.sessions, accounts: opens.accounts, mentions: o.mentions })
      await started(key, o, r.conversation.id, r.message_id, r.conversation)
      return "done"
    }
    const id = key.startsWith("a:")
      ? (await api.sendToAgent(key.slice(2), o.body, o.cid, files, re, part)).id
      : (await api.send(o.to, o.body, o.cid, files, re, part, o.mentions)).message_id
    // What is said last in the list is told by the live connection too, but not while that is still being made.
    const group = key.startsWith("c:") ? groupIdOf(Number(key.slice(2))) : undefined
    if (key.startsWith("a:")) told("agents")
    else changed(group ? { area: "channels", group } : { area: "conversations" })
    const t = state.threads[key]
    // A retry after a lost answer: the poll may already have brought the stored message in.
    if (t?.status === "ready" && t.data.messages.some((m) => m.id === id)) discard(key, o.cid)
    else {
      patchOut(key, o.cid, { id })
      newer(key)
    }
  } catch (e) {
    if (expired(e) || (e instanceof ApiError && UNANSWERED.has(e.status))) return "waits"
    const soon = (o.soon ?? 0) + 1
    if (e instanceof ApiError && e.status === 429 && e.retryAfter && soon <= TOO_SOON) {
      patchOut(key, o.cid, { soon })
      // What was written after it waits with it.
      await new Promise((r) => setTimeout(r, e.retryAfter! * 1000))
      return "done"
    }
    patchOut(key, o.cid, { status: "failed", error: asApiError(e) })
  }
  return "done"
}
/** How often a message goes out again when the server said it may, before it says that it didn't go. */
const TOO_SOON = 5
/** No answer, or only from what stands in front of the server: the message is fine, and goes out later. */
export const UNANSWERED = new Set([0, 502, 503, 504])
/** Whether the server answers, signed in or not. */
export const answers = () =>
  api.me().then(
    () => true,
    (e) => e instanceof ApiError && !UNANSWERED.has(e.status),
  )

const going = new Set<ThreadKey>()
/**
 * Sends what waits in a thread, one after the other in the order it was written. Without a connection it all stays, and
 * goes out once the server answers again; sent twice, the server still stores it once (`cid`).
 */
async function sendWaiting(key: ThreadKey) {
  if (going.has(key)) return
  going.add(key)
  for (;;) {
    const next = state.outbox[key]?.find((o) => o.status === "sending" && !o.id)
    if (!next || (await deliver(key, next)) === "waits") break
  }
  going.delete(key)
}
const sendAllWaiting = () => (Object.keys(state.outbox) as ThreadKey[]).forEach(sendWaiting)
onHeard((answered) => {
  // A page on its way to the background loses requests that say nothing about the connection.
  if (state.offline === !answered || (!answered && !foreground())) return
  set({ offline: !answered })
  if (!answered) return
  sendAllWaiting()
  clearTimeout(back)
  back = setTimeout(isBack, wentBack + BACK_MS - Date.now())
})
/** Where the server answers only now and then, all of it asked for again brings on the next time it does: that long is between two. */
const BACK_MS = 10_000
let wentBack = 0
let back: ReturnType<typeof setTimeout> | undefined
function isBack() {
  if (state.offline) return
  wentBack = Date.now()
  // The live connection would wait up to 30 s before trying again.
  disconnect()
  connect()
  changed({ area: "all" })
}

/**
 * The first message to a contact started the chat (REQ-098), or a topic (`c`). The screen it was written on keeps showing it
 * until the conversation is here, its messages with it, and in the lists: then it moves to it, and nothing is seen to change.
 */
async function started(key: ThreadKey, o: Outgoing, id: number, messageId: number, c?: Conversation) {
  const chat: ThreadKey = `c:${id}`
  cameFrom.set(chat, key)
  patchOut(key, o.cid, { id: messageId })
  await (state.threads[chat]?.status === "ready" ? newer(chat) : loadThread(chat))
  // The session picked before the first message (kept under minus the peer's ID) stays picked in the chat.
  const short = key.startsWith("p:") && state.sendTo[-Number(key.slice(2))]
  if (short) chooseRecipient(id, short)
  if (c) set({ details: { ...state.details, [id]: ready(c) } })
  const group = groupIdOf(id)
  await (group ? loadChannels(group) : load("conversations", true))
  const t = state.threads[chat]
  const there = t?.status === "ready" && t.data.messages.some((m) => m.id === messageId)
  set({
    outbox: { ...state.outbox, [key]: (state.outbox[key] ?? []).filter((x) => x.cid !== o.cid), ...(there ? {} : { [chat]: [...(state.outbox[chat] ?? []), { ...o, id: messageId }] }) },
    sent: { ...state.sent, [chat]: (state.sent[chat] ?? 0) + 1 },
  })
  startedListeners.forEach((l) => l(key, id))
}

const cameFrom = new Map<ThreadKey, ThreadKey>()
/** What a chat's page is told apart by. The first message makes a conversation of it: the same page goes on in that. */
export const stayOf = (key: ThreadKey) => cameFrom.get(key) ?? key
const startedListeners = new Set<(key: ThreadKey, conversation: number) => void>()
/** The first message made the conversation: what showed the empty one moves on to it. */
export const onStarted = (l: (key: ThreadKey, conversation: number) => void) => (startedListeners.add(l), () => void startedListeners.delete(l))

// ── Topics ───────────────────────────────────────────────────────────────────

/**
 * A name made of the first words said: up to where they stop, at most as wide as 16 Chinese characters, with no word or
 * number cut in two.
 */
export function titleFrom(text: string) {
  const all = text.trim(), first = all.split(/[，。？！；\n]|[,.?!](?=\s|$)/)[0].trim() || all
  let wide = 0, name = ""
  for (const ch of first) {
    if ((wide += /[\x20-\u024f]/.test(ch) ? 1 : 2) > 32) return (/\w$/.test(name) && /\w/.test(ch) && name.replace(/\s+\S*$/, "")) || name
    name += ch
  }
  return name
}
/** An empty page for a topic from `m`; nothing is on the server until something is said there. */
export const startTopic = (m: Message) => set({ roots: { ...state.roots, [m.id]: m } })
/** The topic opened from a message, once there is one. */
export const topicFrom = (s: State, root: number) =>
  Object.values(s.channels).flatMap((l) => (l && dataOf(l)?.topics) ?? []).find((c) => c.root === root) ??
  Object.values(s.details).flatMap((l) => (l && dataOf(l)) ?? []).find((c) => c.root === root)
/** The sessions a new topic brings along: the one that said the message, and mine that listen in its channel. */
export function broughtTo(s: State, root: number) {
  const m = s.roots[root]
  const c = m && conversationOf(s, m.conversation.id)
  const all = (c?.group && dataOf(s.channels[c.group] ?? LOADING)?.sessions) || []
  return all.filter((x) => c?.listening?.includes(x.id) && (x.id === m?.from.agent?.id || isMe(s, x.account_id)))
}
/** Closes a topic with what came of it, which its channel hears. Throws ApiError when refused; true once it's closed. */
export async function wrapUp(id: number, body: string) {
  let r: Awaited<ReturnType<typeof api.closeTopic>> | undefined
  if (!(await act(async () => (r = await api.closeTopic(id, body, crypto.randomUUID())))) || !r) return false
  set({ details: { ...state.details, [id]: ready({ ...dataOf(state.details[id] ?? LOADING), ...r.conversation }) } })
  if (r.conversation.group) await loadChannels(r.conversation.group)
  return true
}
const putDraft = (id: number, d: TopicDraft) => set({ topicDrafts: { ...state.topicDrafts, [id]: d } })
/** My draft of what came of a topic, and which of my sessions in it can write one; none of them, none can. */
export const openDraft = (id: number) => api.topicDraft(id).then((d) => putDraft(id, d), (e) => void (expired(e) || putDraft(id, { sessions: [] })))
/** Has a session of mine write it, on my own quota. Throws ApiError when refused. */
export const askDraft = (id: number, session?: string) => act(async () => putDraft(id, await api.draftTopic(id, session, crypto.randomUUID())))
/** Stops the one being written. Throws ApiError when refused. */
export async function dropDraft(id: number) {
  await act(() => api.dropDraft(id))
  putDraft(id, { sessions: state.topicDrafts[id]?.sessions ?? [] })
}
/** Throws ApiError when refused. */
export async function renameTopic(id: number, title: string) {
  if (!(await act(() => api.renameTopic(id, title)))) return
  putChat(id, { title })
}
/** A huddle with its first message: its number. Throws ApiError when refused. */
export async function openTemp(body: string, sessions: string[], accounts: number[], files: FileRef[], cid: string) {
  const r = await said(() => api.openTemp({ title: titleFrom(body || files[0]?.name || ""), body, client_msg_id: cid, files: files.map((f) => f.id), sessions, accounts }))
  if (!r) return
  set({ details: { ...state.details, [r.conversation.id]: ready(r.conversation) } })
  await load("conversations", true)
  return r.conversation.id
}
/** Turns a huddle into a channel of a group I run, where everyone in it is; for `viewers` alone, when there are any. Throws ApiError when refused. */
export async function tempToChannel(id: number, group: number, name: string, viewers?: number[]) {
  if (!(await act(() => api.tempToChannel(id, group, name, viewers)))) return false
  await Promise.all([loadChannels(group), load("conversations", true), loadDetail(id)])
  return true
}
/** Brings people and sessions into a topic or a huddle. Throws ApiError when refused. */
export async function pullIn(id: number, accounts: number[], sessions: string[]) {
  const c = await said(() => api.pull(id, accounts, sessions))
  if (!c) return
  set({ details: { ...state.details, [id]: ready(c) } })
  await (c.group ? loadChannels(c.group) : load("conversations", true))
}
/** One of my sessions out of a topic or a huddle. Throws ApiError when refused. */
export async function takeOut(id: number, session: string) {
  if (await act(() => api.listen(id, session, false))) putChat(id, { sessions: conversationOf(state, id)?.sessions?.filter((x) => x.id !== session) })
}
/** Out of a topic or a huddle, with my sessions. Throws ApiError when refused; true once I'm out. */
export async function leaveConversation(id: number) {
  const group = groupIdOf(id)
  if (!(await act(() => api.leaveConversation(id)))) return false
  const { [id]: _, ...details } = state.details
  set({ details })
  dropDrafts([id])
  await (group ? loadChannels(group) : load("conversations", true))
  return true
}
/** Throws ApiError when refused. */
export async function reopen(id: number) {
  let c: Conversation | undefined
  if (!(await act(async () => (c = await api.reopenTopic(id)))) || !c) return
  set({ details: { ...state.details, [id]: ready({ ...dataOf(state.details[id] ?? LOADING), ...c, closed: undefined }) } })
  if (c.group) loadChannels(c.group)
}

/**
 * `to` is the API-015 address in a chat; a session screen sends to its own session and ignores it. The thread's
 * uploaded attachments go with it (`files`, by default) and leave the composer, and so does the message it replies to.
 */
export function send(key: ThreadKey, to: string, body: string, { files = attachedFiles(key), inReplyTo = state.replying[key], mentions, opens }: Partial<Pick<Outgoing, "files" | "inReplyTo" | "mentions" | "opens">> = {}) {
  // Who comes into a new topic is settled now: it may go out from a page opened later, which hasn't loaded them.
  if (key.startsWith("t:")) opens ??= { sessions: broughtTo(state, Number(key.slice(2))).map((x) => x.id), accounts: [] }
  set({ attachments: { ...state.attachments, [key]: [] }, replying: { ...state.replying, [key]: undefined } })
  put(key, { to, body, files, inReplyTo, mentions, opens })
}
/** Takes nothing from the composer. */
function put(key: ThreadKey, m: Pick<Outgoing, "to" | "body" | "files" | "inReplyTo" | "mentions" | "opens">) {
  const o: Outgoing = { ...m, cid: crypto.randomUUID(), status: "sending", at: new Date().toISOString() }
  set({ outbox: { ...state.outbox, [key]: [...(state.outbox[key] ?? []), o] }, sent: { ...state.sent, [key]: (state.sent[key] ?? 0) + 1 } })
  sendWaiting(key)
}
/**
 * Passes messages of one chat on, as a record with `body` under it. Every place has an ID of its own, kept for another try,
 * so none gets it twice; what comes back says of each whether it went.
 */
export async function forwardTo(messages: number[], body: string, to: ({ to: string } | { session: string })[], cids: string[]) {
  const done = await said(() => api.forward(messages, body, to, cids))
  void tick()
  return done
}
/** All of a record; `at`: of the one in its 3rd message, "3". */
export const openForward = (message: number, at?: string) => said(() => api.forwardOf(message, at))

export function resend(key: ThreadKey, cid: string) {
  const o = state.outbox[key]?.find((x) => x.cid === cid)
  if (!o || o.status === "sending") return
  patchOut(key, cid, { status: "sending", error: undefined, soon: undefined })
  sendWaiting(key)
}
/** Sends a failed message again to another address, as a new message. What is being written meanwhile stays. */
export function resendTo(key: ThreadKey, cid: string, to: string) {
  const o = state.outbox[key]?.find((x) => x.cid === cid)
  if (!o || o.status === "sending") return
  discard(key, cid)
  put(key, { to, body: o.body, files: o.files, inReplyTo: o.inReplyTo, mentions: o.mentions })
}
export const discard = (key: ThreadKey, cid: string) => setOutbox(key, (state.outbox[key] ?? []).filter((o) => o.cid !== cid))

/** I said it, or a session of mine did. What a program of mine says is its own. */
export const byMe = (s: State, m: Message) => isMe(s, m.from.account_id) && !m.from.program
/** Who said it, by the name it goes by here: a session's or a program's own, mine "You". */
export const whoOf = (s: State, m: Message) => m.from.agent?.title ?? m.from.program?.name ?? (byMe(s, m) ? t("You") : m.from.name)
/** What a reply shows of a message until the server's own comes: its first 80 characters with newlines as spaces, or its first file's name. */
const quoteOf = (m: Message): InReplyTo => ({
  id: m.id,
  from_name: whoOf(state, m),
  preview: m.body ? Array.from(m.body.replace(/\n/g, " ")).slice(0, 80).join("") : m.files[0]?.name,
})
/** The next message in the thread replies to `m`, or to the part of it that was selected (FLOW-REPLY S1). */
export const replyTo = (key: ThreadKey, m: Message, selected?: string) =>
  set({ replying: { ...state.replying, [key]: { ...quoteOf(m), text: partOf(m.body, selected) } } })
/** It doesn't any more; what's written stays. */
export const stopReplying = (key: ThreadKey) => set({ replying: { ...state.replying, [key]: undefined } })

export const chooseRecipient = (conversationId: number, shortId?: string) => set({ sendTo: { ...state.sendTo, [conversationId]: shortId } })

// ── Attachments ──────────────────────────────────────────────────────────────

/** What one message can carry (API-015): 20 files, 100 MB together. */
export const MAX_FILES = 20
export const MAX_FILES_BYTES = 104_857_600
const quotaUsed = () => t("2 GB limit · Resets 00:00 UTC+8")

/** The day's upload use from the last upload. A refused upload can come back without its answer, so this decides first. */
let quota: Uploaded["quota"] | undefined
const attachedFiles = (key: ThreadKey) => (state.attachments[key] ?? []).flatMap((a) => (a.file ? [a.file] : []))
const setAttachments = (key: ThreadKey, list: Attachment[]) => set({ attachments: { ...state.attachments, [key]: list } })
const patchAttachment = (key: ThreadKey, k: string, patch: Partial<Attachment>) =>
  setAttachments(key, (state.attachments[key] ?? []).map((a) => (a.key === k ? { ...a, ...patch } : a)))

/**
 * Attaches picked files to the next message in `key` and uploads them one after another. Files past 20, over 100 MB,
 * or past 100 MB together are left out; the answer says why, for a toast.
 */
export function attach(key: ThreadKey, picked: File[]): string | undefined {
  const list = [...(state.attachments[key] ?? [])]
  let total = list.reduce((n, a) => n + a.size, 0)
  let why: string | undefined
  for (const p of picked) {
    if (list.length >= MAX_FILES) why = t("{n} files max", { n: MAX_FILES })
    else if (total + p.size > MAX_FILES_BYTES) why = p.size > MAX_FILES_BYTES ? t("{name} exceeds 100 MB", { name: p.name }) : t("100 MB per message")
    else {
      list.push({ key: crypto.randomUUID(), blob: p, name: p.name, size: p.size })
      total += p.size
    }
  }
  setAttachments(key, list)
  uploadAll(key)
  return why
}
export const detach = (key: ThreadKey, k: string) => setAttachments(key, (state.attachments[key] ?? []).filter((a) => a.key !== k))
/** Tries a file that didn't upload again. */
export function reupload(key: ThreadKey, k: string) {
  patchAttachment(key, k, { error: undefined })
  uploadAll(key)
}
const uploading = new Set<ThreadKey>()
async function uploadAll(key: ThreadKey) {
  if (uploading.has(key)) return
  uploading.add(key)
  try {
    for (let a; (a = state.attachments[key]?.find((x) => !x.file && !x.error)); ) patchAttachment(key, a.key, await uploadOne(a))
  } finally {
    uploading.delete(key)
  }
}
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("")
async function uploadOne(a: Attachment): Promise<Partial<Attachment>> {
  if (quota && Date.parse(quota.resets_at) > Date.now() && quota.used + a.size > quota.limit) return { error: quotaUsed() }
  let hash: string
  try {
    // A file moved, deleted or not yet downloaded from the cloud can't be read here.
    hash = hex(await crypto.subtle.digest("SHA-256", await a.blob.arrayBuffer()))
  } catch {
    return { error: t("Can’t read {name}", { name: a.name }) }
  }
  try {
    const r = await api.upload(a.blob, hash)
    quota = r.quota
    return { file: mediaKind(r.file.name) === "video" ? { ...r.file, cover: await uploadCover(a.blob, r.file.id) } : r.file }
  } catch (e) {
    expired(e)
    const err = asApiError(e)
    return { error: err.type === "/errors/upload-quota-exceeded" ? quotaUsed() : messageOf(err) }
  }
}

/**
 * RULE-021: a cover for a video just uploaded, before the message goes. A video with no frame to take, a cover the server
 * refuses and a server without API-094 (404) all leave the video without one; the message goes all the same.
 */
async function uploadCover(video: File, id: string) {
  try {
    return await api.uploadCover(id, await videoCover(video))
  } catch {
    // Without a cover the video shows as a card with a play button.
    return undefined
  }
}

/** Unsent text per thread, kept in this browser; leaving a chat doesn't lose it, sending clears it. */
const drafts = new Map<ThreadKey, string>()
export const draftOf = (key: ThreadKey) => drafts.get(key) ?? ""
export function keepDraft(key: ThreadKey, text: string) {
  if (text) drafts.set(key, text)
  else drafts.delete(key)
  keep({ drafts: Object.fromEntries(drafts) })
}
/** What was being written in chats I am out of. */
const dropDrafts = (ids: number[]) => ids.forEach((id) => drafts.has(`c:${id}`) && (keepDraft(`c:${id}`, ""), showDraft(`c:${id}`)))
/** Hands the chat list a thread's draft as its box goes away; spaces alone aren't a draft. */
export function showDraft(key: ThreadKey) {
  const text = drafts.get(key)?.trim() ? drafts.get(key) : undefined
  if (state.drafted[key] !== text) set({ drafted: { ...state.drafted, [key]: text } })
}

// ── Keeping up ───────────────────────────────────────────────────────────────

/** `lists`: where a message moves the chats, the groups and the sessions, and what is unread there. */
type Moved = Omit<Change, "area"> & { area: Change["area"] | "lists" }
/** Fetches what changed again; the open thread along with what it shows of it (FLOW-LIVE S6). */
function refetch({ area, conversation, group }: Moved) {
  const open = [...openKeys.keys()].filter((k) => !unborn(k))
  /** Of my own chat with my sessions, or of an open one: a session's thread doesn't say which conversation it is. */
  const here = open.filter((k) => k.startsWith("a:") || conversation === undefined || k === `c:${conversation}`)
  const chats = open.flatMap((k) => (k.startsWith("c:") ? Number(k.slice(2)) : []))
  switch (area) {
    case "all": {
      for (const g of dataOf(state.groups) ?? []) behind.add(g.id)
      for (const area of ["conversations", "agents", "contacts", "requests", "groups", "asks", "programs", "devices", "messages"] as const) refetch({ area })
      for (const g of new Set([shownGroup(state)?.id, ...chats.map(groupIdOf)])) if (g) told(channelsKey(g))
      return
    }
    case "requests":
      return void told("requests")
    case "asks":
      return void told("waits")
    case "programs":
      wantPrograms()
      return void told("waits")
    case "messages": {
      here.forEach(newer)
      // Said of no chat, it's that someone's messages went with their account.
      if (conversation === undefined) void wipe()
      // The server says no more than where something was said. Once a second, however many conversations are busy: it takes
      // 600 requests a minute from a sign-in.
      const its = conversation === undefined ? undefined : conversationOf(state, conversation)
      for (const g of its ? [its.group] : (dataOf(state.groups) ?? []).map((g) => g.id)) if (g) behind.add(g)
      changed({ area: "lists" })
      return
    }
    case "lists":
      told("conversations")
      told("groups")
      told("agents")
      return
    case "receipts":
      here.forEach(newer)
      return
    case "drafts":
      if (conversation && state.topicDrafts[conversation]) void openDraft(conversation)
      return
    case "channels": {
      if (!group) return
      const its = chats.flatMap((id) => conversationOf(state, id) ?? []).filter((c) => c.group === group)
      if (group === shownGroup(state)?.id || its.length) told(channelsKey(group))
      else behind.add(group)
      for (const c of its) void (c.kind === "topic" ? loadDetail(c.id) : renewTopics(`c:${c.id}`))
      return
    }
  }
  // What is unread in groups is told as the direct chats' is; and a chat that is read as it goes on says so all the time.
  if (area === "conversations") {
    changed({ area: "lists" })
    open.forEach(newer)
    return
  }
  const loaded = told(area)
  // What a contact can see changed here or elsewhere, or one of my sessions messaged them (RULE-019). Not for someone
  // no longer a contact: the server refuses.
  if (area === "contacts") {
    // Changed on another device, both are told as this, too: whom I block, and my own name and photo.
    told("blocks")
    told("me")
    void loaded.then(() => {
      const contacts = dataOf(state.contacts)
      for (const id of Object.keys(state.shares).map(Number)) if (!contacts || contacts.some((p) => p.id === id)) loadShare(id, true)
    })
  }
  if (area === "agents") open.filter((k) => k.startsWith("a:")).forEach(newer)
}
// What was fetched in the last second, and whether it changed again since.
const settling = new Map<string, boolean>()
/** What changed while the page was hidden: fetched when it is shown again. */
const missed = new Map<string, Moved>()
/**
 * Something in an area changed (API-079, or the page shown again): fetch it again at once, then at most once a
 * second; changes within that second make one more fetch after it.
 */
function changed(change: Moved) {
  if (!state.account) return
  const what = [change.area, change.conversation, change.group].join()
  if (!foreground()) return void missed.set(what, change)
  if (settling.has(what)) return void settling.set(what, true)
  settling.set(what, false)
  refetch(change)
  setTimeout(() => {
    const again = settling.get(what)
    settling.delete(what)
    if (again) changed(change)
  }, 1000)
}
/** What a session is doing now, as told; it isn't asked for again. */
function doing({ agent_id, state: its, doing, stuck_on, state_at }: Activity) {
  const now = { state: its, doing, stuck_on, state_at }
  doings.set(agent_id, { n: seq.agents ?? 0, now })
  if (dataOf(state.agents)?.some((a) => a.id === agent_id)) showAgents((mine) => mine.map((a) => (a.id === agent_id ? { ...a, ...now } : a)))
}
/** What a session runs on now, as told. */
function ran({ agent_id, model }: Ran) {
  models.set(agent_id, { n: seq.agents ?? 0, now: { model } })
  const change = (mine: MyAgent[]) => mine.map((a) => (a.id === agent_id ? { ...a, model } : a)), mine = dataOf(state.agents)
  // It counts for nothing that waits, so it is shown at once; what is held back may be from before it.
  if (later.length) later.push({ n: later.at(-1)!.n, change })
  if (mine) set({ agents: ready(change(mine)) })
}

// The server says what changed as it happens; the polls below stay as a fallback.
let live: (() => void) | undefined
/** What the page began with is here, or didn't come. */
let begun: Promise<unknown> = Promise.resolve()
function connect() {
  // All of it is asked for again when the first answers are here: asked twice at once, the first would count for nothing.
  if (!live && state.account) live = api.events((change) => (change.area === "all" ? void begun.then(() => changed(change)) : changed(change)), doing, ran)
}
function disconnect() {
  live?.()
  live = undefined
}

let timer: ReturnType<typeof setInterval> | undefined
let fastTimer: ReturnType<typeof setInterval> | undefined
function tick() {
  if (!foreground() || !state.account) return
  poll("conversations")
  poll("groups")
  poll("agents")
  poll("waits")
  for (const k of openKeys.keys()) if (k.startsWith("c:")) newer(k)
  sendAllWaiting()
}
/**
 * An open session shows replies and delivery states within 3 s (FLOW-WEB-SEND S8), and whether sending is opening it on
 * its computer (FLOW-WAKE).
 */
function fast() {
  if (!foreground() || !state.account) return
  const open = [...openKeys.keys()].filter((k) => k.startsWith("a:"))
  if (!open.length) return
  open.forEach(newer)
  poll("agents")
}
function startPolling() {
  stopPolling()
  connect()
  timer = setInterval(tick, 10_000)
  fastTimer = setInterval(fast, 3_000)
}
function stopPolling() {
  disconnect()
  clearInterval(timer)
  clearInterval(fastTimer)
  timer = fastTimer = undefined
}
// A hidden page stops asking and keeps the connection; shown again it catches up on what it was told meanwhile.
document.addEventListener("visibilitychange", () => {
  if (!foreground() || !state.account) return
  const all = [...missed.values()]
  missed.clear()
  // What was on its way as the page was hidden may never come.
  for (const key of [...out.keys()]) void load(key, true)
  tick()
  fast()
  all.forEach(changed)
  inSight.forEach((_, key) => waited(key))
  showAll()
})

// ── Session ──────────────────────────────────────────────────────────────────

/** Signed in: loads everything the page shows. */
function begin(account: Account, isNew = false) {
  forget(String(account.id))
  set(fresh(account, isNew))
  later = []
  // Its mark, so that whoever signs in after it is known to be somebody else.
  keep({})
  const { group, folded = [], removed = {}, drafts: written = {}, outbox = {}, settled: upTo } = kept()
  drafts.clear()
  for (const [key, text] of Object.entries(written)) drafts.set(key as ThreadKey, text)
  set({ group, folded, spots: keptSpots(), ties: keptTies(), removed, outbox: unsent(outbox), drafted: Object.fromEntries([...drafts].filter(([, text]) => text.trim())) })
  // What is on its way was asked for as somebody else.
  for (const key of out.keys()) turn(key)
  out.clear()
  waits.shown = turn("waits")
  begun = Promise.all([...(Object.keys(fetchers) as ListKey[]).map((key) => load(key)), loadRequests(), loadPrograms()])
  settled = upTo
  void wipe()
  startPolling()
  sendAllWaiting()
}

/** Loads everything again, as after signing in. */
export const reload = () => state.account && begin(state.account, state.isNew)
/** One poll, now. */
export const refresh = tick
/** The welcome steps are done. */
export const welcomed = () => set({ isNew: false })

/** Gaps before asking /v1/me again as the page opens when it got no answer: a slow network loses the first try now and then. */
const BOOT_RETRIES_MS = [1000, 2000]
/** One that took longer than this wasn't lost on the way: the page says so instead of asking again. */
const LOST_MS = 10_000
/** The page opening: /v1/me says whether this browser is signed in, and as whom. */
export async function boot() {
  set({ bootError: undefined })
  if (demo) api = (await demo).mock
  const from = Date.now()
  for (let n = 0; ; n++) {
    try {
      return begin((await api.me()).account)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return set(fresh(null))
      const unanswered = e instanceof ApiError && UNANSWERED.has(e.status)
      if (!unanswered || n >= BOOT_RETRIES_MS.length || Date.now() - from > LOST_MS) return set({ bootError: asApiError(e) })
      await new Promise((r) => setTimeout(r, BOOT_RETRIES_MS[n]))
    }
  }
}

export const requestCode = (email: string) => api.requestCode(email)

/** API-028. Throws ApiError, `/errors/name-required` for a new email without a name. `before`: waited for before the App opens. */
export async function verify(email: string, code: string, name?: string, before?: () => Promise<void>) {
  const r = await api.signIn(email, code, name)
  await before?.()
  begin(r.account, r.new_account)
}
export const link = (code: string) => api.link(code)
export const mailDownloadLink = () => act(() => api.mailDownloadLink())
/** Into the group an invite link is for: its first channel. Throws ApiError when the link is over. */
export async function joinLink(code: string) {
  const g = await said(() => api.joinLink(code))
  if (!g) return
  await load("groups", true)
  openGroup(g.id)
  return groupOf(state, g.id)?.main
}

/** API-075: a code to the new email. Throws ApiError when refused, as for an email already used by another account. */
export async function requestEmailChange(email: string) {
  try {
    return await api.requestEmailChange(email)
  } catch (e) {
    if (expired(e)) return
    throw asApiError(e)
  }
}

/** API-076: the account page shows the new email at once; every sign-in stays. Throws ApiError when refused. */
export async function changeEmail(email: string, code: string) {
  let a: Account
  try {
    a = await api.changeEmail(email, code)
  } catch (e) {
    if (expired(e)) return
    throw asApiError(e)
  }
  outdate("me")
  set({ account: a })
  return a
}

async function fetchMe() {
  const n = turn("me")
  try {
    const { account } = await api.me()
    if (isOld("me", n)) return false
    if (state.account?.id === account.id) set({ account })
  } catch (e) {
    expired(e)
  }
  return true
}

/** API-005: the account page shows the new name at once; contacts see it next time they look. Throws ApiError when refused. */
export async function renameMe(name: string) {
  let a: Account
  try {
    a = await api.renameMe(name)
  } catch (e) {
    if (expired(e)) return
    throw asApiError(e)
  }
  outdate("me")
  set({ account: a })
  return a
}

/** API-007: that computer leaves the list. One already signed out elsewhere counts as signed out. True when it's done. */
export async function signOutComputer(id: string) {
  try {
    await api.revokeDevice(id)
  } catch (e) {
    if (expired(e)) return
    if (!(e instanceof ApiError && e.type === "/errors/not-found")) throw asApiError(e)
  }
  const list = dataOf(state.devices)
  outdate("devices")
  if (list) set({ devices: ready(list.filter((d) => d.id !== id)) })
  load("agents", true)
  return true
}

/** API-029. Throws ApiError when the server didn't end the sign-in; already signed out (401) counts as done. */
export async function signOut() {
  try {
    await api.signOut()
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401)) throw e
  }
  end(true)
}

/** API-052. Throws ApiError when nothing was deleted (FLOW-APP-DELETE S2, S3). */
export async function deleteAccount() {
  try {
    await api.deleteAccount()
  } catch (e) {
    if (!expired(e)) throw e
    return
  }
  end(true)
}

/** API-082: replaces what this contact can see; the page shows the server's answer. Throws ApiError when refused. */
export async function setShare(accountId: number, share: ShareLevel, picked: Picked = { devices: [], sessions: [], projects: [] }) {
  turn(`share:${accountId}`)
  let data: ContactShare
  try {
    data = await api.setContactShare(accountId, share, picked)
  } catch (e) {
    if (expired(e)) return
    throw asApiError(e)
  }
  set({ shares: { ...state.shares, [accountId]: ready(data) } })
}

/** Pinned first, then the newest last message, as API-030 orders them. */
const byPin = (a: Conversation, b: Conversation) => Number(!!b.pinned) - Number(!!a.pinned) || (b.last?.id ?? 0) - (a.last?.id ?? 0)
/** Changes a conversation wherever this page has it; `once`: as `outdate` says. */
function putChat(id: number, change: Partial<Conversation>, once = false) {
  const has = (list?: Conversation[]) => !!list?.some((c) => c.id === id)
  const put = (list: Conversation[]) => (has(list) ? list.map((c) => (c.id === id ? { ...c, ...change } : c)) : list)
  const chats = dataOf(state.conversations)
  if (chats && has(chats)) {
    outdate("conversations", once)
    set({ conversations: ready(put(chats).sort(byPin)) })
  }
  for (const [group, l] of Object.entries(state.channels)) {
    const d = l && dataOf(l)
    if (!d || !(has(d.channels) || has(d.topics))) continue
    outdate(channelsKey(Number(group)), once)
    set({ channels: { ...state.channels, [group]: ready({ ...d, channels: put(d.channels), topics: put(d.topics) }) } })
  }
  const one = state.details[id]
  if (one?.status === "ready") set({ details: { ...state.details, [id]: ready({ ...one.data, ...change }) } })
}
/** All of it is read: its group counts that much less. */
function putRead(id: number, once = false) {
  const c = conversationOf(state, id)
  const groups = dataOf(state.groups)
  if (c?.group && groups && c.notify !== "none") {
    outdate("groups", once)
    set({ groups: ready(groups.map((g) => (g.id === c.group ? { ...g, unread: Math.max(0, g.unread - c.unread), at: Math.max(0, g.at - c.at) } : g))) })
  }
  putChat(id, { unread: 0, at: 0, marked_unread: false }, once)
}
/**
 * API-085: pins a chat, marks it unread or sets when it rings, mine only. The list changes at once and goes back when the
 * server says no. Throws ApiError.
 */
export async function setChatPrefs(id: number, prefs: Partial<ConversationPrefs>) {
  const before = conversationOf(state, id)
  if (!before) return
  putChat(id, prefs)
  try {
    await change([before.group ? channelsKey(before.group) : "conversations"], async () => putChat(id, await api.setConversationPrefs(id, prefs)))
    // What is unread in a channel is counted by when it rings.
    if (prefs.notify && before.group) void mended("groups")
  } catch (e) {
    putChat(id, { pinned: before.pinned, marked_unread: before.marked_unread, notify: before.notify })
    if (!expired(e)) throw asApiError(e)
  }
}
/** API-078 from the list: everything up to its last message, and the unread mark goes. Throws ApiError. */
export async function markChatRead(id: number) {
  const c = conversationOf(state, id)
  if (!c?.last) return
  if (await act(() => api.markConversationRead(id, c.last!.id))) putRead(id)
}

/** The same for a session of mine that isn't open: what it said last is only in its own thread. Throws ApiError. */
export async function markSessionRead(id: string) {
  await act(async () => {
    const last = (await fetchPage(`a:${id}`, {})).messages.at(-1)
    if (last) await api.markRead(id, last.id)
    set(withAgent(id, (a) => ({ ...a, unread: 0 })))
    mended("agents")
  })
}

// A chat taken off the list (FLOW-CHAT-PREFS) is kept in this browser alone, per account: the server and the account's
// phones still list it.
/** Takes a chat off this browser's list, or puts it back (`off` false). Nothing of the chat is deleted. */
export function removeChat(id: number, off = true) {
  const c = conversationOf(state, id)
  if (!c || !state.account) return
  const { [id]: _, ...rest } = state.removed as Record<number, number>
  const removed = off ? { ...rest, [id]: c.last?.id ?? 0 } : rest
  set({ removed })
  keep({ removed })
}

/** API-086: up to 50 of the chat's messages whose text has `q`, newest first. Throws ApiError. */
export const searchChat = (id: number, q: string) => said(() => api.searchConversation(id, q))

/** API-013. Someone who already removed me counts as removed. */
export async function removeContact(accountId: number) {
  try {
    await api.removeContact(accountId)
  } catch (e) {
    if (expired(e)) return
    if (!(e instanceof ApiError && e.type === "/errors/not-contact")) throw e
  }
  const contacts = dataOf(state.contacts)
  if (contacts) set({ contacts: ready(contacts.filter((c) => c.id !== accountId)) })
  load("contacts", true)
  load("conversations", true)
}

// ── Requests ─────────────────────────────────────────────────────────────────

/** A request answered here or elsewhere leaves the list, and the lists it changes load again. */
function answered(id: number) {
  outdate("requests")
  set({ requests: state.requests.filter((r) => r.id !== id) })
  return Promise.all([load("contacts", true), load("groups", true), load("conversations", true)])
}

/**
 * API-010 or API-011. Resolves to what was accepted (nothing for a decline), or undefined when signed out. A request
 * already answered elsewhere leaves the list too, then throws so the person sees why.
 */
async function answer(r: Request, call: () => Promise<Accepted | void>) {
  let done: Accepted | void
  try {
    done = await call()
  } catch (e) {
    if (expired(e)) return
    const err = asApiError(e)
    if (err.type === "/errors/request-closed" || err.type === "/errors/not-found") await answered(r.id)
    throw err
  }
  await answered(r.id)
  return done ?? {}
}

/** What was typed in Add a contact: an 8-digit account ID, else an email address; undefined when it's neither. */
export function contactTarget(typed: string): { account_id: number } | { email: string } | undefined {
  const t = typed.trim()
  const digits = t.replace(/\s/g, "")
  if (/^\d{8}$/.test(digits)) return { account_id: Number(digits) }
  if (/^[^\s@]+@[^\s@]+$/.test(t)) return { email: t }
}

export const findAccount = (q: string) => api.findAccount(q)
/**
 * API-008. `sent`: the request is out and waits in Sent; `contact`: they had asked me first, so we're contacts now.
 * Undefined when signed out. Throws ApiError when refused.
 */
export async function requestContact(to: { account_id: number } | { email: string }, note?: string): Promise<{ sent: AccountRef } | { contact: AccountRef } | undefined> {
  let r: Awaited<ReturnType<typeof api.requestContact>>
  try {
    r = await api.requestContact(to, note)
  } catch (e) {
    if (expired(e)) return
    throw asApiError(e)
  }
  if ("contact" in r) {
    await Promise.all([load("contacts", true), loadRequests(), load("conversations", true)])
    return { contact: r.contact }
  }
  outdate("requests")
  set({ sentRequests: [r.request, ...state.sentRequests.filter((x) => x.id !== r.request.id)] })
  return { sent: r.request.to }
}

export const acceptRequest = (r: Request) => answer(r, () => api.accept(r.id))
export const declineRequest = (r: Request) => answer(r, () => api.decline(r.id))

// ── Session names and groups ─────────────────────────────────────────────────

/**
 * API-073: the new name shows at once wherever this page shows the session, messages already loaded included; an empty
 * one brings back the tool's title. Throws ApiError when refused.
 */
export async function renameSession(id: string, title: string) {
  let a: MyAgent
  try {
    a = await api.renameAgent(id, title)
  } catch (e) {
    if (expired(e)) return
    throw asApiError(e)
  }
  const named = <R extends AgentRef | undefined>(r: R): R => (r?.id === id ? { ...r, title: a.title } : r)
  const threads = Object.fromEntries(
    Object.entries(state.threads).map(([k, t]) => [
      k,
      t?.status === "ready"
        ? ready({ ...t.data, messages: t.data.messages.map((m) => ({ ...m, to: named(m.to), from: { ...m.from, agent: named(m.from.agent) } })) })
        : t,
    ])
  )
  outdate("agents")
  set({ threads, ...withAgent(id, () => a) })
  load("groups", true)
  for (const g of dataOf(state.groups) ?? []) behind.add(g.id)
  const group = shownGroup(state)
  if (group) loadChannels(group.id)
}

/** Gives a session of mine one of the 160 pictures. Throws ApiError when refused. */
export async function setFace(id: string, avatar: string) {
  if (!(await act(() => api.setAgentAvatar(id, avatar)))) return
  const put = <R extends AgentRef | undefined>(r: R): R => (r?.id === id ? { ...r, avatar } : r)
  const threads = Object.fromEntries(
    Object.entries(state.threads).map(([k, t]) => [
      k,
      t?.status === "ready" ? ready({ ...t.data, messages: t.data.messages.map((m) => ({ ...m, to: put(m.to), from: { ...m.from, agent: put(m.from.agent) } })) }) : t,
    ]),
  )
  outdate("agents")
  set({ threads, ...withAgent(id, put) })
  for (const g of dataOf(state.groups) ?? []) behind.add(g.id)
  const group = shownGroup(state)
  if (group) loadChannels(group.id)
}
/** Ends a session on its computer; what was said stays. Undefined when signed out. Throws ApiError when refused. */
export async function endSession(id: string) {
  const r = await said(() => api.endAgent(id))
  if (r) load("agents", true)
  return r
}
/** The models a session can go on with, asked for anew each time. Throws ApiError. */
export async function modelsOf(id: string) {
  const was = models.get(id), r = await said(() => api.models(id))
  if (r?.now && models.get(id) === was) ran({ agent_id: id, model: r.now })
  return r?.models
}
/**
 * Has a session go on with another model, or think harder or less; what it is to run on by then shows at once. Gives how it
 * went, a refusal as well: nothing when something else was picked since, or signed out.
 */
export const pickModel = picking(
  async (id, ask) => {
    try {
      return await api.setModel(id, ask)
    } catch (e) {
      if (!expired(e)) return { done: false, later: false, reason: asApiError(e).reason, detail: messageOf(e) }
    }
  },
  (id, pick, now?: Model) => {
    if (now) ran({ agent_id: id, model: now })
    set({ picks: { ...state.picks, [id]: pick } })
  },
)

// ── Assistants ───────────────────────────────────────────────────────────────

/** What the server says of one of them now; a new one comes last. */
function putHelper(a: MyAgent | undefined) {
  if (!a || !isHelper(a)) return
  outdate("agents")
  set({ helpers: state.helpers.some((x) => x.id === a.id) ? state.helpers.map((x) => (x.id === a.id ? a : x)) : [...state.helpers, a] })
  untie([a])
  return a
}
// Each throws ApiError when refused, and gives nothing when signed out.
export const connectHelper = async (of: Parameters<DataLayer["connectAssistant"]>[0]) => putHelper(await said(() => api.connectAssistant(of)))
export const changeHelper = async (id: string, change: HelperChange) => putHelper(await said(() => api.changeAssistant(id, change)))
export const hookHelper = async (id: string, url: string, key: string) => putHelper(await said(() => api.hookAssistant(id, url, key)))
export async function disconnectHelper(id: string) {
  const a = putHelper(await said(() => api.disconnectAssistant(id)))
  // What it hasn't read waits again.
  if (a && openKeys.has(`a:${id}`)) void newer(`a:${id}`)
  return a
}
export const helperOnComputer = (id: string) => said(() => api.assistantOnComputer(id))
export const mailHelperLink = (id: string) => act(() => api.mailAssistantLink(id))
/** Who asks to be let into my Imbo, and my answer. */
export const grantOf = (id: string) => said(() => api.grant(id))
export async function answerGrant(id: string, allow: boolean) {
  const r = await said(() => api.answerGrant(id, allow))
  putHelper(r?.agent)
  return r
}

// ── Opening sessions ─────────────────────────────────────────────────────────

/** The folders on a computer of mine. Throws ApiError. */
export const foldersOn = (device: string, at: { path?: string; find?: string }) => said(() => api.folders(device, at))
/** The models a session can be opened with there. Throws ApiError. */
export const modelsOn = async (device: string, at: Pick<Start, "tool" | "folder" | "project">) => (await said(() => api.modelsOn(device, at)))?.models
const putOpening = (cid: string, patch: Partial<Opening>) => set({ openings: state.openings.map((o) => (o.client_msg_id === cid ? { ...o, ...patch } : o)) })
/**
 * Opens a session on a computer with the first thing said to it. The page follows it by `spawn`; one that doesn't open
 * stays in `openings` with what was said, which is nowhere else. Throws ApiError when the server didn't take it.
 */
export async function openSession(device: string, s: Pick<Opening, "tool" | "folder" | "project" | "body" | "model">, attached: FileRef[]) {
  const o: Opening = { ...s, files: attached.map((f) => f.id), attached, client_msg_id: crypto.randomUUID(), device, at: new Date().toISOString() }
  const spawn = await said(() => api.openSession(device, { tool: o.tool, folder: o.folder, project: o.project, body: o.body, files: o.files, client_msg_id: o.client_msg_id, ...o.model?.ask }))
  if (!spawn) return
  set({ openings: [...state.openings.filter((x) => x.spawn?.state !== "started"), { ...o, spawn }] })
  follow(spawn.id)
  return spawn.id
}
/** Asks how it is going until it's open or it didn't open; the live connection asks in between. */
async function follow(id: string) {
  for (;;) {
    await new Promise((r) => setTimeout(r, 2000))
    const o = openingOf(state, id)
    if (!o || !state.account || o.spawn!.state === "started" || o.spawn!.state === "failed") return
    if (foreground()) await checkSpawn(id)
  }
}
async function checkSpawn(id: string) {
  const o = openingOf(state, id)
  if (!o) return
  try {
    const spawn = await api.spawn(id)
    putOpening(o.client_msg_id, { spawn })
    if (spawn.state === "started") load("agents", true)
  } catch (e) {
    // The server forgot it as it restarted.
    if (!expired(e) && e instanceof ApiError && e.status === 404) putOpening(o.client_msg_id, { spawn: { ...o.spawn!, state: "failed", reason: "lost" } })
  }
}
export const openingOf = (s: State, id: string) => s.openings.find((o) => o.spawn?.id === id)
/** Those that aren't among my sessions yet, or didn't open. */
export const openingsShown = (s: State) => s.openings.filter((o) => o.spawn && !dataOf(s.agents)?.some((a) => a.id === o.spawn!.id))
/** The name of the folder one opens in. */
export const folderOf = (s: State, o: Opening) =>
  o.project ? dataOf(s.agents)?.find((a) => a.device_id === o.device && a.project?.key === o.project)?.project?.name : o.folder?.split(/[\\/]/).filter(Boolean).at(-1)
/** Takes back one still waiting for its computer's OK. Throws ApiError. */
export async function cancelOpening(id: string) {
  const spawn = await said(() => api.cancelSpawn(id))
  const o = openingOf(state, id)
  if (spawn && o) putOpening(o.client_msg_id, { spawn })
}
export const dropOpening = (id: string) => set({ openings: state.openings.filter((o) => o.spawn?.id !== id) })

// ── Programs ─────────────────────────────────────────────────────────────────

const putProgram = (p: Program) => set({ programs: state.programs.map((x) => (x.id === p.id ? { ...x, ...p } : x)), jobsAt: state.jobsAt + 1 })
export const programPage = (id: string) => said(() => api.program(id))
/** Throws ApiError when refused. */
export async function changeProgram(id: string, change: Parameters<DataLayer["changeProgram"]>[1]) {
  const r = await said(() => api.changeProgram(id, change))
  if (r) putProgram(r.program)
  return r
}
export async function stopPrograms() {
  if (await act(() => api.stopPrograms())) await loadPrograms()
}
export async function removeProgram(id: string) {
  if (!(await act(() => api.removeProgram(id)))) return false
  set({ programs: state.programs.filter((p) => p.id !== id) })
  return true
}
export async function setProgramAvatar(id: string, picture?: Blob) {
  const url = picture ? await said(async () => api.setProgramAvatar(id, picture)) : void (await act(() => api.removeProgramAvatar(id)))
  const p = state.programs.find((x) => x.id === id)
  if (p) putProgram({ ...p, avatar_url: url })
}
export async function setAtOnce(device: string, n: number) {
  if (await act(() => api.setAtOnce(device, n))) await loadPrograms()
}
export const jobsOf = (of: Parameters<DataLayer["jobs"]>[0]) => said(() => api.jobs(of))
export const jobPage = (id: string) => said(() => api.job(id))
/** Throws ApiError when refused, as for one answered elsewhere first. */
export async function answerJob(id: string, n: number, allow: boolean, answer?: string) {
  const j = await said(() => api.answerJob(id, n, allow, answer))
  loadPrograms()
  return j
}
export async function cancelJob(id: string) {
  const j = await said(() => api.cancelJob(id))
  loadPrograms()
  return j
}

/** Why an invitation was refused (API-020), in the words of FLOW-GROUP-CREATE; anything else in the server's own. */
function inviteRefusal(e: ApiError, name: string) {
  switch (e.type) {
    case "/errors/already-member":
      return t("{name} is a member", { name })
    case "/errors/request-pending":
      return t("{name} already invited", { name })
    case "/errors/removed-from-group":
      return t("Only the owner or an admin can reinvite {name}", { name })
    case "/errors/blocked":
      return t("{name} doesn't accept your invitations.", { name })
    case "/errors/unblock-first":
      return t("Unblock {name} first", { name })
    case "/errors/recipient-inactive":
      return t("{name}’s account is inactive", { name })
  }
  return `${name}: ${messageOf(e)}`
}

/** API-020 for each contact, one after another. Returns why the refused ones weren't invited. */
export async function invite(groupId: number, people: { id: number; name: string }[]) {
  const refused: string[] = []
  for (const p of people)
    try {
      await api.invite(groupId, p.id)
    } catch (e) {
      if (expired(e)) return refused
      refused.push(inviteRefusal(asApiError(e), p.name))
    }
  return refused
}

/**
 * API-018, then invitations to `people`. Returns the new group's first channel, to open, and why invitations were refused.
 * Throws ApiError when the group wasn't made.
 */
export async function createGroup(name: string, sessions: string[], people: { id: number; name: string }[]) {
  let g: Group
  try {
    g = await api.createGroup(name, sessions)
  } catch (e) {
    if (expired(e)) return
    throw asApiError(e)
  }
  const refused = await invite(g.id, people)
  await load("groups", true)
  openGroup(g.id)
  return { chat: g.main, refused }
}

/** API-021: which of my sessions get this group's messages from now on. Throws ApiError when refused. */
export async function setGroupSessions(groupId: number, sessions: string[]) {
  let mine: AgentRef[]
  try {
    mine = await api.setGroupSessions(groupId, sessions)
  } catch (e) {
    if (expired(e)) return
    throw asApiError(e)
  }
  turn("groups")
  const groups = dataOf(state.groups)
  if (groups) set({ groups: ready(groups.map((g) => (g.id === groupId ? { ...g, my_sessions: mine } : g))) })
}

/** The group as API-077 or API-038 gave it back, in the group list now. */
function groupChanged(g: Group) {
  turn("groups")
  const groups = dataOf(state.groups)
  if (groups) set({ groups: ready(groups.map((x) => (x.id === g.id ? { ...x, ...g } : x))) })
}
const patchGroup = (id: number, patch: Partial<Group>) => {
  const g = groupOf(state, id)
  if (g) groupChanged({ ...g, ...patch })
}

/** API-077, the owner only. Throws ApiError when refused. */
export async function renameGroup(id: number, name: string) {
  let g: Group
  try {
    g = await api.renameGroup(id, name)
  } catch (e) {
    if (expired(e)) return
    throw asApiError(e)
  }
  groupChanged(g)
  return g
}

/** API-056, the owner only. Throws ApiError when refused. */
export async function setGroupAvatar(id: number, picture: Blob) {
  let url: string
  try {
    url = await api.setGroupAvatar(id, picture)
  } catch (e) {
    if (expired(e)) return
    throw asApiError(e)
  }
  patchGroup(id, { avatar_url: url })
}
/** API-057 */
export async function removeGroupAvatar(id: number) {
  if (await act(() => api.removeGroupAvatar(id))) patchGroup(id, { avatar_url: undefined })
}

/** The group is gone for me (left or dissolved): it leaves the group list. */
async function groupGone(id: number) {
  const { [id]: was, ...channels } = state.channels
  const groups = dataOf(state.groups), { channels: left = [], topics = [] } = (was && dataOf(was)) ?? {}
  dropDrafts([...left, ...topics].map((c) => c.id))
  set({ channels, ...(groups && { groups: ready(groups.filter((g) => g.id !== id)) }) })
  await load("groups", true)
}

/** API-022: not for the owner. Throws ApiError when refused; true once I'm out. */
export async function leaveGroup(id: number) {
  if (!(await act(() => api.leaveGroup(id)))) return false
  await groupGone(id)
  return true
}

/** API-039, the owner only: everyone leaves. Throws ApiError when refused; true once it's gone. */
export async function dissolveGroup(id: number) {
  if (!(await act(() => api.dissolveGroup(id)))) return false
  await groupGone(id)
  return true
}

/** API-037: the owner, or an admin removing an ordinary member. Throws ApiError when refused; true once they're out. */
export async function removeMember(id: number, accountId: number) {
  if (!(await act(() => api.removeMember(id, accountId)))) return false
  const g = groupOf(state, id)
  if (g) groupChanged({ ...g, members: g.members.filter((m) => m.id !== accountId) })
  load("groups", true)
  return true
}

/** API-038, the owner only: they own it now, and I stay in it as a member. Throws ApiError when refused. */
export async function makeOwner(id: number, accountId: number) {
  let g: Group
  try {
    g = await api.transferGroup(id, accountId)
  } catch (e) {
    if (expired(e)) return false
    throw asApiError(e)
  }
  groupChanged(g)
  return true
}

/** API-077 `discoverable`, the owner only. Throws ApiError when refused; true once the server has it. */
export async function setDiscoverable(id: number, on: boolean) {
  let g: Group
  try {
    g = await api.setDiscoverable(id, on)
  } catch (e) {
    if (expired(e)) return false
    throw asApiError(e)
  }
  groupChanged(g)
  return true
}

/** API-089 or API-090, the owner only. Throws ApiError when refused; true once they are, or aren't, an admin. */
export async function setGroupAdmin(id: number, accountId: number, on: boolean) {
  let g: Group
  try {
    g = await api.setGroupAdmin(id, accountId, on)
  } catch (e) {
    if (expired(e)) return false
    throw asApiError(e)
  }
  groupChanged(g)
  return true
}

/** API-087: undefined when signed out. Throws ApiError when refused. */
export async function searchGroups(q: string): Promise<GroupHit[] | undefined> {
  try {
    return await api.searchGroups(q)
  } catch (e) {
    if (expired(e)) return
    throw asApiError(e)
  }
}

/** Throws ApiError. */
export const groupLinks = (id: number) => said(() => api.groupLinks(id))
export const createGroupLink = (id: number, note?: string) => said(() => api.createGroupLink(id, note))
export const revokeGroupLink = (id: number, link: number) => act(() => api.revokeGroupLink(id, link))
/** API-088. Throws ApiError when refused; true once the request is out. */
export const applyToGroup = async (id: number, note?: string) => (await act(() => api.applyToGroup(id, note))) && (await loadRequests(), true)

// ── Picture, blocks and reports ──────────────────────────────────────────────

/** Runs a call; a 401 signs out and resolves to false, any other refusal throws. */
async function act(call: () => Promise<unknown>) {
  try {
    await call()
    return true
  } catch (e) {
    if (expired(e)) return false
    throw asApiError(e)
  }
}

/** The same for a call with an answer: undefined when signed out. */
async function said<T>(call: () => Promise<T>): Promise<T | undefined> {
  try {
    return await call()
  } catch (e) {
    if (expired(e)) return
    throw asApiError(e)
  }
}

/** API-045 */
export async function setAvatar(picture: Blob) {
  let url: string
  try {
    url = await api.setAvatar(picture)
  } catch (e) {
    if (expired(e)) return
    throw asApiError(e)
  }
  outdate("me")
  if (state.account) set({ account: { ...state.account, avatar_url: url } })
}
/** API-046 */
export async function removeAvatar() {
  if (!(await act(api.removeAvatar)) || !state.account) return
  outdate("me")
  set({ account: { ...state.account, avatar_url: undefined } })
}

const idsOf = (l: Block[]) => l.map((b) => b.account.id).sort().join()
/**
 * Whom I block changed: the server leaves out what they say in groups (RULE-013), so what's here of any chat goes, and so
 * does what is still on its way, asked for before; those that are open are fetched again.
 */
function regroup() {
  const chats = [...openKeys.keys()].filter((k) => k.startsWith("c:"))
  for (const k of ["roots", ...Object.keys(seq).filter((k) => k.startsWith("c:"))]) turn(k)
  const blocked = new Set(dataOf(state.blocks)?.map((b) => b.account.id))
  set({
    threads: Object.fromEntries(Object.entries(state.threads).filter(([k]) => !k.startsWith("c:"))),
    roots: Object.fromEntries(Object.entries(state.roots).filter(([, m]) => m && !blocked.has(m.from.account_id))),
  })
  for (const k of chats) {
    void loadThread(k)
    const c = conversationOf(state, Number(k.slice(2)))
    if (c) void loadRoot(c)
  }
  refetch({ area: "conversations" })
  for (const g of dataOf(state.groups) ?? []) behind.add(g.id)
  const shown = shownGroup(state)
  if (shown) loadChannels(shown.id)
}
function markBlocked(who: AccountRef, blocked: boolean) {
  const contacts = dataOf(state.contacts)
  const blocks = dataOf(state.blocks) ?? []
  set({
    blocks: ready(blocked ? [{ account: who, created_at: new Date().toISOString() }, ...blocks.filter((b) => b.account.id !== who.id)] : blocks.filter((b) => b.account.id !== who.id)),
    ...(contacts && { contacts: ready(contacts.map((c) => (c.id === who.id ? { ...c, blocked } : c))) }),
  })
  regroup()
}
/** API-058. Blocking someone already blocked counts as done (FLOW-BLOCK S2). */
export async function block(accountId: number) {
  if (!(await act(() => api.block(accountId)))) return
  markBlocked({ id: accountId, name: nameOf(state, accountId) ?? String(accountId), avatar_url: photoOf(state, accountId) }, true)
  load("contacts", true)
  load("blocks", true)
}
/** API-059. Someone no longer blocked counts as unblocked. */
export async function unblock(accountId: number) {
  try {
    await api.unblock(accountId)
  } catch (e) {
    if (expired(e)) return
    if (!(e instanceof ApiError && e.type === "/errors/not-found")) throw asApiError(e)
  }
  markBlocked({ id: accountId, name: "" }, false)
  load("contacts", true)
  load("blocks", true)
}
/** API-061 */
export const report = (accountId: number, reason: ReportReason, note?: string, groupId?: number) => act(() => api.report(accountId, reason, note, groupId))

// ── Pictures and videos in messages (RULE-020, RULE-021) ─────────────────────

/** Where a file downloads from, as a link opens it. */
export const fileUrl = (f: FileRef) => api.fileUrl(f)
/** Bytes fetched while the page lives, by file ID, so the thread refreshing doesn't fetch them again. */
const fetched = new Map<string, Blob>()
/** Fetches without a signal share one request. */
const inFlight = new Map<string, Promise<Blob>>()
export const fetchedFile = (f: FileRef) => fetched.get(f.id)
/**
 * API-027: a picture's or video's bytes with their type, from memory once fetched. `signal` stops it, rejecting with
 * the signal's reason; `progress` gets the share that has arrived, 0 to 1.
 */
export function fetchFile(f: FileRef, signal?: AbortSignal, progress?: (share: number) => void): Promise<Blob> {
  const done = fetched.get(f.id)
  if (done) return Promise.resolve(done)
  const shared = !signal && inFlight.get(f.id)
  if (shared) return shared
  const p = api.fileBytes(f, signal, progress).then((b) => {
    const typed = b.slice(0, b.size, typeOf(f) ?? b.type)
    fetched.set(f.id, typed)
    return typed
  })
  if (!signal) {
    inFlight.set(f.id, p)
    const forget = () => inFlight.delete(f.id)
    p.then(forget, forget)
  }
  return p
}

/** API-095: video covers fetched while the page lives, by file ID; one that failed is asked for again next time. */
const covers = new Map<string, Promise<Blob>>()
export function fetchCover(f: FileRef): Promise<Blob> {
  let p = covers.get(f.id)
  if (!p) {
    p = api.coverBytes(f).then((b) => b.slice(0, b.size, "image/jpeg"))
    covers.set(f.id, p)
    p.catch(() => covers.delete(f.id))
  }
  return p
}

onForget(() => [fetched, inFlight, covers].forEach((m) => m.clear()))

/** API-062 to API-070, for the admin pages: what they show stays in the pages. A 401 signs out here too. */
async function asked<T>(call: () => Promise<T>) {
  try {
    return await call()
  } catch (e) {
    expired(e)
    throw asApiError(e)
  }
}
export const admin: DataLayer["admin"] = {
  reports: (status, page) => asked(() => api.admin.reports(status, page)),
  report: (id) => asked(() => api.admin.report(id)),
  resolve: (id, action) => asked(() => api.admin.resolve(id, action)),
  accounts: (q, page) => asked(() => api.admin.accounts(q, page)),
  ban: (id) => asked(() => api.admin.ban(id)),
  unban: (id) => asked(() => api.admin.unban(id)),
  deleteAccount: (id) => asked(() => api.admin.deleteAccount(id)),
  stats: () => asked(() => api.admin.stats()),
}

// ── Reading the state ────────────────────────────────────────────────────────

export const dataOf = <T>(l: Load<T>) => (l.status === "ready" ? l.data : undefined)
export const isMe = (s: State, accountId: number) => accountId === s.account?.id
export const fileExpired = (f: FileRef) => Date.now() > Date.parse(f.expires_at)

/** Extensions the page shows itself (RULE-020) or plays (RULE-021), and their types. */
const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  mp4: "video/mp4",
  mov: "video/quicktime",
  m4v: "video/mp4",
  webm: "video/webm",
}
export const typeOf = (f: FileRef) => TYPES[/\.([^./]+)$/.exec(f.name)?.[1].toLowerCase() ?? ""]
/** A picture the page shows or a video it plays, by the file's extension; an expired file is neither. */
export function mediaOf(f: FileRef): "image" | "video" | undefined {
  return fileExpired(f) ? undefined : mediaKind(f.name)
}
/** A picture or a video, by the extension of a file's name or path. */
export function mediaKind(name: string): "image" | "video" | undefined {
  const type = TYPES[/\.([^./]+)$/.exec(name)?.[1].toLowerCase() ?? ""]
  return !type ? undefined : type.startsWith("image/") ? "image" : "video"
}
/** What a file opens as (RULE-027): a web page, a PDF, or its text. */
export type Preview = "page" | "pdf" | "text"
/** Text and source files bigger than this aren't previewed: the page holds the whole file as one piece of text. */
export const TEXT_PREVIEW_BYTES = 1_000_000
/** So is a web page, read into the frame it shows in. */
export const PAGE_PREVIEW_BYTES = 10_000_000
/** What a file from a message previews as, if anything; an expired one doesn't. */
export const previewOf = (f: FileRef) => (fileExpired(f) ? undefined : previewKind(f.name, f.size))
export function previewKind(name: string, size: number): Preview | undefined {
  if (/\.html?$/i.test(name)) return size <= PAGE_PREVIEW_BYTES ? "page" : undefined
  const kind = kindOf(name)?.name
  if (kind === "pdf") return "pdf"
  return (kind === "text" || kind === "code") && size <= TEXT_PREVIEW_BYTES ? "text" : undefined
}
/** Pictures up to 10 MB show in the message by themselves; bigger ones when asked. */
export const PICTURE_SHOWN_BYTES = 10 * 1024 * 1024
/** What a conversation is called. A topic or a huddle loses its title when whoever opened it deletes their account. */
export function conversationTitle(c: Pick<Conversation, "kind" | "name" | "title" | "peer">) {
  if (c.kind === "channel") return c.name ?? t("General")
  if (c.kind === "topic") return c.title || t("Topic")
  if (c.kind === "temp") return c.title || t("Huddle")
  return c.peer?.name ?? ""
}

/** The chats the list shows: one taken off it stays away until a message newer than its last one then comes. */
export const chatsShown = (s: State) => (dataOf(s.conversations) ?? []).filter((c) => (c.last?.id ?? 0) > (s.removed[c.id] ?? -1))
/** It doesn't ring for every message, as a chat or a huddle does unless told otherwise. */
export const silenced = (c: Conversation) => c.notify !== "all"
/** What the Chats tab counts: silenced chats and those taken off the list left out (FLOW-CHAT-PREFS S3). */
export const pendingTotal = (s: State) => chatsShown(s).reduce((n, c) => n + (silenced(c) ? 0 : c.unread), 0)
/** What a badge counts of a channel or a topic: all that is unread where every message rings, else what names me. */
export const ringing = (c: Conversation) => (c.archived || c.notify === "none" ? 0 : c.notify === "all" ? c.unread : c.at)
/** Who asks to come into a group I run. */
export const joinsOf = (s: State, g: Group) => s.requests.filter((r) => r.kind === "join" && r.group?.id === g.id)
/** Who asks to be my contact, or to have me in their group. */
export const callsOf = (s: State) => s.requests.filter((r) => r.kind !== "join")
/** What is new in a group: `count` is what rings and who asks to come in, `any` says there is something at all. */
export function newsOf(s: State, g: Group) {
  const joins = joinsOf(s, g).length
  if (g.muted) return { count: joins, any: false }
  const inside = dataOf(s.channels[g.id] ?? LOADING)
  if (!inside) return { count: g.at + joins, any: g.unread > 0 }
  const all = [...inside.channels, ...inside.topics.filter((c) => c.joined)]
  return { count: all.reduce((n, c) => n + ringing(c), joins), any: all.some((c) => !c.archived && (!!c.marked_unread || (c.notify !== "none" && c.unread > 0))) }
}
/** What the Channels tab counts: what rings, in every group not silenced. */
export const ringingTotal = (s: State) => (dataOf(s.groups) ?? []).reduce((n, g) => n + newsOf(s, g).count, 0)
/** Whether I'm the group's owner or one of its admins. */
export const iRun = (s: State, g: Group) => (g.owner ? isMe(s, g.owner.id) : false) || g.members.some((m) => m.role === "admin" && isMe(s, m.id))
/** Whether someone is the owner of a group or one of its admins: they see every channel of it. */
export const runsIt = (g: Group, m: Member) => g.owner?.id === m.id || m.role === "admin"
/** Who in a group sees a channel that is for `viewers`; without them, everyone. */
export const seersIn = (g: Group, viewers?: number[] | null) => (viewers ? g.members.filter((m) => runsIt(g, m) || viewers.includes(m.id)) : g.members)
/** Who can see a channel or a topic of a group: a topic goes by the channel it hangs in. */
export function seersOf(s: State, c: Conversation): Member[] {
  const g = c.group === undefined ? undefined : groupOf(s, c.group)
  return g ? seersIn(g, (c.channel === undefined ? c : conversationOf(s, c.channel))?.viewers) : []
}
/** Whether a channel of this group can be for some of it alone; where it can't, nothing says so or asks for it. */
export const takesViewers = (s: State, group: number) => !!dataOf(s.channels[group] ?? LOADING)?.takes_viewers
/** What a program's jobs themselves wait for me to answer. One on a card in its session isn't among them: that session counts it. */
export const questionsOf = (p: Program) => p.questions - p.on_cards
/** What the Me tab counts: that, of all programs. */
export const questionsTotal = (s: State) => s.programs.reduce((n, p) => n + questionsOf(p), 0)
/** What a session waits for me to allow, oldest first. */
export const openAsks = (s: State, agentId: string) => s.asks.filter((a) => a.agent_id === agentId && !a.answered_at && !a.ended_at).reverse()
/** A session waits for me: it said something I haven't read, asks me to allow something, or is stuck at its computer. */
export const waitsForMe = (s: State, a: MyAgent) => a.unread > 0 || stopped(s, a)
/** It goes on only once I did something: said OK, or got it going again. */
export const stopped = (s: State, a: MyAgent) => (a.online && a.state === "stuck") || openAsks(s, a.id).length > 0
/** What the Sessions tab counts. */
export const waitingTotal = (s: State) => [...s.helpers, ...(dataOf(s.agents) ?? [])].filter((a) => waitsForMe(s, a)).length
/** What a session is at now; `asks`: it stopped for my OK, so it isn't busy; `unknown`: its tool doesn't say. */
export function nowOf(s: State, a: MyAgent): "busy" | "asks" | "opening" | "stuck" | "idle" | "off" | "unknown" {
  if (a.wake?.state === "waking" || a.state === "opening") return "opening"
  if (!a.online) return "off"
  if (a.state === "busy" && openAsks(s, a.id).length) return "asks"
  return a.state ?? (a.state_at ? "idle" : "unknown")
}
/** Its computer can't be reached, so whether it is still open isn't known. */
export const cutOff = (s: State, a: MyAgent) => !a.online && dataOf(s.devices)?.find((d) => d.id === a.device_id)?.online === false
/** A conversation from the list that has it, with who is in it when that was asked for. */
export function conversationOf(s: State, id: number): Conversation | undefined {
  const found =
    dataOf(s.conversations)?.find((c) => c.id === id) ??
    Object.values(s.channels)
      .flatMap((l) => {
        const d = l && dataOf(l)
        return d ? [...d.channels, ...d.topics] : []
      })
      .find((c) => c.id === id)
  const detail = s.details[id]
  const more = detail && dataOf(detail)
  return found && more ? { ...more, ...found } : (found ?? more)
}
export const groupOf = (s: State, id: number) => dataOf(s.groups)?.find((g) => g.id === id)

/** Someone or a session to @ in a channel, a topic or a huddle; `insert` is what goes after the @. */
export type Mention =
  | { key: string; kind: "member"; name: string; insert: string; id: number; url?: string }
  | { key: string; kind: "session"; name: string; insert: string; id: string; owner?: { id: number; name: string }; tool: string; avatar?: string; online: boolean }
/** The sessions what is said in a conversation goes to when it names nobody: those listening in a channel, those in the rest. */
export const heldIn = (s: State, c: Conversation) =>
  c.kind === "channel" ? ((c.group && dataOf(s.channels[c.group] ?? LOADING)?.sessions) || []).filter((x) => c.listening?.includes(x.id)) : (c.sessions ?? [])
/** Whether anyone can still be brought in: not into a channel that is archived, nor a topic that is wrapped up or whose channel is archived. */
export const canBring = (s: State, c?: Conversation) => !!c && c.id > 0 && c.kind !== "direct" && c.state !== "closed" && !c.archived && !(c.channel !== undefined && conversationOf(s, c.channel)?.archived)
/** How many of them are online: those get it at once. */
export const liveIn = (s: State, c: Conversation) => heldIn(s, c).filter((x) => x.online).length
/**
 * What typing @ lists (REQ-107, RULE-015): the sessions that hear the conversation, then the people who can see it and can
 * still receive; with one person, the sessions of theirs I can see. A name the list has twice, ignoring case (a member and a
 * session count too), would @ both, so it inserts the person's account ID or the session's short ID instead.
 */
export function mentionsOf(s: State, c: Conversation): Mention[] {
  const members = c.group ? seersOf(s, c).filter((m) => m.active) : (c.people ?? [])
  const people = c.kind === "direct" ? [] : members.filter((m) => !isMe(s, m.id)), peer = c.kind === "direct" ? c.peer : undefined
  const sessions = peer ? (contactOf(s, peer.id)?.sessions ?? []).map((x) => ({ ...x, id: x.id ?? x.short_id, account_id: peer.id })) : heldIn(s, c)
  const names = [...people.map((m) => m.name), ...sessions.map((x) => x.title)].map((n) => n.toLowerCase())
  const twice = (name: string) => names.filter((n) => n === name.toLowerCase()).length > 1
  const owner = (id: number) => (isMe(s, id) ? undefined : { id, name: nameOf(s, id) ?? "" })
  return [
    ...sessions.map((x) => ({ key: `session-${x.id}`, kind: "session" as const, name: x.title, insert: twice(x.title) ? x.short_id : x.title, id: x.id, owner: owner(x.account_id), tool: x.tool, avatar: x.avatar, online: x.online })),
    ...people.map((m) => ({ key: `member-${m.id}`, kind: "member" as const, name: m.name, insert: twice(m.name) ? String(m.id) : m.name, id: m.id, url: m.avatar_url })),
  ]
}
export const conversationWith = (s: State, accountId: number) =>
  dataOf(s.conversations)?.find((c) => c.kind === "direct" && c.peer?.id === accountId)?.id

export const contactOf = (s: State, accountId: number) => dataOf(s.contacts)?.find((p) => p.id === accountId)
/** Someone in one of my groups, by account ID. */
export const memberOf = (s: State, accountId: number) => dataOf(s.groups)?.flatMap((g) => g.members).find((m) => m.id === accountId)
/** Who my chat with this account is with; they may be no contact of mine any more. */
export const peerOf = (s: State, accountId: number) => dataOf(s.conversations)?.find((c) => c.kind === "direct" && c.peer?.id === accountId)
/** An account's name, from wherever this page last saw it. */
export const nameOf = (s: State, accountId: number) =>
  contactOf(s, accountId)?.name ??
  memberOf(s, accountId)?.name ??
  s.sentRequests.find((r) => r.to.id === accountId)?.to.name ??
  dataOf(s.conversations)?.find((c) => c.peer?.id === accountId)?.peer?.name
/** An account's picture, from wherever this page last saw it. */
export const photoOf = (s: State, accountId: number) =>
  isMe(s, accountId)
    ? s.account?.avatar_url
    : (contactOf(s, accountId)?.avatar_url ??
      dataOf(s.conversations)?.find((c) => c.peer?.id === accountId)?.peer?.avatar_url ??
      memberOf(s, accountId)?.avatar_url)
export const isBlocked = (s: State, accountId: number) => contactOf(s, accountId)?.blocked || !!dataOf(s.blocks)?.some((b) => b.account.id === accountId)
/** The peer's session a direct chat sends to, while it's still one of theirs; otherwise their terminal inbox. */
export const chosenSession = (s: State, c: Conversation) => {
  const short = s.sendTo[c.id]
  return short && c.peer ? contactOf(s, c.peer.id)?.sessions.find((x) => x.short_id === short) : undefined
}
/** API-015 `to`: the conversation's own, the chosen session (`<account>/<short ID>`), or the peer's terminal inbox. */
export const addressOf = (s: State, c: Conversation) => {
  if (c.to) return c.to
  const x = chosenSession(s, c)
  return x ? `${c.peer!.id}/${x.short_id}` : String(c.peer?.id)
}

/** A reply to `m` goes to who said it: in a direct chat, the session or the person that sent it (RULE-039). */
export function answerTo(s: State, c: Conversation, m: Message) {
  if (c.kind !== "direct" || byMe(s, m)) return
  chooseRecipient(c.id, m.from.agent?.short_id)
}

boot()
