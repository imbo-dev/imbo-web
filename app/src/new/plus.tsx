import { MessagesSquare, SquareTerminal, UserPlus, Users } from "lucide-react"
import { t } from "@/i18n"
import { navigate } from "@/lib/router"
import { Act } from "@/ui/frame"
import { I } from "@/ui/icons"
import { closeSheet, openSheet } from "@/ui/state"

const to = (path: string) => () => (closeSheet(), navigate(path))

/** On a phone: what can be started. */
export const Plus = () => (
  <>
    <Act icon={<I of={SquareTerminal} size={22} />} name={t("New session")} sub={t("Open one on a computer of yours and give it work")} onClick={() => openSheet({ name: "new-session" })} />
    <Act icon={<I of={MessagesSquare} size={22} />} name={t("Start a huddle")} sub={t("A few sessions and people, gone once it's settled")} onClick={() => openSheet({ name: "temp" })} />
    <Act icon={<I of={Users} size={22} />} name={t("Add a group")} sub={t("Find someone's, or make your own")} onClick={to("/groups/new")} />
    <Act icon={<I of={UserPlus} size={22} />} name={t("Add a contact")} sub={t("With their account ID or email")} onClick={to("/contacts/new")} />
  </>
)
