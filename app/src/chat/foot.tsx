import { CircleCheck, Laptop, Unplug, type LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import type { Message, MyAgent } from "@/data/contract"
import { cutOff, nowOf, type State } from "@/data/store"
import { t } from "@/i18n"
import { eventOf } from "@/lib/events"
import { toolName, within } from "@/lib/format"
import { doingOf } from "@/lib/session-line"
import { askedThere } from "@/lib/there"
import { whyOf } from "@/lib/why"
import { I } from "@/ui/icons"
import { Text } from "@/ui/text"

// What stands between messages, or after the last one: what happened, how a topic ended, what the session is doing and
// what keeps it from going on.

const Told = ({ icon, title, tone = "warning", cls = "halt", children }: { icon: LucideIcon; title: string; tone?: "warning" | "success" | "plain"; cls?: string; children?: ReactNode }) => (
  <div className={`${cls} notice ${tone === "plain" ? "" : `is-${tone} `}is-in`} data-flip="">
    <I of={icon} size={18} />
    <span>
      <b>{title}</b>
      {children}
    </span>
  </div>
)
export { Told }

export function EventLine({ s, m }: { s: State; m: Message }) {
  const e = eventOf(s, m)
  return e ? (
    <div className="sys" data-flip="">
      <I of={e.icon} size={14} />
      <span>{e.text}</span>
    </div>
  ) : null
}
/** In a channel, what came of a topic. */
export const EndCard = ({ m }: { m: Message }) => (
  <Told icon={CircleCheck} tone="success" cls="end" title={t("{title}, wrapped up", { title: m.closes?.title || t("Topic") })}>
    <Text body={m.body} />
  </Told>
)

export const Typing = ({ children }: { children?: ReactNode }) => (
  <div className="working is-in" data-flip="" role="status">
    <span className="typing">
      <i />
      <i />
      <i />
    </span>
    <small>{children}</small>
  </div>
)

/** It isn't open, which is nothing out of the ordinary; not that its computer can't be reached. */
export const closed = (s: State, x: MyAgent) => nowOf(s, x) === "off" && x.wake?.state !== "failed" && (!!x.wakeable || !cutOff(s, x))

/** After the last message of a session: the dots and what it's doing; or that it can't go on, and why. `bare`: there is none, and that it's closed is said in the middle. */
export function Working({ s, x, bare }: { s: State; x: MyAgent; bare: boolean }) {
  const now = nowOf(s, x), on = x.device_name ?? t("its computer")
  if (now === "busy" || now === "opening") return <Typing key="works">{now === "opening" ? t("Opening on {on}", { on }) : doingOf(s, x)}</Typing>
  // The card it waits on says so itself.
  if (now === "stuck" && askedThere(x, s.asks)) return null
  if (now === "stuck")
    return (
      <Told key="stuck" icon={Laptop} title={t("Waiting for you at the computer")}>
        {x.stuck_on === "login" ? t("Go to {on} and sign in to {tool} again, then it goes on.", { on, tool: toolName(x.tool) }) : t("Go to {on} and answer it, then it goes on.", { on })}
      </Told>
    )
  if (now !== "off") return null
  if (x.wake?.state === "failed") {
    const why = x.wake.detail && whyOf(x.wake.detail), kept = t("What you say now is kept, and it gets it once it's open again.")
    return (
      <Told key="failed" icon={Unplug} title={t("Couldn't open it on {on}", { on })}>
        {why ? `${why}${why.endsWith("。") ? "" : " "}${kept}` : kept}
      </Told>
    )
  }
  if (closed(s, x))
    return bare ? null : (
      <Told key="closed" tone="plain" icon={Laptop} title={t("It's closed")}>
        {x.wakeable ? t("Message it and it opens on that computer.") : t("Messages wait until it's open again.")}
      </Told>
    )
  return (
    <Told key="lost" icon={Unplug} title={t("{on} can't be reached", { on })}>
      {x.last_online_at
        ? t("Last online {at}. It may be asleep or offline. What you say now arrives as soon as it's back.", { at: within(x.last_online_at) })
        : t("It may be asleep or offline. What you say now arrives as soon as it's back.")}
    </Told>
  )
}
