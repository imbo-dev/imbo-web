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
import { GroupConfirm, Lines, MemberRows, Note, Part, Retry, openGroupDetails, type Question } from "./groups"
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
        <PanelRight size={20} aria-hidden="true" />
      </Button>
      {c.group ? (
        <Button variant="ghost" size="icon" aria-label={t("Group details")} aria-haspopup="dialog" className="xl:hidden" onClick={() => openGroupDetails(c.group!.id)}>
          <PanelRight size={20} aria-hidden="true" />
        </Button>
      ) : (
        c.peer && (
          <Button asChild variant="ghost" size="icon" className="xl:hidden">
            <a href={`/contacts/${c.peer.id}`} onClick={onLinkClick} aria-label={t("Contact details")}>
              <PanelRight size={20} aria-hidden="true" />
            </a>
          </Button>
        )
      )}
    </>
  )
}

const Count = ({ n }: { n: number }) => <span className="text-caption tabular-nums text-muted-foreground">{n}</span>

/** A row of a part: a picture or an icon in a 40 px box, its words (Lines), and what goes at the end, in a 32 px box. */
function Line({ lead, main, sub, end }: { lead: ReactNode; main: ReactNode; sub?: ReactNode; end?: ReactNode }) {
  return (
    <>
      <span className="grid size-10 place-items-center">{lead}</span>
      <Lines main={main} sub={sub} />
      {end ?? <span />}
    </>
  )
}
// No padding after the end's box: the icon in it sits about as far in from the row's edge as the picture at its start.
const ROW = "grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md py-2 pl-2 text-left"

/** The column's head: the picture, the name on two lines at most, and what identifies it, on one. */
function Head({ avatar, title, children }: { avatar: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 border-b-(length:--semantic-layout-hairline) border-border px-4 pt-6 pb-4 text-center">
      {avatar}
      <h2 className="line-clamp-2 max-w-full text-body-strong text-pretty wrap-anywhere text-foreground">{title}</h2>
      <p className="flex items-center gap-2 text-caption whitespace-nowrap text-muted-foreground">{children}</p>
    </div>
  )
}

/**
 * A file's name cut before its extension when it doesn't fit, so the extension always shows. The cut falls on a whole
 * character (the face is monospaced): no gap opens between the ellipsis and the extension.
 */
function FileName({ name }: { name: string }) {
  const dot = name.lastIndexOf(".")
  if (dot <= 0) return <span className="truncate">{name}</span>
  const ext = name.slice(dot)
  return (
    <span className="flex w-full min-w-0" title={name}>
      <span className="truncate" style={{ maxWidth: `round(down, 100% - ${[...ext].length}ch, 1ch)` }}>
        {name.slice(0, dot)}
      </span>
      <span className="flex-none">{ext}</span>
    </span>
  )
}

/**
 * The files in the chat's messages loaded so far, newest first, and only those: the part says so, so nobody takes it
 * for all the chat's files. No request of its own.
 */
function Files({ s, c }: { s: State; c: Conversation }) {
  const thread = s.threads[`c:${c.id}`]
  if (!thread || thread.status !== "ready") return null
  const files: { f: FileRef; at: string }[] = thread.data.messages.flatMap((m) => m.files.map((f) => ({ f, at: m.created_at }))).reverse()
  return (
    <Part title={t("Files")} end={<Count n={files.length} />} hint={files.length ? t("From the messages loaded so far.") : t("No files in the messages loaded so far.")}>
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
                      <span className="flex-none tabular-nums">{fileSize(f.size)}</span>
                      <Sep />
                      <span className="truncate">{shortDate(at)}</span>
                    </>
                  }
                  end={fileExpired(f) ? <Tag>{t("Expired")}</Tag> : <DownloadLink f={f} />}
                />
              </li>
            )
          })}
        </ul>
      )}
    </Part>
  )
}

/** A direct chat: who, where my messages go (their inbox or one of their sessions, picked here), files, their page. */
function Direct({ s, c }: { s: State; c: Conversation }) {
  const who = c.peer!
  const peer = contactOf(s, who.id)
  const chosen = chosenSession(s, c)
  // In a box the size of a file's download button, so the tick and the download sit in one column.
  const check = (on: boolean) => <span className="grid size-8 place-items-center">{on && <Check size={16} aria-hidden="true" className="text-foreground" />}</span>
  const canSend = !!peer?.active && !isBlocked(s, who.id)
  return (
    <>
      <Head avatar={<Avatar kind="person" label={who.name} src={who.avatar_url} size="xl" />} title={who.name}>
        <CopyId id={String(who.id)} />
      </Head>
      <Parts>
        {s.contacts.status === "loading" ? (
          <Part title={t("Send to")}>
            <ListSkeleton rows={2} flush row="py-2" />
          </Part>
        ) : s.contacts.status === "error" ? (
          <Part title={t("Send to")}>
            <Retry failed={t("Couldn't load your contacts.")} message={s.contacts.error.message} onRetry={() => retry("contacts")} />
          </Part>
        ) : (
          canSend && (
            <Part title={t("Send to")}>
              <ul className="flex flex-col">
                <li>
                  <button type="button" aria-pressed={!chosen} onClick={() => chooseRecipient(c.id, undefined)} className={`state-layer focus-ring ${ROW}`}>
                    <Line
                      lead={<Avatar kind="terminal" size="lg" />}
                      main={t("Inbox")}
                      sub={<span className="min-w-0 whitespace-normal text-pretty">{t("{name} reads it in a terminal", { name: who.name })}</span>}
                      end={check(!chosen)}
                    />
                  </button>
                </li>
                {peer!.sessions.map((x) => (
                  <li key={x.short_id}>
                    <button type="button" aria-pressed={chosen?.short_id === x.short_id} onClick={() => chooseRecipient(c.id, x.short_id)} className={`state-layer focus-ring ${ROW}`}>
                      <Line
                        lead={<Avatar kind="agent" tool={x.tool} size="lg" />}
                        main={x.title}
                        sub={
                          <>
                            <Presence s={x} />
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
            </Part>
          )
        )}
        <Files s={s} c={c} />
        <Button asChild variant="outline" className="w-full">
          <a href={`/contacts/${who.id}`} onClick={onLinkClick}>
            <UserRound size={16} aria-hidden="true" />
            {t("Contact details")}
          </a>
        </Button>
      </Parts>
    </>
  )
}

/** A group: who's in it (each opens to their sessions), which of my sessions get its messages, files, its settings. */
function Group({ s, c }: { s: State; c: Conversation }) {
  const [asking, setAsking] = useState<Question>()
  const g = groupOf(s, c.group!.id)
  if (s.groups.status === "loading")
    return (
      <div className="px-2 py-5">
        <ListSkeleton rows={4} flush row="py-2" />
      </div>
    )
  if (s.groups.status === "error") return <Retry failed={t("Couldn't load this group.")} message={s.groups.error.message} onRetry={() => retry("groups")} />
  if (!g) return <Note>{t("This group isn't here. It may have been dissolved, or you left it.")}</Note>
  const n = g.members.length
  const agents = dataOf(s.agents) ?? []
  return (
    <>
      <Head avatar={<Avatar kind="group" label={g.name} src={g.avatar_url} size="xl" />} title={g.name}>
        <CopyId id={`#${g.id}`} label={t("Copy group ID")} />
        <Sep />
        <span className="tabular-nums">{n === 1 ? t("1 member") : t("{n} members", { n })}</span>
      </Head>
      <Parts>
        <Part title={t("Members")} end={<Count n={n} />}>
          {/* A member's menu asks on the next frame, once it has closed and handed focus back to its "…". */}
          <MemberRows s={s} g={g} onAsk={(kind, m) => requestAnimationFrame(() => setAsking({ kind, m }))} />
        </Part>
        <Part title={t("Your sessions in this group")} hint={t("They get the group's messages and can reply.")}>
          {g.my_sessions.length ? (
            <ul className="flex flex-col">
              {g.my_sessions.map((x) => {
                const a = agents.find((y) => y.id === x.id)
                return (
                  <li key={x.id} className={ROW}>
                    <Line
                      lead={<Avatar kind="agent" tool={x.tool} size="lg" />}
                      main={x.title}
                      sub={
                        a && (
                          <>
                            <Presence s={a} />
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
        </Part>
        <Files s={s} c={c} />
        <Button variant="outline" className="w-full" aria-haspopup="dialog" onClick={() => openGroupDetails(g.id)}>
          <Settings size={16} aria-hidden="true" />
          {t("Group settings")}
        </Button>
      </Parts>
      <Dialog open={!!asking} onOpenChange={(open) => !open && setAsking(undefined)}>
        {asking && <GroupConfirm s={s} g={g} v={asking} onBack={() => setAsking(undefined)} onCloseAutoFocus={() => {}} />}
      </Dialog>
    </>
  )
}

/** The column's parts under its head, spaced as the group's drawer has them, and the way to the full page last. */
const Parts = ({ children }: { children: ReactNode }) => <div className="flex flex-col gap-6 px-4 py-5">{children}</div>

/**
 * The column itself; it scrolls by itself, under nothing, without a scrollbar, as the list column on the other side
 * does: the room a scrollbar takes would come off one side only.
 */
export function ChatDetails({ s, c }: { s: State; c: Conversation }) {
  return (
    <aside aria-label={t("Details")} className="flex w-details flex-none flex-col border-l-(length:--semantic-layout-hairline) border-border max-xl:hidden">
      <div className="nav-scroll min-h-0 flex-1">{c.group ? <Group s={s} c={c} /> : <Direct s={s} c={c} />}</div>
    </aside>
  )
}
