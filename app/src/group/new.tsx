import { useEffect, useState, type ReactNode } from "react"
import { Search } from "lucide-react"
import type { AccountRef, GroupHit, LinkPreview } from "@/data/contract"
import { applyToGroup, createGroup, dataOf, getState, groupOf, joinLink, link, nameOf, retry, searchGroups, type State } from "@/data/store"
import { ApiError, isOver, messageOf } from "@/data/layer"
import { t } from "@/i18n"
import { groupPath, navigate, placeOf } from "@/lib/router"
import { inWords, Note, onEnter, Requests } from "@/people/parts"
import { Head } from "@/sign/cast"
import { Bones, cut, Failed, Fold, Key, Oops, sideOf, Swap, Tabs, useTry } from "@/ui/bits"
import { Place } from "@/ui/faces"
import { choices, Finder, flip, split } from "@/ui/finder"
import { useKept } from "@/ui/frame"
import { ChannelMark, I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { toast } from "@/ui/state"
import { badGroupName } from "./names"

// Finding a group or making one (prototype/parts/9-pages.js).

const FIRST = { tab: "find" as "find" | "make", find: "", name: "", pick: [] as string[] }
type Kept = typeof FIRST
type Part = { s: State; f: Kept; put: (change: Partial<Kept>) => void }

/** "9 people · Owner Ada", or what of it is known. */
const about = (n?: number, owner?: AccountRef) =>
  [n === undefined ? "" : n === 1 ? t("1 person") : t("{n} people", { n }), owner ? t("Owner {name}", { name: owner.name }) : ""].filter(Boolean).join(" · ")

/** A group that was found: open it when I'm in it, else ask to join. */
function Hit({ s, g, onAsked }: { s: State; g: GroupHit; onAsked: (g: GroupHit) => void }) {
  const [open, setOpen] = useState(false), [note, setNote] = useState("")
  const { error, busy, run } = useTry()
  const end = g.joined || groupOf(s, g.id) ? "in" : g.applied ? "wait" : open ? "" : "ask"
  const ask = () =>
    run(async () => {
      try {
        await inWords(
          () => applyToGroup(g.id, note.trim() || undefined),
          (e) =>
            e.type === "/errors/not-found"
              ? t("{group} can't be found any more. Its owner may have turned off “Searchable”.", { group: g.name })
              : e.type === "/errors/rate-limited"
                ? t("You've asked to join 20 groups today. Try again tomorrow.")
                : undefined,
        )
      } catch (e) {
        // Asked from somewhere else meanwhile.
        if (!(e instanceof ApiError && e.type === "/errors/request-pending")) throw e
      }
      setOpen(false)
      onAsked({ ...g, applied: true })
    })
  return (
    <div className="hit is-in">
      <div className="line">
        <Place name={g.name} src={g.avatar_url} size={48} />
        <span className="line-t">
          <b title={g.name}>{g.name}</b>
          <small>{about(g.member_count, g.owner)}</small>
        </span>
        <Swap k={end} cls="hit-end">
          {end === "in" ? (
            <Key look="plain" sm onClick={() => navigate(groupPath(g.id))}>
              {t("Open|go")}
            </Key>
          ) : end === "wait" ? (
            <small className="okay">{t("Requested")}</small>
          ) : (
            end === "ask" && (
              <Key look="plain" sm onClick={() => setOpen(true)}>
                {t("Ask to join")}
              </Key>
            )
          )}
        </Swap>
      </div>
      <Fold open={open}>
        <Note label={t("Add a note")} place={t("Say who you are (optional)")} text={note} onText={setNote} go={t("Send request")} busy={busy} onGo={() => void ask()} />
        <Oops>{error}</Oops>
      </Fold>
    </div>
  )
}

/** The code of an invite link that was pasted. */
const codeIn = (q: string) => q.match(/(?:^|\/)i\/([\w-]{8,})\/?$/)?.[1]
/** What an invite link leads to: whose it is, into which group, and what they wrote. */
function Linked({ s, code }: { s: State; code: string }) {
  const [got, setGot] = useState<{ to?: LinkPreview; lost?: string }>(), [again, setAgain] = useState(0), { error, busy, run } = useTry()
  useEffect(() => {
    let on = true
    link(code).then(
      (to) => on && setGot({ to }),
      (e) => on && setGot({ lost: isOver(e) ? undefined : messageOf(e) }),
    )
    return () => void (on = false)
  }, [code, again])
  if (!got) return <Bones n={1} kind="list" />
  if (got.lost)
    return (
      <Failed
        why={got.lost}
        again={() => {
          setGot(undefined)
          setAgain(again + 1)
        }}
      />
    )
  if (!got.to)
    return (
      <div className="no-hit is-in">
        <Head who="w" face="lost" size={60} />
        <p className="mem-none" style={{ whiteSpace: "pre-line" }}>{`${t("This invite no longer works")}\n${t("It may be more than 7 days old, or was taken back.\nAsk for a new one.")}`}</p>
      </div>
    )
  const { group, by, member_count: n, note, member } = got.to
  return (
    <div className="hit is-in">
      <div className="line">
        <Place name={group.name} src={group.avatar_url} size={48} />
        <span className="line-t">
          <b title={group.name}>{group.name}</b>
          <small>{n === 1 ? t("{name} invited you · 1 person", { name: by.name }) : t("{name} invited you · {n} people", { name: by.name, n })}</small>
        </span>
        {member || groupOf(s, group.id) ? (
          <Key look="plain" sm onClick={() => navigate(groupPath(group.id))}>
            {t("Open|go")}
          </Key>
        ) : (
          <Key look="send" sm busy={busy} onClick={() => void run(() => joinLink(code).then((main) => navigate(groupPath(group.id, main))))}>
            {t("Join")}
          </Key>
        )}
      </div>
      {note && <p className="hit-n">{note}</p>}
      <Oops>{error}</Oops>
    </div>
  )
}

function Find({ s, f, put }: Part) {
  const q = f.find.trim(), code = codeIn(q)
  const [got, setGot] = useState<{ q: string; hits?: GroupHit[]; error?: string }>(), [again, setAgain] = useState(0)
  useEffect(() => {
    if (!q || code) return
    let on = true
    const id = setTimeout(() => {
      searchGroups(q).then(
        (hits) => on && setGot({ q, hits }),
        (e) => on && setGot({ q, error: messageOf(e) }),
      )
    }, 250)
    return () => {
      on = false
      clearTimeout(id)
    }
  }, [q, code, again])
  const onAsked = (g: GroupHit) => {
    setGot((x) => x && { ...x, hits: x.hits?.map((y) => (y.id === g.id ? g : y)) })
  }
  const invited = s.requests.filter((r) => r.kind === "group")
  return (
    <>
      <label className="well focus-ring is-field ch-name">
        <I of={Search} size={18} />
        <input placeholder={t("Group name or ID")} aria-label={t("Group name or ID")} value={f.find} autoComplete="off" spellCheck={false} onChange={(e) => put({ find: e.target.value })} />
      </label>
      {code ? (
        <div className="g-hits">
          <Linked key={code} s={s} code={code} />
        </div>
      ) : q ? (
        got?.error && got.q === q ? (
          <Failed
            why={got.error}
            again={() => {
              setGot(undefined)
              setAgain(again + 1)
            }}
          />
        ) : !got?.hits ? (
          <Bones n={3} kind="list" />
        ) : (
          <div className="g-hits">
            {got.hits.map((g) => (
              <Hit key={g.id} s={s} g={g} onAsked={onAsked} />
            ))}
            {!got.hits.length && got.q === q && (
              <div className="no-hit is-in">
                <Head who="w" face="lost" size={60} />
                <p className="mem-none">{t("Nothing found. A group shows up only if its owner made it searchable. Ask them to invite you.")}</p>
              </div>
            )}
          </div>
        )
      ) : (
        <>
          <p className="mem-none">{t("Type part of a name, or the whole group ID.")}</p>
          {invited.length > 0 && (
            <div>
              <h4>{t("You're invited to")}</h4>
              <Requests all={invited} />
            </div>
          )}
          {s.joinRequests.length > 0 && (
            <div className="g-hits">
              <h4>{t("Requested")}</h4>
              {s.joinRequests.map(({ id, group: g, member_count: n, group_owner: owner }) => (
                <div key={id} className="hit">
                  <div className="line">
                    <Place name={g!.name} src={g!.avatar_url} size={48} />
                    <span className="line-t">
                      <b title={g!.name}>{g!.name}</b>
                      <small>{about(n, owner)}</small>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </>
  )
}

function Make({ s, f, put, drop }: Part & { drop: () => void }) {
  const { error, busy, run, clear } = useTry()
  const name = f.name.trim(), wrong = name ? badGroupName(name) : undefined, { accounts } = split(f.pick)
  const all = choices(s, { only: ["people"] }), late = s.contacts.status === "loading", lost = s.contacts.status === "error" ? s.contacts.error : undefined
  const go = () => {
    if (!name || wrong) return
    void run(async () => {
      const made = await createGroup(name, [], accounts.map((id) => ({ id, name: nameOf(s, id) ?? String(id) })))
      if (!made) return
      drop()
      if (made.refused.length) toast(made.refused.join(" "), "warning")
      const g = dataOf(getState().groups)?.find((g) => g.main === made.chat)
      if (g && placeOf(location.pathname)?.page === "new-group") navigate(groupPath(g.id), { replace: true })
    })
  }
  return (
    <>
      <div className="g-new">
        <Place name={name || t("Groups")} size={56} />
        <label className="well focus-ring is-field ch-name">
          <input
            placeholder={t("Name|group")}
            aria-label={t("Name|group")}
            value={f.name}
            readOnly={busy}
            autoComplete="off"
            onChange={(e) => {
              clear()
              put({ name: e.target.value })
            }}
            onKeyDown={onEnter(go)}
          />
        </label>
      </div>
      <Oops>{wrong}</Oops>
      <div>
        <h4>{t("Who")}</h4>
        {late ? <Bones n={4} kind="list" /> : lost ? <Failed why={lost.message} again={() => retry("contacts")} /> : <Finder groups={all} picked={f.pick} onPick={(id) => put({ pick: flip(f.pick, id) })} place={t("Search contacts")} none={t("No contacts to invite yet.")} />}
      </div>
      <Oops>{error}</Oops>
      <footer>
        <small>
          <I of={ChannelMark} size={15} />
          <span>{t("Comes with a General channel. No session listens until you turn it on.")}</span>
        </small>
        <Key look="send" busy={busy} disabled={!name || !!wrong} onClick={go}>
          {t("Make a group|new")}
        </Key>
      </footer>
    </>
  )
}

/** To find a group or make one: a page of its own. */
export function NewGroup({ s, dev }: View): ReactNode {
  const [f, put, drop] = useKept("new-group", FIRST)
  return (
    <div className="make">
      <Tabs
        cls="is-flat"
        label={t("Find or make a group")}
        value={f.tab}
        pick={(tab) => put({ tab })}
        options={[
          ["find", t("Find a group")],
          ["make", t("Make a group|new")],
        ]}
      />
      <Swap k={f.tab} how={dev === "p" ? cut : sideOf("find", "make")} cls="is-make">
        {f.tab === "find" ? <Find s={s} f={f} put={put} /> : <Make s={s} f={f} put={put} drop={drop} />}
      </Swap>
    </div>
  )
}
