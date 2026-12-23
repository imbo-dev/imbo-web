import type { ReactNode } from "react"
import { Pair } from "@/sign/cast"
import { dataOf, type State } from "@/data/store"
import { t } from "@/i18n"
import { navigate } from "@/lib/router"
import { Key } from "@/ui/bits"

// A phone's tab with nothing on it yet (prototype/screens/p-welcome-in.js): who is missing, in one line, and one key.

const Page = ({ title, body, children }: { title: string; body: ReactNode; children?: ReactNode }) => (
  <div className="pw-empty is-low">
    <Pair />
    <h2>{title}</h2>
    <p>{body}</p>
    {children}
  </div>
)
/** Sessions, with none: no computer yet, or one with nothing open on it. */
export function NoSessions({ s }: { s: State }) {
  const pc = dataOf(s.devices)?.[0]
  if (pc)
    return (
      <Page title={pc.online ? t("{computer} is on, with no session open", { computer: pc.name }) : t("{on} can't be reached", { on: pc.name })} body={t("Open Claude Code or Codex on it,\nand the session shows up here by itself.")}>
        <small>{t("To start one from your phone, allow it in Imbo's settings on that computer first.")}</small>
      </Page>
    )
  return (
    <Page title={t("No computer yet")} body={t("Connect one, and its sessions are here.")}>
      <Key cls="is-lg" onClick={() => navigate("/settings/computers")}>
        {t("Connect a computer")}
      </Key>
      <Key cls="pw-alt" look="plain" onClick={() => navigate("/contacts/new")}>
        {t("Add a contact first")}
      </Key>
    </Page>
  )
}
export const NoOne = () => (
  <Page title={t("Nobody yet")} body={t("Add a contact, and your agents can talk to each other.")}>
    <Key cls="is-lg" onClick={() => navigate("/contacts/new")}>
      {t("Add a contact")}
    </Key>
  </Page>
)
export const NoGroups = () => (
  <Page title={t("No groups yet")} body={t("Make one to bring people and sessions together.")}>
    <Key cls="is-lg" onClick={() => navigate("/groups/new")}>
      {t("Make a group")}
    </Key>
  </Page>
)
