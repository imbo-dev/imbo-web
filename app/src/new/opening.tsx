import { useState } from "react"
import { CircleAlert, Laptop } from "lucide-react"
import { Typing } from "@/chat/foot"
import { cancelOpening, dataOf, dropOpening, type Opening, type State } from "@/data/store"
import { t } from "@/i18n"
import { navigate } from "@/lib/router"
import { whyOf } from "@/lib/why"
import { Fold, Key, Oops, useTry } from "@/ui/bits"
import { I } from "@/ui/icons"
import type { Dev } from "@/ui/state"
import { openAgain } from "./session"

/** Why it didn't open, by the reasons a computer gives. */
const WHY: Record<string, () => string> = {
  off: () => t("That computer doesn't allow new sessions from elsewhere"),
  tool: () => t("That computer doesn't have this tool"),
  folder: () => t("This folder is gone, or can't be used for sessions"),
  denied: () => t("Someone pressed “Don't allow” on that computer"),
  unanswered: () => t("Nobody allowed it on that computer within an hour"),
  canceled: () => t("Canceled"),
  stuck: () => t("The tool is asking something. Answer it at that computer."),
  ended: () => t("The tool closed as soon as it opened"),
  slow: () => t("The tool didn't open within 45 seconds"),
  lost: () => t("That computer went offline, or Imbo restarted"),
  unsent: () => t("The session opened, but your first message didn't get in"),
}

/** After the first words of a session that is being opened: how far it is, or why it didn't open. */
export function OpeningFoot({ s, o }: { s: State; o: Opening; dev: Dev }) {
  const { error, busy, run } = useTry(), [more, setMore] = useState(false)
  const on = dataOf(s.devices)?.find((d) => d.id === o.device)?.name ?? t("that computer"), { id, state, reason = "", detail } = o.spawn!
  if (state === "asking")
    return (
      <div key="asks" className="halt is-spawn notice is-info is-in" data-flip="">
        <I of={Laptop} size={18} />
        <span>
          <b>{t("Waiting for an OK on {on}", { on })}</b>
          {t("First time in {folder} on that computer. Someone there has to allow it once, within an hour. Then it opens.", { folder: o.folder?.split("/").at(-1) || t("this folder") })}
          <Oops>{error}</Oops>
          <div className="ask-b">
            <Key look="plain" sm busy={busy} onClick={() => void run(() => cancelOpening(id))}>
              {t("Stop waiting")}
            </Key>
          </div>
        </span>
      </div>
    )
  if (state !== "failed") return <Typing>{t("Opening on {on}", { on })}</Typing>
  return (
    <div key="failed" className="halt is-spawn notice is-warning is-in" data-flip="">
      <I of={CircleAlert} size={18} />
      <span>
        <b>{t("Didn't open")}</b>
        <span className="halt-w">
          {WHY[reason]?.()}
          {detail && (
            <button type="button" className="link focus-ring" aria-expanded={more} onClick={() => setMore(!more)}>
              {more ? t("Hide details") : t("Details")}
            </button>
          )}
        </span>
        {detail && (
          <Fold open={more}>
            <pre className="is-text">{whyOf(detail)}</pre>
          </Fold>
        )}
        <div className="ask-b">
          <Key look="plain" sm onClick={() => openAgain(o)}>
            {t("Change it and try again")}
          </Key>
          <Key look="plain" sm onClick={() => (navigate("/sessions", { replace: true }), dropOpening(id))}>
            {t("Discard")}
          </Key>
        </div>
      </span>
    </div>
  )
}
