import { useEffect } from "react"
import { Bot, LogOut, MessageSquare, Plus, Search, TriangleAlert, UserPlus, UserRound, Users, type LucideIcon } from "lucide-react"
import symbol from "../../../../../brand/releases/1.1.0/logo/imbo-symbol-dark.svg"
import { toast } from "sonner"
import { cn } from "@/lib/cn"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Avatar } from "@/components/bits"
import { t } from "@/i18n"
import { messageOf } from "@/data/layer"
import { dataOf, pendingTotal, refreshList, signOut, unreadTotal, useStore, type State } from "@/data/store"
import { briefDate, daysUntil, longDate } from "@/lib/format"
import { navigate, onLinkClick } from "@/lib/router"
import { ContactDialogs, openAddContact } from "./contacts"
import { GroupDialogs, openFindGroup, openNewGroup } from "./groups"
import { BlocksPane, SafetyDialogs } from "./safety"
import {
  AccountPane,
  AddContactButton,
  BackLink,
  ChatList,
  ChatPane,
  ContactList,
  ContactPane,
  GetStarted,
  NewChatPane,
  NothingOpen,
  NotFound,
  PendingBadge,
  SectionHeader,
  SessionList,
  SessionPane,
} from "./views"

export type Tab = "chats" | "sessions" | "contacts" | "account"

const goAccount = () => navigate("/account")

export function AccountMenu({ s }: { s: State }) {
  const a = s.account!
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="state-layer focus-ring flex-none rounded-full" aria-label={t("Account menu")}>
        <Avatar kind="person" label={a.name} src={a.avatar_url} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="flex flex-col">
          <span className="truncate text-body-strong">{a.name}</span>
          <span className="truncate text-caption text-muted-foreground">{a.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={goAccount}>
          <UserRound size={16} aria-hidden="true" />
          {t("Account and plan")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => signOut().catch((e) => toast.error(messageOf(e)))}>
          <LogOut size={16} aria-hidden="true" />
          {t("Sign out")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Plan status at the foot of the rail (API-032): only what needs acting on or knowing, as a short label (the end date
 * under it when there is one) with the full sentence for screen readers and on hover. Nothing when billing is off or
 * hasn't started, or while a subscription renews normally; an inactive account gets the strip over the pane. Each one
 * goes to the account page.
 */
function PlanStatus({ s }: { s: State }) {
  const b = dataOf(s.billing)
  if (!b?.enabled) return null
  const sub = b.subscription
  const [short, full, warn, until] =
    b.access.state === "trial"
      ? [t("{n}d trial", { n: daysUntil(b.trial_ends_at!) }), t("Trial: {n} days left", { n: daysUntil(b.trial_ends_at!) })]
      : b.access.state === "paid" && sub?.status === "past_due"
        ? [t("Payment"), t("Payment failed"), true]
        : b.access.state === "paid" && sub?.status !== "active"
          ? sub?.status === "scheduled_cancel" || sub?.status === "canceled"
            ? [t("Ends"), t("Ends {date}", { date: longDate(sub.paid_until) }), false, sub.paid_until]
            : [t("Paid"), t("Paid until {date}", { date: longDate(b.access.until!) }), false, b.access.until!]
          : []
  if (!full) return null
  return (
    <a
      href="/account"
      onClick={onLinkClick}
      title={full}
      aria-label={full}
      className={cn(
        "state-layer focus-ring -mx-1 flex flex-col items-center gap-0.5 self-stretch rounded-md py-1.5 text-center text-caption leading-4 whitespace-nowrap",
        warn ? "text-(--semantic-color-feedback-warning)" : "text-muted-foreground"
      )}
    >
      {warn && <TriangleAlert size={16} aria-hidden="true" />}
      <span className="tabular-nums">{short}</span>
      {until && <span className="tabular-nums">{briefDate(until)}</span>}
    </a>
  )
}

function EndedStrip({ s }: { s: State }) {
  const b = dataOf(s.billing)
  if (!b?.enabled || b.access.state !== "expired") return null
  return (
    <div role="status" className="flex flex-none items-center gap-3 border-b-(length:--semantic-layout-hairline) border-border bg-muted px-4 py-2">
      <TriangleAlert size={16} aria-hidden="true" className="flex-none text-(--semantic-color-feedback-warning)" />
      <p className="min-w-0 flex-1 text-caption text-foreground">
        {t("Inactive since {date}: your sessions can't send messages until you subscribe.", { date: longDate(b.access.until!) })}
      </p>
      <Button size="sm" onClick={goAccount}>
        {t("Subscribe")}
      </Button>
    </div>
  )
}

/** The rail's sections, with what each one's badge counts (DESIGN.md §13「网页工作台」). */
const SECTIONS = [
  { id: "chats", label: () => t("Chats"), Icon: MessageSquare },
  { id: "sessions", label: () => t("Sessions"), Icon: Bot },
  { id: "contacts", label: () => t("Contacts"), Icon: Users },
] as const

function badgeOf(s: State, id: Tab) {
  if (id === "chats") return { n: pendingTotal(s), sr: t("unread") }
  if (id === "sessions") {
    const n = unreadTotal(s)
    return { n, sr: n === 1 ? t("new reply") : t("new replies") }
  }
  if (id === "contacts") return { n: s.requests.length, sr: t("waiting") }
  return { n: 0, sr: "" }
}

/**
 * One section link: the icon in a pill with its badge, the name under it. The whole item is the link, but only the pill
 * shows anything: filled when it's the current one, and the link's hover, press and focus ring drawn on it, so there is
 * one shape. The badge starts past the icon's middle and grows to the right, over the icon's corner only.
 */
function SectionLink({ s, tab, id, label, Icon, size }: { s: State; tab: Tab; id: Tab; label: string; Icon: LucideIcon; size: "rail" | "tab" }) {
  const { n, sr } = badgeOf(s, id)
  return (
    <a
      href={`/${id}`}
      onClick={onLinkClick}
      aria-current={tab === id ? "page" : undefined}
      aria-label={n > 0 ? `${label}, ${n} ${sr}` : undefined}
      className={cn(
        "group/section flex flex-col items-center text-caption leading-4 text-muted-foreground outline-none aria-[current=page]:text-foreground",
        size === "rail" ? "w-full gap-1 py-1.5" : "h-14 flex-1 justify-center gap-0.5"
      )}
    >
      <span
        className={cn(
          "state-layer relative grid w-12 place-items-center rounded-full group-aria-[current=page]/section:bg-accent",
          // state-layer.css keys its layers to the element itself and sets the resting one outside Tailwind's layers,
          // hence the ! on the link's states here.
          "group-hover/section:after:opacity-(--state-hover)! group-focus-visible/section:after:opacity-(--state-focus)! group-active/section:after:opacity-(--state-pressed)!",
          "group-focus-visible/section:outline-(length:--focus-ring-width) group-focus-visible/section:outline-offset-(--focus-ring-offset) group-focus-visible/section:outline-(--focus-ring-color)",
          size === "rail" ? "h-8" : "h-7"
        )}
      >
        <Icon size={20} aria-hidden="true" />
        {n > 0 && (
          <span className="absolute -top-1 left-7">
            <PendingBadge n={n} small sr={sr} />
          </span>
        )}
      </span>
      {label}
    </a>
  )
}

/** Wide screens: the rail down the left edge, the mark, the sections, and at its foot the plan and the account menu. */
function Rail({ s, tab }: { s: State; tab: Tab }) {
  return (
    <nav aria-label={t("Sections")} className="nav-scroll flex w-rail flex-none flex-col items-center gap-1 border-r-(length:--semantic-layout-hairline) border-border bg-(--semantic-color-surface-sunken) px-1.5 py-3 max-sm:hidden">
      <a href="/chats" onClick={onLinkClick} className="focus-ring mb-3 flex-none rounded-sm" aria-label={t("Imbo, chats")}>
        <img src={symbol} alt="" width={32} height={32} className="block size-8" />
      </a>
      {SECTIONS.map((x) => (
        <SectionLink key={x.id} s={s} tab={tab} id={x.id} label={x.label()} Icon={x.Icon} size="rail" />
      ))}
      <span className="flex-1" />
      <PlanStatus s={s} />
      <span className="pt-1">
        <AccountMenu s={s} />
      </span>
    </nav>
  )
}

/** Phones: the sections and the account as tabs along the bottom, hidden while something is open over the list. */
function BottomTabs({ s, tab }: { s: State; tab: Tab }) {
  return (
    <nav aria-label={t("Sections")} className="flex flex-none border-t-(length:--semantic-layout-hairline) border-border bg-(--semantic-color-surface-sunken) pb-[env(safe-area-inset-bottom)] sm:hidden">
      {SECTIONS.map((x) => (
        <SectionLink key={x.id} s={s} tab={tab} id={x.id} label={x.label()} Icon={x.Icon} size="tab" />
      ))}
      <SectionLink s={s} tab={tab} id="account" label={t("Account")} Icon={UserRound} size="tab" />
    </nav>
  )
}

const listTitle = { chats: () => t("Chats"), sessions: () => t("Sessions"), contacts: () => t("Contacts") }

/** The list column's "+": what can be started from the chats list. */
function NewMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("New")}>
          <Plus size={20} aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={openNewGroup}>
          <Users size={16} aria-hidden="true" />
          {t("New group")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={openFindGroup}>
          <Search size={16} aria-hidden="true" />
          {t("Find a group")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={openAddContact}>
          <UserPlus size={16} aria-hidden="true" />
          {t("Add contact")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** `missing`: an address that isn't one of the inbox's pages, shown as not found in the right pane. */
/** `chat`: /contacts/<id>/chat, a chat with a contact that hasn't started yet. */
export function Inbox({ tab, item, missing, chat }: { tab: Tab; item?: string; missing?: boolean; chat?: boolean }) {
  const s = useStore()
  useEffect(() => {
    if (tab === "sessions") refreshList("agents")
    if (tab === "contacts") refreshList("contacts")
  }, [tab])
  if (!s.account) return null
  const detail = !!item || tab === "account" || !!missing
  const listTab = tab === "account" ? "chats" : tab
  // Nothing in this tab's list yet: the right pane says how things get here.
  const list = dataOf<unknown[]>(listTab === "chats" ? s.conversations : listTab === "sessions" ? s.agents : s.contacts)

  const listed = tab !== "account"
  return (
    <div className="flex h-dvh overflow-hidden bg-background max-sm:flex-col">
      <Rail s={s} tab={tab} />
      <div className={cn("grid min-h-0 min-w-0 flex-1", listed && "sm:grid-cols-[var(--spacing-list)_minmax(0,1fr)]")}>
        {listed && (
          <section aria-labelledby="list-title" className={cn("flex min-h-0 flex-col sm:border-r-(length:--semantic-layout-hairline) sm:border-border", detail && "max-sm:hidden")}>
            <SectionHeader id="list-title" title={listTitle[listTab]()}>
              {listTab === "chats" && <NewMenu />}
              {listTab === "contacts" && <AddContactButton />}
            </SectionHeader>
            <div className="nav-scroll min-h-0 flex-1">
              {listTab === "chats" && <ChatList s={s} open={item} />}
              {listTab === "sessions" && <SessionList s={s} open={item} />}
              {listTab === "contacts" && <ContactList s={s} open={item} />}
            </div>
          </section>
        )}
        <main className={cn("flex min-h-0 min-w-0 flex-col", !detail && "max-sm:hidden")}>
          <EndedStrip s={s} />
          {missing ? (
            <NotFound back={<BackLink to="/chats" label={t("Back to chats")} />} title={t("This page isn't here")} />
          ) : tab === "account" && item === "blocks" ? (
            <BlocksPane back={<BackLink to="/account" label={t("Back to account")} />} />
          ) : tab === "account" ? (
            <AccountPane s={s} />
          ) : !item && list?.length === 0 ? (
            <GetStarted />
          ) : !item ? (
            <NothingOpen>
              {tab === "chats" ? t("Pick a chat to read it.") : tab === "sessions" ? t("Pick a session to see what it sent and received.") : t("Pick a contact to see their sessions.")}
            </NothingOpen>
          ) : tab === "chats" ? (
            <ChatPane key={item} s={s} id={item} />
          ) : tab === "sessions" ? (
            <SessionPane key={item} s={s} id={item} />
          ) : chat ? (
            <NewChatPane key={item} s={s} id={item} />
          ) : (
            <ContactPane key={item} s={s} id={item} />
          )}
        </main>
      </div>
      {!item && !missing && <BottomTabs s={s} tab={tab} />}
      <SafetyDialogs s={s} />
      <GroupDialogs s={s} />
      <ContactDialogs s={s} />
    </div>
  )
}
