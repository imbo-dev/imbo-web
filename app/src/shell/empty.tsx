import type { ReactNode } from "react"
import { Cast, Pair, Stills, type Aim } from "@/sign/cast"
import { Laptop } from "@/sign/laptop"
import { Lines } from "@/sign/parts"
import { dataOf, type State } from "@/data/store"
import { t } from "@/i18n"
import { navigate } from "@/lib/router"
import { B, Key } from "@/ui/bits"
import { fillIn } from "@/ui/frame"

// A phone's tab with nothing on it yet (prototype/screens/p-welcome-in.js): who is missing, in one line, and one key.

const Page = ({ title, body, pic, children }: { title: string; body: ReactNode; pic?: ReactNode; children?: ReactNode }) => (
  <div className={`pw-empty ${pic ? "" : "is-low"}`}>
    {pic ?? <Pair />}
    <h2>{title}</h2>
    <p>{body}</p>
    {children}
  </div>
)
/** The white one beside the computer the ink one lives on, which is asleep until that is reached. */
function Home({ on }: { on: boolean }) {
  const aim: Aim = { w: { x: 52, y: 134, r: 37, look: "other" }, k: { x: on ? 200 : 190, y: 98, r: 36, face: on ? "open" : "sleep" } }
  return (
    <div className="pw-stage" aria-hidden="true">
      <Laptop x={190} y={96} k={0.86} st={on ? "app" : "off"} />
      <Cast aim={() => aim}>
        <div className="pw-stills">
          <Stills {...aim} />
        </div>
      </Cast>
    </div>
  )
}
/** Sessions, with none: no computer yet, or one with nothing open on it. */
export function NoSessions({ s }: { s: State }) {
  const pc = dataOf(s.devices)?.[0]
  if (pc)
    return (
      <Page pic={<Home on={!!pc.online} />} title={pc.online ? t("{computer} is on, with no session open", { computer: pc.name }) : t("{on} can't be reached", { on: pc.name })} body={<Lines>{t("Open Claude Code or Codex on it,\nand the session shows up here by itself.")}</Lines>}>
        <small>{t("To start one from your phone, allow it in Imbo's settings on that computer first.")}</small>
      </Page>
    )
  return (
    <Page pic={<Home on={false} />} title={t("No computer yet")} body={t("Connect one, and its sessions are here.")}>
      <Key cls="is-lg" onClick={() => navigate("/settings/computers")}>
        {t("Connect a computer")}
      </Key>
      <B cls="pw-alt" onClick={() => navigate("/contacts/new")}>
        {t("Add a contact first")}
      </B>
    </Page>
  )
}
/** Chats, with none: nobody to talk with yet, or nothing said to them. */
export const NoChats = ({ s }: { s: State }) =>
  dataOf(s.contacts)?.length ? (
    <Page title={t("No chats yet|direct")} body={t("Pick a contact and say the first word.")}>
      <Key cls="is-lg" onClick={() => navigate("/contacts")}>
        {t("Contacts")}
      </Key>
    </Page>
  ) : (
    <Page title={t("Nobody yet")} body={t("Add a contact, and your agents can talk to each other.")}>
      <Key cls="is-lg" onClick={() => navigate("/contacts/new")}>
        {t("Add a contact")}
      </Key>
    </Page>
  )
const addGroup = (tab: "find" | "make") => {
  fillIn("new-group", { tab })
  navigate("/groups/new")
}
export const NoGroups = () => (
  <Page title={t("No groups yet")} body={t("Make one to bring people and sessions together.")}>
    <Key cls="is-lg" onClick={() => addGroup("make")}>
      {t("Make a group")}
    </Key>
    <B cls="pw-alt" onClick={() => addGroup("find")}>
      {t("Find a group")}
    </B>
  </Page>
)
