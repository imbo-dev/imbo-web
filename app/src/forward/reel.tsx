import { Fragment, useLayoutEffect, useRef } from "react"
import { Msg, runOf } from "@/chat/message"
import type { Kind } from "@/chat/subject"
import { fit } from "@/chat/thread"
import type { Message } from "@/data/contract"
import type { State, ThreadKey } from "@/data/store"
import { dateLabel, sameDay } from "@/lib/format"
import type { Dev } from "@/ui/state"

/** Messages as they stand in a chat, only to look at; from several days, each day says which it is. */
export function Reel({ s, dev, k, kind, list }: { s: State; dev: Dev; k: ThreadKey; kind: Kind; list: Message[] }) {
  const parted = (a?: Message, b?: Message) => !a || !b || !sameDay(a.created_at, b.created_at)
  const days = list.length > 0 && parted(list[0], list.at(-1))
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    let on = true
    fit(box.current!, true)
    void document.fonts.ready.then(() => on && fit(box.current!, true))
    return () => void (on = false)
  }, [list])
  return (
    <div className="flow" ref={box}>
      {list.map((m, i) => {
        const cut = (other?: Message) => parted(m, other) || runOf(k, m) !== runOf(k, other!)
        return (
          <Fragment key={m.id}>
            {days && parted(list[i - 1], m) && <div className="day">{dateLabel(m.created_at)}</div>}
            <Msg still s={s} m={m} k={k} kind={kind} dev={dev} first={cut(list[i - 1])} last={cut(list[i + 1])} />
          </Fragment>
        )
      })}
    </div>
  )
}
