import { useState } from "react"
import { CircleAlert, Laptop } from "lucide-react"
import { Typing } from "@/chat/foot"
import { cancelOpening, dataOf, dropOpening, type Opening, type State } from "@/data/store"
import { t } from "@/i18n"
import { toolName } from "@/lib/format"
import { navigate } from "@/lib/router"
import { whyOf } from "@/lib/why"
import { Fold, Key, Oops, useTry } from "@/ui/bits"
import { I } from "@/ui/icons"
import type { Dev } from "@/ui/state"
import { openAgain } from "./session"

/** Why it didn't open, by the reasons a computer gives. */
const WHY: Record<string, (o: Opening) => string> = {
  off: () => t("Remote starts disabled"),
  tool: () => t("Tool not installed"),
  model: (o) => t("{tool} no longer offers the selected model", { tool: toolName(o.tool) }),
  folder: () => t("Folder unavailable"),
  denied: () => t("Denied on computer"),
  unanswered: () => t("1-hour approval timeout"),
  canceled: () => t("Canceled"),
  stuck: () => t("Reply on computer"),
  ended: () => t("Tool exited on launch"),
  slow: () => t("45-second launch timeout"),
  lost: () => t("Disconnected or Imbo restarted"),
  unsent: () => t("Opened. First send failed."),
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
          <b>{t("Awaiting approval on {on}", { on })}</b>
          {t("{folder} · Approve first use on desktop within 1h", { folder: o.folder?.split("/").at(-1) || t("this folder") })}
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
        <b>{t("Couldn’t start")}</b>
        <span className="halt-w">
          {WHY[reason]?.(o) ?? t("Computer error")}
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
            {t("Edit and retry")}
          </Key>
          <Key look="plain" sm onClick={() => (navigate("/sessions", { replace: true }), dropOpening(id))}>
            {t("Discard")}
          </Key>
        </div>
      </span>
    </div>
  )
}
