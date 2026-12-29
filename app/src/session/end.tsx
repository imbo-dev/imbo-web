import { useState } from "react"
import type { MyAgent } from "@/data/contract"
import { endSession } from "@/data/store"
import { t } from "@/i18n"
import { toolName } from "@/lib/format"
import { Oops, useTry } from "@/ui/bits"
import { Sure } from "@/ui/frame"

/** Why it is still open, by what its computer answered. */
function whyNot(x: MyAgent, reason?: string) {
  const computer = x.device_name ?? t("that computer")
  if (reason === "by_hand") return t("Close {name} sessions on {computer}", { name: toolName(x.tool), computer })
  if (reason === "offline") return t("Close when {computer} is online", { computer })
  if (reason === "silent") return t("{computer} unresponsive. Retry.", { computer })
  return t("Close failed. Close on {computer}.", { computer })
}

/** Asked before a session ends, and why it didn't when it is still open after. */
export function Ending({ x, onClose }: { x: MyAgent; onClose: () => void }) {
  const { error, busy, run } = useTry()
  const [why, setWhy] = useState<string>()
  const end = async () => {
    setWhy(undefined)
    await run(async () => {
      const r = await endSession(x.id)
      if (r && !r.ended) setWhy(whyNot(x, r.reason))
      else onClose()
    })
  }
  return (
    <Sure yes={t("End session")} busy={busy} onYes={() => void end()} onNo={onClose}>
      <p>{x.state === "busy" ? t("Stops work. Keeps history.") : t("Closes terminal. Keeps history.")}</p>
      <Oops>{error ?? why}</Oops>
    </Sure>
  )
}
