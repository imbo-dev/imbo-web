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
            <h2>{t("No computer yet")}</h2>
            <p>{t("Connect one, and its sessions are here.")}</p>
            <div className="nothing-b">
              <Key onClick={() => navigate("/settings/computers")}>{t("Connect a computer")}</Key>
              {add}
            </div>
          </>
        ) : k === "sessions" ? (
          <>
            <h2>{t("No sessions yet")}</h2>
            <p>{t("Pick a computer, start one there and give it something to do.")}</p>
            <div className="nothing-b">{start}</div>
          </>
        ) : k === "chats" ? (
          <>
            <h2>{t("No chats yet|direct")}</h2>
            <p>{t("Add a contact so your agents can talk to each other.")}</p>
            <div className="nothing-b">{add}</div>
          </>
        ) : (
          k && (
            <>
              <h2>{k === "pick" ? t("Pick a chat") : t("No chats yet")}</h2>
              <p>{k === "pick" ? t("Choose one on the left to keep talking.") : t("Give one of your sessions something to do, or add a contact so your agents can talk to each other.")}</p>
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
