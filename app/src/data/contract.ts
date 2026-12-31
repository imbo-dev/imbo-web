import { z } from "zod"
import { API } from "./server"

// What the page reads from the server, in the server's own field names, as it answers a client that knows channels (every
// request says `imbo-api: 2`). Shapes follow crates/imbo-proto/src/api.rs. Every server response is parsed with them.

const time = z.string() // ISO 8601
const accountId = z.number() // 8 digits

/** API-004 `access`. `until`: trial end, paid-through date (no grace days), or when access ended; absent for free. */
export const access = z.object({ state: z.enum(["free", "trial", "paid", "expired"]), until: time.optional() })

/** The address of a picture (API-047). A server without a domain gives only the path, on the server the page talks to. */
const picture = z.string().transform((u) => (u.startsWith("/") ? API + u : u))
/** The picture of an account or group; absent without one, and while the account is banned. */
const avatarUrl = picture.optional()

/** An account; `email` comes only with my own. */
/** `admin`: only the server's admins have it, true. */
export const account = z.object({ id: accountId, name: z.string(), email: z.string().optional(), avatar_url: avatarUrl, admin: z.boolean().optional() })
/** API-004 getMe, as called from a web login (no `device`). */
export const me = z.object({ account, access: access.optional() })

/** Conversations (API-030) give peers and groups with their pictures; messages give them without. */
export const accountRef = z.object({ id: accountId, name: z.string(), avatar_url: avatarUrl })
export const groupRef = z.object({ id: z.number(), name: z.string(), avatar_url: avatarUrl })

/** A session as it appears on a message (`from.agent`, `to`). `to.tool` is `terminal` when it went to a terminal inbox.
 * `avatar`: which of the 160 it has, "a001" to "a160"; servers before 2.0 leave it out. */
export const agentRef = z.object({ id: z.string(), short_id: z.string(), title: z.string(), tool: z.string(), avatar: z.string().optional() })

/**
 * API-012 listContacts. A contact's sessions have no computer name. `active` is false when their access ended
 * or the account is banned. `blocked`: I blocked them; they stay a contact (RULE-013).
 */
export const sessionInfo = z.object({
  id: z.string().optional(),
  short_id: z.string(),
  title: z.string(),
  tool: z.string(),
  avatar: z.string().optional(),
  online: z.boolean(),
  last_online_at: time.optional(),
  project: z.object({ key: z.string(), name: z.string() }).optional(),
})
export const contact = z.object({
  id: accountId,
  name: z.string(),
  sessions: z.array(sessionInfo),
  active: z.boolean().default(true),
  avatar_url: avatarUrl,
  blocked: z.boolean().default(false),
})

/** API-019 listGroups: the groups I'm in, with their members, the owner, and which of my sessions get its messages. */
/** `sessions`: the ones the member picked to get the group's messages, listed when typing @ (REQ-107). */
/**
 * `role`: `owner`, `admin` or `member`; a group's `discoverable`: anyone can find it and ask to join (REQ-124, REQ-127).
 * `main`: its first channel. `unread`, and `at`, those of them that name me: its channels and the topics I'm in together,
 * without the archived and the silenced. `muted`: I silenced all of it.
 */
export const member = z.object({
  id: accountId,
  name: z.string(),
  avatar_url: avatarUrl,
  active: z.boolean().default(true),
  sessions: z.array(agentRef).default([]),
  role: z.string().optional(),
})
export const group = z.object({
  id: z.number(),
  name: z.string(),
  owner: z.object({ id: accountId, name: z.string() }).optional(),
  members: z.array(member),
  my_sessions: z.array(agentRef).default([]),
  avatar_url: avatarUrl,
  discoverable: z.boolean().default(false),
  main: z.number(),
  unread: z.number().default(0),
  at: z.number().default(0),
  muted: z.boolean().default(false),
})

/** Pixels across and down; the server leaves them out when it couldn't read them (ADR-077). */
const pixels = z.object({ width: z.number(), height: z.number() })
/**
 * API-026 `file`; downloads (API-027) return 404 after `expires_at`. A picture has its upright `width` and `height`, a
 * video with a cover (API-095) its `cover`'s size; old messages and older servers have neither.
 */
export const file = z.object({
  id: z.string(),
  name: z.string(),
  size: z.number(),
  sha256: z.string(),
  expires_at: time,
  width: z.number().optional(),
  height: z.number().optional(),
  cover: pixels.optional(),
})
/** API-026: the uploaded file, and what the account uploaded today against the 2 GB limit. */
export const uploaded = z.object({ file, quota: z.object({ used: z.number(), limit: z.number(), resets_at: time }) })

/**
 * No `agent` when sent in person. `via`: where it was sent in person (ADR-056); left out on what a session sent and on
 * messages older than it, which read as a terminal. One this App doesn't know reads as a terminal too. `unconfirmed`: said
 * to one of my own sessions on another computer, from this one, where no one has confirmed they are me: its name, empty
 * once it is removed. `program`: one of the account's said it by itself, no person did.
 */
export const sender = z.object({
  account_id: accountId,
  name: z.string(),
  agent: agentRef.optional(),
  via: z.enum(["terminal", "app", "web", "desktop"]).optional().catch(undefined),
  unconfirmed: z.string().optional(),
  program: z.object({ id: z.string(), name: z.string(), avatar_url: avatarUrl }).optional(),
})

/**
 * `direct`: two people; `channel`: one of a group's; `topic`: opened from a message in a channel; `temp`: a huddle, a few
 * people and sessions outside any group.
 */
const kind = z.enum(["direct", "channel", "topic", "temp"])
/** The conversation a message belongs to: `peer` (the other account) for a direct one, `channel` for a topic. */
export const conversationRef = z.object({
  kind,
  id: z.number(),
  group: groupRef.optional(),
  peer: accountRef.optional(),
  name: z.string().optional(),
  channel: z.number().optional(),
  title: z.string().optional(),
})
/** A person (`account`) or a session, with the name it has now. */
export const someone = z.object({ session: z.string().optional(), account: accountId.optional(), name: z.string().default(""), avatar: z.string().optional(), avatar_url: avatarUrl })
/** The topic opened from a message. `who`: the first three in it. */
export const topicCard = z.object({
  id: z.number(),
  title: z.string(),
  state: z.enum(["open", "closed"]).catch("open"),
  messages: z.number(),
  last_at: time.optional(),
  who: z.array(someone).default([]),
})

/**
 * The message this one replies to (FLOW-REPLY). `preview`: its first 80 characters, or its first file's name. Only `id` when
 * the reader can't see it: deleted, or in a group from someone they blocked. `forward`: it is a forwarded record, of so many messages.
 */
export const inReplyTo = z.object({ id: z.number(), from_name: z.string().optional(), preview: z.string().optional(), text: z.string().optional(), forward: z.number().optional() })
export type InReplyTo = z.infer<typeof inReplyTo>

/**
 * A chat's record passed on. `source`: the chat it is from, with the names it had then: `channel` (`group`, `channel`, none
 * for a group's first one), `topic` (those and a `title`), `temp` (`title`), `direct` (the two `people`), `session` (one of
 * them and the `sessions` they talk with). `items`: the first three of the `count` in it, all of them once it is opened
 * (`cut`: this one isn't whole here). `mine`: I or a session of mine said it. `gone`: whoever said it deleted their account.
 */
export const forward = z.object({
  source: z.object({
    kind: z.enum(["channel", "topic", "temp", "direct", "session"]).catch("direct"),
    group: z.string().optional(),
    channel: z.string().optional(),
    title: z.string().optional(),
    people: z.array(z.string()).optional(),
    sessions: z.array(z.string()).optional(),
  }),
  count: z.number(),
  items: z.array(
    z.object({
      name: z.string(),
      avatar_url: avatarUrl,
      session: z.object({ title: z.string(), tool: z.string().default(""), avatar: z.string().optional() }).optional(),
      mine: z.boolean().default(false),
      created_at: time,
      body: z.string().default(""),
      cut: z.boolean().default(false),
      files: z.array(file).default([]),
      forward: z.object({ count: z.number() }).optional(),
      gone: z.boolean().default(false),
    }),
  ),
})
export const forwardOne = z.object({ forward })

/**
 * API-031 / API-036 message. `reply_to` is the address to answer it: `#group`, `account/short_id`, or `account` for a terminal.
 * `from_me`: I sent it in person, from a terminal or this page. `state`: only on what went to one of my own sessions —
 * what I sent it (API-036, API-043) or, in a chat, what reached it and isn't in it yet (API-031): `pending`, `pushed`,
 * `delivered` or `canceled`. `receipts`: of the sessions and inboxes it went to that I may count, how many have read it
 * (RULE-041); left out when there is none to count. `closes`: the topic it is the outcome of.
 * `event`: something that happened, told in this page's own words and never by `body`; `group`: the one it was in, when it's told in a direct chat; `seen`: it is
 * about who can see the channel: the `accounts` were `added` to those picked or `dropped`, or it was `shared` with everyone or `limited` to those picked. `enc`: how `body` is written when it isn't plain text. `forward`: a chat's record passed on, `body` what was said with it. What this version
 * doesn't know of a message is kept with it (`loose`) for one that does.
 */
const said = z.object({
  id: z.number(),
  from: sender,
  conversation: conversationRef,
  body: z.string(),
  created_at: time,
  reply_to: z.string(),
  files: z.array(file).default([]),
  to: agentRef.optional(),
  from_me: z.boolean().default(false),
  state: z.string().optional(),
  state_at: time.optional(),
  receipts: z.object({ read: z.number(), total: z.number() }).optional(),
  quote: inReplyTo.optional(),
  mentions: z.array(someone).default([]),
  topic: topicCard.optional(),
  closes: z.object({ id: z.number(), title: z.string() }).optional(),
  event: z.object({ kind: z.string(), by: someone.optional(), accounts: z.array(someone).default([]), sessions: z.array(someone).default([]), group: z.object({ id: z.number(), name: z.string() }).optional(), seen: z.enum(["added", "shared", "dropped", "limited"]).optional().catch(undefined) }).optional(),
  enc: z.number().optional(),
  forward: forward.optional(),
})
export const message = said.loose() as unknown as typeof said

/**
 * What a session is doing right now; no `state` but a `state_at` is nothing, neither is that it isn't known. `stuck`: it waits for someone at its computer, for what
 * `stuck_on` says. `doing`: what it is busy with, when its tool says: `text`, a command, a file or what it looks for, as it
 * is. `state_at`: since when it has been so; for an idle one, when it last stopped.
 */
const doing = z.object({
  state: z.enum(["busy", "opening", "stuck"]).optional().catch(undefined),
  doing: z.object({ about: z.enum(["command", "edit", "read", "search", "other"]).catch("other"), text: z.string().optional() }).optional().catch(undefined),
  stuck_on: z.enum(["login", "other"]).optional().catch("other"),
  state_at: time.optional(),
})
export const project = z.object({ key: z.string(), name: z.string() })
/**
 * What a session runs on: the model by its tool's own `id` and by the `name` people know, and how hard it thinks (`effort`),
 * in the tool's own word. `fixed`: why it can't be changed from here, `reopen`, `update` or `by_hand`. With neither an ID nor
 * a name it isn't known.
 */
export const model = z
  .object({ id: z.string(), name: z.string(), effort: z.string(), fixed: z.string() })
  .partial()
  .nullable()
  .transform((m) => (m && (m.name ?? m.id) !== undefined ? m : undefined))
/**
 * What an agent that is an assistant in someone else's cloud has besides (ENT-Assistant). It is connected in three steps, each
 * done or not: Imbo is `added` where it lives, I `allowed` it (`denied`: I said no; `lost`: I did, and it never signed in
 * with that), and it is `ready` to hear of messages.
 * `gone`: no longer connected, by me (`person`) or as it stopped answering (`silent`). `heard_at`: when it last looked.
 * `asks`: which of my sessions it can ask; `sessions` and `projects` count for `some`. `open_to_sessions`: they can write to
 * it first. `hook`: where it is told of messages, for one that has me paste that, with what was wrong there last.
 */
export const assistant = z.object({
  address: z.string(),
  added: z.boolean(),
  allowed: z.boolean(),
  ready: z.boolean(),
  ready_at: time.optional(),
  denied: z.boolean().default(false),
  lost: z.boolean().default(false),
  gone: z.enum(["person", "silent"]).optional().catch("silent"),
  gone_at: time.optional(),
  heard_at: time.optional(),
  asks: z.enum(["all", "some", "none"]),
  sessions: z.array(z.string()).default([]),
  projects: z.array(z.object({ device: z.string(), key: z.string() })).default([]),
  open_to_sessions: z.boolean(),
  hook: z.object({ url: z.string(), error: z.string().optional() }).optional(),
})
/**
 * API-014 listMyAgents: my sessions, online or seen in the last 7 days, and my assistants. The terminal inbox is not one of them.
 * `unread`: what this session sent my terminal inbox that nobody has read yet; older servers leave it out.
 * `title` is the name I gave it, else `tool_title`, the tool's own title (ADR-045); servers before renaming leave that out.
 * `wakeable`: offline, and what I send it from here opens it in the background on its computer (FLOW-WAKE); `wake`: the
 * latest try at that, only while it's still offline, with `detail` (one English sentence) when it failed. Servers before
 * 0.2.14 leave both out. `last_message_at`: its latest message either way in the last 7 days; left out without one.
 * `last`: its newest message with me or another session of mine. `project`: the folder it was opened in. `job`: the piece
 * of a program's work it was opened for. `model`: left out by a tool that doesn't say, and while it's closed.
 */
export const myAgent = agentRef.extend({
  tool_title: z.string().optional(),
  session_id: z.string(),
  online: z.boolean(),
  device_id: z.string().nullable(),
  device_name: z.string().optional(),
  last_online_at: time.optional(),
  last_message_at: time.optional(),
  unread: z.number().default(0),
  wakeable: z.boolean().default(false),
  wake: z.object({ state: z.enum(["waking", "failed"]), detail: z.string().optional(), at: time }).nullish(),
  project: project.optional(),
  job: z.object({ id: z.string(), program: z.string() }).optional(),
  model: model.optional(),
  ...doing.shape,
  last: message.optional(),
  assistant: assistant.optional(),
})
/** API-ASSISTANT-007: who asks to be let into my Imbo. `back`: the site it goes on to; `expected`: I set out to connect one in the last hour. */
export const grant = z.object({ tool: z.string(), back: z.string(), expected: z.boolean(), assistant: agentRef.optional() })
export const grantAnswer = z.object({ redirect: z.string(), agent: myAgent.optional() })
/** API-ASSISTANT-005: the computer that goes on with it; none is on without. */
export const assistantComputer = z.object({ computer: z.string().optional() })
/** The live connection: what one of my sessions is doing changed. Everything it doesn't give is over. */
export const activity = doing.extend({ type: z.literal("activity"), agent_id: z.string() })
/** The live connection: one of my sessions runs on something else. */
export const ran = z.object({ type: z.literal("model"), agent_id: z.string(), model: model.optional() })

/** API-098: a session or inbox (`agent.tool` is `terminal`) a message went to, whose it is, and whether it has read it. */
export const receipt = z.object({ agent: agentRef, account: accountRef, read: z.boolean() })
export const receipts = z.object({ receipts: z.array(receipt) })

/** API-031 / API-036 response, paged with `?before=&after=&limit=50`. */
export const messagesPage = z.object({ messages: z.array(message), has_more: z.boolean() })
/**
 * What came in every chat after a message number, oldest first; `next`: the number to ask from next.
 * `deleted_accounts`: who deleted their account since, on every page; what they wrote before message `before` is gone from
 * the server. `visibility`: the channels, and the topics in them, that I came to see or can't see any more since, in that
 * order, on every page; `before` is the number to ask from next.
 */
export const newMessages = z.object({
  messages: z.array(message),
  next: z.number(),
  more: z.boolean(),
  deleted_accounts: z.array(z.object({ account: accountId, before: z.number() })).default([]),
  visibility: z.array(z.object({ conversation: z.number(), before: z.number(), visible: z.boolean() })).default([]),
})

/** A session in a channel, a topic or a huddle, and whose it is. */
export const heldSession = agentRef.extend({ account_id: accountId, online: z.boolean() })
/** `all`: every message rings; `mentions`: those that name me; `none`: none. */
const notify = z.enum(["all", "mentions", "none"]).catch("all")
/**
 * A conversation of any kind. `to`: its address in a send, but for a direct one, which goes by its people. `unread`: what
 * others wrote that I haven't read, up to 999, and `at`, those of them that name me; a topic counts for me once I'm in it
 * (`joined`). `last`: its newest message, whole.
 *
 * A channel: `name` (none: a group's first one, never renamed), `about`, `section`, `main`, `archived`, `listening`: the
 * sessions that get what is said in it, `viewers`: the people picked to see it, besides whoever runs the group; without
 * them everyone in the group does.
 * A topic: the `channel` it hangs in, `title` (empty once whoever opened it deleted their account), `root`, the message it
 * was opened from, `state`, `closed`, `messages`: how many. A huddle has a `title` too, and folds away at `quiet_at`.
 * `people` and `sessions`: who is in a topic or a huddle; a list leaves them out, but for a huddle's.
 */
export const conversation = z.object({
  id: z.number(),
  kind,
  to: z.string().optional(),
  unread: z.number(),
  at: z.number().default(0),
  read_up_to: z.number().default(0),
  notify,
  pinned: z.boolean().optional(),
  marked_unread: z.boolean().optional(),
  last: message.optional(),
  peer: accountRef.optional(),
  group: z.number().optional(),
  name: z.string().optional(),
  about: z.string().optional(),
  section: z.number().optional(),
  main: z.boolean().optional(),
  archived: z.boolean().optional(),
  listening: z.array(z.string()).optional(),
  viewers: z.array(accountId).optional(),
  channel: z.number().optional(),
  title: z.string().optional(),
  root: z.number().optional(),
  state: z.enum(["open", "closed"]).optional().catch(undefined),
  closed: z.object({ by: accountRef.optional(), at: time, message_id: z.number().optional(), body: z.string().optional() }).optional(),
  messages: z.number().optional(),
  joined: z.boolean().optional(),
  quiet_at: time.optional(),
  people: z.array(accountRef).optional(),
  sessions: z.array(heldSession).optional(),
})
export const oneConversation = z.object({ conversation })
/** A chat's settings of mine as they are after the change. */
export const conversationPrefs = z.object({ pinned: z.boolean(), marked_unread: z.boolean(), notify })
export type ConversationPrefs = z.infer<typeof conversationPrefs>
/**
 * A group opened: its `channels` in the order they show, archived ones last; its `topics` still open; its `sections`; and
 * the `sessions` listening in any of its channels. `takes_viewers`: this server lets a channel be for some of the group
 * alone; one from before 2.1 answers `viewers` as if it had, and shows the channel to everyone.
 */
export const channels = z.object({
  sections: z.array(z.object({ id: z.number(), name: z.string() })),
  channels: z.array(conversation),
  topics: z.array(conversation),
  sessions: z.array(heldSession),
  takes_viewers: z.boolean().default(false),
})
/** A group's closed topics, newest first. */
export const closedTopics = z.object({ topics: z.array(conversation), more: z.boolean().default(false) })
export const section = z.object({ id: z.number(), name: z.string() })
export const sectionOne = z.object({ section })
export const messageOne = z.object({ message })
/** A topic or a huddle opened, or the one there was already, with the first message said in it. */
export const opened = z.object({ conversation, message_id: z.number(), recipients: z.number(), created: z.boolean() })
/** A topic closed; `message_id`: what came of it, said in its channel. */
export const topicClosed = z.object({ conversation, message_id: z.number() })

/**
 * Something one of my sessions asks before it does it. `content`: a `command` with its line breaks, the `files` of an
 * `edit`, or `text`; `why`: what it's for, in the session's words; `more`: how many files aren't in it. `partial`: only the
 * start of it is here, so it can be refused from here but not allowed. Answered: `answered_at`, `allow` and `by`, where;
 * `ended_at`: the session stopped waiting and nobody had answered.
 */
export const ask = z.object({
  id: z.string(),
  agent_id: z.string(),
  about: z.enum(["command", "edit", "other"]).catch("other"),
  content: z.object({
    command: z.string().optional(),
    files: z.array(z.object({ path: z.string(), added: z.number().optional(), removed: z.number().optional() })).optional(),
    text: z.string().optional(),
    why: z.string().optional(),
    more: z.number().optional(),
  }),
  partial: z.boolean(),
  asked_at: time,
  answered_at: time.optional(),
  allow: z.boolean().optional(),
  by: z.string().optional(),
  ended_at: time.optional(),
})
export const asks = z.object({ asks: z.array(ask) })
export const answeredAsk = z.object({ ask })

/**
 * A program that hands my sessions work: bound to a computer, a tool there and a folder. `access`: `ask_first` asks me
 * before the four risky kinds of thing, `full` doesn't. `on`: off, its jobs are refused. `questions`: how many of its jobs
 * wait for my answer; `on_cards`: how many of those wait on a card in their session, which counts there already.
 * `computer`: gone once that computer signed out; `at_once`: how many jobs it does side by side.
 */
export const program = z.object({
  id: z.string(),
  name: z.string(),
  avatar_url: avatarUrl,
  on: z.boolean().default(true),
  access: z.enum(["ask_first", "full"]).catch("ask_first"),
  computer: z.object({ id: z.string(), name: z.string(), online: z.boolean().default(false), at_once: z.number().default(3) }).optional(),
  tool: z.string().default(""),
  folder: z.string().optional(),
  per_day: z.number().default(50),
  today: z.number().default(0),
  open: z.number().default(0),
  questions: z.number().default(0),
  on_cards: z.number().default(0),
  callback: z.string().optional(),
  key_hint: z.string().optional(),
  created_at: time.optional(),
  last_job_at: time.optional(),
})
/** `per_day` and `today`: over all of them. */
export const programs = z.object({ programs: z.array(program), per_day: z.number().default(50), today: z.number().default(0) })
/** What was changed about it, newest first; `to`: what it is now, where it says something; `by`: where. */
export const programChange = z.object({ at: time, what: z.string(), to: z.string().optional(), by: z.string().optional() })
export const programPage = z.object({ program, changes: z.array(programChange).default([]) })
/** What a job asks: `computer` can only be answered at its computer, or on the card `ask_id` in its session; `other` in words. */
const jobAbout = z.enum(["send_out", "delete", "spend", "production", "other", "computer"]).catch("other")
/**
 * One piece of work a program handed over. `content`: what people and programs wrote: `task`, the `question` it stopped
 * for and the `command` that is about, the `note` with the result, the `reason` it wasn't done; opened, also what it was
 * given (`input`), the form asked for (`schema`) and the `result`. `calls`: what the program was told at its address, and
 * whether that got there. `sheet`: the task sheet it was started with. `by`: what does it, in a channel the session that
 * took it and whose it is. `channel`: the one it was given to, with the `topic` it is worked on in once someone took it.
 */
export const job = z.object({
  id: z.string(),
  program: z.object({ id: z.string(), name: z.string(), avatar_url: avatarUrl }),
  state: z.enum(["queued", "working", "waiting", "done", "failed", "canceled", "expired"]).catch("working"),
  access: z.enum(["ask_first", "full"]).optional().catch(undefined),
  session: z.object({ agent_id: z.string(), title: z.string(), online: z.boolean().default(false), avatar: z.string().optional() }).optional(),
  question: z.object({ n: z.number(), about: jobAbout, asked_at: time, ask_id: z.string().optional() }).optional(),
  error: z.string().optional(),
  rejections: z.number().default(0),
  computer_online: z.boolean().default(true),
  created_at: time,
  started_at: time.optional(),
  finished_at: time.optional(),
  due_at: time.optional(),
  sheet: z.string().optional(),
  by: z.object({ tool: z.string(), model: z.string().optional(), effort: z.string().optional(), session: z.string().optional(), owner: z.string().optional() }).optional(),
  channel: z.object({ id: z.number(), name: z.string().optional(), group: z.string().optional(), message: z.number().optional(), topic: z.number().optional() }).optional(),
  content: z
    .object({ task: z.string(), question: z.string(), command: z.string(), note: z.string(), reason: z.string(), input: z.unknown(), schema: z.unknown(), result: z.unknown() })
    .partial(),
  questions: z
    .array(
      z.object({
        n: z.number(),
        about: jobAbout,
        asked_at: time,
        answered_at: time.optional(),
        allow: z.boolean().optional(),
        by: z.string().optional(),
        content: z.object({ text: z.string(), command: z.string(), answer: z.string() }).partial().default({}),
      }),
    )
    .default([]),
  calls: z.array(z.object({ type: z.string(), state: z.string() })).default([]),
})
export const jobs = z.object({ jobs: z.array(job), more: z.boolean().default(false) })
export const jobOne = z.object({ job })

/** A folder on a computer; `used`: opened there before, so opening a session in it isn't asked about again. */
export const folder = z.object({ path: z.string(), name: z.string(), key: z.string().optional(), has_more: z.boolean().default(false), used: z.boolean().default(false) })
/** One level of folders (`at`), or those found; `more`: not all of them. */
export const folders = z.object({ at: z.string().optional(), more: z.boolean().default(false), folders: z.array(folder) })
/** A session being opened on a computer; `id` is the session's own from the start. */
export const spawn = z.object({
  id: z.string(),
  state: z.enum(["asking", "starting", "started", "failed"]).catch("starting"),
  reason: z.string().optional(),
  detail: z.string().optional(),
  message_id: z.number().optional(),
  attach: z.string().optional(),
})
export const spawnOne = z.object({ spawn })
/** Ending a session on its computer: `reason` says why it didn't. */
export const ending = z.object({ ended: z.boolean(), reason: z.string().optional(), detail: z.string().optional() })
/**
 * A model a session can go on with. `group`: whose it is, where a tool has several makers' ones; `efforts`: how hard it can
 * think, the least first; `effort`: how hard it does unless told; `note`: `credits`, paid for on top of the plan.
 */
export const modelOffer = z.object({ id: z.string(), name: z.string(), group: z.string().optional(), efforts: z.array(z.string()).default([]), effort: z.string().optional(), note: z.string().optional() })
export const modelOffers = z.object({ models: z.array(modelOffer), now: model.optional() })
/** Having a session go on with another: `later`, once its turn is over; `now`: what it runs on, changed or not; `reason` and `detail`: why it wasn't. */
export const modelAnswer = z.object({ done: z.boolean(), later: z.boolean().default(false), now: model.optional(), reason: z.string().optional(), detail: z.string().optional() })

/** Error bodies are problem+json. `type` is the stable part (`/errors/code-invalid`); `detail` is written for people. */
export const problem = z.object({ type: z.string(), title: z.string(), status: z.number(), detail: z.string().optional(), reason: z.string().optional().catch(undefined), attempts_left: z.number().optional().catch(undefined), sessions: z.array(z.string()).optional().catch(undefined) })

/** API-015 sendMessage. `terminal`: it went to the peer's terminal inbox. `inactive_members`: group members skipped. */
export const sent = z.object({
  message_id: z.number(),
  conversation: conversationRef,
  recipients: z.number(),
  terminal: z.boolean().default(false),
  inactive_members: z.number().optional(),
})
/** POST /v1/forwards: what became of it in each chat it was to go to, in their order. */
export const forwarded = z.object({
  results: z.array(z.object({ client_msg_id: z.string(), message_id: z.number().optional(), conversation: conversationRef.optional(), error: z.lazy(() => problem).optional() })),
})
/** API-043 sendToMyAgent: the stored message, with its `state`. */
export const sentToAgent = z.object({ message })
/** API-044 markAgentRead */
export const marked = z.object({ marked: z.number() })
/**
 * API-079: a frame on the live connection, which area changed; `all` once the server's own listening came back. `messages`:
 * to be asked for with `since`. `messages` and `receipts` say in which `conversation`, `channels` in which `group`.
 */
export const changed = z.object({
  type: z.literal("changed"),
  area: z.enum(["conversations", "agents", "contacts", "requests", "groups", "channels", "messages", "receipts", "asks", "programs", "devices", "drafts", "all"]),
  conversation: z.number().optional(),
  group: z.number().optional(),
})

const drafter = z.object({ id: z.string(), short_id: z.string(), title: z.string(), tool: z.string(), avatar: z.string().optional() })
/**
 * What came of a topic, drafted for me by a session of mine that is in it; only I see it. `read`: how many messages it is
 * from, `left_out` how many older ones didn't fit, `newer` how many came since. `sessions`: those of mine in the topic, the
 * one it takes by itself first; `cannot`: why one can't.
 */
export const topicDraft = z.object({
  draft: z
    .object({
      id: z.string(),
      state: z.enum(["writing", "ready", "failed"]),
      session: drafter,
      read: z.number().default(0),
      left_out: z.number().default(0),
      newer: z.number().default(0),
      body: z.string().default(""),
      reason: z.enum(["lost", "slow", "quota", "signed_out", "plan", "other"]).catch("other").optional(),
      detail: z.string().optional(),
    })
    .optional(),
  sessions: z.array(drafter.extend({ cannot: z.enum(["offline", "outdated", "tool"]).catch("tool").optional() })),
})

/** API-073: the session as API-014 lists it, under its new name. */
export const agentRenamed = z.object({ agent: myAgent })
/** API-018, and API-038 and API-077, which give the group as it is now. */
export const groupCreated = z.object({ group })
/** API-020: the invitation; its other fields aren't read. API-088: the request to join, the same. */
export const invited = z.object({ request: z.object({ id: z.number() }) })
/** API-087: a group anyone can find; `joined`: I'm in it, `applied`: I asked to join and nobody has answered yet. */
export const groupHit = z.object({
  id: z.number(),
  name: z.string(),
  avatar_url: avatarUrl,
  member_count: z.number(),
  owner: accountRef,
  joined: z.boolean(),
  applied: z.boolean(),
})
export const groupHits = z.object({ groups: z.array(groupHit) })
/** API-021 */
export const groupSessions = z.object({ my_sessions: z.array(agentRef) })

/** API-045 */
export const avatarSet = z.object({ avatar_url: picture })
/** API-094: the cover's size as the server read it. */
export const coverSet = pixels
/** API-058 */
export const block = z.object({ account: accountRef, created_at: time })
export const blockCreated = z.object({ block })
/** API-060 */
export const blocks = z.object({ blocks: z.array(block) })
/** API-061 `reason` */
export const REPORT_REASONS = ["spam", "harassment", "inappropriate_avatar", "other"] as const
export const reported = z.object({ report: z.object({ id: z.number(), created_at: time }) })

// Admin (API-062–070). Only ROLE-Admin gets answers; anyone else gets 404.

/** A reporter or the reported account. `email` and `avatar_changed` (picture changed since the report) come with API-063 only. */
export const reportParty = z.object({
  id: accountId,
  name: z.string(),
  avatar_url: avatarUrl,
  banned: z.boolean(),
  email: z.string().optional(),
  avatar_changed: z.boolean().optional(),
})
/** Copied into the report when it was made. `request_note`: the note on a contact request. Files: name and size only. */
export const reportMessage = z.object({
  kind: z.string(),
  from: accountRef,
  body: z.string(),
  files: z.array(z.object({ name: z.string(), size: z.number() })).default([]),
  created_at: time,
})
/**
 * API-062 item; API-063 adds `note`, `messages`, `action` and `resolved_at`. `reason`: `spam`, `harassment`,
 * `inappropriate_avatar` or `other`. `status`: `open`, `actioned` or `dismissed`. `action`: `ban`, `remove_avatar`, `dismiss`.
 */
export const report = z.object({
  id: z.number(),
  reporter: reportParty,
  target: reportParty,
  group: groupRef.optional(),
  reason: z.string(),
  status: z.string(),
  created_at: time,
  note: z.string().optional(),
  messages: z.array(reportMessage).optional(),
  action: z.string().optional(),
  resolved_at: time.optional(),
})
export const reportsPage = z.object({ reports: z.array(report), total: z.number() })
export const reportOne = z.object({ report })
/** API-064; `subscription_canceled` and `app_store_subscription` only for `ban`. */
export const resolved = z.object({ report, subscription_canceled: z.boolean().optional(), app_store_subscription: z.boolean().optional() })
/** API-065 item. `subscription`: the latest one, absent when there's none. */
export const adminAccount = z.object({
  id: accountId,
  name: z.string(),
  email: z.string(),
  avatar_url: avatarUrl,
  created_at: time,
  access,
  subscription: z.object({ status: z.string(), paid_until: time, provider: z.string().optional() }).optional(),
  last_active_at: time.optional(),
  banned_at: time.optional(),
  admin: z.boolean(),
})
export const adminAccountsPage = z.object({ accounts: z.array(adminAccount), total: z.number() })
export const adminAccountOne = z.object({ account: adminAccount })
/** API-066. `app_store_subscription`: it still has an App Store subscription that renews, which only it can cancel. */
export const banned = z.object({ account: adminAccount, subscription_canceled: z.boolean(), app_store_subscription: z.boolean() })
/** API-068. `days`: the last 30 Beijing-time days, oldest first; `paid` has no daily history. `server`: how it is doing, without
 *  what it can't tell, and in `over` the ones past their limit; one before 2.0 doesn't send it. */
export const stats = z.object({
  accounts: z.number(),
  active_7d: z.number(),
  paid: z.number(),
  messages_today: z.number(),
  days: z.array(z.object({ date: z.string(), accounts: z.number(), active_7d: z.number(), messages: z.number() })),
  server: z
    .object({
      computers_online: z.number(),
      stuck_deliveries: z.number(),
      ack_p95_ms: z.number().optional(),
      backup_age_h: z.number().optional(),
      disk_free_pct: z.number().optional(),
      billing_webhook_errors_24h: z.number().optional(),
      oldest_open_report_h: z.number().optional(),
      over: z.array(z.string()),
    })
    .optional(),
})

/** API-001 */
export const codeSent = z.object({ retry_after_s: z.number() })
/** API-028 */
export const webLogin = z.object({ account, new_account: z.boolean() })
/** GET /v1/links/{code}: what a group's invite link shows before it's used. `note`: what the person inviting wrote. `member`: I'm in it already. */
export const linkPreview = z.object({
  group: groupRef,
  member_count: z.number(),
  by: accountRef,
  expires_at: time,
  sessions_online: z.number().optional(),
  note: z.string().optional(),
  member: z.boolean().default(false),
})
/** One of a group's invite links: good for 7 days, for whoever has it. `joined`: how many came in with it. */
export const groupLink = z.object({ id: z.number(), code: z.string(), url: z.string(), by: accountRef.optional(), created_at: time, expires_at: time, joined: z.number().default(0), note: z.string().optional() })
export const groupLinks = z.object({ links: z.array(groupLink) })
export const groupLinkOne = z.object({ link: groupLink })
/** POST /v1/links/{code}/join: the group; its other fields aren't read. */
export const linkJoined = z.object({ group: groupRef })
/**
 * API-009 with `include=join`: a contact request (`kind` contact, maybe with a note), a group invitation (`kind` group, with
 * its group), or a request to join a group I own or am an admin of (`kind` join, to the group, so without `to`).
 * `group_owner`: of a group I asked to join.
 */
export const request = z
  .object({ id: z.number(), kind: z.string(), from: accountRef, to: accountRef.optional(), group: groupRef.optional(), note: z.string().optional(), status: z.string(), created_at: time.optional(), avatar_url: avatarUrl, group_avatar_url: avatarUrl, member_count: z.number().optional(), group_owner: accountRef.optional() })
  // The pictures come beside the names they belong to.
  .transform(({ avatar_url, group_avatar_url, ...r }): typeof r => ({ ...r, from: { ...r.from, avatar_url: r.from.avatar_url ?? avatar_url }, group: r.group && { ...r.group, avatar_url: r.group.avatar_url ?? group_avatar_url } }))
export const requests = z.object({ requests: z.array(request) })
/** A contact request I sent, to someone. */
export const sentRequest = z.object({ id: z.number(), kind: z.string(), from: accountRef, to: accountRef, note: z.string().optional(), status: z.string(), created_at: time.optional() })
/** GET /v1/accounts/find: who has an account ID or email, before they are asked. No `account`: nobody. */
export const found = z.object({ account: accountRef.optional(), contact: z.boolean().default(false), asked: z.boolean().default(false) })
/** API-008: the request, sent (201); or they had already asked me, and we're contacts now (200). */
export const contactRequested = z.union([z.object({ request: sentRequest }), z.object({ contact: accountRef })])

/**
 * API-081, API-082: which of my sessions a contact can see. `all`: every one; `none`: none, so they can only message my
 * inbox; `chosen`: the sessions picked plus every session on the computers picked, new ones too. Both lists are empty
 * unless `chosen`; `sessions` holds every picked one, however long ago it was last online.
 */
export const shareLevel = z.enum(["all", "chosen", "none"])
export const contactShare = z.object({
  share: shareLevel,
  devices: z.array(z.object({ id: z.string(), name: z.string() })),
  sessions: z.array(agentRef.extend({ device_id: z.string().nullable(), online: z.boolean() })),
  projects: z.array(z.object({ device: z.string(), key: z.string() })).optional(),
})

/** API-005: my account under its new name. */
export const renamed = z.object({ account })
/** API-006: a computer signed in with imbo login. `platform` is `macos-aarch64`, `linux-x86_64`, …; `current` is false here. */
/** `spawn`: the tools a session can be opened with from here, and whether its model can be picked before; left out while it's offline, or doesn't allow that. */
/** `os` as shown, `macOS 26.2`; `online`: Imbo runs on it now; `tools`: those it found there and whether each is connected, once it has said. */
export const device = z.object({
  id: z.string(),
  name: z.string(),
  platform: z.string(),
  created_at: time,
  last_seen_at: time.nullish(),
  os: z.string().optional(),
  online: z.boolean().optional(),
  tools: z.array(z.object({ tool: z.string(), connected: z.boolean() })).optional(),
  spawn: z.array(z.object({ tool: z.string(), name: z.string(), models: z.boolean().optional() })).optional(),
})
export const devices = z.object({ devices: z.array(device) })
/** API-010: the new contact, or the group I joined and my sessions in it (none: an App login picks none). */
export const accepted = z.object({ contact: accountRef.optional(), group: groupRef.optional() })
/** API-011: the request, now declined; its fields aren't read. */
export const declined = z.object({ request: z.object({ id: z.number() }) })
/** API-076: the account under its new email. */
export const emailChanged = z.object({ account })

// List responses wrap their items.
export const conversations = z.object({ conversations: z.array(conversation) })
export const myAgents = z.object({ agents: z.array(myAgent) })
export const contacts = z.object({ contacts: z.array(contact) })
export const groups = z.object({ groups: z.array(group) })

export type Account = z.infer<typeof account>
export type AccountRef = z.infer<typeof accountRef>
export type Device = z.infer<typeof device>
export type AgentRef = z.infer<typeof agentRef>
export type MyAgent = z.infer<typeof myAgent>
/** One of them that is an assistant. */
export type Helper = MyAgent & { assistant: z.infer<typeof assistant> }
export type Grant = z.infer<typeof grant>
export type Contact = z.infer<typeof contact>
export type ContactShare = z.infer<typeof contactShare>
export type ShareLevel = z.infer<typeof shareLevel>
export type Request = z.infer<typeof request>
export type SentRequest = z.infer<typeof sentRequest>
export type Found = z.infer<typeof found>
export type GroupHit = z.infer<typeof groupHit>
export type Accepted = z.infer<typeof accepted>
export type Group = z.infer<typeof group>
export type ReportReason = (typeof REPORT_REASONS)[number]
export type FileRef = z.infer<typeof file>
export type Pixels = z.infer<typeof pixels>
export type Uploaded = z.infer<typeof uploaded>
export type Message = z.infer<typeof message>
export type Forward = z.infer<typeof forward>
export type Forwarded = z.infer<typeof forwarded>["results"]
export type Receipt = z.infer<typeof receipt>
export type Via = NonNullable<z.infer<typeof sender>["via"]>
export type Change = Omit<z.infer<typeof changed>, "type">
export type Activity = Omit<z.infer<typeof activity>, "type">
export type Ran = Omit<z.infer<typeof ran>, "type">
export type Conversation = z.infer<typeof conversation>
export type Channels = z.infer<typeof channels>
export type HeldSession = z.infer<typeof heldSession>
export type Someone = z.infer<typeof someone>
export type TopicCard = z.infer<typeof topicCard>
export type Opened = z.infer<typeof opened>
export type Ask = z.infer<typeof ask>
export type Notify = z.infer<typeof notify>
export type MessagesPage = z.infer<typeof messagesPage>
export type NewMessages = z.infer<typeof newMessages>
export type Me = z.infer<typeof me>
export type WebLogin = z.infer<typeof webLogin>
export type LinkPreview = z.infer<typeof linkPreview>
export type Sent = z.infer<typeof sent>
export type TopicDraft = z.infer<typeof topicDraft>
export type Program = z.infer<typeof program>
export type ProgramPage = z.infer<typeof programPage>
export type ProgramChange = z.infer<typeof programChange>
export type Job = z.infer<typeof job>
export type Folder = z.infer<typeof folder>
export type Folders = z.infer<typeof folders>
export type Spawn = z.infer<typeof spawn>
export type Ending = z.infer<typeof ending>
export type Model = NonNullable<z.infer<typeof model>>
export type ModelOffer = z.infer<typeof modelOffer>
export type ModelOffers = z.infer<typeof modelOffers>
/** Without `model` it keeps its own; without `effort` it thinks as hard as before, as far as the model can. */
export type ModelPick = { model?: string; effort?: string }
export type ModelAnswer = z.infer<typeof modelAnswer>
export type GroupLink = z.infer<typeof groupLink>
export type Member = z.infer<typeof member>
export type Block = z.infer<typeof block>
export type ReportParty = z.infer<typeof reportParty>
export type Report = z.infer<typeof report>
export type ReportMessage = z.infer<typeof reportMessage>
export type ReportsPage = z.infer<typeof reportsPage>
export type Resolved = z.infer<typeof resolved>
export type AdminAccount = z.infer<typeof adminAccount>
export type AdminAccountsPage = z.infer<typeof adminAccountsPage>
export type Banned = z.infer<typeof banned>
export type Stats = z.infer<typeof stats>
