import { useEffect, useState, type ReactNode } from "react"
import { Eye, Link, Pencil } from "lucide-react"
import type { Group, GroupLink } from "@/data/contract"
import { messageOf } from "@/data/layer"
import { createGroupLink, groupLinks, invite, isMe, nameOf, retry, revokeGroupLink, type State } from "@/data/store"
import { t } from "@/i18n"
import { daysUntil } from "@/lib/format"
import { goUp, parentOf, placeOf } from "@/lib/router"
import { onEnter } from "@/people/parts"
import { B, Bones, Copied, CopyKey, Failed, Fold, Ghost, Key, Oops, Slot, Swap, useTry } from "@/ui/bits"
import { choices, Finder, flip, split } from "@/ui/finder"
import { Sure, useKept } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { copy, toast } from "@/ui/state"

// Bringing people into a group (prototype/parts/9-pages.js): contacts by an invitation, anyone else by a link.

const isMine = (s: State, l: GroupLink) => !l.by || isMe(s, l.by.id)

function OneLink({ s, g, l, onGone }: { s: State; g: Group; l: GroupLink; onGone: () => void }) {
  const [asking, setAsking] = useState(false), { error, busy, run } = useTry()
  const left = daysUntil(l.expires_at), by = isMine(s, l) ? undefined : l.by?.name
  const line = [
    by && t("From {name}", { name: by }),
    left === 1 ? t("1 day left") : t("{n} days left", { n: left }),
    l.joined > 0 && (l.joined === 1 ? t("1 person joined") : t("{n} people joined", { n: l.joined })),
  ]
    .filter(Boolean)
    .join(" · ")
  return (
    <div className="inv-l">
      <div className="well is-field">
        <I of={Link} size={17} />
        <span className="num" title={l.url}>
          {l.url.replace(/^https?:\/\//, "")}
        </span>
        <Key look="plain" sm onClick={() => void copy(l, l.url).then((ok) => ok || toast(t("Couldn't copy it")))}>
          <Copied k={l} size={15} text={t("Copy")} done={t("Done")} />
        </Key>
      </div>
      {l.note && <p className="inv-n">{l.note}</p>}
      <p>
        <span title={line}>{line}</span>
        <button type="button" className="link is-no focus-ring" aria-expanded={asking} onClick={() => setAsking(!asking)}>
          {t("Turn off|link")}
        </button>
      </p>
      <Slot on={asking}>
        <Sure yes={t("Turn off|link")} busy={busy} onYes={() => void run(() => revokeGroupLink(g.id, l.id)).then((ok) => ok && onGone())} onNo={() => setAsking(false)}>
          <p>{t("Turn off this link? Nobody can join with it any more. People who already joined stay.")}</p>
          <Oops>{error}</Oops>
        </Sure>
      </Slot>
    </div>
  )
}

/** The links into this group: mine, and for those who run it everyone's, under it. Each of us has one at a time; with another note it is made anew. */
function Links({ s, g }: { s: State; g: Group }) {
  const [links, setLinks] = useState<GroupLink[]>(), [lost, setLost] = useState<string>(), [again, setAgain] = useState(0)
  const [open, setOpen] = useState(false), [note, setNote] = useState(""), { error, busy, run } = useTry()
  useEffect(() => {
    let on = true
    groupLinks(g.id).then(
      (l) => on && setLinks(l),
      (e) => on && setLost(messageOf(e)),
    )
    return () => void (on = false)
  }, [g.id, again])
  if (lost && !links)
    return (
      <Failed
        why={lost}
        again={() => {
          setLost(undefined)
          setAgain(again + 1)
        }}
      />
    )
  if (!links) return <Bones n={1} kind="list" />
  const make = () =>
    run(async () => {
      const made = await createGroupLink(g.id, (open && note.trim()) || undefined)
      if (!made) return
      setLinks([made, ...links])
      setNote("")
      setOpen(false)
    })
  const own = links.find((l) => isMine(s, l))
  const one = (l: GroupLink) => <OneLink key={l.id} s={s} g={g} l={l} onGone={() => setLinks((all) => all?.filter((x) => x.id !== l.id))} />
  return (
    <>
      <div className="invs">
        <Swap k={own ? String(own.id) : "make"}>
          {own ? (
            one(own)
          ) : (
            <div className="inv-m">
              <div>
                <B cls="line is-add" data-mklink="" aria-busy={busy || undefined} disabled={busy} onClick={() => void make()}>
                  <span className="act-i">
                    <I of={Link} size={18} />
                  </span>
                  <span className="line-t">
                    <b>{t("Make an invite link")}</b>
                    <small>{t("Good for 7 days. Anyone with it can join. Turn it off at any time.")}</small>
                  </span>
                </B>
                <Ghost label={t("Add a note")} aria-expanded={open} onClick={() => setOpen(!open)}>
                  <I of={Pencil} size={20} />
                </Ghost>
              </div>
              <Fold open={open}>
                <label className="well focus-ring is-field">
                  <input maxLength={200} placeholder={t("A word for whoever opens it (optional)")} aria-label={t("Add a note")} value={note} autoComplete="off" onChange={(e) => setNote(e.target.value)} onKeyDown={onEnter(() => busy || void make())} />
                </label>
              </Fold>
              <Oops>{error}</Oops>
            </div>
          )}
        </Swap>
        {links.filter((l) => l !== own).map(one)}
      </div>
      {g.discoverable && !links.length && (
        <div className="own-id">
          <span>{t("Not a contact? Give them the group ID to search for.")}</span>
          <b className="num">{g.id}</b>
          <CopyKey label={t("Copy group ID")} text={String(g.id)} />
        </div>
      )}
    </>
  )
}

export function InvitePage({ s, g }: View & { g: Group }): ReactNode {
  const [f, put] = useKept(`invite:${g.id}`, { pick: [] as string[], sent: [] as string[] })
  const { error, busy, run, clear } = useTry(), [refused, setRefused] = useState<string>()
  const [part] = choices(s, { only: "people", off: (id) => (f.sent.includes(id) ? t("Waiting for them to accept") : undefined) })
  const rows = part.groups[0][1].filter((x) => !g.members.some((m) => x.id === `p:${m.id}`)).sort((a, b) => Number(!!a.off) - Number(!!b.off))
  const picked = f.pick.filter((id) => rows.some((x) => x.id === id && !x.off)), n = picked.length
  const go = () =>
    run(async () => {
      const no: string[] = [], sent: string[] = []
      for (const id of split(picked).accounts) {
        const why = await invite(g.id, [{ id, name: nameOf(s, id) ?? String(id) }])
        if (why.length) no.push(...why)
        else sent.push(`p:${id}`)
      }
      if (sent.length) toast(sent.length === 1 ? t("Invitation sent to {name}", { name: nameOf(s, split(sent).accounts[0]) ?? "" }) : t("Invitations sent to {n} people", { n: sent.length }), "success")
      put({ pick: picked.filter((id) => !sent.includes(id)), sent: [...f.sent, ...sent] })
      setRefused(no.join(" "))
      if (!no.length && placeOf(location.pathname)?.page === "invite") goUp(parentOf(location.pathname))
    })
  return (
    <div className="make">
      {s.contacts.status === "loading" ? (
        <Bones n={5} kind="list" />
      ) : s.contacts.status === "error" ? (
        <Failed why={s.contacts.error.message} again={() => retry("contacts")} />
      ) : rows.length ? (
        <Finder
          parts={[{ ...part, groups: [["", rows]] }]}
          picked={picked}
          onPick={(id) => {
            clear()
            setRefused(undefined)
            put({ pick: flip(picked, id) })
          }}
          place={t("Search contacts")}
        />
      ) : (
        <p className="mem-none">{s.contacts.data.length ? t("All your contacts are already in this group.") : t("You have no contacts yet. Send a link instead.")}</p>
      )}
      <Oops>{error ?? refused}</Oops>
      <Links key={g.id} s={s} g={g} />
      <footer>
        <small>
          <I of={Eye} size={15} />
          <span>{t("They join once they accept, and can read earlier messages")}</span>
        </small>
        <Key look="send" busy={busy} disabled={!n} onClick={() => void go()}>
          {n === 0 ? t("Invite") : n === 1 ? t("Invite 1 person") : t("Invite {n} people", { n })}
        </Key>
      </footer>
    </div>
  )
}
