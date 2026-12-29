import { chatsShown, dataOf, type State } from "@/data/store"
import { t } from "@/i18n"
import { navigate } from "@/lib/router"
import { Key, Offline, Swap } from "@/ui/bits"
import { Pair } from "@/sign/cast"
import { openSheet } from "@/ui/state"

/**
 * With no chat open beside the list: that one of those can be picked, or what is missing there and the key that starts it.
 * Only with neither sessions nor chats are both said. Nothing is until the list is here; of an empty one, until all that
 * says why is.
 */
export function Nothing({ s, at }: { s: State; at: "sessions" | "chats" }) {
  const has = { sessions: dataOf(s.agents) && dataOf(s.agents)!.length > 0, chats: dataOf(s.conversations) && chatsShown(s).length > 0 }
  const k = has[at] === undefined || (!has[at] && [s.agents, s.conversations, s.devices].some((x) => x.status === "loading")) ? "" : has[at] ? "pick" : at === "sessions" && dataOf(s.devices)?.length === 0 ? "alone" : has.sessions === false && has.chats === false ? "none" : at
  const start = <Key onClick={() => openSheet({ name: "new-session" })}>{t("New session")}</Key>
  const add = (
    <Key look={k === "chats" ? undefined : "plain"} onClick={() => navigate("/contacts/new")}>
      {t("Add a contact")}
    </Key>
  )
  return (
    <section className="chat nothing">
      {s.offline && <Offline />}
      <div className="seat">
        <Pair wide />
      </div>
      <Swap k={k}>
        {k === "alone" ? (
          <>
            <h2>{t("No computer connected")}</h2>
            <div className="nothing-b">
              <Key onClick={() => navigate("/settings/computers")}>{t("Connect computer")}</Key>
              {add}
            </div>
          </>
        ) : k === "sessions" ? (
          <>
            <h2>{t("No sessions")}</h2>
            <div className="nothing-b">{start}</div>
          </>
        ) : k === "chats" ? (
          <>
            <h2>{t("No chats|direct")}</h2>
            <div className="nothing-b">{add}</div>
          </>
        ) : (
          k && (
            <>
              <h2>{k === "pick" ? t("Select a conversation") : t("No chats")}</h2>
              <div className="nothing-b">
                {start}
                {add}
              </div>
            </>
          )
        )}
      </Swap>
    </section>
  )
}
