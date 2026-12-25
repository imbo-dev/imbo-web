import { useEffect, useRef, useState, type ReactNode } from "react"
import { Archive, AtSign, Bell, BellOff, Lock, LogOut, Pencil, Plus, RotateCcw, Search } from "lucide-react"
import type { Conversation, Group } from "@/data/contract"
import { canBring, changeChannel, conversationOf, conversationTitle, dataOf, groupOf, iRun, isMe, leaveConversation, renameTopic, setChatPrefs, takesViewers, tempToChannel, type State } from "@/data/store"
import { t } from "@/i18n"
import { goUp, groupPath, navigate, parentOf, placeOf } from "@/lib/router"
import { seek } from "@/chat/pick"
import { chatActs } from "@/shell/lists"
import { Copied, Key, Oops, Spin, Swap, useTry } from "@/ui/bits"
import { Place } from "@/ui/faces"
import { Act, Item, On, Sure } from "@/ui/frame"
import { ChannelMark, I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { attempt, closeMenu, closeSheet, copy, openSheet, toast, type Dev } from "@/ui/state"

// What can be done with a channel, a topic or a huddle (prototype/parts/9-groups.js): a menu, or a sheet on a phone. What
// has to be asked about or filled in takes the place of the lines.

const shut = (dev: Dev) => void (dev === "p" ? closeSheet() : closeMenu())
type EntryProps = { dev: Dev; icon: ReactNode; name: string; red?: boolean; end?: ReactNode; checked?: boolean; disabled?: boolean; stays?: boolean; onClick: () => void }
const Entry = ({ dev, stays, onClick, ...x }: EntryProps) => (dev === "p" ? <Act {...x} onClick={() => (stays || closeSheet(), onClick())} /> : <Item {...x} stays={stays} onClick={onClick} />)

/** Off the list for everyone in the group. The one that is open gives way to the group's first channel, on a phone to the list. */
export async function archive(s: State, c: Conversation, dev: Dev) {
  await changeChannel(c.id, { archived: true })
  const main = dataOf(s.channels[c.group!] ?? { status: "loading" })?.channels.find((x) => x.main)
  if (placeOf(location.pathname)?.key === `c:${c.id}`) {
    if (dev === "d" && main) navigate(groupPath(c.group!, main.id))
    else goUp(groupPath(c.group!))
  }
  toast(t("# {name} is archived.", { name: conversationTitle(c) }), "success", { name: t("Undo"), run: () => void attempt(() => changeChannel(c.id, { archived: false })) })
}

/** The groups a huddle can go into as a channel: those I run, with everyone of the huddle in them. */
export function KeepIn({ s, dev, c }: { s: State; dev: Dev; c: Conversation }) {
  const [busy, setBusy] = useState<number>(), [only, setOnly] = useState(false)
  const mine = dataOf(s.groups)?.filter((g) => iRun(s, g)) ?? []
  const into = async (g: Group) => {
    setBusy(g.id)
    await attempt(async () => {
      const viewers = only ? (c.people ?? []).flatMap((p) => (isMe(s, p.id) ? [] : p.id)) : undefined
      if (!(await tempToChannel(c.id, g.id, [...conversationTitle(c)].slice(0, 40).join(""), viewers))) return
      shut(dev)
      navigate(groupPath(g.id, c.id))
    })
    setBusy(undefined)
  }
  return (
    <>
      <h4 className="c-h">{t("Which group")}</h4>
      {mine.map((g) => {
        const all = !c.people?.some((p) => !g.members.some((m) => m.id === p.id))
        return (
          <Entry
            key={g.id}
            dev={dev}
            icon={<Place name={g.name} src={g.avatar_url} size={24} />}
            name={g.name}
            // Never for everyone when it was to be for these alone.
            disabled={!all || busy !== undefined || (only && !takesViewers(s, g.id))}
            end={busy === g.id ? <Spin size={16} /> : !all && <small>{t("Someone isn't in it")}</small>}
            stays
            onClick={() => void into(g)}
          />
        )
      })}
      <Entry dev={dev} icon={<I of={Plus} size={18} />} name={t("New group")} onClick={() => navigate("/groups/new")} />
      {mine.some((g) => takesViewers(s, g.id)) && (
        <>
          <hr />
          <Entry dev={dev} icon={<I of={Lock} size={18} />} name={t("Only for the people here")} checked={only} disabled={busy !== undefined} stays onClick={() => setOnly(!only)} />
        </>
      )}
    </>
  )
}

type Step = "archive" | "leave" | "rename" | "keep"
const RINGS = [
  ["mentions", AtSign, "Only when I'm mentioned"],
  ["all", Bell, "Every message"],
  ["none", BellOff, "Mute"],
] as const

/** What can be done with a channel, a topic or a huddle: lines of a menu, or of a sheet on a phone. */
export function ChannelMenu({ s, dev, id }: View & { id: number }) {
  const c = conversationOf(s, id), [step, setStep] = useState<Step>(), box = useRef<HTMLDivElement>(null)
  const [title, setTitle] = useState(c?.title ?? ""), { error, busy, run, clear } = useTry()
  useEffect(() => {
    const at = step && box.current!.querySelector(".swap-i")
    if (at) (at.querySelector<HTMLElement>("input, .ask-b button:last-child") ?? at.querySelector<HTMLElement>("button:not(:disabled)"))?.focus()
  }, [step])
  if (!c) return <p className="mem-none">{t("It isn't there any more.")}</p>
  const { kind } = c, g = c.group === undefined ? undefined : groupOf(s, c.group), runs = !!g && iRun(s, g)
  const key = `c:${c.id}` as const, at = placeOf(location.pathname), open = (at?.topic ?? at?.key) === key
  const name = conversationTitle(c), here = kind === "temp" || !!c.joined, home = c.channel === undefined ? undefined : conversationOf(s, c.channel)
  const unread = chatActs(c).find((x) => x.key === "unread")!, to = c.to ?? `c${c.id}`
  const size = dev === "p" ? 20 : 18, icon = (of: typeof Bell) => <I of={of} size={size} />
  const back = () => (clear(), setStep(undefined))
  /** Done, it closes; refused, it says why where it was asked. */
  const go = (f: () => Promise<unknown>) => void run(f).then((ok) => ok && shut(dev))
  const rename = () => title.trim() && go(() => renameTopic(id, title.trim()))
  const leave = () =>
    go(async () => {
      if ((await leaveConversation(id)) && open) goUp(parentOf(location.pathname))
    })
  const lines = (
    <>
      {kind === "channel" && canBring(s, c) && (
        <>
          <Entry dev={dev} icon={icon(Plus)} name={t("Bring in sessions…")} onClick={() => openSheet({ name: "bring", id })} />
          <hr />
        </>
      )}
      {(kind === "channel" ? !c.archived : here) && (
        <>
          {dev === "d" && <h4>{t("Notify me")}</h4>}
          {RINGS.map(([how, of, says]) => (
            <Entry key={how} dev={dev} icon={icon(of)} name={t(says)} end={c.notify === how && <On />} stays={dev === "p"} onClick={() => void attempt(() => setChatPrefs(id, { notify: how }))} />
          ))}
          {g?.muted && <small className="c-note">{t("The whole group is muted. This counts once it's unmuted.")}</small>}
          <hr />
          <Entry dev={dev} icon={icon(unread.icon)} name={unread.name} onClick={unread.run} />
        </>
      )}
      {dev === "p" && open && <Entry dev={dev} icon={icon(Search)} name={t("Search here")} onClick={() => seek(key)} />}
      <Entry dev={dev} icon={<Copied k={to} size={size} />} name={t("Copy ID")} stays onClick={() => void copy(to, to).then((ok) => ok || toast(t("Couldn't copy it")))} />
      {kind === "channel" && runs && (
        <>
          <hr />
          <Entry dev={dev} icon={icon(Pencil)} name={t("Edit channel…")} onClick={() => openSheet({ name: "channel", group: g.id, id })} />
          {!c.main && takesViewers(s, g.id) && <Entry dev={dev} icon={icon(Lock)} name={t("Visible to…")} onClick={() => openSheet({ name: "channel", group: g.id, id, seen: "alone" })} />}
          {c.archived ? (
            <Entry dev={dev} icon={icon(RotateCcw)} name={t("Restore channel")} onClick={() => void attempt(() => changeChannel(id, { archived: false }))} />
          ) : (
            !c.main && <Entry dev={dev} icon={icon(Archive)} name={t("Archive channel")} stays onClick={() => setStep("archive")} />
          )}
        </>
      )}
      {kind !== "channel" && (here || runs) && <hr />}
      {kind === "topic" && (here || runs) && !home?.archived && <Entry dev={dev} icon={icon(Pencil)} name={t("Rename…")} stays onClick={() => setStep("rename")} />}
      {kind === "temp" && <Entry dev={dev} icon={icon(ChannelMark)} name={t("Make it a channel")} stays onClick={() => setStep("keep")} />}
      {kind !== "channel" && here && <Entry dev={dev} icon={icon(LogOut)} name={t("Leave…")} red stays onClick={() => setStep("leave")} />}
    </>
  )
  return (
    <div ref={box}>
      <Swap k={step ?? "all"} how={(from) => (from === "all" ? "next" : "prev")}>
        {step === "archive" ? (
          <Sure yes={t("Archive channel")} danger={false} busy={busy} onYes={() => go(() => archive(s, c, dev))} onNo={back}>
            <p>{t("Archive # {name}? Nothing more can be said there. What was said stays, and it can be restored any time.", { name })}</p>
            <Oops>{error}</Oops>
          </Sure>
        ) : step === "leave" ? (
          <Sure yes={t("Leave")} busy={busy} onYes={leave} onNo={back}>
            <p>{kind === "topic" ? t("Leave this topic? Your sessions leave with you. You're back in it when someone mentions you.") : t("Leave “{name}”? Your sessions leave with you. To come back, someone in it has to bring you in.", { name })}</p>
            <Oops>{error}</Oops>
          </Sure>
        ) : step === "rename" ? (
          <div className="c-name">
            <label className="well focus-ring is-field">
              <input aria-label={t("Topic title")} value={title} maxLength={80} autoComplete="off" onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && rename()} />
            </label>
            <Oops>{error}</Oops>
            <div className="ask-b">
              <Key sm busy={busy} disabled={!title.trim()} onClick={rename}>
                {t("Save")}
              </Key>
              <Key look="plain" sm onClick={back}>
                {t("Cancel")}
              </Key>
            </div>
          </div>
        ) : step === "keep" ? (
          <KeepIn s={s} dev={dev} c={c} />
        ) : (
          lines
        )}
      </Swap>
    </div>
  )
}
