import { ChevronRight } from "lucide-react"
import type { State } from "@/data/store"
import { t } from "@/i18n"
import { B } from "@/ui/bits"
import { HomeMark } from "@/ui/faces"
import { I } from "@/ui/icons"
import { HOMES } from "./homes"
import { goConnect, isHalf, noteOf, openOf } from "./steps"

/** Which one to connect, a row each with how soon it answers: that is where they differ most, and is to be known before. */
export const PickRows = ({ s }: { s: State }) => (
  <div className="picks">
    {HOMES.map((home) => {
      const h = openOf(s, home), gone = !!h?.assistant.gone && !isHalf(h)
      return (
        <B key={home.path} cls="line" onClick={() => goConnect(gone || (h && isHalf(h)) ? h : home)}>
          <HomeMark home={home} />
          <span className="line-t">
            <b>{home.mate}</b>
            <small className={gone ? "is-warn" : ""}>{h && isHalf(h) ? noteOf(s, h) : gone ? t("Disconnected") : t(s.helpers.some((x) => x.tool === home.tool && x.assistant.ready) ? home.more : home.pace)}</small>
          </span>
          <I of={ChevronRight} size={16} />
        </B>
      )
    })}
  </div>
)
