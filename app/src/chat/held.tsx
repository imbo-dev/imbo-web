import { Fragment, useEffect, useRef, useState } from "react"
import { SquareDashedText } from "lucide-react"
import { whoOf } from "@/data/store"
import { t } from "@/i18n"
import { wordsIn } from "@/lib/part"
import { Key } from "@/ui/bits"
import { Act } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { closeSheet, openSheet } from "@/ui/state"
import { Said, Text } from "@/ui/text"
import { actsOf, asMessage, gist, reply, type Does } from "./message"
import { isHere, shutOf, subjectOf } from "./subject"

/** Whether it can be answered where it is: not in a chat that is over, nor the one a topic was opened from. */
function answers(s: SheetOf<"message">["s"], { key, message: m }: Pick<SheetOf<"message">["sheet"], "key" | "message">) {
  const sub = subjectOf(s, key), here = isHere(sub) ? sub : undefined
  return !!here && !shutOf(s, here) && !here.opening && here.c?.state !== "closed" && here.c?.root !== m.id
}

/** On a phone, what a message that was held can have done to it, under the start of it. */
export function MessageSheet({ s, sheet }: SheetOf<"message">) {
  const { key, message: m } = sheet
  const out = s.outbox[key]?.find((o) => asMessage(s, key, o).id === m.id), all = actsOf(s, key, m, { out, size: 20 })
  const sub = subjectOf(s, key), here = isHere(sub) ? sub : undefined
  const topics = m.conversation.kind === "channel" && key === `c:${m.conversation.id}` && (!!m.topic || !here?.c?.archived)
  const can: (keyof typeof all)[] = out ? ["copy", "drop"] : [...(answers(s, sheet) ? ["re" as const] : []), ...(topics ? ["topic" as const] : []), ...(m.body ? ["copy" as const] : []), "pick"]
  return (
    <>
      <div className="pressed">
        <b>{whoOf(s, m)}</b>
        <span>
          <Said>{gist(m)}</Said>
        </span>
      </div>
      {can.map((x) => {
        const a: Does = all[x]
        return (
          <Fragment key={x}>
            <Act icon={a.icon} name={a.label} red={a.red} onClick={() => (a.stays ? setTimeout(closeSheet, 800) : closeSheet(), a.run())} />
            {x === "copy" && !out && <Act icon={<I of={SquareDashedText} size={20} />} name={t("Select text")} onClick={() => openSheet({ ...sheet, name: "part" })} />}
          </Fragment>
        )
      })}
    </>
  )
}

/** Its text to select in, on a phone; what is selected can be answered by itself. */
export function PartForm({ s, sheet }: SheetOf<"part">) {
  const { key, message: m } = sheet, box = useRef<HTMLDivElement>(null), pressing = useRef(false), [part, setPart] = useState("")
  useEffect(() => {
    const el = box.current!, sel = getSelection()!
    // A finger on the key takes the selection away before the key is pressed.
    const on = () => pressing.current || setPart(sel.rangeCount && el.contains(sel.anchorNode) && el.contains(sel.focusNode) ? wordsIn(sel).trim() : "")
    document.addEventListener("selectionchange", on)
    return () => {
      document.removeEventListener("selectionchange", on)
      sel.removeAllRanges()
    }
  }, [])
  const press = (on: boolean) => () => void (pressing.current = on)
  return (
    <div className="part">
      <div ref={box} className="part-t is-text">
        <Text body={m.body} names={m.mentions.flatMap((x) => x.name || [])} />
      </div>
      {answers(s, sheet) && (
        <Key look="send" disabled={!part} onPointerDown={press(true)} onPointerUp={() => setTimeout(press(false), 300)} onPointerCancel={press(false)} onClick={() => (closeSheet(), reply(s, key, m, part))}>
          {t("Reply to selection")}
        </Key>
      )}
    </div>
  )
}
