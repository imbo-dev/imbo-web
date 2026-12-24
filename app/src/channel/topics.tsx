import { useEffect, useRef, useState } from "react"
import { CircleCheck, MessagesSquare } from "lucide-react"
import type { Conversation } from "@/data/contract"
import { messageOf } from "@/data/layer"
import { closedTopics, dataOf, fileExpired, loadOlder, loadThread, mediaOf, type ThreadKey } from "@/data/store"
import { FileCard } from "@/chat/files"
import { t } from "@/i18n"
import { dayLabel, sameDay, shortDate } from "@/lib/format"
import { groupPath, navigate } from "@/lib/router"
import { B, Bones, Failed, Key, Oops } from "@/ui/bits"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { setUi } from "@/ui/state"
import { Said } from "@/ui/text"

// Beside a channel: the topics opened from it, and the files sent in it (prototype/parts/7-channels.js, screens/d-main.js).

function Part({ name, n, list }: { name: string; n?: number; list: Conversation[] }) {
  if (!list.length) return null
  return (
    <section>
      <h4>
        {name}
        <em>{n}</em>
      </h4>
      {list.map((x) => (
        <B key={x.id} cls={`ended ${x.state === "closed" ? "" : "is-open"}`} onClick={() => navigate(groupPath(x.group!, x.channel, `c:${x.id}`))}>
          <I of={x.state === "closed" ? CircleCheck : MessagesSquare} size={16} />
          <span>
            <b>{x.title || t("Untitled topic")}</b>
            <small>{x.closed?.body ? <Said>{x.closed.body}</Said> : x.messages === 1 ? t("1 message") : t("{n} messages", { n: x.messages ?? 0 })}</small>
          </span>
        </B>
      ))}
    </section>
  )
}

/** The topics opened from a channel: those going on and those wrapped up. */
export const TopicList = (x: View & { c: Conversation }) => <Topics key={x.c.id} {...x} />
function Topics({ s, c }: View & { c: Conversation }) {
  const [done, setDone] = useState<{ topics: Conversation[]; more: boolean }>(), [error, setError] = useState<{ why: string; before?: number }>(), [busy, setBusy] = useState(true)
  const turn = useRef(0), group = c.group!
  const open = dataOf(s.channels[group] ?? { status: "loading" })?.topics.filter((x) => x.channel === c.id && x.state !== "closed") ?? []
  const load = async (before?: number) => {
    const n = ++turn.current
    setBusy(true)
    setError(undefined)
    try {
      const page = await closedTopics(group, c.id, before)
      if (turn.current === n && page) setDone((x) => ({ topics: [...(before && x ? x.topics : []), ...page.topics], more: page.more }))
    } catch (e) {
      if (turn.current === n) setError({ why: messageOf(e), before })
    } finally {
      if (turn.current === n) setBusy(false)
    }
  }
  // One that was wrapped up or opened again changes the other list too.
  const now = open.map((x) => x.id).join()
  useEffect(() => {
    void load()
    return () => void turn.current++
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fetched again only when the open ones change
  }, [now])
  const over = done?.topics.filter((x) => !open.some((y) => y.id === x.id)) ?? []
  return (
    <div className="mems">
      <Part name={t("Open")} n={open.length} list={open} />
      <Part name={t("Wrapped up|list")} n={done?.more ? undefined : over.length} list={over} />
      {error ? (
        <Failed why={error.why} again={() => void load(error.before)} />
      ) : !done ? (
        <Bones kind="list" n={3} />
      ) : done.more ? (
        <Key look="plain" sm busy={busy} onClick={() => void load(over.at(-1)?.id)}>
          {t("Look further back")}
        </Key>
      ) : (
        !open.length && !over.length && <p className="mem-none">{t("No topics yet. Point at a message and press “Open a topic”.")}</p>
      )}
    </div>
  )
}

/** The files sent in a channel, newest first. */
export function FileList({ s, c }: View & { c: Conversation }) {
  const key: ThreadKey = `c:${c.id}`, l = s.threads[key] ?? { status: "loading" }
  if (l.status === "error") return <div className="mems"><Failed why={l.error.message} again={() => void loadThread(key)} /></div>
  if (l.status === "loading") return <Bones kind="list" n={6} />
  const { messages, hasMore, older } = l.data
  const all = messages.toReversed().flatMap((m) => m.files.map((f) => ({ f, id: m.id, at: m.created_at }))), files = all.map((x) => x.f).filter((f) => !fileExpired(f)), since = messages[0] ? shortDate(messages[0].created_at) : ""
  return (
    <div className="mems">
      {all.map(({ f, id, at }, i) => (
        <div key={`${f.id}/${i}`} className="mem-f1">
          {!(i && sameDay(at, all[i - 1].at)) && <h4>{dayLabel(at)}</h4>}
          <FileCard f={f} onOpen={() => setUi({ view: { files, i: files.indexOf(f), at: mediaOf(f) ? { key, id } : undefined } })} />
        </div>
      ))}
      {!all.length && <p className="mem-none">{hasMore ? t("No files since {date}.", { date: since }) : t("No files in this channel yet.")}</p>}
      {hasMore && (
        <div className="mem-more">
          {older === "error" ? <Oops>{t("Couldn't get the earlier messages.")}</Oops> : all.length > 0 && <small>{t("Files since {date}", { date: since })}</small>}
          <Key look="plain" sm busy={older === "loading"} onClick={() => void loadOlder(key)}>
            {t("Look further back")}
          </Key>
        </div>
      )}
    </div>
  )
}
