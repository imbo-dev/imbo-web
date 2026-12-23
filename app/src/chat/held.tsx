import { Fragment, useState } from "react"
import { SquareDashedText } from "lucide-react"
import { whoOf } from "@/data/store"
import { t } from "@/i18n"
import { Copied } from "@/ui/bits"
import { Act } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { closeSheet } from "@/ui/state"
import { actsOf, asMessage, gist, type Does } from "./message"
import { isHere, shutOf, subjectOf } from "./subject"

/** On a phone, what a message that was held can have done to it, under the start of it. */
export function MessageSheet({ s, sheet }: SheetOf<"message">) {
  const { key, message: m } = sheet, [whole, setWhole] = useState(false)
  const out = s.outbox[key]?.find((o) => asMessage(s, key, o).id === m.id), all = actsOf(s, key, m, { out, size: 20 })
  const sub = subjectOf(s, key), here = isHere(sub) ? sub : undefined, says = !!here && !shutOf(s, here) && !here.opening && here.c?.state !== "closed"
  const topics = m.conversation.kind === "channel" && key === `c:${m.conversation.id}` && (!!m.topic || !here?.c?.archived)
  if (whole)
    return (
      <div className="is-in">
        <div className="pressed is-text is-whole">{m.body}</div>
        <Act icon={<Copied k={m} size={20} />} name={t("Copy")} onClick={() => (all.copy.run(), setTimeout(closeSheet, 800))} />
      </div>
    )
  const can: (keyof typeof all)[] = out ? ["copy", "drop"] : [...(says ? ["re" as const] : []), ...(topics ? ["topic" as const] : []), "up", ...(m.body ? ["copy" as const] : []), "pick"]
  return (
    <>
      <div className="pressed">
        <b>{whoOf(s, m)}</b>
        <span>{gist(m)}</span>
      </div>
      {can.map((x) => {
        const a: Does = all[x]
        return (
          <Fragment key={x}>
            <Act icon={a.icon} name={a.label} red={a.red} onClick={() => (a.stays ? setTimeout(closeSheet, 800) : closeSheet(), a.run())} />
            {x === "copy" && !out && <Act icon={<I of={SquareDashedText} size={20} />} name={t("Select text")} onClick={() => setWhole(true)} />}
          </Fragment>
        )
      })}
    </>
  )
}
