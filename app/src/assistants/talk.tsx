import { useEffect, useState } from "react"
import { ChevronRight, Clock, Unplug } from "lucide-react"
import type { Helper, Message } from "@/data/contract"
import { dataOf, nowOf, type State } from "@/data/store"
import { currentLang, t } from "@/i18n"
import { charsOf, widthOf } from "@/lib/chars"
import { clock, dateTime, sameDay } from "@/lib/format"
import { plain } from "@/lib/markdown"
import { navigate, sessionPath } from "@/lib/router"
import { B, Key } from "@/ui/bits"
import { MateFace, Tile } from "@/ui/faces"
import { I } from "@/ui/icons"
import { Said } from "@/ui/text"
import { homeOf } from "./homes"
import { goConnect, mayAsk, sentOf, type Sent } from "./steps"

// What a chat with an assistant has that no other has (prototype/parts/3-dot.js): under the last thing I said how far it got, at
// the foot why nothing comes, whom it asked for me, and what stands there before anything was said.

/** Where a name has one line and no room of its own to be cut in. */
export function brief(name: string) {
  let wide = 0
  const all = charsOf(name), i = all.findIndex((x) => (wide += widthOf(x)) > 24)
  return i < 0 ? name : `${all.slice(0, i).join("")}…`
}

/** What became of `own`, the last thing I said to it (`sentOf`), as time goes by. */
export function useSent(h: Helper | undefined, own: Message | undefined, messages: Message[] | undefined): Sent | undefined {
  const its = h && own ? messages?.filter((m) => m.id > own.id && m.from.agent?.id === h.id && (!m.to || m.to.tool === "terminal")) : undefined
  const answered = !!its?.some((m) => !m.quote || m.quote.id >= own!.id), [, tick] = useState(0)
  const { is, next } = h && own ? sentOf(h, own, { answered, some: !!its?.length }, Date.now()) : {}
  useEffect(() => {
    if (next === undefined) return
    const id = setTimeout(() => tick((n) => n + 1), next - Date.now() + 20)
    return () => clearTimeout(id)
  }, [next])
  return is
}

/** When it last looked, with the day when that isn't today. */
export function heardAt({ assistant: a }: Helper) {
  const at = (a.heard_at ?? a.ready_at)!
  return sameDay(at, new Date().toISOString()) ? clock(at) : dateTime(at)
}
/** Told of one, it comes at once; one that can't be told only gets it as it looks, so nothing says that it got there. */
function sentLine(h: Helper, is: "there" | "long" | "undelivered") {
  if (is === "undelivered") return t("Not delivered")
  if (!homeOf(h.tool)!.slow) return is === "there" ? t("Delivered") : t("Delivered. We'll notify you when it replies.")
  return is === "there" ? t("Sent. It checks once an hour") : t("Last checked at {time}. We'll notify you when it replies.", { time: heardAt(h) })
}
const Dots = () => (
  <span className="typing is-in" role="status" aria-label={t("Replying")}>
    <i />
    <i />
    <i />
  </span>
)
/** Under it. The room is there from when it is said, first for how far it got, then for the dots: what is over it moves up once. `low`: something came after it already. */
export const SentLine = ({ h, is, low }: { h: Helper; is?: Sent; low: boolean }) => (
  <div className={`sent ${low ? "is-low" : ""}`} data-flip="" role="status">
    {is === "typing" ? (
      <Dots />
    ) : (
      (is === "there" || is === "long" || is === "undelivered") && (
        <small key={is} className="is-in">
          {sentLine(h, is)}
        </small>
      )
    )}
  </div>
)

/** Which of them stands at the foot. */
export const footOf = (h: Helper, is: Sent | undefined, last: boolean) => (!h.assistant.ready ? "gone" : is === "typing" ? (last ? undefined : "works") : is === "late" || is === "held" ? "late" : undefined)
/** At the foot: that it is answering though something came after, that it takes too long and what may be why, or that it is gone. */
export function HelperFoot({ h, is, last }: { h: Helper; is?: Sent; last: boolean }) {
  const home = homeOf(h.tool)!, name = brief(h.title), at = footOf(h, is, last)
  if (at === "gone")
    return (
      <div key="gone" className="halt notice is-warning is-mate is-in" data-flip="">
        <I of={Unplug} size={18} />
        <span>
          <b>{t("Disconnected")}</b>
          {[h.assistant.gone === "silent" && t(home.lost), t("Messages you send now are kept and delivered once you reconnect.")].filter(Boolean).join(currentLang() === "en" ? " " : "")}
        </span>
        <Key sm onClick={() => goConnect(h)}>
          {t("Reconnect")}
        </Key>
      </div>
    )
  if (at === "works")
    return (
      <div key="works" className="working" data-flip="">
        <Dots />
      </div>
    )
  if (!at) return null
  return (
    <div key="late" className="halt notice is-mate is-in" data-flip="">
      <I of={Clock} size={18} />
      <span>
        <b>{is === "held" ? t("{name} has seen this but hasn't replied", { name }) : home.slow ? t("{name} hasn't checked yet", { name }) : t("{name} hasn't read this yet", { name })}</b>
        {is === "held" ? t("The reply may be waiting for your approval in {name}.", { name: home.app }) : t(home.late, { time: heardAt(h) })}
      </span>
      {home.web && (
        <Key look="plain" sm onClick={() => void window.open(home.web!.chat, "_blank", "noopener")}>
          {t("Open ChatGPT")}
        </Key>
      )}
    </div>
  )
}

/** What it said to one of my sessions, in its own chat (`it`): that isn't said to me. */
export const askedOf = (m: Message, it?: string) => (it && m.from.agent?.id === it && homeOf(m.from.agent.tool) && m.to && m.to.id !== it && m.to.tool !== "terminal" ? m.to : undefined)
/** Whom it told what; whether that asks or passes something on can't be told. Pressed, it goes to that session. */
export const Asked = ({ m, to }: { m: Message; to: NonNullable<Message["to"]> }) => (
  <button type="button" className="stub is-asked state-layer focus-ring" onClick={() => navigate(sessionPath(to.id))}>
    <Tile of={to} tool={to.tool} size={28} />
    <span className="stub-main">
      <b>{t("Sent to “{name}”", { name: to.title })}</b>
      <small>
        <Said>{plain(m.body)}</Said>
      </small>
    </span>
    <I of={ChevronRight} size={16} />
  </button>
)

/** Before anything was said: who it is, what it can do for me, and two things to begin with, which go into the box (`fill`). */
export function HelperHush({ s, h, fill }: { s: State; h: Helper; fill: (text: string) => void }) {
  const [first, second] = homeOf(h.tool)!.hush, waits = dataOf(s.agents)?.find((a) => a.unread > 0 && nowOf(s, a) !== "off" && mayAsk(h, a))
  const tries = [t("What needs my attention today?"), ...(waits ? [t("Ask “{name}” how it's going", { name: waits.title })] : [])]
  return (
    <div className="hush is-mate">
      <MateFace of={h} size={72} />
      <h2>{t("{name} is connected", { name: h.title })}</h2>
      <p>
        <span>{t(first)}</span>
        {currentLang() === "en" && " "}
        <span>{t(second)}</span>
      </p>
      <div>
        {tries.map((x) => (
          <B key={x} cls="chip" onClick={() => fill(x)}>
            {x}
          </B>
        ))}
      </div>
    </div>
  )
}
