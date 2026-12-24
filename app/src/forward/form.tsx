import { useMemo, useRef, useState } from "react"
import { Forward } from "lucide-react"
import { pickedIn } from "@/chat/pick"
import { isHere, subjectOf, subOf } from "@/chat/subject"
import type { Conversation, Forwarded, Message, MyAgent } from "@/data/contract"
import { ApiError, messageOf } from "@/data/layer"
import { addressOf, chatsShown, conversationTitle, dataOf, forwardTo, isBlocked, type State, type ThreadKey } from "@/data/store"
import { t } from "@/i18n"
import { Bones, Done, Key, Oops, useTry } from "@/ui/bits"
import { Avatar, TalkFace, Tile } from "@/ui/faces"
import { Finder, flip, folders, type Choice, type Part, type Rows } from "@/ui/finder"
import { useDirty } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { doneWith, toast, unpick } from "@/ui/state"
import { ForwardCard } from "./card"
import { recordOf } from "./said"

/** How many chats it goes to at once, and how many of those last used stand first. */
const PLACES = 10
const LATE = 4
/** How long the tick is looked at. */
const LINGER = 900

type To = { to: string } | { session: string }
type Spot = Choice & { to: To; at: string }
/** Everywhere it can go but the chat it is from (prototype/parts/9-share.js): those last used, and all in two cells. */
function placesIn(s: State, from: ThreadKey): Part[] {
  const chats = chatsShown(s), home = chats.find((c) => `c:${c.id}` === from)
  const talk = (c: Conversation, sub: string): Spot => ({ id: `c:${c.id}`, name: conversationTitle(c), sub, face: (size) => <TalkFace s={s} c={c} size={size} />, to: { to: addressOf(s, c) }, at: c.last?.created_at ?? "" })
  const on = new Set(dataOf(s.agents)?.filter((a) => a.online).map((a) => `a:${a.id}`))
  const inside = (dataOf(s.groups) ?? []).map((g) => [g, dataOf(s.channels[g.id] ?? { status: "loading" })] as const)
  const session = (a: MyAgent): Spot => ({ id: `a:${a.id}`, name: a.title, sub: a.project?.name ?? a.device_name ?? undefined, face: (size) => <Tile of={a} tool={a.tool} size={size} off={!a.online} />, to: { session: a.id }, at: a.last_message_at ?? "" })
  const sessions = folders(s, session, () => true) as [string, Spot[], string][]
  const all: [string, Spot[]][] = [
    [
      t("People"),
      (dataOf(s.contacts) ?? [])
        .filter((p) => p.active && !isBlocked(s, p.id))
        .map((p) => ({ id: `p:${p.id}`, name: p.name, face: (size) => <Avatar name={p.name} src={p.avatar_url} size={size} />, to: { to: String(p.id) }, at: chats.find((c) => c.peer?.id === p.id)?.last?.created_at ?? "" })),
    ],
    [t("Channels"), inside.flatMap(([g, d]) => d?.channels.filter((c) => !c.archived).map((c) => talk(c, g.name)) ?? [])],
    [
      t("Topics and huddles"),
      [...inside.flatMap(([, d]) => d?.topics.filter((c) => c.joined && c.state !== "closed").map((c) => talk(c, subOf(s, c))) ?? []), ...chats.filter((c) => c.kind === "temp").map((c) => talk(c, t("Huddle")))],
    ],
  ]
  const here = home?.peer ? `p:${home.peer.id}` : from
  const but = <T extends [string, Spot[], ...string[]]>(l: T[]) => l.map(([name, rows, ...at]) => [name, rows.filter((x) => x.id !== here), ...at] as T).filter(([, rows]) => rows.length)
  const mine = but(sessions).map(([name, l, at]): [string, Spot[], string] => [name, l.toSorted((a, b) => Number(on.has(b.id)) - Number(on.has(a.id))), at]), rest = but(all)
  const late = [...mine, ...rest].flatMap(([, l]) => l).filter((x) => x.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, LATE)
  return [
    { id: "late", name: t("Recent"), groups: [["", late]] },
    { id: "sessions", name: t("Sessions"), groups: mine },
    { id: "rest", name: t("Chats|pick"), groups: rest },
  ]
}

/** Why it didn't get to one of them. */
function whyNot(e: NonNullable<Forwarded[number]["error"]>) {
  switch (e.type) {
    case "/errors/recipient-not-found":
      return t("This chat is gone")
    case "/errors/not-contact":
      return t("Add them as a contact first")
    case "/errors/blocked":
      return t("They can't receive your messages")
    case "/errors/recipient-inactive":
      return t("Their account is inactive, so they can't receive messages")
    case "/errors/rate-limited":
      return t("Too fast. Wait a moment, then try again.")
  }
  return messageOf(new ApiError(e.status, e.type, e.detail ?? e.title))
}

/** Passes the messages picked in a chat on to others, as one record with a line of mine under it. */
export function ForwardForm({ s, dev, sheet }: SheetOf<"forward">) {
  const { key } = sheet, sub = subjectOf(s, key), ids = sheet.ids.filter((id) => id > 0)
  const [picked, setPicked] = useState<string[]>([]), [text, setText] = useState("")
  const [missed, setMissed] = useState<{ id: string; name: string; why: string }[]>([]), [done, setDone] = useState(false)
  const { error, busy, run, clear } = useTry()
  // Each place keeps its number for another try, so none gets it twice.
  const cids = useRef<{ [place: string]: string }>({})
  useDirty(!done && (picked.length > 0 || !!text.trim()))
  // Once a list is there it stays as it is: what comes in meanwhile moves nothing under the pointer.
  const groupsIn = Object.values(s.channels).filter((l) => l?.status === "ready").length
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const places = useMemo(() => placesIn(s, key), [key, s.agents.status, s.contacts.status, s.conversations.status, s.groups.status, groupsIn])
  const spots = places.flatMap((p) => p.groups).flatMap(([, l]) => l as Spot[]), full = picked.length >= PLACES
  const parts = full ? places.map((p) => ({ ...p, groups: p.groups.map(([name, l, at]): Rows => [name, l.map((x) => (picked.includes(x.id) ? x : { ...x, off: t("Up to {n} at a time", { n: PLACES }) })), at]) })) : places
  const messages = isHere(sub) ? pickedIn(s, key, ids, sub.c?.root === undefined ? undefined : s.roots[sub.c.root]) : []

  const go = () => {
    if (!picked.length || busy || done) return
    void run(async () => {
      const to = picked.flatMap((id) => spots.find((x) => x.id === id) ?? [])
      const got = await forwardTo(ids, text.trim(), to.map((x) => x.to), to.map((x) => (cids.current[x.id] ??= crypto.randomUUID())))
      if (!got) return
      const left = to.flatMap(({ id, name }) => {
        const e = got.find((r) => r.client_msg_id === cids.current[id])?.error
        return e ? [{ id, name, why: whyNot(e) }] : []
      })
      setMissed(left)
      // Only those are tried again.
      if (left.length) return setPicked(left.map((x) => x.id))
      setDone(true)
      toast(to.length === 1 ? t("Forwarded to “{name}”", { name: to[0].name }) : t("Forwarded to {n} chats", { n: to.length }), "success")
      setTimeout(() => {
        doneWith(sheet)
        unpick()
      }, LINGER)
    })
  }
  return (
    <div className="make is-fwd">
      {s.agents.status === "loading" || s.contacts.status === "loading" || s.conversations.status === "loading" ? (
        <Bones kind="list" n={5} />
      ) : (
        <Finder parts={parts} picked={picked} onPick={(id) => (clear(), setPicked(flip(picked, id)))} place={t("Search sessions, people, channels")} none={t("Nowhere to forward to yet.")} />
      )}
      {isHere(sub) && messages.length > 0 && <ForwardCard still s={s} m={{ forward: { ...recordOf(s, sub, messages), count: ids.length } } as Message} dev={dev} />}
      <Oops>{error}</Oops>
      {missed.map((x) => (
        <Oops key={x.id}>{t("Not sent to “{name}”: {why}", { name: x.name, why: x.why })}</Oops>
      ))}
      <footer>
        <label className="well focus-ring is-field">
          <input
            placeholder={t("Add a note")}
            aria-label={t("Add a note")}
            value={text}
            autoComplete="off"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) return
              e.preventDefault()
              go()
            }}
          />
        </label>
        <Key look="send" busy={busy} disabled={!picked.length} onClick={go}>
          <Done on={done} icon={<I of={Forward} size={16} />} text={t("Forward")} done={t("Done")} />
        </Key>
      </footer>
    </div>
  )
}
