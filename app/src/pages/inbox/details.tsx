import { useState, useSyncExternalStore, type ReactNode } from "react"
import { Check, PanelRight, Settings, UserRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Avatar, CopyId, Presence, Sep, Tag } from "@/components/bits"
import { FileIcon } from "@/components/FileIcon"
import type { Conversation, FileRef } from "@/data/contract"
import { chooseRecipient, chosenSession, contactOf, dataOf, fileExpired, groupOf, isBlocked, retry, type State } from "@/data/store"
import { t } from "@/i18n"
import { fileSize, shortDate, toolName } from "@/lib/format"
import { onLinkClick } from "@/lib/router"
import { GroupConfirm, MemberRows, Retry, openGroupDetails, type Question } from "./groups"
import { DownloadLink, kindOf } from "./messages"
import { ListSkeleton } from "./states"

// The details column beside a chat (DESIGN.md §13「网页工作台」): 1280 px wide and up, while a chat is open. The header's
// Details button shows or hides it, and the choice stays for every chat, in this browser. Narrower, the same button
// opens the group's details drawer, or the contact's page for a direct chat.

const HIDDEN = "imbo.details"
const listeners = new Set<() => void>()
let shown = (() => {
  try {
    return localStorage.getItem(HIDDEN) !== "1"
  } catch {
    return true
  }
})()
function setShown(on: boolean) {
  shown = on
  try {
    if (on) localStorage.removeItem(HIDDEN)
    else localStorage.setItem(HIDDEN, "1")
  } catch {
    // storage unavailable: the choice lasts until the page reloads
  }
  listeners.forEach((l) => l())
}
export const useDetailsShown = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => shown)

/** The header's Details button: a switch for the column where it fits, the drawer or the contact's page where it doesn't. */
export function DetailsButton({ c }: { c: Conversation }) {
  const on = useDetailsShown()
  return (
    <>
      <Button variant="ghost" size="icon" aria-label={t("Details")} aria-pressed={on} className="max-xl:hidden aria-pressed:bg-accent" onClick={() => setShown(!on)}>
        <PanelRight size={16} aria-hidden="true" />
      </Button>
      {c.group ? (
        <Button variant="ghost" size="icon" aria-label={t("Group details")} aria-haspopup="dialog" className="xl:hidden" onClick={() => openGroupDetails(c.group!.id)}>
          <PanelRight size={16} aria-hidden="true" />
        </Button>
      ) : (
        c.peer && (
          <Button asChild variant="ghost" size="icon" className="xl:hidden">
            <a href={`/contacts/${c.peer.id}`} onClick={onLinkClick} aria-label={t("Contact details")}>
              <PanelRight size={16} aria-hidden="true" />
            </a>
          </Button>
        )
      )}
    </>
  )
}

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1 border-t-(length:--semantic-layout-hairline) border-border px-2 py-3">
      <h3 className="flex items-center gap-2 px-2 pb-1 text-label text-muted-foreground">
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {count !== undefined && <span className="tabular-nums">{count}</span>}
      </h3>
      {children}
    </section>
  )
}

const Note = ({ children }: { children: ReactNode }) => <p className="px-2 pb-1 text-caption text-muted-foreground">{children}</p>

/** A row of a section: something round, a line and a smaller one under it, and what goes at the end. */
function Line({ lead, main, sub, end }: { lead: ReactNode; main: ReactNode; sub?: ReactNode; end?: ReactNode }) {
  return (
    <>
      {lead}
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-body text-foreground">{main}</span>
        {sub && <span className="flex min-w-0 items-center gap-2 text-caption whitespace-nowrap text-muted-foreground">{sub}</span>}
      </span>
      {end ?? <span />}
    </>
  )
}
const ROW = "grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-1.5 text-left"

function Head({ avatar, title, children }: { avatar: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 pt-6 pb-4 text-center">
      {avatar}
      <h2 className="max-w-full truncate text-body-strong text-foreground">{title}</h2>
      <div className="flex flex-col items-center gap-1 text-caption text-muted-foreground">{children}</div>
    </div>
  )
}

/** A file's name cut before its extension when it doesn't fit, so the extension always shows. */
function FileName({ name }: { name: string }) {
  const dot = name.lastIndexOf(".")
  if (dot <= 0) return <span className="truncate">{name}</span>
  return (
    <span className="flex min-w-0" title={name}>
      <span className="truncate">{name.slice(0, dot)}</span>
      <span className="flex-none">{name.slice(dot)}</span>
    </span>
  )
}

/**
 * The files in the chat's messages loaded so far, newest first, and only those: the section says so, so nobody takes
 * it for all the chat's files. No request of its own.
 */
function Files({ s, c }: { s: State; c: Conversation }) {
  const thread = s.threads[`c:${c.id}`]
  if (!thread || thread.status !== "ready") return null
  const files: { f: FileRef; at: string }[] = thread.data.messages.flatMap((m) => m.files.map((f) => ({ f, at: m.created_at }))).reverse()
  return (
    <Section title={t("Files")} count={files.length}>
      <Note>{files.length ? t("From the messages loaded so far.") : t("No files in the messages loaded so far.")}</Note>
      {files.length > 0 && (
        <ul className="flex flex-col">
          {files.map(({ f, at }) => {
            const kind = kindOf(f.name)
            return (
              <li key={f.id} className={ROW}>
                <Line
                  lead={<FileIcon art={kind?.art ?? "file"} hue={kind?.hue} className="size-6 flex-none" />}
                  main={<FileName name={f.name} />}
                  sub={
                    <>
                      <span className="tabular-nums">{fileSize(f.size)}</span>
                      <Sep />
                      <span>{shortDate(at)}</span>
                    </>
                  }
                  end={fileExpired(f) ? <Tag>{t("Expired")}</Tag> : <DownloadLink f={f} />}
                />
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )
}

/** A direct chat: who, where my messages go (their inbox or one of their sessions, picked here), files, their page. */
function Direct({ s, c }: { s: State; c: Conversation }) {
  const who = c.peer!
  const peer = contactOf(s, who.id)
  const chosen = chosenSession(s, c)
  const check = (on: boolean) => (on ? <Check size={16} aria-hidden="true" className="text-foreground" /> : <span className="size-4" />)
  const canSend = !!peer?.active && !isBlocked(s, who.id)
  return (
    <>
      <Head avatar={<Avatar kind="person" label={who.name} src={who.avatar_url} size="xl" />} title={who.name}>
        <CopyId id={String(who.id)} />
      </Head>
      {s.contacts.status === "loading" ? (
        <Section title={t("Send to")}>
          <ListSkeleton rows={2} />
        </Section>
      ) : s.contacts.status === "error" ? (
        <Section title={t("Send to")}>
          <Retry failed={t("Couldn't load your contacts.")} message={s.contacts.error.message} onRetry={() => retry("contacts")} />
        </Section>
      ) : (
        canSend && (
          <Section title={t("Send to")}>
            <ul className="flex flex-col">
              <li>
                <button type="button" aria-pressed={!chosen} onClick={() => chooseRecipient(c.id, undefined)} className={`state-layer focus-ring ${ROW}`}>
                  <Line
                    lead={<Avatar kind="terminal" size="sm" />}
                    main={t("{name}'s inbox", { name: who.name })}
                    sub={<span className="truncate">{t("{name} reads it in a terminal", { name: who.name })}</span>}
                    end={check(!chosen)}
                  />
                </button>
              </li>
              {peer!.sessions.map((x) => (
                <li key={x.short_id}>
                  <button type="button" aria-pressed={chosen?.short_id === x.short_id} onClick={() => chooseRecipient(c.id, x.short_id)} className={`state-layer focus-ring ${ROW}`}>
                    <Line
                      lead={<Avatar kind="agent" tool={x.tool} size="sm" />}
                      main={x.title}
                      sub={
                        <>
                          <Presence s={x} plain />
                          <Sep />
                          <span className="truncate">{toolName(x.tool)}</span>
                        </>
                      }
                      end={check(chosen?.short_id === x.short_id)}
                    />
                  </button>
                </li>
              ))}
            </ul>
            {!peer!.sessions.length && <Note>{t("None of {name}'s sessions were online in the last 7 days.", { name: who.name })}</Note>}
          </Section>
        )
      )}
      <Files s={s} c={c} />
      <div className="border-t-(length:--semantic-layout-hairline) border-border p-4">
        <Button asChild variant="outline" size="sm" className="w-full">
          <a href={`/contacts/${who.id}`} onClick={onLinkClick}>
            <UserRound size={14} aria-hidden="true" />
            {t("Contact details")}
          </a>
        </Button>
      </div>
    </>
  )
}

/** A group: who's in it (each opens to their sessions), which of my sessions get its messages, files, its settings. */
function Group({ s, c }: { s: State; c: Conversation }) {
  const [asking, setAsking] = useState<Question>()
  const g = groupOf(s, c.group!.id)
  if (s.groups.status === "loading") return <ListSkeleton rows={4} />
  if (s.groups.status === "error") return <Retry failed={t("Couldn't load this group.")} message={s.groups.error.message} onRetry={() => retry("groups")} />
  if (!g) return <Note>{t("This group isn't here. It may have been dissolved, or you left it.")}</Note>
  const n = g.members.length
  const agents = dataOf(s.agents) ?? []
  return (
    <>
      <Head avatar={<Avatar kind="group" label={g.name} src={g.avatar_url} size="xl" />} title={g.name}>
        <span className="flex items-center gap-2 tabular-nums">
          {t("Group {id}", { id: g.id })}
          <Sep />
          {n === 1 ? t("1 member") : t("{n} members", { n })}
        </span>
      </Head>
      <Section title={t("Members")} count={n}>
        {/* A member's menu asks on the next frame, once it has closed and handed focus back to its "…". */}
        <MemberRows s={s} g={g} onAsk={(kind, m) => requestAnimationFrame(() => setAsking({ kind, m }))} />
      </Section>
      <Section title={t("Your sessions in this group")}>
        <Note>{t("They get the group's messages and can reply.")}</Note>
        {g.my_sessions.length ? (
          <ul className="flex flex-col">
            {g.my_sessions.map((x) => {
              const a = agents.find((y) => y.id === x.id)
              return (
                <li key={x.id} className={ROW}>
                  <Line
                    lead={<Avatar kind="agent" tool={x.tool} size="sm" />}
                    main={x.title}
                    sub={
                      a && (
                        <>
                          <Presence s={a} plain />
                          <Sep />
                          <span className="truncate">{a.device_name}</span>
                        </>
                      )
                    }
                  />
                </li>
              )
            })}
          </ul>
        ) : (
          <Note>{t("None of your sessions get this group's messages.")}</Note>
        )}
      </Section>
      <Files s={s} c={c} />
      <div className="border-t-(length:--semantic-layout-hairline) border-border p-4">
        <Button variant="outline" size="sm" className="w-full" aria-haspopup="dialog" onClick={() => openGroupDetails(g.id)}>
          <Settings size={14} aria-hidden="true" />
          {t("Group settings")}
        </Button>
      </div>
      <Dialog open={!!asking} onOpenChange={(open) => !open && setAsking(undefined)}>
        {asking && <GroupConfirm s={s} g={g} v={asking} onBack={() => setAsking(undefined)} onCloseAutoFocus={() => {}} />}
      </Dialog>
    </>
  )
}

/** The column itself; it scrolls by itself, under nothing. */
export function ChatDetails({ s, c }: { s: State; c: Conversation }) {
  return (
    <aside aria-label={t("Details")} className="flex w-details flex-none flex-col border-l-(length:--semantic-layout-hairline) border-border max-xl:hidden">
      <div className="scroll-pane min-h-0 flex-1">{c.group ? <Group s={s} c={c} /> : <Direct s={s} c={c} />}</div>
    </aside>
  )
}
