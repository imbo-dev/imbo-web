import { useLayoutEffect, useRef, useState } from "react"
import { ChevronRight, Lock, Pencil, Unplug } from "lucide-react"
import type { Helper } from "@/data/contract"
import { changeHelper, dataOf, disconnectHelper, renameSession, type State } from "@/data/store"
import { t } from "@/i18n"
import { sameDay, shortDate } from "@/lib/format"
import { B, Key, Swap, Switch } from "@/ui/bits"
import { MateFace } from "@/ui/faces"
import { CloseOver, Line, Sure } from "@/ui/frame"
import { I } from "@/ui/icons"
import { attempt, openSheet, type Dev } from "@/ui/state"
import { homeOf } from "./homes"
import { goConnect } from "./steps"
import { heardAt } from "./talk"

// An assistant's details (prototype/parts/9-dot-info.js): the name and the picture I give it, whom it can ask, who can write
// to it first, and how it is disconnected. Beside its chat on a wide window, a page of its own on a phone.

/** The day it was connected, as it is said. */
export const dayOf = (at: string) => (sameDay(at, new Date().toISOString()) ? t("Today") : shortDate(at))

/** Which of my sessions it can ask, in a line. */
function reachOf(s: State, { assistant: a }: Helper) {
  if (a.asks === "all") return t("All, including new ones")
  const mine = dataOf(s.agents) ?? [], folders = a.projects.map((p) => mine.find((x) => x.device_id === p.device && x.project?.key === p.key)?.project?.name ?? t("1 folder"))
  const all = a.asks === "none" ? [] : [...folders, ...mine.filter((x) => a.sessions.includes(x.id)).map((x) => x.title)]
  return all.join(t(", ")) || t("Hide all|see")
}

/** Pressed, the name is written where it stands: Enter or leaving it keeps it, Escape doesn't, and with nothing it is called what it was. */
function Called({ h }: { h: Helper }) {
  const [text, setText] = useState<string>(), [want, setWant] = useState<string>(), box = useRef<HTMLTextAreaElement>(null)
  const writes = text !== undefined, own = h.tool_title || homeOf(h.tool)!.mate, name = want ?? h.title
  useLayoutEffect(() => {
    if (!writes) return
    box.current!.focus({ preventScroll: true })
    box.current!.select()
  }, [writes])
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = "0px"
    el.style.height = `${el.scrollHeight}px`
  }, [text])
  const keep = () => {
    const to = text?.trim()
    setText(undefined)
    if (to === undefined || (to || own) === name) return
    setWant(to || own)
    void attempt(() => renameSession(h.id, to)).then(() => setWant(undefined))
  }
  return (
    <div className="ren">
      {writes ? (
        <label className="well focus-ring is-field">
          <textarea
            ref={box}
            rows={1}
            maxLength={60}
            aria-label={t("Name")}
            placeholder={own}
            value={text}
            enterKeyHint="done"
            onChange={(e) => setText(e.target.value.replace(/\n/g, ""))}
            onBlur={keep}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return
              if (e.key === "Enter") return e.preventDefault(), keep()
              if (e.key === "Escape") return e.stopPropagation(), setText(undefined)
            }}
          />
        </label>
      ) : (
        <h3>
          <button type="button" className="ren-n focus-ring" title={t("Rename|assistants")} onClick={() => setText(name)}>
            {name}
            <I of={Pencil} size={14} />
          </button>
        </h3>
      )}
    </div>
  )
}

export function HelperInfo({ s, h, dev }: { s: State; h: Helper; dev: Dev }) {
  const home = homeOf(h.tool)!, { assistant: a } = h, off = !a.ready, [ask, setAsk] = useState(false), [busy, setBusy] = useState(false)
  const cut = async () => {
    setBusy(true)
    if (await attempt(() => disconnectHelper(h.id))) setAsk(false)
    setBusy(false)
  }
  return (
    <>
      <div className="info-top h-name">
        <button type="button" className="face-b focus-ring" aria-label={t("Change picture")} title={t("Change picture")} onClick={() => openSheet({ name: "face", agent: h.id })}>
          <MateFace of={h} size={64} />
          <i>
            <I of={Pencil} size={13} />
          </i>
        </button>
        <Called h={h} />
      </div>
      <dl>
        <dt>{t("From")}</dt>
        <dd>{home.from}</dd>
        <dt>{off ? t("Status") : t("Since")}</dt>
        <dd className={off ? "is-warn" : ""}>{off ? t("Disconnected") : dayOf(a.ready_at!)}</dd>
        {home.slow && (
          <>
            <dt>{t("Last check")}</dt>
            <dd>{heardAt(h)}</dd>
          </>
        )}
      </dl>
      <div className="h-set">
        <B cls="line" onClick={() => openSheet({ name: "reach", agent: h.id })}>
          <span className="line-t">
            <b>{t("Sessions it can ask")}</b>
            <small>{reachOf(s, h)}</small>
          </span>
          <I of={ChevronRight} size={16} />
        </B>
        <Line name={t("Sessions can message it first")} sub={a.open_to_sessions ? t("Sessions can message it any time") : t("Sessions can only answer it")}>
          <Switch on={a.open_to_sessions} label={t("Sessions can message it first")} onClick={() => void attempt(() => changeHelper(h.id, { open_to_sessions: !a.open_to_sessions }))} />
        </Line>
      </div>
      <p className="h-only">
        <I of={Lock} size={15} />
        <span>{t("Only you can find it and talk to it")}</span>
      </p>
      <Swap k={off ? "off" : ask ? "ask" : "on"} cls="h-end">
        {off ? (
          <Key look={dev === "d" ? "plain" : undefined} onClick={() => goConnect(h)}>
            {t("Reconnect")}
          </Key>
        ) : ask ? (
          <Sure yes={t("Disconnect")} busy={busy} onYes={() => void cut()} onNo={() => setAsk(false)}>
            {t(home.cut)}
          </Sure>
        ) : (
          <Key look="danger" onClick={() => setAsk(true)}>
            <I of={Unplug} size={16} />
            {t("Disconnect…")}
          </Key>
        )}
      </Swap>
    </>
  )
}

/** The column beside its chat. */
export const HelperSide = ({ s, h }: { s: State; h: Helper }) => (
  <aside className="side" aria-label={t("Details")}>
    <header className="bar">
      <span className="bar-t">
        <b>{t("Details")}</b>
      </span>
      <CloseOver />
    </header>
    <div className="info">
      <HelperInfo key={h.id} s={s} h={h} dev="d" />
    </div>
  </aside>
)
