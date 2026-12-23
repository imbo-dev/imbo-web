import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { Check, ChevronDown, CircleCheck, LogOut, Plus, RotateCcw, SquareTerminal } from "lucide-react"
import type { Conversation, TopicDraft } from "@/data/contract"
import { askDraft, conversationTitle, dataOf, dropDraft, iRun, isMe, nameOf, nowOf, onForget, openDraft, pullIn, reopen, retry, takeOut, wrapUp, type State } from "@/data/store"
import type { Subject } from "@/chat/subject"
import { t } from "@/i18n"
import { toolName } from "@/lib/format"
import { goUp, navigate, parentOf, sessionPath } from "@/lib/router"
import { whyOf } from "@/lib/why"
import { B, Bones, Failed, Key, Oops, useTry } from "@/ui/bits"
import { Member, Tile } from "@/ui/faces"
import { choices, Finder, split } from "@/ui/finder"
import { Item, Menu } from "@/ui/frame"
import { I } from "@/ui/icons"
import { Text } from "@/ui/text"
import type { View } from "@/ui/props"
import { attempt, closeMenu, closeSheet, getUi, openSheet, setUi, toggleMenu, type Dev } from "@/ui/state"
import { KeepIn } from "./menu"

// A topic, and a huddle (prototype/parts/6-compose.js): who is in it, and what came of it, sent back to its channel.

/** Those in it, and I or whoever runs the group: they wrap a topic up and open it again. */
const mayEnd = (s: State, { c, group }: Subject) => !!c && (!!c.joined || (!!group && iRun(s, group)))

// ── Who is in it ─────────────────────────────────────────────────────────────

/** Whoever can still be brought in: one press does it. */
export function Bring({ s, dev, c }: { s: State; dev: Dev; c: Conversation }) {
  const [busy, setBusy] = useState<string>(), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (dev === "d") box.current!.querySelector("input")?.focus()
  }, [dev])
  const lists = c.group === undefined ? (["agents", "contacts"] as const) : (["agents", "groups"] as const)
  const bad = lists.find((k) => s[k].status === "error"), l = bad && s[bad]
  const skip = [...(c.sessions ?? []).map((x) => `s:${x.id}`), ...(c.people ?? []).map((x) => `p:${x.id}`)]
  const pull = async (id: string) => {
    const { accounts, sessions } = split([id])
    setBusy(id)
    if (await attempt(() => pullIn(c.id, accounts, sessions))) void (dev === "p" ? closeSheet() : closeMenu())
    setBusy(undefined)
  }
  return (
    <div ref={box}>
      {l?.status === "error" ? (
        <Failed why={l.error.message} again={() => retry(bad!)} />
      ) : lists.some((k) => s[k].status === "loading") ? (
        <Bones kind="list" n={4} />
      ) : (
        <Finder groups={choices(s, { group: c.group, skip })} busy={busy} place={dev === "p" ? t("Search sessions or people") : t("Who to bring in")} onPick={(id) => void pull(id)} />
      )}
    </div>
  )
}

/** What can be done with a session of mine that is in it. */
export const mateActs = (c: Conversation, session: string) => [
  { key: "go", icon: <I of={SquareTerminal} size={18} />, name: t("Go to this session"), run: () => navigate(sessionPath(session)) },
  { key: "out", icon: <I of={LogOut} size={18} />, name: c.kind === "topic" ? t("Take it out of the topic") : t("Take it out of the huddle"), run: () => void attempt(() => takeOut(c.id, session)), red: true },
]

/** Over what is said in a topic or a huddle: who is in it, and the key that brings in more. */
export function TopicHead({ s, u, dev, sub }: View & { sub: Subject }) {
  const c = sub.c!, name = `bring:${c.id}`, label = t("Bring in people or sessions"), mine = dataOf(s.agents) ?? []
  // The list scrolls, so what a name opens hangs from the bar around it, under that name.
  const [spot, setSpot] = useState({ left: 0, top: 0 })
  const all = [
    ...(c.people ?? []).map((x) => ({ key: `p:${x.id}`, says: x.name, label: isMe(s, x.id) ? t("You") : x.name, busy: false, own: undefined, of: { account: x.id, name: x.name, avatar_url: x.avatar_url } })),
    ...(c.sessions ?? []).map((x) => {
      const own = mine.find((a) => a.id === x.id), whose = isMe(s, x.account_id) ? undefined : nameOf(s, x.account_id)
      return { key: x.id, says: whose ? `${x.title} · ${whose}` : x.title, label: x.title, busy: !!own && nowOf(s, own) === "busy", own: own?.id, of: { session: x.id, name: x.title, avatar: x.avatar, tool: x.tool } }
    }),
  ]
  const can = c.id > 0 && c.state !== "closed" && !sub.channel?.archived
  if (!all.length && !can) return null
  if (dev === "p")
    return (
      <div className="t-who is-phone" role="group" aria-label={all.map((x) => x.says).join(t(", "))}>
        {all.map((x) =>
          can && x.own ? (
            <B key={x.key} cls="t-own" aria-label={x.says} onClick={() => openSheet({ name: "mate", id: c.id, session: x.own! })}>
              <Member s={s} of={x.of} size={30} busy={x.busy} />
            </B>
          ) : (
            <Member key={x.key} s={s} of={x.of} size={30} busy={x.busy} />
          ),
        )}
        {can && (
          <B cls="t-add" aria-label={label} onClick={() => openSheet({ name: "join", id: c.id })}>
            <I of={Plus} size={18} />
          </B>
        )}
      </div>
    )
  return (
    <div className="t-who" data-grow={all.length}>
      <div className="t-list">
        {all.map((x) => {
          const who = (
            <>
              <Member s={s} of={x.of} size={24} />
              <span>{x.label}</span>
            </>
          )
          if (!can || !x.own)
            return (
              <span key={x.key} className="t-p" title={x.says}>
                {who}
              </span>
            )
          const menu = `mate:${c.id}:${x.own}`
          return (
            <span key={x.key} className="has-menu">
              <button type="button" className="t-p state-layer focus-ring" title={x.says} aria-expanded={u.menu?.name === menu} onClick={(e) => (setSpot({ left: e.currentTarget.offsetLeft, top: e.currentTarget.offsetTop - e.currentTarget.closest(".t-list")!.scrollTop + 32 }), toggleMenu(menu))}>
                {who}
              </button>
              <Menu name={menu} label={x.says} style={spot}>
                {mateActs(c, x.own).map(({ key, run, ...a }) => (
                  <Item key={key} {...a} onClick={run} />
                ))}
              </Menu>
            </span>
          )
        })}
      </div>
      {can && (
        <span className="has-menu">
          <B cls="t-add" title={label} aria-label={label} aria-expanded={u.menu?.name === name} onClick={() => toggleMenu(name)}>
            <I of={Plus} size={16} />
          </B>
          <Menu name={name} label={label} cls="is-find">
            <Bring s={s} dev={dev} c={c} />
          </Menu>
        </span>
      )}
    </div>
  )
}

/** In the header of a huddle: makes a channel of it. */
export const KeepKey = ({ s, u, dev, sub }: View & { sub: Subject }) => (
  <span className="has-menu">
    <Key look="plain" sm aria-expanded={u.menu?.name === "keep"} onClick={() => toggleMenu("keep")}>
      {t("Make it a channel")}
    </Key>
    <Menu name="keep" label={t("Make it a channel")} cls="is-names" style={{ right: 4, top: 38 }}>
      <KeepIn s={s} dev={dev} c={sub.c!} />
    </Menu>
  </span>
)

// ── Wrapping it up ───────────────────────────────────────────────────────────

/** What was written so far, by topic: the box can be closed, and another topic's opened, without losing it. */
const kept = new Map<number, string>()
const write = (id: number, text: string) => {
  kept.set(id, text)
  setUi({ wrap: { id, text } })
}
const away = (id: number) => getUi().wrap?.id === id && setUi({ wrap: null })

/** Whether the header of a topic has one of the keys below: only for who may, and not in an archived channel. */
export const mayWrap = (s: State, sub: Subject) => sub.c!.id > 0 && !sub.channel?.archived && mayEnd(s, sub)

/** In the header of a topic: wraps it up, or opens it again. */
export function WrapKey({ s, u, dev, sub }: View & { sub: Subject }) {
  const c = sub.c!, on = u.wrap?.id === c.id, [busy, setBusy] = useState(false)
  if (!mayWrap(s, sub)) return null
  if (c.state === "closed")
    return (
      <Key look="plain" sm busy={busy} onClick={() => (setBusy(true), void attempt(() => reopen(c.id)).then(() => setBusy(false)))}>
        {dev === "d" && <I of={RotateCcw} size={15} />}
        {t("Reopen")}
      </Key>
    )
  return (
    <Key look="plain" sm aria-expanded={on} onClick={() => (on ? away(c.id) : (write(c.id, kept.get(c.id) ?? ""), void openDraft(c.id)))}>
      {dev === "d" && <I of={Check} size={15} />}
      {t("Wrap up")}
    </Key>
  )
}

type Draft = NonNullable<TopicDraft["draft"]>
/** Why there is no draft; the tool's own words come after. */
const failed = ({ reason, session }: Draft) => {
  const tool = toolName(session.tool)
  switch (reason) {
    case "lost":
      return t("The computer went offline before the draft was done.")
    case "slow":
      return t("It took over two minutes, so it was stopped.")
    case "quota":
      return t("{tool} is out of quota.", { tool })
    case "signed_out":
      return t("{tool} isn't signed in on that computer.", { tool })
    case "plan":
      return t("The plan {tool} uses doesn't allow drafting for you.", { tool })
    default:
      return t("Couldn't write it")
  }
}
const CANNOT = { offline: "Offline", outdated: "Imbo there needs an update", tool: "Can't draft yet" } as const

/** Drafts that went into the box once. */
const used = new Set<string>()
onForget(() => (kept.clear(), used.clear()))
const TALL = 200

/** What came of it: written by me, or drafted by a session of mine that is in it, and sent by me either way. */
function Wrap({ s, u, dev, sub, text }: View & { sub: Subject; text: string }) {
  const id = sub.c!.id, to = sub.channel ? conversationTitle(sub.channel) : ""
  const { draft, sessions = [] } = s.topicDrafts[id] ?? {}, writing = draft?.state === "writing"
  const by = sessions.find((x) => x.id === draft?.session.id && !x.cannot) ?? sessions.find((x) => !x.cannot)
  const sending = useTry(), drafting = useTry(), area = useRef<HTMLTextAreaElement>(null)
  // The draft goes in by itself only where nothing is written yet.
  useEffect(() => {
    if (draft?.state !== "ready" || used.has(draft.id) || text.trim()) return
    used.add(draft.id)
    write(id, draft.body)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it comes in
  }, [draft?.id, draft?.state])
  useLayoutEffect(() => {
    const el = area.current!
    el.style.height = "auto"
    el.style.height = `${Math.min(TALL, el.scrollHeight)}px`
  }, [text])
  const ask = (x: { id: string }) => (closeMenu(), void drafting.run(() => askDraft(id, x.id)))
  const send = async () => {
    const path = location.pathname, body = text.trim()
    if (!body) return
    await sending.run(async () => {
      if (!(await wrapUp(id, body))) return
      kept.delete(id)
      away(id)
      if (location.pathname === path) goUp(parentOf(path))
    })
  }
  const who = draft && { name: draft.session.title, tool: toolName(draft.session.tool) }
  const from = !who ? "" : draft!.read === 1 ? t("Drafted by “{name}” with {tool}, from 1 message", who) : t("Drafted by “{name}” with {tool}, from {n} messages", { ...who, n: draft!.read })
  const says: ReactNode =
    draft && who ? (
      writing ? (
        <>
          <span className="pr-m is-working">
            <i />
            <i />
            <i />
          </span>
          <span>{t("“{name}” is writing with {tool}", who)}</span>
        </>
      ) : draft.state === "ready" ? (
        <>
          <span>{draft.left_out > 0 ? t("{from}. The earliest {m} didn't fit", { from, m: draft.left_out }) : from}</span>
          {!!text.trim() && !used.has(draft.id) && (
            <button type="button" className="link focus-ring" onClick={() => (used.add(draft.id), write(id, draft.body))}>
              {t("Use the draft")}
            </button>
          )}
        </>
      ) : (
        <span className="is-warn" title={draft.detail && whyOf(draft.detail)}>
          {draft.detail ? t("{who}: {text}", { who: failed(draft).replace(/[.。]$/, ""), text: whyOf(draft.detail) }) : failed(draft)}
        </span>
      )
    ) : (
      t("Once it's sent, the topic is put away")
    )
  return (
    <div className="t-wrap is-in">
      <header>
        <b>{t("Wrap up|topic")}</b>
        {writing ? (
          <Key look="plain" sm busy={drafting.busy} onClick={() => void drafting.run(() => dropDraft(id))}>
            {t("Stop")}
          </Key>
        ) : (
          by && (
            <span className="has-menu t-by">
              {draft?.state === "ready" && draft.newer > 0 && <small>{draft.newer === 1 ? t("1 message since") : t("{n} messages since", { n: draft.newer })}</small>}
              <Key look="plain" sm busy={drafting.busy} title={by.title} onClick={() => ask(by)}>
                {draft ? draft.state === "ready" ? t("Rewrite") : t("Try again") : <span>{t("Ask “{name}” to draft", { name: by.title })}</span>}
              </Key>
              {sessions.length > 1 && (
                <Key look="plain" sm icon aria-label={t("Pick another session to draft")} title={t("Pick another session to draft")} aria-expanded={u.menu?.name === "drafter"} onClick={() => toggleMenu("drafter")}>
                  <I of={ChevronDown} size={15} />
                </Key>
              )}
              <Menu name="drafter" label={t("Which session writes it")} cls="is-names">
                <h4>{t("Which session writes it")}</h4>
                {sessions.map((x) => (
                  <B key={x.id} disabled={!!x.cannot} onClick={() => ask(x)}>
                    <Tile of={x} tool={x.tool} size={24} />
                    <span>{x.title}</span>
                    {x.cannot && <small>{t(CANNOT[x.cannot])}</small>}
                  </B>
                ))}
              </Menu>
            </span>
          )
        )}
      </header>
      <label className="well focus-ring is-field" data-grow="">
        <textarea
          ref={area}
          rows={2}
          autoFocus={dev === "d"}
          aria-label={t("What came of it")}
          placeholder={t("What was decided, in a sentence or two")}
          value={text}
          maxLength={32_000}
          onChange={(e) => write(id, e.target.value)}
          onKeyDown={(e) => {
            // Safari ends the composing before it says so.
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229 || matchMedia("(pointer: coarse)").matches) return
            e.preventDefault()
            void send()
          }}
        />
      </label>
      <small key={draft?.state}>{says}</small>
      <Oops>{sending.error ?? drafting.error}</Oops>
      <div>
        <Key look="plain" sm onClick={() => away(id)}>
          {t("Keep talking")}
        </Key>
        <Key look="send" sm busy={sending.busy} disabled={!text.trim()} title={`# ${to}`} onClick={() => void send()}>
          <span>{t("Send to # {to}", { to })}</span>
        </Key>
      </div>
    </div>
  )
}

/** What came of it, once it is over. */
const Ended = ({ c }: { c: Conversation }) => (
  <div className="t-done notice is-success">
    <I of={CircleCheck} size={18} />
    <span>
      <b>{t("Wrapped up")}</b>
      <Text body={c.closed?.body ?? ""} />
    </span>
  </div>
)

/** What stands in place of the box: what came of it while that is written, or once it is wrapped up. */
export function topicDock(x: View & { sub: Subject }): { k: string; node: ReactNode } | undefined {
  const { u, sub } = x, c = sub.c
  if (c?.kind !== "topic" || c.id < 0) return undefined
  if (c.state === "closed") return { k: "done", node: <Ended c={c} /> }
  return u.wrap?.id === c.id ? { k: "wrap", node: <Wrap {...x} text={u.wrap.text} /> } : undefined
}
