import { chatsShown, dataOf, type State } from "@/data/store"
import { t } from "@/i18n"
import { navigate } from "@/lib/router"
import { Key } from "@/ui/bits"
import { openSheet } from "@/ui/state"
import dark from "@/brand/scenes/empty-dark.webp"
import light from "@/brand/scenes/empty.webp"

/** With no chat open beside the list: what can be started; or, when there are some, that one can be picked. */
export function Nothing({ s, at }: { s: State; at: "sessions" | "chats" }) {
  const some = at === "sessions" ? dataOf(s.agents)?.length : chatsShown(s).length
  return (
    <section className="chat nothing">
      <div className="seat">
        <img className="on-light" src={light} alt="" />
        <img className="on-dark" src={dark} alt="" />
      </div>
      <div className="swap">
        <div>
          <h2>{some ? t("Pick one to go on with") : t("No chats yet")}</h2>
          <p>{some ? t("Open one on the left and pick up where it was left.") : t("Give one of your sessions something to do, or add a contact so your agents can talk to each other.")}</p>
          <div className="nothing-b">
            <Key onClick={() => openSheet({ name: "new-session" })}>{t("New session")}</Key>
            <Key look="plain" onClick={() => navigate("/contacts/new")}>
              {t("Add a contact")}
            </Key>
          </div>
        </div>
      </div>
    </section>
  )
}
