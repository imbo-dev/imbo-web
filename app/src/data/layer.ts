import type { Accepted, Account, AccountRef, Activity, AdminAccount, AdminAccountsPage, AgentRef, Ask, Banned, Block, Change, Channels, Contact, ContactShare, Conversation, ConversationPrefs, Device, Ending, FileRef, Folders, Found, Forward, Forwarded, Group, GroupHit, GroupLink, Job, LinkPreview, Me, Message, MessagesPage, MyAgent, NewMessages, Opened, Pixels, Program, ProgramPage, Receipt, Report, ReportReason, ReportsPage, Request, Resolved, Sent, SentRequest, ShareLevel, Spawn, Stats, TopicDraft, Uploaded, WebLogin } from "./contract"
import { currentLang, t, type Key } from "@/i18n"

/** Which messages to fetch: the newest page by default, or only those before or after a message number. */
export type Page = { before?: number; after?: number; limit?: number }

/** Whom a message names, by ID. */
export type Named = { session: string } | { account: number }
/** The first thing said in a topic or a huddle, with who is in it. */
export type Opening = { title: string; body: string; client_msg_id: string; files: string[]; sessions: string[]; accounts: number[]; mentions?: Named[] }
/** How a session is opened on a computer: in a folder there, in a project, or in an empty folder of its own. */
export type Start = { tool: string; folder?: string; project?: string; body: string; files: string[]; client_msg_id: string }
/** What a contact is let see when some is picked: whole computers, single sessions, and folders, with what is opened there later. */
export type Picked = { devices: string[]; sessions: string[]; projects: { device: string; key: string }[] }
/** API-064 `action` */
export type ResolveAction = "ban" | "remove_avatar" | "dismiss"

/** Everything the page asks the server for (docs/DESIGN.md §8, as a web login may call it). */
export type DataLayer = {
  requestCode(email: string): Promise<{ retry_after_s: number }>
  /** API-028: the answer sets the session cookie. */
  signIn(email: string, code: string, name?: string): Promise<WebLogin>
  /** API-029 */
  signOut(): Promise<void>
  /** A group's invite link, signed in or not; and going into the group with it. */
  link(code: string): Promise<LinkPreview>
  joinLink(code: string): Promise<{ id: number; name: string }>
  me(): Promise<Me>
  /** Emails me the address to get Imbo for the computer from. */
  mailDownloadLink(): Promise<void>
  /** API-005 */
  renameMe(name: string): Promise<Account>
  /** API-006: the computers signed in to this account. */
  devices(): Promise<Device[]>
  /** API-007: that computer is signed out at once. */
  revokeDevice(deviceId: string): Promise<void>
  /** API-075: a code to the new email, for this account only. */
  requestEmailChange(email: string): Promise<{ retry_after_s: number }>
  /** API-076 */
  changeEmail(email: string, code: string): Promise<Account>
  /** API-030: direct ones and huddles; a group's are in its `channels`. */
  conversations(): Promise<Conversation[]>
  /** One of any kind, with who is in it. */
  conversation(id: number): Promise<Conversation>
  channels(groupId: number): Promise<Channels>
  /** For those who run its group, as the rest of its channels and sections. `viewers`: who can see it besides them; without it, everyone. */
  createChannel(groupId: number, c: { name: string; about?: string; section?: number; sessions?: string[]; viewers?: number[] }): Promise<Conversation>
  /** `section`: null for none. `viewers`: null for everyone. */
  changeChannel(id: number, change: { name?: string; about?: string; section?: number | null; archived?: boolean; viewers?: number[] | null }): Promise<Conversation>
  createSection(groupId: number, name: string): Promise<{ id: number; name: string }>
  renameSection(id: number, name: string): Promise<void>
  removeSection(id: number): Promise<void>
  /** Every channel of the group, in the order and the sections it shows them. */
  /** All of my groups, in the order I want them in: for me alone. */
  orderGroups(ids: number[]): Promise<void>
  orderChannels(groupId: number, order: { section: number | null; channels: number[] }[]): Promise<void>
  /** Whether a session gets what is said in a channel, a topic or a huddle: in a channel only its owner says. */
  listen(conversationId: number, sessionId: string, on: boolean): Promise<void>
  /** Opens a topic from a message with the first thing said in it, `sessions` brought along; or says it in the one there is. */
  openTopic(message: number, o: Opening): Promise<Opened>
  /** A huddle: a few people and sessions outside any group. */
  openTemp(o: Opening): Promise<Opened>
  renameTopic(id: number, title: string): Promise<Conversation>
  closedTopics(groupId: number, channel?: number, before?: number): Promise<{ topics: Conversation[]; more: boolean }>
  /** Turns a huddle into a channel of a group. */
  tempToChannel(id: number, group: number, name: string, viewers?: number[]): Promise<Conversation>
  /** Brings people and my sessions into a topic or a huddle. */
  pull(id: number, accounts: number[], sessions: string[]): Promise<Conversation>
  /** Out of a topic or a huddle. */
  leaveConversation(id: number): Promise<void>
  /** `body`: what came of it, which goes to the channel. */
  closeTopic(id: number, body: string, clientMsgId: string): Promise<{ conversation: Conversation; message_id: number }>
  /** My draft of what came of it, and which of my sessions in it can write one. */
  topicDraft(id: number): Promise<TopicDraft>
  /** Has `session`, or the first that can, write it anew; one being written goes on. */
  draftTopic(id: number, session: string | undefined, clientMsgId: string): Promise<TopicDraft>
  /** Stops it, or throws it away. */
  dropDraft(id: number): Promise<void>
  reopenTopic(id: number): Promise<Conversation>
  /** What my sessions ask me: all that wait, and the latest settled. */
  asks(): Promise<Ask[]>
  answerAsk(id: string, allow: boolean): Promise<Ask>
  programs(): Promise<{ programs: Program[]; per_day: number; today: number }>
  program(id: string): Promise<ProgramPage>
  changeProgram(id: string, change: { name?: string; on?: boolean; access?: Program["access"]; per_day?: number }): Promise<ProgramPage>
  /** Every one of them, off. */
  stopPrograms(): Promise<void>
  removeProgram(id: string): Promise<void>
  setProgramAvatar(id: string, picture: Blob): Promise<string>
  removeProgramAvatar(id: string): Promise<void>
  /** How many jobs a computer does side by side. */
  setAtOnce(deviceId: string, n: number): Promise<void>
  jobs(of: { program?: string; state?: Job["state"]; before?: string; limit?: number }): Promise<{ jobs: Job[]; more: boolean }>
  job(id: string): Promise<Job>
  answerJob(id: string, n: number, allow: boolean, answer?: string): Promise<Job>
  cancelJob(id: string): Promise<Job>
  /** Silences a whole group for me, over its channels' own settings. */
  muteGroup(groupId: number, muted: boolean): Promise<void>
  messages(conversationId: number, page?: Page): Promise<MessagesPage>
  agents(): Promise<MyAgent[]>
  /** API-073: an empty title brings back the tool's own. */
  renameAgent(agentId: string, title: string): Promise<MyAgent>
  setAgentAvatar(agentId: string, avatar: string): Promise<MyAgent>
  /** Ends it on its computer; what was said stays. */
  endAgent(agentId: string): Promise<Ending>
  /** The folders on a computer: a level of them, the ones used lately (`find` empty), or those with `find` in their name. */
  folders(deviceId: string, at: { path?: string; find?: string }): Promise<Folders>
  /** Opens a session on a computer, with the first thing said to it. */
  openSession(deviceId: string, s: Start): Promise<Spawn>
  spawn(id: string): Promise<Spawn>
  cancelSpawn(id: string): Promise<Spawn>
  agentMessages(agentId: string, page?: Page): Promise<MessagesPage>
  /** API-098: where a message went and which of those have read it. */
  receipts(messageId: number): Promise<Receipt[]>
  /** API-CHANNEL-020, for who deleted their account after message `after`; without one, only the number to ask from next. */
  deletedSince(after?: number): Promise<NewMessages>
  contacts(): Promise<Contact[]>
  /** Who has this account ID or email. */
  findAccount(q: string): Promise<Found>
  /** API-008, by account ID or by email: the request, or the contact when they had already asked me. */
  requestContact(to: { account_id: number } | { email: string }, note?: string): Promise<{ request: SentRequest } | { contact: AccountRef }>
  /** API-013 */
  removeContact(accountId: number): Promise<void>
  /** API-081: which of my sessions this contact can see. */
  contactShare(accountId: number): Promise<ContactShare>
  /** API-082: replaces the whole setting; the lists count only for `chosen`. */
  setContactShare(accountId: number, share: ShareLevel, picked: Picked): Promise<ContactShare>
  /** API-019 */
  groups(): Promise<Group[]>
  /** API-018: I own the new group; `sessions` are mine that get its messages. */
  createGroup(name: string, sessions: string[]): Promise<Group>
  /** API-020 */
  invite(groupId: number, accountId: number): Promise<void>
  /** API-021: which of my sessions get the group's messages. */
  setGroupSessions(groupId: number, sessions: string[]): Promise<AgentRef[]>
  /** API-077, the owner only. */
  renameGroup(groupId: number, name: string): Promise<Group>
  /** API-056, API-057, the owner only. */
  setGroupAvatar(groupId: number, picture: Blob): Promise<string>
  removeGroupAvatar(groupId: number): Promise<void>
  /** API-022: not the owner. */
  leaveGroup(groupId: number): Promise<void>
  /** API-037: the owner, or an admin removing an ordinary member. API-038, API-039: the owner only. */
  removeMember(groupId: number, accountId: number): Promise<void>
  transferGroup(groupId: number, accountId: number): Promise<Group>
  dissolveGroup(groupId: number): Promise<void>
  /** API-077 `discoverable`: the owner lets anyone find the group and ask to join, or stops it. */
  setDiscoverable(groupId: number, on: boolean): Promise<Group>
  /** API-089, API-090: the owner makes a member an admin, or an ordinary member again. */
  setGroupAdmin(groupId: number, accountId: number, on: boolean): Promise<Group>
  /** API-087: groups anyone can find, by name or ID. */
  searchGroups(q: string): Promise<GroupHit[]>
  /** A group's invite links still good: all of them for those who run it, mine for the rest. */
  groupLinks(groupId: number): Promise<GroupLink[]>
  createGroupLink(groupId: number, note?: string): Promise<GroupLink>
  revokeGroupLink(groupId: number, id: number): Promise<void>
  /** API-088 */
  applyToGroup(groupId: number, note?: string): Promise<void>
  /** API-045: returns the new picture's address. */
  setAvatar(picture: Blob): Promise<string>
  /** API-046 */
  removeAvatar(): Promise<void>
  /** API-058, API-059 */
  block(accountId: number): Promise<void>
  unblock(accountId: number): Promise<void>
  /** API-060 */
  blocks(): Promise<Block[]>
  /** API-061: `groupId` when reported from a group, so their messages there go with it. */
  report(accountId: number, reason: ReportReason, note?: string, groupId?: number): Promise<void>
  /**
   * API-015: `to` is `<account>` (their terminal inbox), `<account>/<short_id>` or a conversation's own. Same `clientMsgId` on retry.
   * `inReplyTo`: the message it replies to, in the same chat; `quoteText`: the part of it replied to.
   */
  send(to: string, body: string, clientMsgId: string, files: string[], inReplyTo?: number, quoteText?: string, mentions?: Named[]): Promise<Sent>
  /** API-043: to one of my own sessions. */
  sendToAgent(agentId: string, body: string, clientMsgId: string, files: string[], inReplyTo?: number, quoteText?: string): Promise<Message>
  /**
   * Passes messages of one chat on as a record, to several chats at once: `to` as in `send`, or a session of mine; each
   * has a `client_msg_id` of its own. What couldn't go out is in the answer, chat by chat.
   */
  forward(messages: number[], body: string, to: ({ to: string } | { session: string })[], clientMsgIds: string[]): Promise<Forwarded>
  /** The whole of a forwarded record; `at`: the record in its 3rd message ("3"), in the 1st of that one ("3.1"). */
  forwardOf(messageId: number, at?: string): Promise<Forward>
  /** API-026: `sha256` is the file's, 64 lowercase hex digits. */
  upload(file: File, sha256: string): Promise<Uploaded>
  /** API-094: a JPEG cover for a video I uploaded and haven't sent yet; the size the server read. */
  uploadCover(fileId: string, jpeg: Blob): Promise<Pixels>
  /** API-044: what this session sent my terminal inbox, up to message `upTo`, counts as read. */
  markRead(agentId: string, upTo: number): Promise<number>
  /** API-078: what this chat sent my inbox, up to message `upTo`, counts as read; `imbo inbox` no longer lists it. */
  markConversationRead(conversationId: number, upTo: number): Promise<number>
  /** API-085: pins a chat, marks it unread or sets when it rings, for me only; only what's given changes. */
  setConversationPrefs(conversationId: number, change: Partial<ConversationPrefs>): Promise<ConversationPrefs>
  /** API-086: up to 50 of the chat's messages whose text has `q`, newest first. */
  searchConversation(conversationId: number, q: string): Promise<MessagesPage>
  /**
   * API-079: calls `changed` with what the server says changed, and with `all` once a dropped connection is back;
   * `activity` with what a session of mine is doing now. Returns what closes it for good.
   */
  events(changed: (change: Change) => void, activity: (a: Activity) => void): () => void
  /** API-009 with `include=join`: contact requests, group invitations and requests to join my groups waiting for me. */
  requests(): Promise<Request[]>
  /** API-009 `direction=out`: the ones I sent that are still waiting, to people and to groups. */
  sentRequests(): Promise<Request[]>
  /** API-010: an invitation is accepted with none of my sessions picked. */
  accept(requestId: number): Promise<Accepted>
  /** API-011 */
  decline(requestId: number): Promise<void>
  /** API-052 */
  deleteAccount(): Promise<void>
  /** A link that downloads the file. */
  fileUrl(f: Pick<FileRef, "id">): string
  /** API-027: the file's bytes. `progress` gets the share that has arrived, 0 to 1. */
  fileBytes(f: Pick<FileRef, "id" | "size">, signal?: AbortSignal, progress?: (share: number) => void): Promise<Blob>
  /** API-095: a video's cover. */
  coverBytes(f: Pick<FileRef, "id">): Promise<Blob>
  admin: {
    /** API-062, 50 a page, newest first. */
    reports(status: "open" | "all", page: number): Promise<ReportsPage>
    /** API-063 */
    report(id: number): Promise<Report>
    /** API-064 */
    resolve(id: number, action: ResolveAction): Promise<Resolved>
    /** API-065: `q` is an account ID or part of an email. */
    accounts(q: string, page: number): Promise<AdminAccountsPage>
    /** API-066 */
    ban(id: number): Promise<Banned>
    /** API-067 */
    unban(id: number): Promise<AdminAccount>
    /** API-070: banned accounts only. */
    deleteAccount(id: number): Promise<void>
    /** API-068 */
    stats(): Promise<Stats>
  }
}

/** A refused request: problem+json `type` (`/errors/…`) and the server's `detail`. Status 0 means no answer at all. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly type: string,
    message: string,
    readonly retryAfter?: number,
    /** Of a 401: `expired`, the sign-in wasn't used for 90 days; `revoked`, it was ended, or the account is gone. */
    readonly reason?: string,
    /** Of a wrong sign-in code: how many more tries it takes. */
    readonly left?: number,
    /** Of `session-outdated`: which of them. */
    readonly sessions?: string[]
  ) {
    super(message)
  }
}

export const noAnswer = () => t("Imbo didn't answer. Check your connection and try again.")

/** The refusals any screen can meet, said in the page's language; the server writes its `detail` in English. */
const COMMON: Record<string, Key> = {
  "/errors/invalid-request": "The request wasn't valid.",
  "/errors/unauthorized": "You're signed out. Sign in again.",
  "/errors/not-logged-in": "You're signed out. Sign in again.",
  "/errors/forbidden": "You can't do that.",
  "/errors/not-found": "It isn't there any more.",
  "/errors/not-member": "You're not in this group.",
  "/errors/not-owner": "Only the group's owner can do that.",
  "/errors/removed-from-group": "You were removed from this group.",
  "/errors/owner-cannot-leave": "The owner can't leave. Make someone else the owner first, or dissolve the group.",
  "/errors/already-member": "They're already in this group.",
  "/errors/request-closed": "This request was already answered or withdrawn.",
  "/errors/rate-limited": "Too many tries. Wait a moment, then try again.",
  "/errors/subscription-required": "This account is paused.",
  "/errors/unavailable": "Imbo is busy right now. Try again in a moment.",
  "/errors/upload-quota-exceeded": "You've uploaded 2 GB today. Try again tomorrow.",
  "/errors/storage-full": "The server's storage is full. Try again later.",
  "/errors/file-hash-mismatch": "A file changed while it uploaded. Attach it again.",
  "/errors/account-banned": "This account is banned.",
  "/errors/already-reported": "You've already reported them. We're looking into it.",
  "/errors/client-outdated": "Update Imbo to keep using it.",
  "/errors/topic-closed": "This topic is wrapped up. Reopen it to say more.",
  "/errors/channel-archived": "This channel is archived.",
  "/errors/session-outdated": "That session's computer runs an older Imbo, which only hears direct chats and General.",
  "/errors/forward-too-long": "That's too much to forward at once. Pick fewer messages.",
  "/errors/mention-not-here": "Someone you mentioned isn't here.",
  "/errors/code-expired": "This code is more than 10 minutes old and no longer works.",
  "/errors/code-locked": "Five wrong tries. This code no longer works.",
  "/errors/email-taken": "That email is already used by another Imbo account.",
  "/errors/email-send-failed": "The code wasn't sent. Try again in a moment.",
  "/errors/channels-changed": "The channels just changed. Try again.",
  "/errors/invalid-email": "That email address doesn't look right.",
  "/errors/signup-closed": "This email can't sign up yet.",
  "/errors/code-invalid": "That code isn't right.",
  "/errors/invalid-name": "That name can't be used. Try another.",
  "/errors/image-invalid": "This file can't be used as a picture. Choose a JPEG, PNG, WebP or GIF image.",
  "/errors/body-invalid": "Nothing written, or it's too long.",
  "/errors/file-too-large": "The file is too big.",
  "/errors/file-expired": "This file expired.",
  "/errors/reply-not-found": "Can't find the message to reply to.",
  "/errors/account-not-found": "No such person.",
  "/errors/recipient-not-found": "This chat is gone",
  "/errors/session-not-found": "That session of theirs is gone.",
  "/errors/cannot-add-self": "That's your own account.",
  "/errors/already-contacts": "You're already contacts.",
  "/errors/request-pending": "Already asked. Waiting for them.",
  "/errors/not-contact": "Someone you picked isn't your contact.",
  "/errors/not-in-group": "Someone you picked isn't in this group.",
  "/errors/blocked": "They can't receive your messages",
  "/errors/unblock-first": "You blocked them. Unblock them to send.",
  "/errors/recipient-inactive": "Their account is inactive, so they can't receive messages",
  "/errors/main-channel": "The group's own channel can't be archived.",
  "/errors/link-closed": "This link no longer works. Ask for a new one.",
}
/** What the server says about a name, word for word: its type is one that says other things as well. */
const SAID: Key[] = [
  "Name cannot contain control characters or ones that change the direction of text.",
  "Group name cannot contain a slash, start with #, or contain control characters or ones that change the direction of text.",
  "The channel's name cannot contain characters that change the direction of text.",
  "The section's name cannot contain characters that change the direction of text.",
  "The title cannot contain characters that change the direction of text.",
  "What a channel is about cannot contain characters that change the direction of text.",
]

/** The server says there is no such thing any more, or not for me; asking again won't help. */
export const isOver = (e: unknown) => e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429

/**
 * The server's own words for a refusal. It only says them in English: in Chinese it is what `SAID` or `COMMON` has for it, or
 * else that it didn't work. A type that isn't one of the server's comes with this page's words. Said twice it stays the same.
 */
export function worded(type: string, words: string) {
  if (currentLang() !== "zh" || !type.startsWith("/errors/")) return words
  return t(SAID.find((x) => x === words || t(x) === words) ?? COMMON[type] ?? "It didn't work. Try again in a moment.")
}

/** What to tell the person: the server's own wording (problem+json `detail`), in Chinese as `worded` has it, or the no-answer line. */
export function messageOf(e: unknown) {
  if (!(e instanceof ApiError)) return noAnswer()
  if (e.left) return e.left === 1 ? t("That's not it. One more try.") : t("That's not it. {n} more tries.", { n: e.left })
  return worded(e.type, e.message)
}
