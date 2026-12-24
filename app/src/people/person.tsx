import { useEffect, useState, type ReactNode } from "react"
import { Ban, ChevronRight, Eye } from "lucide-react"
import { block, contactOf, dataOf, isBlocked, isMe, memberOf, openShare, peerOf, removeContact, requestContact, retry, retryShare, unblock, type State } from "@/data/store"
import { t } from "@/i18n"
import { chatPath, goUp, groupPath, navigate, parentOf, useQuery } from "@/lib/router"
import { B, Bones, Failed, Fold, Key, Oops, Slot, useTry } from "@/ui/bits"
import { Avatar, Place, Tile } from "@/ui/faces"
import { Line, Sure } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { openSheet, toast } from "@/ui/state"
import { askedFor, whyNotAsked } from "./ask"
import { askOn, PersonMenu } from "./menu"
import { inWords, Note, Requests } from "./parts"
import { seenBy } from "./share"

/** Someone who is no contact of mine is asked to be one, with a line that says who I am. */
function AskKey({ id, name }: { id: number; name: string }) {
  const [open, setOpen] = useState(false), [note, setNote] = useState(""), { error, busy, run } = useTry()
  const go = () =>
    run(async () => {
      const r = await inWords(() => requestContact({ account_id: id }, note.trim() || undefined), (e) => whyNotAsked(e, String(id), name))
      if (r) toast(askedFor(r), "success")
    })
  return (
    <>
      <Key aria-expanded={open} onClick={() => setOpen(!open)}>
        {t("Add a contact")}
      </Key>
      <Fold open={open}>
        <Note label={t("Add a note")} place={t("Say who you are (optional)")} text={note} onText={setNote} go={t("Send request")} busy={busy} onGo={() => void go()} />
        <Oops>{error}</Oops>
      </Fold>
    </>
  )
}

/** You blocked them: nothing of theirs reaches you until you take it back. */
function Blocked({ id }: { id: number }) {
  const { error, busy, run } = useTry()
  return (
    <div className="halt notice is-warning is-in">
      <I of={Ban} size={18} />
      <span>
        <b>{t("You blocked them")}</b>
        <small>{error ?? t("They can't message you, and you don't see what they say in groups.")}</small>
      </span>
      <Key look="plain" sm busy={busy} onClick={() => void run(() => unblock(id))}>
        {t("Unblock|row")}
      </Key>
    </div>
  )
}

/** Asked once more, under the name, before they are blocked or removed. */
function Asked({ id, name, what }: { id: number; name: string; what: "block" | "remove" }) {
  const { error, busy, run } = useTry()
  const go = () =>
    run(async () => {
      if (what === "block") {
        await block(id)
        return askOn()
      }
      await removeContact(id)
      toast(t("{name} removed", { name }), "success")
      goUp(parentOf(location.pathname))
    })
  return (
    <Sure yes={what === "block" ? t("Block") : t("Remove|contact")} busy={busy} onYes={() => void go()} onNo={() => askOn()}>
      <p>{what === "block" ? t("Block {name}? They can't message you, send requests or invite you, and you don't see what they say in groups you share. They aren't told.", { name }) : t("Remove {name}? You're no longer each other's contacts. Your messages stay.", { name })}</p>
      <Oops>{error}</Oops>
    </Sure>
  )
}

/** Which of my sessions they see; the row opens what is picked. */
function Shares({ s, id }: { s: State; id: number }) {
  const l = s.shares[id] ?? { status: "loading" }
  return (
    <section>
      <h4>{t("What you let them see")}</h4>
      {l.status === "loading" ? (
        <Bones n={1} kind="list" />
      ) : l.status === "error" ? (
        <Failed why={l.error.message} again={() => void retryShare(id)} />
      ) : (
        <B cls="line" data-share="" onClick={() => openSheet({ name: "share", account: id })}>
          <span className="act-i">
            <I of={Eye} size={18} />
          </span>
          <span className="line-t">
            <span>{seenBy(s, l.data)}</span>
          </span>
          <I of={ChevronRight} size={17} />
        </B>
      )}
    </section>
  )
}

/** So many of their sessions show at once; the rest unfolds. */
const FIRST = 8
type Session = { id?: string; short_id: string; title: string; tool: string; avatar?: string; online: boolean }
function Sessions({ title, all, none }: { title: string; all: Session[]; none?: string }) {
  const [more, setMore] = useState(false), sorted = [...all].sort((a, b) => Number(b.online) - Number(a.online))
  const row = (x: Session) => (
    <Line key={x.id ?? x.short_id} low face={<Tile of={x} tool={x.tool} size={28} off={!x.online} />} name={<span title={x.title}>{x.title}</span>}>
      <small>{x.online ? t("Online") : t("Offline")}</small>
    </Line>
  )
  return (
    <section>
      <h4>{title}</h4>
      {sorted.slice(0, FIRST).map(row)}
      {all.length > FIRST && (
        <>
          <Fold open={more}>{sorted.slice(FIRST).map(row)}</Fold>
          <button type="button" className="link focus-ring" aria-expanded={more} onClick={() => setMore(!more)}>
            {more ? t("Show less") : t("Show all {n}", { n: all.length })}
          </button>
        </>
      )}
      {!all.length && <p className="mem-none">{none}</p>}
    </section>
  )
}

/** Someone's page: a contact, or someone in one of my groups. */
export function PersonPage({ s, u, dev, id }: View & { id: number }): ReactNode {
  const c = contactOf(s, id), m = memberOf(s, id), asks = s.requests.find((r) => r.kind === "contact" && r.from.id === id), sent = s.sentRequests.find((r) => r.to.id === id)
  const who = c ?? m ?? asks?.from ?? sent?.to ?? dataOf(s.blocks)?.find((b) => b.account.id === id)?.account ?? peerOf(s, id)?.peer
  const mine = !!c, what = useQuery().get("ask")
  useEffect(() => {
    if (mine) void openShare(id)
  }, [id, mine])
  if (!who || isMe(s, id)) {
    const late = [s.contacts, s.groups, s.conversations].find((l) => l.status !== "ready")
    if (late?.status === "loading") return <Bones n={5} kind="list" />
    if (late?.status === "error")
      return (
        <Failed
          why={late.error.message}
          again={() => {
            void retry("contacts")
            void retry("groups")
            void retry("conversations")
          }}
        />
      )
    return <p className="mem-none">{t("No one here by that ID: not one of your contacts, and in none of your groups.")}</p>
  }
  const { name } = who, both = dataOf(s.groups)?.filter((g) => g.members.some((x) => x.id === id)) ?? [], active = c?.active ?? m?.active ?? true
  const online = new Set(both.flatMap((g) => dataOf(s.channels[g.id] ?? { status: "loading" })?.sessions.filter((x) => x.online).map((x) => x.id) ?? []))
  const theirs = both.flatMap((g) => g.members.find((x) => x.id === id)!.sessions).filter((x, i, all) => all.findIndex((y) => y.id === x.id) === i)
  return (
    <div className={`card-p on-${dev}`}>
      <Avatar name={name} src={who.avatar_url} size={88} />
      <h3>{name}</h3>
      <small className="num">{id}</small>
      {isBlocked(s, id) ? (
        <Blocked id={id} />
      ) : !active ? (
        <p className="mem-none">{t("{name}'s account is inactive, so they can't receive messages.", { name })}</p>
      ) : c ? (
        <Key onClick={() => navigate(chatPath(`p:${id}`))}>{t("Message")}</Key>
      ) : asks ? (
        <Requests all={[asks]} />
      ) : sent ? (
        <small>{t("Waiting for them to accept")}</small>
      ) : (
        <AskKey id={id} name={name} />
      )}
      <Slot on={what === "block" || (what === "remove" && mine)}>
        <Asked key={what} id={id} name={name} what={what === "remove" ? "remove" : "block"} />
      </Slot>
      {c && <Shares s={s} id={id} />}
      {c ? <Sessions title={t("What they let you see")} all={c.sessions} none={t("Nothing yet. Messages go to their inbox.")} /> : theirs.length > 0 && <Sessions title={t("Their sessions in your groups")} all={theirs.map((x) => ({ ...x, online: online.has(x.id) }))} />}
      {both.length > 0 && (
        <section>
          <h4>{t("Groups you share")}</h4>
          {both.map((g) => (
            <Line key={g.id} low face={<Place name={g.name} src={g.avatar_url} size={28} />} name={<span title={g.name}>{g.name}</span>} onClick={() => navigate(groupPath(g.id))} go />
          ))}
        </section>
      )}
      {dev === "p" && (
        <section className="p-end">
          <PersonMenu s={s} u={u} dev={dev} id={id} />
        </section>
      )}
    </div>
  )
}
