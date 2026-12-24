import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { ChevronLeft } from "lucide-react"
import type { Forward, Message } from "@/data/contract"
import { messageOf } from "@/data/layer"
import { openForward, type State } from "@/data/store"
import { t } from "@/i18n"
import { B, Bones, Failed, Swap } from "@/ui/bits"
import { I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import type { Dev } from "@/ui/state"
import { Reel } from "./reel"
import { Into, stage, whence } from "./said"

function Record({ s, dev, f }: { s: State; dev: Dev; f: Forward }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- of the state only who I am is in it
  const all = useMemo(() => stage(s, f), [s.account, f])
  return <Reel {...all} dev={dev} />
}

/**
 * All of a record (prototype/parts/9-share.js). The three messages its card has are there at once, the rest as it comes. One
 * in it opens in the same frame: `at` is then the message it is in, "3", and "3.1" for one in the first message of that.
 */
export function RecordView({ s, dev, sheet }: SheetOf<"record">) {
  const { id, forward } = sheet.message
  const [at, setAt] = useState(""), [tries, setTries] = useState(0)
  const [whole, setWhole] = useState<{ [at: string]: Forward }>({}), [error, setError] = useState<string>()
  const f = whole[at] ?? (at ? undefined : forward), here = !!whole[at]
  useEffect(() => {
    setError(undefined)
    if (here) return
    let live = true
    openForward(id, at || undefined).then((f) => live && f && setWhole((x) => ({ ...x, [at]: f })), (e) => live && setError(messageOf(e)))
    return () => void (live = false)
  }, [id, at, tries, here])

  // How far down each was read, for coming back to it. On a phone it is the sheet that scrolls.
  const tops = useRef<{ [at: string]: number }>({}), box = useRef<HTMLDivElement>(null)
  const scroller = () => box.current!.closest(".sheet") ?? box.current!.querySelector(`[data-at="${at}"]`)
  const move = (to: string) => {
    tops.current[at] = scroller()?.scrollTop ?? 0
    setAt(to)
  }
  useLayoutEffect(() => void scroller()?.scrollTo(0, tops.current[at] ?? 0), [at])
  const into = (m: Message) => move(at ? `${at}.${m.id}` : String(m.id))
  return (
    <div ref={box}>
      <Swap k={at} how={(a, b) => (b.length > a.length ? "next" : "prev")}>
        {at && (
          <B cls="rec-up" title={t("Back")} onClick={() => move(at.split(".").slice(0, -1).join("."))}>
            <I of={ChevronLeft} size={18} />
            <span>{f ? whence(f.source) : t("Back")}</span>
          </B>
        )}
        <div className="record" data-at={at} role="log" aria-label={t("Forwarded chat")}>
          {f && (
            <Into value={into}>
              <Record s={s} dev={dev} f={f} />
            </Into>
          )}
          {error ? <Failed why={error} again={() => setTries(tries + 1)} /> : !f && <Bones kind="talk" n={4} />}
        </div>
      </Swap>
    </div>
  )
}
