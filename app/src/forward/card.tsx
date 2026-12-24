import { useContext, type ReactNode } from "react"
import { Forward } from "lucide-react"
import type { Message } from "@/data/contract"
import type { State } from "@/data/store"
import { t } from "@/i18n"
import { B } from "@/ui/bits"
import { I } from "@/ui/icons"
import { openSheet, type Dev } from "@/ui/state"
import { gistOf, inner, Into, whence, whose } from "./said"

/**
 * A chat's record passed on, in the bubble of the message that has it: where it is from, its first three messages, how many
 * there are. Of one in a record only the number is known. `time`: what stands at the end of the bubble.
 */
export function ForwardCard({ m, still, time }: { s: State; m: Message; dev: Dev; still?: boolean; time?: ReactNode }) {
  const into = useContext(Into), { source, count, items } = m.forward!
  const body = (
    <>
      <b>
        <I of={Forward} size={14} />
        {items.length ? t("From {from}", { from: whence(source, true) }) : inner(count)}
      </b>
      {items.length > 0 && (
        <span className={`fwd-l ${count === 1 ? "is-one" : ""}`}>
          {items.slice(0, 3).map((x, i) => (
            <span key={i}>
              <i>{whose(x)}</i>
              {gistOf(x)}
            </span>
          ))}
        </span>
      )}
      {(items.length > 0 || time) && (
        <small>
          {items.length > 0 && <span>{count === 1 ? t("1 message") : t("{n} messages", { n: count })}</span>}
          {time}
        </small>
      )}
    </>
  )
  return still && !into ? (
    <div className="fwd">{body}</div>
  ) : (
    <B cls="fwd" onClick={() => (into ? into(m) : openSheet({ name: "record", message: m }))}>
      {body}
    </B>
  )
}
