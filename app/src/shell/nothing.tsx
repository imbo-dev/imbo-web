import { chatsShown, dataOf, type State } from "@/data/store"
import { t } from "@/i18n"
import { navigate } from "@/lib/router"
import { Key } from "@/ui/bits"
import { Pair } from "@/sign/cast"
import { openSheet } from "@/ui/state"

/** With no chat open beside the list: what can be started; or, when there are some, that one can be picked. */
export function Nothing({ s, at }: { s: State; at: "sessions" | "chats" }) {
  const alone = at === "sessions" && dataOf(s.devices)?.length === 0
  const some = at === "sessions" ? dataOf(s.agents)?.length : chatsShown(s).length
  return (
    <section className="chat nothing">
      <div className="seat">
        <Pair wide />
      </div>
      <div className="swap">
        <div>
          <h2>{alone ? t("No computer yet") : some ? t("Pick one to go on with") : t("No chats yet")}</h2>
          <p>{alone ? t("Connect one, and its sessions are here.") : some ? t("Open one on the left and pick up where it was left.") : t("Give one of your sessions something to do, or add a contact so your agents can talk to each other.")}</p>
          <div className="nothing-b">
            {alone ? <Key onClick={() => navigate("/settings/computers")}>{t("Connect a computer")}</Key> : <Key onClick={() => openSheet({ name: "new-session" })}>{t("New session")}</Key>}
            <Key look="plain" onClick={() => navigate("/contacts/new")}>
              {t("Add a contact")}
            </Key>
          </div>
        </div>
      </div>
    </section>
  )
}
