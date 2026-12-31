import { useEffect, useState, type ReactNode } from "react"
import { X } from "lucide-react"
import type { Helper } from "@/data/contract"
import { closeOffer, dataOf, type State } from "@/data/store"
import { gist } from "@/chat/message"
import { t } from "@/i18n"
import { useClock } from "@/lib/after"
import { since } from "@/lib/format"
import { navigate, sessionPath, type Place } from "@/lib/router"
import { B, Fold, Ghost, Swap, upTo99 } from "@/ui/bits"
import { HomeMark, MateFace } from "@/ui/faces"
import { I } from "@/ui/icons"
import type { Dev } from "@/ui/state"
import { Said } from "@/ui/text"
import { HOMES, homeOf } from "./homes"
import { connectPath, goConnect, halfOf, metOf, noteOf } from "./steps"

// Over my sessions (prototype/parts/3-dot.js): a row for each assistant, which neither time moves nor a filter hides, and last
// the one on its way. With none at all a row that offers to connect one, until it is closed.

/** So many show what was last said; past that, as with sessions, only one that has something new or is gone. */
const FEW = 2
/** As long as a row takes to fade and close up (assistants.css). */
const SHUTS_MS = 440

/** What was said last, by whom when it was me. */
function lastOf(h: Helper) {
  const m = h.last
  return !m ? t("Connected") : m.from_me ? t("{who}: {text}", { who: t("You"), text: gist(m) }) : gist(m)
}
/** What is in it goes as another comes, while its ground stays: `is` tells one from another. */
const Mate = ({ id, is, two, on, open = true, news, onClick, x, children }: { id: string; is: string; two: boolean; on: boolean; open?: boolean; news?: boolean; onClick: () => void; x?: ReactNode; children: ReactNode }) => (
  <div className="mate" data-flip={id}>
    <Fold open={open}>
      <div className="mate-b">
        <B cls={`ses ${two ? "has-prev" : ""} ${on ? "is-on" : ""} ${news ? "is-new" : ""}`} data-grow={two ? "prev" : ""} aria-current={on ? "page" : undefined} onClick={onClick}>
          <Swap k={is} cls="mate-i">
            {children}
          </Swap>
        </B>
        {x}
      </div>
    </Fold>
  </div>
)

export function HelperRows({ s, dev, at }: { s: State; dev: Dev; at: Place }) {
  useClock()
  const [shut, setShut] = useState(false)
  useEffect(() => {
    if (!shut) return
    const id = setTimeout(closeOffer, SHUTS_MS)
    return () => clearTimeout(id)
  }, [shut])
  if (!dataOf(s.agents)) return null
  const all = metOf(s), half = halfOf(s), home = half && homeOf(half.tool), offer = !all.length && !half && !s.ties.off
  if (!all.length && !half && !offer) return null
  // Known by where it stands: the one on its way is the same row once it is there.
  const rows = all.map((h, i) => {
    const gone = !h.assistant.ready, on = dev === "d" && (at.key === `a:${h.id}` || (at.page === "connect" && at.assistant === h.id)), news = h.unread > 0 && !on, two = all.length <= FEW || news || gone
    return (
      <Mate key={i} id={h.id} is={h.id} two={two} on={on} news={news} onClick={() => navigate(sessionPath(h.id))}>
        <MateFace of={h} size={dev === "p" ? 40 : 28} />
        <span className="row-main">
          <span className="row-line">
            <b>{h.title}</b>
            {h.last && !gone && <time>{since(h.last.created_at)}</time>}
          </span>
          {two && (
            <span className="row-line">
              <span className={`prev ${gone ? "is-warn" : ""}`}>{gone ? t("Disconnected") : <Said>{lastOf(h)}</Said>}</span>
              {news && <span className="unread">{upTo99(h.unread)}</span>}
            </span>
          )}
        </span>
      </Mate>
    )
  })
  if (half || offer) {
    const on = dev === "d" && at.page === "connect" && (!half || at.assistant === half.id || at.assistant === home!.path)
    rows.push(
      <Mate
        key={all.length}
        id="tie"
        is={`tie/${home?.path}`}
        two
        on={on}
        open={!shut}
        onClick={() => (half ? goConnect(half) : navigate(connectPath()))}
        x={
          !half &&
          !on && (
            <Ghost label={t("Don't show again")} onClick={() => setShut(true)}>
              <I of={X} size={16} />
            </Ghost>
          )
        }
      >
        <HomeMark home={home} />
        <span className="row-main">
          <span className="row-line">
            <b>{home ? t("Connect your {name}", { name: home.mate }) : t("Connect an assistant")}</b>
          </span>
          <span className="row-line">
            <span className="prev">{half ? noteOf(s, half) : HOMES.map((x) => x.mate).join(t(", "))}</span>
          </span>
        </span>
      </Mate>,
    )
  }
  return <div className="mates">{rows}</div>
}
