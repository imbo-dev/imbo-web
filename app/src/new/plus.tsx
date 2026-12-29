import { MessagesSquare, UserPlus, Users } from "lucide-react"
import { t } from "@/i18n"
import { navigate } from "@/lib/router"
import { Act } from "@/ui/frame"
import { I, SessionIcon } from "@/ui/icons"
import { closeSheet, openSheet } from "@/ui/state"

const to = (path: string) => () => (closeSheet(), navigate(path))

/** On a phone: what can be started. */
export const Plus = () => (
  <>
    <Act icon={<I of={SessionIcon} size={22} />} name={t("New session")} sub={t("Start jobs on desktop")} onClick={() => openSheet({ name: "new-session" })} />
    <Act icon={<I of={MessagesSquare} size={22} />} name={t("New huddle")} sub={t("Hides when idle")} onClick={() => openSheet({ name: "temp" })} />
    <Act icon={<I of={Users} size={22} />} name={t("Add group")} sub={t("Find or create a group")} onClick={to("/groups/new")} />
    <Act icon={<I of={UserPlus} size={22} />} name={t("Add a contact")} sub={t("Account ID or email")} onClick={to("/contacts/new")} />
  </>
)
