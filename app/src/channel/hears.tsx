import { conversationOf } from "@/data/store"
import { t } from "@/i18n"
import type { SheetOf } from "@/ui/props"
import { Members } from "./members"
import { Bring } from "./topic"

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
/** On a phone: who to bring into a topic or a huddle. */
export function Join({ s, dev, sheet }: SheetOf<"join">) {
  const c = conversationOf(s, sheet.id)
  return c ? <Bring s={s} dev={dev} c={c} /> : <Gone />
}
