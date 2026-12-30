import { useEffect, useState, type ReactNode } from "react"
import { CircleStop, Pencil } from "lucide-react"
import type { Conversation, MyAgent } from "@/data/contract"
import { conversationTitle, cutOff, dataOf, nowOf, retryChannels, type State } from "@/data/store"
import { t } from "@/i18n"
import { ago, toolName } from "@/lib/format"
import { runsOn } from "@/lib/model"
import { navigate, setPath, talkPath } from "@/lib/router"
import { doingOf, waitLine } from "@/lib/session-line"
import { Bones, CopyKey, Failed, Fold, Ghost, Key } from "@/ui/bits"
import { TalkFace, Tile } from "@/ui/faces"
import { CloseOver, Line } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { getUi, openSheet, setUi } from "@/ui/state"
import { Ending } from "./end"
import { ModelKey } from "./model"

/** What it is doing, or waits for. */
function nowLine(s: State, x: MyAgent) {
  const wait = waitLine(s, x)
  if (wait && wait.tone !== "said") return wait.text
  const now = nowOf(s, x)
  if (now === "busy" || now === "asks") return doingOf(s, x)
  if (now === "opening") return t("Opening")
  if (now === "off") return x.wakeable ? t("Closed") : x.last_online_at ? t("Seen {ago}", { ago: ago(x.last_online_at) }) : t("Offline")
  return now === "idle" ? t("Idle") : t("Online")
}

const LOADING = { status: "loading" } as const
/** The channels and huddles that reach it, with the name of the group each is in. */
function hearsIn(s: State, id: string) {
  const all: { c: Conversation; group?: string }[] = []
  const holds = (c: Conversation) => !!c.sessions?.some((x) => x.id === id)
  for (const g of dataOf(s.groups) ?? [])
    for (const c of dataOf(s.channels[g.id] ?? LOADING)?.channels ?? []) if (!c.archived && c.listening?.includes(id)) all.push({ c, group: g.name })
  for (const c of dataOf(s.conversations) ?? []) if (c.kind === "temp" && holds(c)) all.push({ c })
  return all
}
/** So many show at once; the rest unfolds. */
const FIRST = 5
function Hears({ s, x }: { s: State; x: MyAgent }) {
  const [more, setMore] = useState(false)
  const all = hearsIn(s, x.id), groups = dataOf(s.groups) ?? []
  const lost = groups.filter((g) => s.channels[g.id]?.status === "error"), coming = s.groups.status === "loading" || groups.some((g) => (s.channels[g.id] ?? LOADING).status === "loading")
  const row = ({ c, group }: (typeof all)[number]) => {
    const name = conversationTitle(c)
    return <Line key={c.id} low flip={`h${c.id}`} face={<TalkFace s={s} c={c} size={28} />} name={<span title={name}>{name}</span>} sub={group ?? t("Huddle")} onClick={() => navigate(talkPath(c))} go />
  }
  return (
    <section className="info-in">
      <h4>{t("Listening in")}</h4>
      {all.slice(0, FIRST).map(row)}
      {all.length > FIRST && (
        <>
          <Fold open={more}>{all.slice(FIRST).map(row)}</Fold>
          <button type="button" className="link focus-ring" aria-expanded={more} onClick={() => setMore(!more)}>
            {more ? t("Show less") : t("Show all {n}", { n: all.length })}
          </button>
        </>
      )}
      {lost.length > 0 ? (
        <Failed why={t("Some groups failed to load")} again={() => lost.forEach((g) => void retryChannels(g.id))} />
      ) : coming ? (
        !all.length && <Bones n={2} kind="list" />
      ) : (
        !all.length && <p className="mem-none">{t("No channels or huddles")}</p>
      )}
    </section>
  )
}

/** The column beside a session: its tool, computer and folder, and how it is ended. */
export function Info({ s, u, x }: View & { x: MyAgent }): ReactNode {
  // Another session is open now: it isn't the one that was asked about.
  useEffect(() => {
    const { ending } = getUi()
    if (ending && ending !== x.id) setUi({ ending: null })
  }, [x.id])
  const now = nowOf(s, x), device = dataOf(s.devices)?.find((d) => d.id === x.device_id), on = x.device_name ?? device?.name
  const { job } = x
  return (
    <aside className="side" aria-label={t("Session details")}>
      <header className="bar">
        <span className="bar-t">
          <b>{t("Session details")}</b>
        </span>
        <CloseOver />
      </header>
      <div className="info">
        <div className="info-top">
          <button type="button" className="face-b focus-ring" aria-label={t("Change picture")} title={t("Change picture")} onClick={() => openSheet({ name: "face", agent: x.id })}>
            <Tile of={x} tool={x.tool} size={64} busy={now === "busy"} off={now === "off" && !cutOff(s, x)} />
            <i>
              <I of={Pencil} size={13} />
            </i>
          </button>
          <h3>
            {x.title}
            <Ghost xs label={t("Rename")} onClick={() => openSheet({ name: "rename", agent: x.id })}>
              <I of={Pencil} size={14} />
            </Ghost>
          </h3>
        </div>
        <dl>
          <dt>{t("Status")}</dt>
          <dd>{nowLine(s, x)}</dd>
          <dt>{t("Tool")}</dt>
          <dd>{toolName(x.tool)}</dd>
          {runsOn(s, x) && (
            <>
              <dt>{t("Model")}</dt>
              <dd>
                <ModelKey x={x} name="model-info" cls="md-v" />
              </dd>
            </>
          )}
          {on && (
            <>
              <dt>{t("Computer")}</dt>
              <dd>
                {on}
                {device?.online === false && <small className="is-warn">{t("Offline")}</small>}
              </dd>
            </>
          )}
          <dt>{t("Folder")}</dt>
          <dd className="num">{x.project?.name ?? t("No folder")}</dd>
          <dt>{t("ID")}</dt>
          <dd className="num info-id">
            {x.short_id}
            <CopyKey label={t("Copy ID")} text={x.short_id} />
          </dd>
          {job && (
            <>
              <dt>{t("Assigned by")}</dt>
              <dd>
                <button type="button" className="link focus-ring" onClick={() => navigate(setPath("programs", job.program, job.id))}>
                  {s.programs.find((p) => p.id === job.program)?.name ?? t("View job")}
                </button>
              </dd>
            </>
          )}
        </dl>
        <Hears key={x.id} s={s} x={x} />
        {x.online &&
          (u.ending === x.id ? (
            <Ending key={`end:${x.id}`} x={x} onClose={() => setUi({ ending: null })} />
          ) : (
            <Key look="danger" onClick={() => setUi({ ending: x.id })}>
              <I of={CircleStop} size={16} />
              {t("End session…")}
            </Key>
          ))}
      </div>
    </aside>
  )
}
