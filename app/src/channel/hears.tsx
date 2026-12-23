import { conversationOf } from "@/data/store"
import { t } from "@/i18n"
import { Act } from "@/ui/frame"
import type { SheetOf } from "@/ui/props"
import { closeSheet } from "@/ui/state"
import { Members } from "./members"
import { Bring, mateActs } from "./topic"

const Gone = () => <p className="mem-none">{t("It isn't there any more.")}</p>

/** On a phone: who gets what is said in a channel. */
export function Hears({ sheet, ...x }: SheetOf<"hears">) {
  const c = conversationOf(x.s, sheet.id)
  return c ? (
    <div className="sheet-s">
      <Members {...x} c={c} />
    </div>
  ) : (
    <Gone />
  )
}
/** On a phone: a session of mine in a topic or a huddle, once its picture is pressed. */
export function Mate({ s, sheet }: SheetOf<"mate">) {
  const c = conversationOf(s, sheet.id)
  return c ? mateActs(c, sheet.session).map(({ key, run, ...a }) => <Act key={key} {...a} onClick={() => (closeSheet(), run())} />) : <Gone />
}
/** On a phone: who to bring into a topic or a huddle. */
export function Join({ s, dev, sheet }: SheetOf<"join">) {
  const c = conversationOf(s, sheet.id)
  return c ? <Bring s={s} dev={dev} c={c} /> : <Gone />
}
