import { useEffect, useRef, useState } from "react"
import { CircleAlert, Plus } from "lucide-react"
import { ApiError, messageOf } from "@/data/layer"
import { canBring, conversationOf, conversationTitle, dataOf, groupOf, listenAll, pullIn, retry } from "@/data/store"
import { t } from "@/i18n"
import { Head } from "@/sign/cast"
import { Bones, Failed, Fold, Key } from "@/ui/bits"
import { choices, Finder, flip, split } from "@/ui/finder"
import { useDirty } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { closeSheet, doneWith, openSheet, toast } from "@/ui/state"

// Bringing sessions into a channel, or sessions and people into a topic or a huddle (prototype/parts/9-pull-in.js,
// RULE-PICK-002): several at once. Those that don't get in stay in the window, with whose computer it is and why.

export const bringTitle = ({ s, sheet }: SheetOf<"bring">) => {
  const c = conversationOf(s, sheet.id)
  return c?.kind === "channel" ? t("Bring sessions into {name}", { name: conversationTitle(c) }) : t("Who to bring in")
}

/** `of`: which of the picked ones it is about. */
type Line = { of: string[]; why: string }

export function BringForm({ s, dev, sheet }: SheetOf<"bring">) {
  const c = conversationOf(s, sheet.id), ch = c?.kind === "channel", g = c?.group === undefined ? undefined : groupOf(s, c.group)
  const [picked, setPicked] = useState<string[]>([]), [busy, setBusy] = useState(false)
  const [bad, setBad] = useState<{ got: number; of: number; lines: Line[] }>({ got: 0, of: 0, lines: [] }), [told, setTold] = useState(false)
  useDirty(picked.length > 0)
  const on = useRef(true)
  useEffect(() => {
    on.current = true
    return () => void (on.current = false)
  }, [])
  if (!c || !canBring(s, c)) return <p className="mem-none">{t("It isn't there any more.")}</p>
  // A topic of a channel that only some of the group see takes only those.
  const home = c.channel === undefined ? undefined : conversationOf(s, c.channel)
  const lists = ch ? (["agents"] as const) : c.group === undefined ? (["agents", "contacts"] as const) : (["agents", "groups"] as const)
  const lost = lists.find((k) => s[k].status === "error"), l = lost && s[lost]
  if (l?.status === "error") return <Failed why={l.error.message} again={() => retry(lost!)} />
  if (lists.some((k) => s[k].status === "loading")) return <Bones kind="list" n={6} />

  const here = new Set([...(ch ? (c.listening ?? []) : (c.sessions ?? []).map((x) => x.id)).map((x) => `s:${x}`), ...(c.people ?? []).map((x) => `p:${x.id}`)])
  const parts = choices(s, { topic: ch ? undefined : c, only: ch ? "mine" : undefined, off: (id) => (here.has(id) ? (ch ? t("Listening|already") : t("Already here")) : undefined) })
  const names = new Map(parts.flatMap((p) => p.groups).flatMap(([, rows]) => rows).map((x) => [x.id, x.name]))
  // One that came in meanwhile, from elsewhere, isn't brought in again.
  const going = picked.filter((id) => !here.has(id)), n = going.length
  const lines = bad.lines.filter((x) => x.of.some((id) => picked.includes(id)))

  const whyNot = (id: string, e: unknown) => {
    if (!(e instanceof ApiError) || e.type !== "/errors/session-outdated") return messageOf(e)
    const where = dataOf(s.agents)?.find((a) => `s:${a.id}` === id)?.device_name ?? t("their computer")
    return ch ? t("Imbo on {where} is too old for channels. Update it, then try again.", { where }) : t("Imbo on {where} is too old for topics and huddles. Update it, then try again.", { where })
  }
  /** Those that didn't get in, by why. A channel takes them one by one; a topic or a huddle all of them or none. */
  const send = async () => {
    const { sessions, accounts } = split(going)
    const all: [string, unknown][] = []
    if (ch) for (const [id, e] of await listenAll(c.id, sessions)) all.push([`s:${id}`, e])
    else
      try {
        await pullIn(c.id, accounts, sessions)
      } catch (e) {
        const which = e instanceof ApiError && e.sessions?.length ? e.sessions.map((x) => `s:${x}`) : undefined
        if (!which) return [{ of: going, why: messageOf(e) }]
        for (const id of which) all.push([id, e])
      }
    const by = new Map<string, string[]>()
    for (const [id, e] of all) by.set(whyNot(id, e), [...(by.get(whyNot(id, e)) ?? []), id])
    return [...by].map(([why, of]): Line => ({ of, why }))
  }
  const go = async () => {
    if (!n || busy) return
    setBusy(true)
    setTold(false)
    const left = await send(), out = ch ? left.flatMap((x) => x.of) : left.length ? going : []
    if (!out.length) {
      doneWith(sheet)
      if (ch) toast(n === 1 ? t("1 session now listening") : t("{n} sessions now listening", { n }), "success")
      return
    }
    if (!on.current) return toast(left[0].why)
    setBusy(false)
    setPicked((was) => was.filter((id) => !going.includes(id) || out.includes(id)))
    setBad({ got: n - out.length, of: out.length, lines: left })
    setTold(true)
  }
  if (!parts.some((p) => p.groups.some(([, rows]) => rows.length)))
    return (
      <div className="bring is-none">
        <Head who="w" face="open" size={96} />
        <b>{t("No session of yours is open")}</b>
        <p>{t("Open one on your computer, then bring it in.")}</p>
        <Key look="send" onClick={() => openSheet({ name: "new-session" })}>
          <I of={Plus} size={16} w={2.25} />
          {t("New session")}
        </Key>
      </div>
    )
  return (
    <div className="bring">
      <Finder
        parts={parts}
        picked={picked}
        onPick={(id) => busy || setPicked(flip(picked, id))}
        first={sheet.q}
        place={ch ? t("Search your sessions") : t("Search sessions or people")}
        miss={ch ? t("Others bring in their own sessions.") : home?.viewers ? t("Only people who can see “{name}” and their sessions can come in here.", { name: conversationTitle(home) }) : g ? t("Only people and sessions from {name} can come in.", { name: g.name }) : ""}
      />
      <Fold open={told && lines.length > 0}>
        <div className="bring-bad notice is-error" role="alert">
          <I of={CircleAlert} size={18} />
          <div>
            <b>{bad.got ? t("{n} got in, {m} didn't", { n: bad.got, m: bad.of }) : t("{n} didn't get in", { n: bad.of })}</b>
            {(lines.length ? lines : bad.lines).map((x) => (
              <p key={x.why}>
                <strong>{x.of.map((id) => names.get(id)).filter(Boolean).join(t(", "))}</strong>
                {x.why}
              </p>
            ))}
            {!ch && bad.lines.flatMap((x) => x.of).length < bad.of && <p>{t("Leave out the ones named here and the rest can come in.")}</p>}
          </div>
        </div>
      </Fold>
      <footer>
        <small>{ch ? t("Once in, a session gets everything said here.") : t("Once in, they can read what's above.")}</small>
        {dev === "d" && (
          <Key look="plain" onClick={closeSheet}>
            {t("Cancel|bring")}
          </Key>
        )}
        <Key look="send" cls="bring-go" busy={busy} disabled={!n} onClick={() => void go()}>
          {n ? t("Bring in {n}", { n }) : t("Bring in")}
        </Key>
      </footer>
    </div>
  )
}
