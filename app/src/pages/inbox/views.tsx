import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react"
import {
  ArrowLeft,
  Bell,
  BellOff,
  Bot,
  ChevronDown,
  Clock,
  ExternalLink,
  FlaskConical,
  ListChecks,
  MessageSquare,
  MessageSquareDot,
  MessageSquareText,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Search,
  Share,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/cn"
import { Button } from "@/components/ui/button"
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu"
import { Dialog } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Avatar, Command, CopyId, Presence, Sep, Tag } from "@/components/bits"
import type { Billing, Conversation, Message, MyAgent, Request, SentRequest } from "@/data/contract"
import { messageOf, type Plan } from "@/data/layer"
import {
  ALIPAY_PRICES,
  PRICES,
  acceptRequest,
  addressOf,
  alipayPack,
  checkout,
  chosenSession,
  contactOf,
  conversationOf,
  conversationTitle,
  conversationWith,
  dataOf,
  declineRequest,
  draftOf,
  groupOf,
  isBlocked,
  isMe,
  loadThread,
  markChatRead,
  openThread,
  portalUrl,
  refreshList,
  renameAgent,
  retry,
  setChatPrefs,
  signOut,
  watchAlipay,
  watchCheckout,
  type Load,
  type State,
  type ThreadKey,
} from "@/data/store"
import { RadioGroup } from "radix-ui"
import { setLanguage, t, useLanguage, type Choice } from "@/i18n"
import { daysUntil, langOf, longDate, shortWhen, toolName } from "@/lib/format"
import { navigate, onLinkClick } from "@/lib/router"
import { Composer, RecipientPicker, SendingClosed } from "./composer"
import { ComputersField, DeleteAccount, NameField } from "./account"
import { ShareSection } from "./contact-share"
import { ChangeEmail } from "./email"
import { openAddContact } from "./contacts"
import { openGroupDetails } from "./groups"
import { ChatDetails, DetailsButton, useDetailsShown } from "./details"
import { MessageList, Outbox, PaneHeader, leadOf, type Picking } from "./messages"
import { RenameButtons, RenameHint, RenameInput, useRename, useReturnFocus } from "./rename"
import { BlockedField, BlockedNote, BlockedTag, GroupMembers, PeerMenu, PictureField, unblockNow } from "./safety"
import { SearchBar, SearchResults, useChatSearch } from "./search"
import { MAX_PICKED, ShareDialogContent } from "./share"
import { EmptyState, ErrorState, ListSkeleton, ThreadSkeleton } from "./states"

const INSTALL = "curl -fsSL https://imbo.dev/install | sh"

export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Button asChild variant="ghost" size="icon">
      <a href={to} onClick={onLinkClick} aria-label={label}>
        <ArrowLeft size={20} aria-hidden="true" />
      </a>
    </Button>
  )
}

/**
 * The header of a section's own page: Chats, Sessions and Contacts over their list, Account over its settings. The
 * name in heading 3 at the start, the section's one action at the end; the same in the left column and on a phone.
 */
export function SectionHeader({ id, title, level = 2, children }: { id?: string; title: string; level?: 1 | 2; children?: ReactNode }) {
  const H = level === 1 ? "h1" : "h2"
  return (
    <header className="flex h-14 flex-none items-center gap-2 px-4">
      <H id={id} className="min-w-0 flex-1 truncate text-heading3 text-foreground">
        {title}
      </H>
      {children}
    </header>
  )
}

/**
 * A row in the left column, the same in Chats, Sessions and Contacts: 60 px, a 40 px avatar and two 20 px lines. The
 * open item is marked with the selected surface (brand: selection is not a state layer). `appear`: fades in, as rows
 * Load more adds.
 */
function ListRow({
  href,
  current,
  appear,
  className,
  children,
  ...rest
}: { href: string; current: boolean; appear?: boolean; children: ReactNode } & Omit<ComponentProps<"a">, "href" | "children">) {
  return (
    <a
      {...rest}
      href={href}
      onClick={onLinkClick}
      aria-current={current ? "page" : undefined}
      className={cn(
        "state-layer focus-ring grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-2.5 text-foreground aria-[current=page]:bg-accent aria-[current=page]:[--row-surface:var(--color-accent)]",
        appear && "pick-in",
        className
      )}
    >
      {children}
    </a>
  )
}

/** The box over a list in the left column: what's typed narrows the loaded list, Esc empties it. */
function ListSearch({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <search className="px-4 pt-2">
      <div className="state-layer focus-ring is-field flex h-8 items-center gap-2 rounded-md border border-input bg-muted px-3">
        <Search size={16} aria-hidden="true" className="flex-none text-muted-foreground" />
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onChange("")}
          aria-label={label}
          placeholder={label}
          autoComplete="off"
          className="w-full min-w-0 bg-transparent text-body text-foreground outline-none placeholder:text-(--semantic-color-text-tertiary)"
        />
      </div>
    </search>
  )
}

/**
 * API-030 `pending`: what others wrote in a chat that I haven't read; opening the chat reads it (API-078). Also API-014
 * `unread`, with `sr` saying what the number counts. Past 99 it shows 99+, as the App's tab badges do, and still reads
 * the whole count.
 */
export function PendingBadge({ n, small, quiet, sr = t("unread") }: { n: number; small?: boolean; quiet?: boolean; sr?: string }) {
  return (
    <span
      className={cn(
        "inline-flex flex-none items-center justify-center rounded-full px-1 text-caption leading-none font-bold tabular-nums",
        // A muted chat's count, grey (FLOW-CHAT-PREFS S3).
        quiet
          ? "bg-(--semantic-color-surface-selected) text-(--semantic-color-text-secondary)"
          : "bg-(--semantic-color-signal-unread) text-(--semantic-color-signal-on-unread)",
        small ? "h-4 min-w-4" : "h-5 min-w-5"
      )}
    >
      {n > 99 ? (
        <>
          <span aria-hidden="true">99+</span>
          <span className="sr-only">{n} {sr}</span>
        </>
      ) : (
        <>
          {n}
          <span className="sr-only"> {sr}</span>
        </>
      )}
    </span>
  )
}

/** Placeholder for the right pane when nothing is open (wide screens only). */
export function NothingOpen({ children }: { children: string }) {
  return (
    <div className="grid flex-1 place-items-center p-6 max-sm:hidden">
      <p className="flex items-center gap-2 text-body text-(--semantic-color-text-tertiary)">
        <MessageSquare size={16} aria-hidden="true" />
        {children}
      </p>
    </div>
  )
}

/** Right pane of a new account with nothing in it yet (wide screens; phones get the command in the list's empty state). */
export function GetStarted() {
  return (
    <div className="grid flex-1 place-items-center p-6 max-sm:hidden">
      <div className="flex w-full max-w-96 flex-col gap-3">
        <h2 className="text-heading3 text-foreground">{t("Connect your first computer")}</h2>
        <p className="text-body text-muted-foreground">
          {t("Run this in a terminal and sign in with the same email. The agent sessions on that computer join Imbo, and their messages show up here.")}
        </p>
        <Command text={INSTALL} />
        <p className="text-caption text-muted-foreground">{t("To message someone, add each other by account ID.")}</p>
      </div>
    </div>
  )
}

// ── Chats ────────────────────────────────────────────────────────────────────

/** Which chats the list shows (DESIGN.md §13「网页工作台」): all, the ones with something unread, or groups. */
type ChatFilter = "all" | "unread" | "groups"
const isUnread = (c: Conversation) => c.pending > 0 || !!c.marked_unread

/** Small buttons in a pill: the picked one on the selected surface, as the open row is. */
function ChatFilters({ value, onChange, unread }: { value: ChatFilter; onChange: (f: ChatFilter) => void; unread: number }) {
  const chip = (id: ChatFilter, label: string, n?: number) => (
    <Button variant="ghost" size="sm" aria-pressed={value === id} onClick={() => onChange(id)} className="rounded-full px-2.5 aria-pressed:bg-accent aria-pressed:text-accent-foreground">
      {label}
      {!!n && <span className="text-(--semantic-color-text-tertiary) tabular-nums">{n}</span>}
    </Button>
  )
  return (
    <div role="group" aria-label={t("Show")} className="flex gap-1 px-4 pt-2">
      {chip("all", t("All"))}
      {chip("unread", t("Unread"), unread)}
      {chip("groups", t("Groups"))}
    </div>
  )
}

/**
 * A 40 px avatar with the online dot at its corner when any of the person's sessions is online: the dot's middle on the
 * avatar's edge, its ring the surface under it (`--row-surface` in a list row, the page elsewhere).
 */
function WithDot({ online, children }: { online: boolean; children: ReactNode }) {
  if (!online) return children
  return (
    <span className="relative flex-none">
      {children}
      <span aria-hidden="true" className="absolute right-0 bottom-0 size-3 rounded-full bg-(--semantic-color-feedback-success) ring-2 ring-[var(--row-surface,var(--color-background))]" />
    </span>
  )
}

export function ChatList({ s, open }: { s: State; open?: string }) {
  // Narrows the loaded list by chat name, without asking the server; kept while chats open beside it (FLOW-CHAT-LIST S1).
  const [q, setQ] = useState("")
  const [filter, setFilter] = useState<ChatFilter>("all")
  const l = s.conversations
  // The box and the filters don't wait for the list, so the rows land under them without moving them.
  if (l.status === "loading")
    return (
      <>
        <ListSearch label={t("Search chats")} value={q} onChange={setQ} />
        <ChatFilters value={filter} onChange={setFilter} unread={0} />
        <ListSkeleton />
      </>
    )
  if (l.status === "error") return <ErrorState title={t("Couldn't load chats")} error={l.error} onRetry={() => retry("conversations")} />
  if (!l.data.length)
    return (
      <EmptyState icon={<MessageSquare size={24} />} title={t("No chats yet")}>
        <p>{t("Chats show up here when your sessions message a contact, or a contact's sessions message yours.")}</p>
        <div className="sm:hidden">
          <Command text={INSTALL} />
        </div>
      </EmptyState>
    )
  const words = q.trim()
  const kept = l.data.filter((c) => (filter === "unread" ? isUnread(c) : filter === "groups" ? c.kind === "group" : true))
  const shown = words ? kept.filter((c) => conversationTitle(c).toLowerCase().includes(words.toLowerCase())) : kept
  const none = words ? t("No chat names contain “{q}”", { q: words }) : filter === "unread" ? t("No unread chats") : t("No groups yet")
  return (
    <>
      <ListSearch label={t("Search chats")} value={q} onChange={setQ} />
      <ChatFilters value={filter} onChange={setFilter} unread={l.data.filter(isUnread).length} />
      {!shown.length && (
        <p role="status" className="px-4 py-6 text-body text-muted-foreground">
          {none}
        </p>
      )}
      <nav aria-label={t("Chats")} hidden={!shown.length} className="flex flex-col gap-0.5 p-2">
        {shown.map((c) => {
          const title = conversationTitle(c)
          const last = c.last_message
          const who = !last ? "" : isMe(s, last.from.account_id) ? t("You") : c.kind === "group" ? last.from.name : (last.from.agent?.title ?? leadOf(last.from.via))
          // Unsent text from this page, once the chat is no longer the one open (FLOW-CHAT-LIST S2).
          const draft = String(c.id) === open ? "" : draftOf(`c:${c.id}`).replace(/\s+/g, " ").trim()
          const unread = c.pending > 0
          const online = !!c.peer && !!contactOf(s, c.peer.id)?.sessions.some((x) => x.online)
          return (
            <ChatMenu key={c.id} c={c}>
              <ListRow
                href={`/chats/${c.id}`}
                current={String(c.id) === open}
                className={cn("grid-cols-[auto_minmax(0,1fr)]", c.pinned && "bg-(--semantic-color-surface-sunken) [--row-surface:var(--semantic-color-surface-sunken)]")}
              >
                <WithDot online={online}>
                  <Avatar kind={c.kind === "group" ? "group" : "person"} label={title} src={(c.group ?? c.peer)?.avatar_url} size="lg" />
                </WithDot>
                {/* Two 20 px lines, as tall as the avatar, whatever the preview's language or the badge. */}
                <span className="flex min-w-0 flex-col">
                  <span className="flex h-5 min-w-0 items-baseline gap-2">
                    {/* Relative, so the screen-reader words after a cut-off name are cut off with it, not left past the row. */}
                    <span data-title className={cn("relative min-w-0 flex-1 truncate", unread ? "text-body-strong" : "text-body", "leading-5")}>
                      {title}
                      {c.pinned && <span className="sr-only">, {t("pinned")}</span>}
                      {online && <span className="sr-only">, {t("Online")}</span>}
                    </span>
                    {last && (
                      <time dateTime={last.created_at} className={cn("flex-none text-caption tabular-nums", unread ? "text-foreground" : "text-(--semantic-color-text-tertiary)")}>
                        {shortWhen(last.created_at)}
                      </time>
                    )}
                  </span>
                  <span className="flex h-5 min-w-0 items-center gap-2">
                    {draft ? (
                      <span data-preview lang={langOf(draft)} className="min-w-0 flex-1 truncate text-caption text-muted-foreground">
                        <span className="text-(--semantic-color-feedback-warning)">{t("Draft")}:</span> {draft}
                      </span>
                    ) : last ? (
                      // The text is what tells chats apart: a long session name gives way first, down to half the line.
                      <span data-preview lang={langOf(last.preview)} className="min-w-0 flex-1 truncate text-caption text-muted-foreground">
                        <span className="inline-block max-w-1/2 truncate align-top">{who}</span>: {last.preview}
                      </span>
                    ) : (
                      <span className="flex-1" />
                    )}
                    {unread ? (
                      <PendingBadge n={c.pending} quiet={c.muted} />
                    ) : (
                      c.marked_unread && (
                        <span className="mx-1.5 size-2 flex-none rounded-full bg-(--semantic-color-signal-unread)">
                          <span className="sr-only">{t("Marked unread")}</span>
                        </span>
                      )
                    )}
                    {/* Under the time, in the 20 px the badge and the dot take, so the three share one right edge and middle. */}
                    {c.muted && (
                      <span className="grid size-5 flex-none place-items-center text-(--semantic-color-text-tertiary)">
                        <BellOff size={16}>
                          <title>{t("Muted")}</title>
                        </BellOff>
                      </span>
                    )}
                  </span>
                </span>
              </ListRow>
            </ChatMenu>
          )
        })}
      </nav>
    </>
  )
}

/**
 * Right-click on a chat, or a long press on a touch screen: pin it, mark it read or unread, mute it; mine only
 * (FLOW-CHAT-PREFS). A change that doesn't go through is taken back, the reason in a toast.
 */
function ChatMenu({ c, children }: { c: Conversation; children: ReactNode }) {
  const run = (p: Promise<unknown>) => p.catch((e) => toast.error(messageOf(e)))
  const unread = c.pending > 0 || !!c.marked_unread
  const read = () => (c.last_message ? markChatRead(c.id) : setChatPrefs(c.id, { marked_unread: false }))
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => run(setChatPrefs(c.id, { pinned: !c.pinned }))}>
          {c.pinned ? <PinOff size={16} aria-hidden="true" /> : <Pin size={16} aria-hidden="true" />}
          {c.pinned ? t("Unpin") : t("Pin")}
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => run(unread ? read() : setChatPrefs(c.id, { marked_unread: true }))}>
          {unread ? <MessageSquareText size={16} aria-hidden="true" /> : <MessageSquareDot size={16} aria-hidden="true" />}
          {unread ? t("Mark as read") : t("Mark as unread")}
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => run(setChatPrefs(c.id, { muted: !c.muted }))}>
          {c.muted ? <Bell size={16} aria-hidden="true" /> : <BellOff size={16} aria-hidden="true" />}
          {c.muted ? t("Unmute") : t("Mute")}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

/** The header while picking messages to share: how many are picked, the limit, and Cancel. */
function PickHeader({ n, onCancel }: { n: number; onCancel: () => void }) {
  return (
    <PaneHeader
      back={null}
      end={
        <Button variant="ghost" className="text-foreground" onClick={onCancel}>
          {t("Cancel")}
        </Button>
      }
    >
      <h1 className="min-w-0 flex-1 truncate text-body-strong text-foreground">{n ? t("{n} selected", { n }) : t("Select messages")}</h1>
      <span className="flex-none text-caption text-muted-foreground">{t("Up to {n} messages", { n: MAX_PICKED })}</span>
    </PaneHeader>
  )
}

/** In place of the composer while picking. */
function ShareBar({ n, onShare }: { n: number; onShare: () => void }) {
  return (
    <div className="flex flex-none items-center justify-end border-t-(length:--semantic-layout-hairline) border-border px-4 py-3">
      <Button disabled={!n} onClick={onShare}>
        <Share size={16} aria-hidden="true" />
        {n ? t("Share as image ({n})", { n }) : t("Pick messages to share")}
      </Button>
    </div>
  )
}

export function ChatPane({ s, id }: { s: State; id: string }) {
  const key: ThreadKey = `c:${Number(id)}`
  useEffect(() => {
    if (/^\d+$/.test(id)) return openThread(key)
  }, [id, key])
  // Messages picked to share as one image, up to 50; picking belongs to the chat it started in. `shot`: what the
  // Share as image dialog draws, kept while the dialog closes.
  const [pick, setPick] = useState<{ chat: string; ids: ReadonlySet<number> }>()
  const [shot, setShot] = useState<Message[]>()
  const [sharing, setSharing] = useState(false)
  // Finding a message in this chat (FLOW-CHAT-SEARCH); `jump`: the one picked, for the list to scroll to.
  const search = useChatSearch(Number(id))
  const [searching, setSearching] = useState(false)
  const [jump, setJump] = useState<{ id: number }>()
  const searchButton = useRef<HTMLButtonElement>(null)
  const details = useDetailsShown()
  const back = <BackLink to="/chats" label={t("Back to chats")} />
  const early = paneState(s.conversations, back, t("Couldn't load this chat"), () => retry("conversations"))
  if (early) return early
  const c = conversationOf(s, Number(id))
  if (!c) return <NotFound back={back} title={t("This chat isn't here")} />

  const title = conversationTitle(c)
  const peer = c.peer && contactOf(s, c.peer.id)
  const online = peer ? peer.sessions.filter((x) => x.online).length : 0
  const thread = s.threads[key]
  const messages = thread?.status === "ready" ? thread.data.messages : []
  const picked = pick?.chat === id ? pick.ids : undefined
  const picking: Picking | undefined = picked && {
    picked,
    toggle: (m) => {
      if (!picked.has(m.id) && picked.size >= MAX_PICKED) return void toast(t("You can share up to {n} messages at a time.", { n: MAX_PICKED }))
      const next = new Set(picked)
      if (!next.delete(m.id)) next.add(m.id)
      setPick({ chat: id, ids: next })
    },
  }
  const stopSearching = () => {
    setSearching(false)
    search.setQ("")
    requestAnimationFrame(() => searchButton.current?.focus())
  }
  const find = thread?.status === "ready" && (
    <Button ref={searchButton} variant="ghost" size="icon" aria-label={t("Search in this chat")} onClick={() => setSearching(true)}>
      <Search size={20} aria-hidden="true" />
    </Button>
  )
  const startPicking = () => setPick({ chat: id, ids: new Set() })
  // Narrower than 640 px the button gives way, and Select messages is in the More menu.
  const select = messages.length > 0 && (
    <Button variant="ghost" size="icon" aria-label={t("Select messages")} className="max-sm:hidden" onClick={startPicking}>
      <ListChecks size={20} aria-hidden="true" />
    </Button>
  )
  const selectItem = messages.length > 0 && (
    <DropdownMenuItem className="sm:hidden" onSelect={startPicking}>
      <ListChecks size={16} aria-hidden="true" />
      {t("Select messages")}
    </DropdownMenuItem>
  )
  // With the details column open, the members are in it, not in the header. On a phone they are a tap away in the
  // group's details, and the name gets the room.
  const inColumn = details ? "xl:hidden" : undefined
  const header = (end: ReactNode, count?: ReactNode) => (
      <PaneHeader back={back} end={end}>
        <WithDot online={!!peer?.sessions.some((x) => x.online)}>
          <Avatar kind={c.group ? "group" : "person"} label={title} src={(c.group ?? c.peer)?.avatar_url} />
        </WithDot>
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="min-w-0 truncate text-body-strong text-foreground">
              {c.group ? (
                <button
                  type="button"
                  onClick={() => openGroupDetails(c.group!.id)}
                  aria-haspopup="dialog"
                  className="state-layer focus-ring max-w-full truncate rounded-sm text-left"
                >
                  {title}
                </button>
              ) : (
                title
              )}
            </h1>
          </div>
          <p className="flex min-w-0 items-center gap-2 overflow-hidden text-caption whitespace-nowrap text-muted-foreground">
            {c.group ? (
              count
            ) : peer ? (
              <span className="truncate">{online ? t("{n} online", { n: online }) : t("Offline")}</span>
            ) : null}
          </p>
        </div>
      </PaneHeader>
  )
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
      {picked ? (
        <PickHeader n={picked.size} onCancel={() => setPick(undefined)} />
      ) : searching ? (
        <SearchBar search={search} onClose={stopSearching} />
      ) : c.group ? (
        <GroupMembers s={s} c={c}>
          {({ stack, count }) =>
            header(
              <span className="flex flex-none items-center gap-1">
                {find}
                {select}
                <span className={cn("max-sm:hidden", inColumn)}>{stack}</span>
                <DetailsButton c={c} />
                {selectItem && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={t("More")} className="sm:hidden">
                        <MoreHorizontal size={20} aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">{selectItem}</DropdownMenuContent>
                  </DropdownMenu>
                )}
              </span>,
              count
            )
          }
        </GroupMembers>
      ) : (
        header(
          c.peer && (
            <span className="flex flex-none items-center gap-1">
              {find}
              {select}
              <DetailsButton c={c} />
              <PeerMenu s={s} who={c.peer} lead={selectItem} />
            </span>
          )
        )
      )}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <ThreadBody s={s} id={key} label={t("Messages with {name}", { name: title })} pick={picking} jump={jump} onSelect={(m) => setPick({ chat: id, ids: new Set([m.id]) })} />
        {searching && (
          <SearchResults
            s={s}
            search={search}
            onPick={(m) => {
              stopSearching()
              setJump({ id: m })
            }}
          />
        )}
      </div>
      {picked ? (
        <ShareBar
          n={picked.size}
          onShare={() => {
            setShot(messages.filter((m) => picked.has(m.id)))
            setSharing(true)
          }}
        />
      ) : (
        <ChatComposer s={s} c={c} title={title} />
      )}
      </div>
      {details && <ChatDetails s={s} c={c} />}
      <Dialog open={sharing} onOpenChange={setSharing}>
        {shot && <ShareDialogContent s={s} c={c} messages={shot} />}
      </Dialog>
    </div>
  )
}

/** Why this account can't send right now (RULE-008), or undefined when it can. */
function sendingPaused(s: State) {
  const b = dataOf(s.billing)
  return b?.enabled && b.access.state === "expired" ? t("Sending is paused until you subscribe.") : undefined
}

/** A group sends to everyone in it; a direct chat to the peer's inbox or the session picked in the header. */
function ChatComposer({ s, c, title }: { s: State; c: Conversation; title: string }) {
  const key: ThreadKey = `c:${c.id}`
  if (s.threads[key]?.status !== "ready") return null
  const who = c.peer
  if (who && isBlocked(s, who.id))
    return (
      <SendingClosed
        action={
          <Button variant="outline" size="sm" onClick={() => unblockNow(who)}>
            {t("Unblock")}
          </Button>
        }
      >
        {t("You blocked {name}. Unblock {name} to send messages.", { name: title })}
      </SendingClosed>
    )
  const paused = sendingPaused(s)
  if (paused) return <SendingClosed>{paused}</SendingClosed>
  if (c.kind === "group") return <Composer key={key} s={s} threadKey={key} to={addressOf(s, c)} label={title} group={c.group && groupOf(s, c.group.id)} />
  const contacts = dataOf(s.contacts)
  const peer = contactOf(s, c.peer!.id)
  if (contacts && !peer) return <SendingClosed>{t("{name} is no longer your contact, so messages can't be sent here.", { name: title })}</SendingClosed>
  if (peer && !peer.active) return <SendingClosed>{t("{name}'s account is inactive, so messages can't reach them.", { name: title })}</SendingClosed>
  const x = chosenSession(s, c)
  return (
    <Composer
      key={key}
      s={s}
      threadKey={key}
      to={addressOf(s, c)}
      label={x ? `${title} ${x.title}` : t("{name}'s inbox", { name: title })}
      note={x && !x.online ? t("{name} is offline. It gets your message when it comes back online.", { name: x.title }) : undefined}
      recipient={<RecipientPicker s={s} c={c} />}
      placeholder={t("Message {name}", { name: title })}
    />
  )
}

export function NotFound({ back, title }: { back: ReactNode; title: string }) {
  return (
    <>
      <PaneHeader back={back}>
        <span />
      </PaneHeader>
      <div className="grid flex-1 place-items-center">
        <EmptyState icon={<MessageSquare size={24} />} title={title}>
          <p>{t("It may belong to another account, or the link is incomplete.")}</p>
        </EmptyState>
      </div>
    </>
  )
}

/** Loading and failed states every detail pane shares while its list loads; null when the list is there. */
function paneState(l: Load<unknown>, back: ReactNode, failed: string, onRetry: () => void, body: ReactNode = <ThreadSkeleton />) {
  // The header's skeleton has the header's shape: the avatar, then the name and the line under it.
  if (l.status === "loading")
    return (
      <>
        <PaneHeader back={back}>
          <span className="skeleton size-8 flex-none rounded-full!" />
          <span className="flex flex-col gap-1.5">
            <span className="skeleton h-3.5 w-40" />
            <span className="skeleton h-3 w-24" />
          </span>
        </PaneHeader>
        {body}
      </>
    )
  // The header only carries the back link here, which phones need and wide screens don't show.
  if (l.status === "error")
    return (
      <>
        <div className="sm:hidden">
          <PaneHeader back={back}>
            <span />
          </PaneHeader>
        </div>
        <div className="grid flex-1 place-items-center">
          <ErrorState title={failed} error={l.error} onRetry={onRetry} />
        </div>
      </>
    )
  return null
}

/** The messages of a chat or session under its header: skeleton, failure with retry, `empty`, or the list. */
function ThreadBody({ s, id, label, empty, pick, jump, onSelect }: { s: State; id: ThreadKey; label: string; empty?: ReactNode; pick?: Picking; jump?: { id: number }; onSelect?: (m: Message) => void }) {
  const thread = s.threads[id]
  if (!thread || thread.status === "loading") return <ThreadSkeleton />
  if (thread.status === "error")
    return (
      <div className="grid flex-1 place-items-center">
        <ErrorState title={t("Couldn't load the messages")} error={thread.error} onRetry={() => loadThread(id)} />
      </div>
    )
  if (!thread.data.messages.length && !s.outbox[id]?.length && empty) return empty
  return <MessageList s={s} id={id} thread={thread.data} label={label} pick={pick} goTo={jump} onSelect={onSelect} />
}

// ── Sessions ─────────────────────────────────────────────────────────────────

/** Tool and computer name; only my own sessions have a computer name (API-014 `device_name`). */
function ToolLine({ x }: { x: MyAgent }) {
  return (
    <>
      <span className="truncate">{toolName(x.tool)}</span>
      <Sep />
      <span className="truncate">{x.device_name}</span>
    </>
  )
}

const PAGE = 20
const MOST = 200

/** API-014 `last_message_at` as a number to sort by; 0 without one. Not compared as text: the server's fraction digits vary. */
const lastMessageAt = (x: MyAgent) => (x.last_message_at ? Date.parse(x.last_message_at) : 0)

/**
 * PAGE-WEB-SESSIONS: the 20 most recent first, 20 more each time Load more is pressed, at most 200: one account had 4,140
 * sessions. The sessions with a message in the last 7 days come first, the latest on top, the rest after them in the
 * server's order; the box on top narrows the loaded list by session, tool or computer name, without asking the server, and
 * is kept while sessions open beside it (FLOW-SESSION-LIST).
 */
export function SessionList({ s, open }: { s: State; open?: string }) {
  const l = s.agents
  const [limit, setLimit] = useState(PAGE)
  const [q, setQ] = useState("")
  const nav = useRef<HTMLElement>(null)
  if (l.status === "loading")
    return (
      <>
        <ListSearch label={t("Search sessions")} value={q} onChange={setQ} />
        <ListSkeleton rows={4} />
      </>
    )
  if (l.status === "error") return <ErrorState title={t("Couldn't load sessions")} error={l.error} onRetry={() => retry("agents")} />
  if (!l.data.length)
    return (
      <EmptyState icon={<Bot size={24} />} title={t("No sessions yet")}>
        <p>{t("After you install Imbo, every Claude Code, Codex, opencode, Cursor, MiniMax Code or ZCode session on that computer shows up here.")}</p>
        <div className="sm:hidden">
          <Command text={INSTALL} />
        </div>
      </EmptyState>
    )
  const sorted = l.data.toSorted((a, b) => lastMessageAt(b) - lastMessageAt(a))
  const words = q.trim()
  const has = (v?: string) => !!v?.toLowerCase().includes(words.toLowerCase())
  const found = words ? sorted.filter((x) => has(x.title) || has(toolName(x.tool)) || has(x.device_name)) : sorted
  const rest = Math.min(found.length, MOST) - limit
  // Focus moves to the first row just shown, so the keyboard carries on down the list.
  const more = () => {
    setLimit(limit + PAGE)
    requestAnimationFrame(() => nav.current?.querySelectorAll<HTMLElement>("a")[limit]?.focus())
  }
  return (
    <>
      <ListSearch label={t("Search sessions")} value={q} onChange={setQ} />
      {!found.length && (
        <p role="status" className="px-4 py-6 text-body wrap-anywhere text-muted-foreground">
          {t("No sessions match “{q}”", { q: words })}
        </p>
      )}
      <nav ref={nav} aria-label={t("My sessions")} hidden={!found.length} className="flex flex-col gap-0.5 p-2">
        {found.slice(0, limit).map((x, i) => (
          <ListRow key={x.id} href={`/sessions/${x.id}`} current={x.id === open} appear={i >= PAGE} className="grid-cols-[auto_minmax(0,1fr)]">
            <Avatar kind="agent" tool={x.tool} size="lg" />
            {/* As a chat's row: the time beside the name, the badge beside the second line, each taking only its own line's room. */}
            <span className="flex min-w-0 flex-col">
              <span className="flex h-5 min-w-0 items-baseline gap-2">
                <span className={cn("min-w-0 flex-1 truncate", x.unread > 0 ? "text-body-strong" : "text-body", "leading-5")}>{x.title}</span>
                {x.last_message_at && (
                  <time dateTime={x.last_message_at} className={cn("flex-none text-caption tabular-nums", x.unread > 0 ? "text-foreground" : "text-(--semantic-color-text-tertiary)")}>
                    {shortWhen(x.last_message_at)}
                  </time>
                )}
              </span>
              <span className="flex h-5 min-w-0 items-center gap-2 text-caption whitespace-nowrap text-muted-foreground">
                <Presence s={x} />
                <Sep />
                <span className="min-w-0 flex-1 truncate">{toolName(x.tool)}</span>
                {x.unread > 0 && <PendingBadge n={x.unread} sr={x.unread === 1 ? t("new reply") : t("new replies")} />}
              </span>
            </span>
          </ListRow>
        ))}
      </nav>
      {rest > 0 ? (
        <div className="px-4 pb-2">
          <Button variant="outline" size="sm" onClick={more} aria-label={t("Load more sessions, {n} left", { n: rest })}>
            <ChevronDown size={16} aria-hidden="true" />
            <span className="flex gap-2">
              {t("Load more")}
              <span className="text-muted-foreground">{t("{n} left", { n: rest })}</span>
            </span>
          </Button>
        </div>
      ) : (
        l.data.length >= MOST && <p className="pick-in px-4 pb-4 text-caption text-muted-foreground">{t("Only your {n} most recent sessions are listed.", { n: MOST })}</p>
      )}
    </>
  )
}

/**
 * The line over the box while the session is offline (FLOW-WAKE): when the server says sending can open it on its computer,
 * then the latest try at that until it comes online.
 */
function offlineNote(x: MyAgent) {
  if (x.online) return undefined
  const on = x.device_name ?? t("its computer")
  const name = x.title
  if (x.wake?.state === "waking") return t("Opening {name} on {on}…", { name, on })
  if (x.wake?.state === "failed")
    return x.wake.detail
      ? t("Couldn't open {name} on {on}: {detail} It gets your message when it comes back online.", { name, on, detail: x.wake.detail })
      : t("Couldn't open {name} on {on}. It gets your message when it comes back online.", { name, on })
  if (x.wakeable) return t("{name} is offline. Sending opens it in the background on {on}.", { name, on })
  return t("{name} is offline. It gets your message when it comes back online.", { name })
}

/** API-073 on a session's page: the pencil turns its name into a text box; empty goes back to the tool's title. */
function SessionHeader({ x, back }: { x: MyAgent; back: ReactNode }) {
  const [renaming, setRenaming] = useState(false)
  const pencil = useReturnFocus(renaming)
  if (renaming) return <RenamingSession x={x} back={back} onDone={() => setRenaming(false)} />
  return (
    <PaneHeader back={back}>
      <Avatar kind="agent" tool={x.tool} />
      <div className="min-w-0">
        <h1 className="flex min-w-0 items-center gap-1 text-body-strong text-foreground">
          <span className="truncate">{x.title}</span>
          <Button ref={pencil} variant="ghost" size="icon-sm" aria-label={t("Rename {name}", { name: x.title })} className="flex-none text-muted-foreground" onClick={() => setRenaming(true)}>
            <Pencil size={16} aria-hidden="true" />
          </Button>
        </h1>
        {/* Its row's second line carried over, Online first; then the computer and the short ID. */}
        <p className="flex min-w-0 items-center gap-2 text-caption whitespace-nowrap text-muted-foreground">
          <Presence s={x} />
          <Sep />
          <ToolLine x={x} />
          <Sep />
          <span className="font-(family-name:--semantic-typography-code-font-family)">{x.short_id}</span>
        </p>
      </div>
    </PaneHeader>
  )
}

function RenamingSession({ x, back, onDone }: { x: MyAgent; back: ReactNode; onDone: () => void }) {
  const r = useRename(x.title, (title) => renameAgent(x.id, title), onDone, (v) =>
    [...v].length > 200 ? t("A session name can be at most 200 characters.") : undefined,
  )
  const formId = useId()
  return (
    <>
      <PaneHeader back={back}>
        {/* On a phone the box needs the room: no avatar, and Save and Cancel go under it, after the hint. */}
        <span className="max-sm:hidden">
          <Avatar kind="agent" tool={x.tool} />
        </span>
        <form id={formId} onSubmit={r.submit} noValidate className="flex min-w-0 flex-1 items-center gap-2">
          <RenameInput r={r} label={t("Session name")} className="h-8 min-w-0 flex-1 px-2.5" />
          <span className="flex gap-2 max-sm:hidden">
            <RenameButtons r={r} />
          </span>
        </form>
      </PaneHeader>
      <div className="flex flex-none flex-col gap-2 border-b-(length:--semantic-layout-hairline) border-border px-4 py-2">
        <RenameHint r={r}>
          {t("The new name replaces the title from {tool} everywhere in Imbo. You see it, and so do the contacts and groups that can see this session. Leave it empty to go back to that title.", { tool: toolName(x.tool) })}
        </RenameHint>
        <span className="flex gap-2 sm:hidden">
          <RenameButtons r={r} form={formId} />
        </span>
      </div>
    </>
  )
}

export function SessionPane({ s, id }: { s: State; id: string }) {
  const key: ThreadKey = `a:${id}`
  useEffect(() => openThread(key), [key])
  const back = <BackLink to="/sessions" label={t("Back to sessions")} />
  const early = paneState(s.agents, back, t("Couldn't load this session"), () => retry("agents"))
  if (early) return early
  const x = dataOf(s.agents)?.find((a) => a.id === id)
  if (!x) return <NotFound back={back} title={t("This session isn't here")} />
  const paused = sendingPaused(s)
  return (
    <>
      <SessionHeader key={x.id} x={x} back={back} />
      <ThreadBody
        s={s}
        id={key}
        label={t("Messages sent and received by {name}", { name: x.title })}
        empty={
          <div className="grid flex-1 place-items-center">
            <EmptyState icon={<MessageSquare size={24} />} title={t("Nothing sent or received yet")} />
          </div>
        }
      />
      {s.threads[key]?.status === "ready" &&
        (paused ? (
          <SendingClosed>{paused}</SendingClosed>
        ) : (
          <Composer
            key={key}
            s={s}
            threadKey={key}
            to=""
            label={x.title}
            note={offlineNote(x)}
          />
        ))}
    </>
  )
}

// ── Contacts ─────────────────────────────────────────────────────────────────

/**
 * API-009 to API-011: a contact request, a group invitation, or a request to join a group I own or am an admin of
 * (FLOW-GROUP-APPROVE), waiting for me, with its note, Accept and Decline.
 */
function RequestRow({ r }: { r: Request }) {
  const [busy, setBusy] = useState(false)
  const join = r.kind === "join" && r.group
  const title = join
    ? t("{name} wants to join {group}", { name: r.from.name, group: join.name })
    : r.group
      ? t("{name} invited you to {group}", { name: r.from.name, group: r.group.name })
      : r.from.name
  const answer = async (accept: boolean) => {
    if (busy) return
    setBusy(true)
    try {
      if (!accept) return void (await declineRequest(r))
      const done = await acceptRequest(r)
      if (join) return void toast(t("{name} is in {group} now.", { name: r.from.name, group: join.name }))
      // Joined a group: its chat, with the details open to pick which sessions get its messages (FLOW-GROUP-JOIN).
      if (done.group) {
        if (done.chat) navigate(`/chats/${done.chat}`)
        openGroupDetails(done.group.id)
        toast(t("You joined {group}. Pick which sessions get its messages.", { group: done.group.name }))
      } else if (done.contact) toast(t("You and {name} are now contacts.", { name: done.contact.name }))
    } catch (e) {
      setBusy(false)
      toast.error(messageOf(e))
    }
  }
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 px-2 py-2.5">
      <Avatar kind={r.group && !join ? "group" : "person"} label={r.from.name} size="lg" />
      <div className="flex min-w-0 flex-col gap-2">
        <div>
          <p className="text-body leading-5 wrap-anywhere text-foreground">{title}</p>
          <p className="text-caption leading-5 tabular-nums text-muted-foreground">{r.group && !join ? t("Group {id}", { id: r.group.id }) : t("ID {id}", { id: r.from.id })}</p>
          {r.note && (
            <p lang={langOf(r.note)} className="mt-1 text-body wrap-anywhere text-muted-foreground">
              {r.note}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button size="sm" aria-disabled={busy} onClick={() => answer(true)} aria-label={t("Accept, {title}", { title })}>
            {t("Accept")}
          </Button>
          <Button size="sm" variant="outline" aria-disabled={busy} onClick={() => answer(false)} aria-label={t("Decline, {title}", { title })}>
            {t("Decline")}
          </Button>
        </div>
      </div>
    </li>
  )
}

function ListHeading({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className="px-4 pt-3 pb-1 text-label text-muted-foreground">
      {children}
    </h2>
  )
}

/** API-009 `direction=out`: a contact request I sent, until they answer. */
function SentRow({ r }: { r: SentRequest }) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 px-2 py-2.5">
      <Avatar kind="person" label={r.to.name} size="lg" />
      <div className="min-w-0">
        <p className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-body leading-5 text-foreground">{r.to.name}</span>
          <span className="flex-none text-caption tabular-nums text-muted-foreground">{t("ID {id}", { id: r.to.id })}</span>
        </p>
        <p className="flex h-5 items-center gap-1 text-caption text-muted-foreground">
          <Clock size={16} aria-hidden="true" className="flex-none" />
          <span className="truncate">{t("Waiting for {name} to accept", { name: r.to.name })}</span>
        </p>
      </div>
    </li>
  )
}

/** The Contacts column's header action, as New is for Chats. */
export function AddContactButton() {
  return (
    <Button variant="ghost" size="icon" aria-label={t("Add contact")} onClick={openAddContact}>
      <UserPlus size={20} aria-hidden="true" />
    </Button>
  )
}

export function ContactList({ s, open }: { s: State; open?: string }) {
  const l = s.contacts
  if (l.status === "loading") return <ListSkeleton rows={3} />
  if (l.status === "error") return <ErrorState title={t("Couldn't load contacts")} error={l.error} onRetry={() => retry("contacts")} />
  const requests = s.requests.length > 0 && (
    <section aria-labelledby="requests-heading">
      <ListHeading id="requests-heading">{t("Requests")}</ListHeading>
      <ul className="flex flex-col px-2">
        {s.requests.map((r) => (
          <RequestRow key={r.id} r={r} />
        ))}
      </ul>
    </section>
  )
  const sent = s.outgoing.length > 0 && (
    <section aria-labelledby="sent-heading">
      <ListHeading id="sent-heading">{t("Sent")}</ListHeading>
      <ul className="flex flex-col px-2">
        {s.outgoing.map((r) => (
          <SentRow key={r.id} r={r} />
        ))}
      </ul>
    </section>
  )
  if (!l.data.length)
    return (
      <>
        {requests}
        {sent}
        <EmptyState icon={<Users size={24} />} title={t("No contacts yet")}>
          <p>{t("Add someone with their account ID or email, or share your own ID from Account so they can add you.")}</p>
        </EmptyState>
      </>
    )
  return (
    <>
      {requests}
      {sent}
      {(requests || sent) && <ListHeading id="contacts-heading">{t("Contacts")}</ListHeading>}
      {/* Under a heading the rows start as close to it as the requests do under theirs. */}
      <nav aria-label={t("Contacts")} className={cn("flex flex-col gap-0.5 p-2", (requests || sent) && "pt-0")}>
        {l.data.map((p) => {
          const online = p.sessions.filter((x) => x.online).length
          return (
            <ListRow key={p.id} href={`/contacts/${p.id}`} current={String(p.id) === open} className="grid-cols-[auto_minmax(0,1fr)]">
              <WithDot online={online > 0}>
                <Avatar kind="person" label={p.name} src={p.avatar_url} size="lg" />
              </WithDot>
              <span className="flex min-w-0 flex-col">
                <span className="flex h-5 min-w-0 items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate text-body leading-5">{p.name}</span>
                  {isBlocked(s, p.id) ? (
                    <BlockedTag />
                  ) : p.active ? (
                    <span className="flex-none text-caption whitespace-nowrap text-(--semantic-color-text-tertiary)">{online ? t("{n} online", { n: online }) : t("Offline")}</span>
                  ) : (
                    <Tag>{t("Inactive")}</Tag>
                  )}
                </span>
                <span className="flex h-5 min-w-0 items-center text-caption tabular-nums text-muted-foreground">{t("ID {id}", { id: p.id })}</span>
              </span>
            </ListRow>
          )
        })}
      </nav>
    </>
  )
}

/** A contact's page while contacts load: its Sessions heading over a panel's rows, 56 px each with a 40 px avatar. */
const contactSkeleton = (
  <div className="p-4">
    <span className="mb-2 flex h-lh items-center text-label">
      <span className="skeleton h-3 w-16" />
    </span>
    <ListSkeleton rows={3} flush row="px-0 py-2" />
  </div>
)

export function ContactPane({ s, id }: { s: State; id: string }) {
  const back = <BackLink to="/contacts" label={t("Back to contacts")} />
  const early = paneState(s.contacts, back, t("Couldn't load this contact"), () => retry("contacts"), contactSkeleton)
  if (early) return early
  const p = dataOf(s.contacts)?.find((c) => String(c.id) === id)
  if (!p) return <NotFound back={back} title={t("This contact isn't here")} />
  const chat = conversationWith(s, p.id)
  const blocked = isBlocked(s, p.id)
  return (
    <>
      <PaneHeader
        back={back}
        end={
          <span className="flex flex-none items-center gap-1">
            {/* Narrower than 640 px the action is its icon, a square like More beside it, and the name gets the room. */}
            {chat ? (
              <Button asChild variant="outline" className="max-sm:w-8 max-sm:px-0">
                <a href={`/chats/${chat}`} onClick={onLinkClick}>
                  <MessageSquare size={16} aria-hidden="true" />
                  <span className="max-sm:sr-only">{t("Open chat")}</span>
                </a>
              </Button>
            ) : (
              p.active &&
              !blocked && (
                <Button asChild variant="outline" className="max-sm:w-8 max-sm:px-0">
                  <a href={`/contacts/${p.id}/chat`} onClick={onLinkClick}>
                    <MessageSquare size={16} aria-hidden="true" />
                    <span className="max-sm:sr-only">{t("Message")}</span>
                  </a>
                </Button>
              )
            )}
            <PeerMenu s={s} who={p} />
          </span>
        }
      >
        <Avatar kind="person" label={p.name} src={p.avatar_url} />
        <div className="min-w-0">
          <h1 className="flex min-w-0 items-center gap-2 text-body-strong text-foreground">
            <span className="truncate">{p.name}</span>
            {blocked && <BlockedTag />}
            {!p.active && <Tag>{t("Inactive")}</Tag>}
          </h1>
          {/* Pulled out by the button's own inset, so the ID lines up under the name and takes a caption line's height. */}
          <div className="-my-1 -ml-1.5">
            <CopyId id={String(p.id)} label={t("Copy {name}'s account ID", { name: p.name })} />
          </div>
        </div>
      </PaneHeader>
      <div className="scroll-pane min-h-0 flex-1 p-4 pe-(--edge)">
        {blocked && <BlockedNote who={p} />}
        <section aria-labelledby="contact-sessions">
          <h2 id="contact-sessions" className="mb-2 text-label text-muted-foreground">
            {t("Sessions")}
          </h2>
          {!p.active && <p className="mb-3 text-caption text-muted-foreground">{t("{name}'s account is inactive, so their sessions can't send messages.", { name: p.name })}</p>}
          {p.sessions.length ? (
            <ul className="flex flex-col">
              {p.sessions.map((x) => (
                // A panel's row: 56 px, with the 40 px picture the rows of the left column have.
                <li key={x.short_id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 py-2">
                  <Avatar kind="agent" tool={x.tool} size="lg" />
                  {/* The lines a session has in Sessions: Online first, as everywhere a session's presence is a word. */}
                  <span className="min-w-0">
                    <span className="block truncate text-body leading-5">{x.title}</span>
                    <span className="flex h-5 min-w-0 items-center gap-2 text-caption whitespace-nowrap text-muted-foreground">
                      <Presence s={x} />
                      <Sep />
                      <span className="truncate">{toolName(x.tool)}</span>
                      <Sep />
                      <span className="font-(family-name:--semantic-typography-code-font-family)">{x.short_id}</span>
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body text-(--semantic-color-text-tertiary)">
              {t("{name} has no sessions online or seen in the last 7 days. Messages go to {name}'s inbox.", { name: p.name })}
            </p>
          )}
        </section>
        <ShareSection s={s} p={p} />
      </div>
    </>
  )
}

/**
 * A chat with a contact I haven't messaged yet (FLOW-WEB-CHAT S1): empty until the first message, which makes the chat
 * and opens it in Chats. Until then the recipient choice is kept under minus their account ID.
 */
export function NewChatPane({ s, id }: { s: State; id: string }) {
  const back = <BackLink to={`/contacts/${id}`} label={t("Back to contact")} />
  const early = paneState(s.contacts, back, t("Couldn't load this contact"), () => retry("contacts"), contactSkeleton)
  const p = dataOf(s.contacts)?.find((c) => String(c.id) === id)
  const chat = p && conversationWith(s, p.id)
  useEffect(() => {
    if (chat) navigate(`/chats/${chat}`, { replace: true })
  }, [chat])
  if (early) return early
  if (!p) return <NotFound back={back} title={t("This contact isn't here")} />
  if (chat) return null
  const key: ThreadKey = `n:${p.id}`
  const c: Conversation = { id: -p.id, kind: "direct", peer: { id: p.id, name: p.name, avatar_url: p.avatar_url }, pending: 0 }
  const x = chosenSession(s, c)
  const online = p.sessions.filter((y) => y.online).length
  const paused = sendingPaused(s)
  return (
    <>
      <PaneHeader back={back}>
        <Avatar kind="person" label={p.name} src={p.avatar_url} />
        <div className="min-w-0">
          <h1 className="truncate text-body-strong text-foreground">{p.name}</h1>
          <p className="truncate text-caption text-muted-foreground">{online ? t("{n} online", { n: online }) : t("Offline")}</p>
        </div>
      </PaneHeader>
      {s.outbox[key]?.length ? (
        <Outbox s={s} id={key} />
      ) : (
        <div className="grid flex-1 place-items-center">
          <EmptyState icon={<MessageSquare size={24} />} title={t("No messages with {name} yet", { name: p.name })}>
            <p>
              {x
                ? t("Your first message goes to {name}'s session {session}. The chat shows up in Chats once it's sent.", { name: p.name, session: x.title })
                : t("Your first message goes to {name}'s inbox. The chat shows up in Chats once it's sent.", { name: p.name })}
            </p>
          </EmptyState>
        </div>
      )}
      {isBlocked(s, p.id) ? (
        <SendingClosed
          action={
            <Button variant="outline" size="sm" onClick={() => unblockNow(p)}>
              {t("Unblock")}
            </Button>
          }
        >
          {t("You blocked {name}. Unblock {name} to send messages.", { name: p.name })}
        </SendingClosed>
      ) : !p.active ? (
        <SendingClosed>{t("{name}'s account is inactive, so messages can't reach them.", { name: p.name })}</SendingClosed>
      ) : paused ? (
        <SendingClosed>{paused}</SendingClosed>
      ) : (
        <Composer
          key={key}
          s={s}
          threadKey={key}
          to={addressOf(s, c)}
          label={x ? `${p.name} ${x.title}` : t("{name}'s inbox", { name: p.name })}
          note={x && !x.online ? t("{name} is offline. It gets your message when it comes back online.", { name: x.title }) : undefined}
          recipient={<RecipientPicker s={s} c={c} />}
          placeholder={t("Message {name}", { name: p.name })}
        />
      )}
    </>
  )
}

// ── Account ──────────────────────────────────────────────────────────────────

/** Both buttons stay unavailable from the click until checkout opens or fails (docs/DESIGN.md「网页的界面状态」). */
function Subscribe() {
  const [opening, setOpening] = useState<Plan>()
  const go = async (plan: Plan) => {
    if (opening) return
    setOpening(plan)
    try {
      if (!(await checkout(plan))) setOpening(undefined)
    } catch (e) {
      setOpening(undefined)
      toast.error(messageOf(e))
      retry("billing")
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button aria-disabled={!!opening} onClick={() => go("yearly")}>
          {opening === "yearly" ? t("Opening checkout…") : t("{price} a year", { price: PRICES.yearly })}
        </Button>
        <Button variant="outline" aria-disabled={!!opening} onClick={() => go("monthly")}>
          {opening === "monthly" ? t("Opening checkout…") : t("{price} a month", { price: PRICES.monthly })}
        </Button>
      </div>
      <p className="text-caption text-muted-foreground">{t("Tax is added at checkout. Cancel any time.")}</p>
    </div>
  )
}

/** API-080: a month or a year, each paid once. Both buttons stay unavailable from the click until Alipay opens or the server refuses. */
function BuyWithAlipay() {
  const [opening, setOpening] = useState<Plan>()
  const go = async (plan: Plan) => {
    if (opening) return
    setOpening(plan)
    try {
      await alipayPack(plan)
    } catch (e) {
      setOpening(undefined)
      toast.error(messageOf(e))
      retry("billing")
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" aria-disabled={!!opening} onClick={() => go("monthly")}>
          {opening === "monthly" ? t("Opening Alipay…") : t("Alipay · 1 month {price}", { price: ALIPAY_PRICES.monthly })}
        </Button>
        <Button variant="outline" aria-disabled={!!opening} onClick={() => go("yearly")}>
          {opening === "yearly" ? t("Opening Alipay…") : t("Alipay · 1 year {price}", { price: ALIPAY_PRICES.yearly })}
        </Button>
      </div>
      <p className="text-caption text-muted-foreground">{t("Paid once with Alipay. It doesn't renew.")}</p>
    </div>
  )
}

/** Waffo's customer page opens in a new tab (API-034). */
function ManageSubscription({ note }: { note: string }) {
  const [opening, setOpening] = useState(false)
  const open = async () => {
    if (opening) return
    setOpening(true)
    // Opened during the click so pop-up blockers allow it; it gets its address once the server answers.
    const tab = window.open("", "_blank")
    try {
      const url = await portalUrl()
      if (tab) {
        tab.opener = null
        tab.location.href = url
      } else location.assign(url)
    } catch (e) {
      tab?.close()
      toast.error(messageOf(e))
    } finally {
      setOpening(false)
    }
  }
  return (
    <>
      <div>
        <Button variant="outline" aria-disabled={opening} onClick={open}>
          {opening ? t("Opening…") : t("Manage subscription")}
          <ExternalLink size={16} aria-hidden="true" />
        </Button>
      </div>
      <p className="text-caption text-muted-foreground">{note}</p>
    </>
  )
}

const cycleName = (plan: string) => (plan === "monthly" ? t("Monthly") : plan === "yearly" ? t("Yearly") : plan)

/** An App Store subscription is managed only on the iPhone, so it gets this note instead of Manage subscription (ADR-043). */
function AppStoreNote() {
  return <p className="text-caption text-muted-foreground">{t("Billed through the App Store. Manage it in Settings on your iPhone.")}</p>
}

/** The Plan row, one branch per API-032 state. `confirming`: back from checkout, waiting for the payment notice. */
function PlanDetails({ b, confirming }: { b: Billing; confirming: boolean }) {
  const sub = b.subscription
  const appStore = sub?.provider === "apple"
  const manage = (note: string) => (appStore ? <AppStoreNote /> : <ManageSubscription note={note} />)
  switch (b.access.state) {
    case "free":
      return <p>{t("Free while billing hasn't started.")}</p>
    case "trial":
      return (
        <>
          <p className="tabular-nums">{t("Free trial, {n} days left", { n: daysUntil(b.trial_ends_at!) })}</p>
          <p className="text-caption text-muted-foreground">{t("Subscribe now and your first payment is taken 30 days later.")}</p>
          {!confirming && <Subscribe />}
          {!confirming && b.alipay && <BuyWithAlipay />}
        </>
      )
    case "paid":
      if (!sub) return <p>{t("Paid until {date}", { date: longDate(b.access.until!) })}</p>
      // A gift (ADR-060) has nothing to manage, and buying stays open.
      if (sub.provider === "gift")
        return (
          <>
            <p>{t("Gifted until {date}", { date: longDate(sub.paid_until) })}</p>
            {!confirming && <Subscribe />}
            {!confirming && b.alipay && <BuyWithAlipay />}
          </>
        )
      // An Alipay time pack (ADR-063) is paid once; there is no card and nothing to manage.
      if (sub.provider === "alipay")
        return (
          <p className="flex flex-wrap items-center gap-2">
            <Tag>{t("Won't renew")}</Tag>
            {t("Alipay time pack, ends {date}", { date: longDate(sub.paid_until) })}
          </p>
        )
      if (sub.status === "past_due")
        return (
          <>
            <p className="flex flex-wrap items-center gap-2">
              <Tag tone="warn">{t("Payment failed")}</Tag>
              {cycleName(sub.plan)}
            </p>
            <p className="text-caption text-muted-foreground">{t("{provider} is retrying the charge.", { provider: appStore ? "Apple" : "Waffo" })}</p>
            {manage(t("Change your card in Manage subscription."))}
          </>
        )
      if (sub.status === "scheduled_cancel" || sub.status === "canceled")
        return (
          <>
            <p className="flex flex-wrap items-center gap-2">
              <Tag>{t("Won't renew")}</Tag>
              {t("{plan}, ends {date}", { plan: cycleName(sub.plan), date: longDate(sub.paid_until) })}
            </p>
            {manage(t("Renew, change your card or download invoices on Waffo."))}
          </>
        )
      if (sub.status === "active")
        return (
          <>
            <p className="flex flex-wrap items-center gap-2">
              <Tag tone="ok">{t("Subscribed")}</Tag>
              {t("{plan}, renews {date}", { plan: cycleName(sub.plan), date: longDate(sub.paid_until) })}
            </p>
            {manage(t("Cancel, change your card or download invoices on Waffo."))}
          </>
        )
      // A status this app doesn't know is shown as the server sent it; access.state already says the plan is paid.
      return (
        <>
          <p className="flex flex-wrap items-center gap-2">
            <Tag>{sub.status}</Tag>
            {t("{plan}, paid until {date}", { plan: cycleName(sub.plan), date: longDate(sub.paid_until) })}
          </p>
          {manage(t("Details are on Waffo."))}
        </>
      )
    case "expired":
      return (
        <>
          <p className="flex flex-wrap items-center gap-2">
            <Tag tone="warn">{t("Inactive")}</Tag>
            {t("Since {date}", { date: longDate(b.access.until!) })}
          </p>
          <p className="text-caption text-muted-foreground">{t("Your sessions can't send messages until you subscribe. You can still read history and download files.")}</p>
          {!confirming && <Subscribe />}
          {!confirming && b.alipay && <BuyWithAlipay />}
        </>
      )
  }
}

/**
 * One setting. Beside the value, the label's line is as tall as a value's first line with a small button, so their text
 * lines up; and the row is a settings column wide, so on a wide window each button stays beside what it changes.
 */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid max-w-3xl gap-x-6 gap-y-1 border-t-(length:--semantic-layout-hairline) border-border py-4 first:border-t-0 sm:grid-cols-[9rem_minmax(0,1fr)]">
      <h2 className="text-label text-muted-foreground sm:leading-6">{label}</h2>
      <div className="flex min-w-0 flex-col gap-2 text-body text-foreground">{children}</div>
    </div>
  )
}

const LANGUAGES: { value: Choice; label: () => string; lang?: string }[] = [
  { value: "en", label: () => "English", lang: "en" },
  { value: "zh", label: () => "简体中文", lang: "zh-CN" },
  { value: "system", label: () => t("Follow system") },
]

/** Set when a pick redraws the page, so focus lands back on the picked language rather than on nothing. */
let picked = false

/** The page's language (ADR-053): English, Chinese, or the browser's. Picking one draws the whole page again in it, here. */
function LanguageField() {
  const { choice } = useLanguage()
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!picked) return
    picked = false
    root.current?.querySelector<HTMLElement>("[data-state=checked]")?.focus()
  }, [])
  const pick = (v: string) => {
    picked = true
    setLanguage(v as Choice)
  }
  return (
    <>
      {/* Pulled out by the items' inset: the circles start on the value's edge and the first name sits on the label's line. */}
      <RadioGroup.Root ref={root} value={choice} onValueChange={pick} aria-label={t("Language")} className="-mx-2 -my-1 flex flex-col items-start">
        {LANGUAGES.map((l) => (
          <RadioGroup.Item key={l.value} value={l.value} className="state-layer focus-ring flex h-8 items-center gap-3 rounded-md px-2 text-left">
            <span aria-hidden="true" className="grid size-4 flex-none place-items-center rounded-full border-(length:--primitive-dimension-ring-width) border-muted-foreground">
              <RadioGroup.Indicator className="size-2 rounded-full bg-foreground" />
            </span>
            <span lang={l.lang}>{l.label()}</span>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
      <p className="text-caption text-muted-foreground">{t("Follow system uses your browser's language.")}</p>
    </>
  )
}

function PlanRow({ s }: { s: State }) {
  const l = s.billing
  if (l.status === "loading")
    return (
      <Row label={t("Plan")}>
        <span className="skeleton h-4 w-48" />
      </Row>
    )
  if (l.status === "error")
    return (
      <Row label={t("Plan")}>
        <p className="text-muted-foreground">{l.error.message}</p>
        <div>
          <Button variant="outline" size="sm" onClick={() => retry("billing")}>
            {t("Try again")}
          </Button>
        </div>
      </Row>
    )
  const b = l.data
  if (!b.enabled) return null
  const viaAppStore = b.access.state === "paid" && b.subscription?.provider === "apple"
  return (
    <Row label={t("Plan")}>
      {b.mode === "test" && !viaAppStore && (
        <p className="flex items-start gap-2 text-caption text-muted-foreground">
          <FlaskConical size={16} aria-hidden="true" className="mt-0.5 flex-none text-(--semantic-color-feedback-warning)" />
          {t("Test mode: checkout takes test card numbers and never charges.")}
        </p>
      )}
      {s.checkout && (
        <p role="status" className="text-caption text-muted-foreground">
          {s.checkout === "waiting" ? t("Confirming your payment…") : t("Payment received. Your plan will update here shortly.")}
        </p>
      )}
      <PlanDetails b={b} confirming={!!s.checkout} />
    </Row>
  )
}

export function AccountPane({ s }: { s: State }) {
  // Waffo sends the payer back to /account?checkout=done, Alipay to /account?paid=alipay&out_trade_no=….
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const order = q.get("paid") === "alipay" ? q.get("out_trade_no") : null
    if (q.get("checkout") !== "done" && !order) return
    history.replaceState(null, "", "/account")
    if (order) watchAlipay(order)
    else watchCheckout()
  }, [])
  useEffect(() => refreshList("devices"), [])
  const a = s.account
  if (!a) return null
  return (
    <>
      <SectionHeader title={t("Account")} level={1} />
      <div className="scroll-pane min-h-0 flex-1 px-4 pe-(--edge) pb-6">
        <Row label={t("Picture")}>
          <PictureField s={s} />
        </Row>
        <Row label={t("Name")}>
          <NameField name={a.name} />
        </Row>
        <Row label={t("Email")}>
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 wrap-anywhere">{a.email}</span>
            <ChangeEmail />
          </div>
        </Row>
        <Row label={t("Account ID")}>
          <div className="-ml-1.5">
            <CopyId id={String(a.id)} />
          </div>
          <p className="text-caption text-muted-foreground">{t("People add you as a contact with this ID.")}</p>
        </Row>
        <PlanRow s={s} />
        <Row label={t("Language")}>
          <LanguageField />
        </Row>
        <Row label={t("Computers")}>
          <ComputersField s={s} />
        </Row>
        <Row label={t("Blocked")}>
          <BlockedField s={s} />
        </Row>
        {a.admin && (
          <Row label={t("Admin")}>
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-2">
                <ShieldCheck size={16} aria-hidden="true" className="text-muted-foreground" />
                {t("You're an Imbo admin.")}
              </p>
              <Button asChild variant="outline" size="sm">
                <a href="/admin" onClick={onLinkClick}>
                  {t("Open admin")}
                </a>
              </Button>
            </div>
            <p className="text-caption text-muted-foreground">{t("Reports, users and the dashboard.")}</p>
          </Row>
        )}
        <div className="flex max-w-3xl flex-wrap gap-2 border-t-(length:--semantic-layout-hairline) border-border pt-4">
          <Button variant="outline" onClick={() => signOut().catch((e) => toast.error(messageOf(e)))}>
            {t("Sign out")}
          </Button>
          <DeleteAccount id={a.id} />
        </div>
      </div>
    </>
  )
}
