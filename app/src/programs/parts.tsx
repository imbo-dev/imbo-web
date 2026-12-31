import { useEffect, useRef, useState, type DependencyList, type ReactNode } from "react"
import { Minus, Plus, SquareTerminal } from "lucide-react"
import type { Job } from "@/data/contract"
import { ApiError, messageOf } from "@/data/layer"
import { loadPrograms } from "@/data/store"
import { t } from "@/i18n"
import { useLatest } from "@/lib/useLatest"
import { navigate, setPath } from "@/lib/router"
import { Bones, CopyKey, Failed, Ghost, Key } from "@/ui/bits"
import { useInPlace } from "@/ui/frame"
import { I } from "@/ui/icons"
import { attempt, type Dev } from "@/ui/state"

/** To another page of these: inside the settings window it takes the place of the one before it, on a phone it is one more. */
export const go = (dev: Dev, ...part: string[]) => navigate(setPath("programs", ...part), { replace: dev === "d" })

/**
 * What a page asks for itself, asked again when `on` changes. What it had stays until the new answer is in, and an answer
 * that comes after a later ask is dropped. `gone`: the server has no such thing (any more).
 */
export function useAsked<T>(ask: () => Promise<T | undefined>, on: DependencyList) {
  const start = useLatest()
  const [now, setNow] = useState<{ data?: T; why?: string; gone?: boolean }>({})
  const [tries, setTries] = useState(0)
  useEffect(() => {
    const current = start()
    ask().then(
      (data) => data && current() && setNow({ data }),
      (e: unknown) => current() && setNow((x) => ({ data: x.data, why: messageOf(e), gone: e instanceof ApiError && e.status === 404 })),
    )
  }, [tries, ...on])
  return {
    ...now,
    again: () => {
      setNow((x) => ({ data: x.data }))
      setTries((n) => n + 1)
    },
    /** What something done here answered: newer than anything still on its way. */
    put: (data: T) => {
      start()
      setNow({ data })
    },
  }
}
/** Before the programs are in. */
export function Coming({ why }: { why?: string }) {
  return <div className="set-c">{why ? <Failed why={why} again={() => void loadPrograms()} /> : <Bones n={4} kind="list" />}</div>
}

/** How a job is said to stand. */
export const STATE: Record<Job["state"], () => string> = {
  queued: () => t("Queued"),
  working: () => t("Running"),
  waiting: () => t("Awaiting approval"),
  done: () => t("Completed|job"),
  failed: () => t("Failed"),
  canceled: () => t("Canceled"),
  expired: () => t("Timed out"),
}
/** How long it was worked on. */
export function tookOf(j: Job) {
  if (!j.started_at || !j.finished_at) return
  const s = Math.max(1, Math.round((Date.parse(j.finished_at) - Date.parse(j.started_at)) / 1000)), m = Math.round(s / 60)
  if (s < 60) return t("{n} s", { n: s })
  if (m < 60) return t("{n} min", { n: m })
  return m % 60 ? t("{h} h {m} min", { h: Math.floor(m / 60), m: m % 60 }) : t("{n} h", { n: m / 60 })
}
/** Only said in a channel, and done with that: nothing was to come back. */
export const isTold = (j: Job) => j.state === "done" && !!j.channel && !j.by
/** Said in a channel, and no session has it: none took it yet, or the one that did is gone. */
export const isFree = (j: Job) => j.state === "working" && !!j.channel && !j.session
/** How it stands, with the time it took once it is done. */
export function standOf(j: Job) {
  if (isFree(j)) return t("Not taken yet")
  const time = j.state === "done" && !isTold(j) && tookOf(j)
  return time ? t("{state}, took {time}", { state: STATE[j.state](), time }) : STATE[j.state]()
}

/** The command that connects one. */
export const Cmd = () => (
  <div className="well is-field pr-cmd">
    <I of={SquareTerminal} size={17} />
    <code>imbo program add</code>
    <CopyKey label={t("Copy command")} text="imbo program add" />
  </div>
)

/** Asked once more, unfolded under what was pressed. */
export function Ask({ tone = "warning", cls = "pr-sure", yes, no = t("Cancel"), busy, onYes, onNo, children }: { tone?: "warning" | "error"; cls?: string; yes: string; no?: string; busy?: boolean; onYes: () => void; onNo: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useInPlace(ref)
  return (
    <div ref={ref} className={`ask notice is-${tone} ${cls}`}>
      <p>{children}</p>
      <div className="ask-b">
        <Key look="danger" sm busy={busy} onClick={onYes}>
          {yes}
        </Key>
        <Key look="plain" sm onClick={onNo}>
          {no}
        </Key>
      </div>
    </div>
  )
}

/** A number set by pressing: it shows at once, and is saved when the pressing stops, as every save is written down. */
export function Step({ n, by = 1, max, less, more, save }: { n: number; by?: number; max: number; less: string; more: string; save: (n: number) => Promise<unknown> }) {
  const [want, setWant] = useState<number>()
  const unsaved = useRef<() => void>(undefined), timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => unsaved.current?.(), [])
  const now = want ?? n
  const put = (to: number) => {
    setWant(to)
    clearTimeout(timer.current)
    unsaved.current = () => {
      clearTimeout(timer.current)
      unsaved.current = undefined
      void attempt(() => (to === n ? undefined : save(to))).then(() => !unsaved.current && setWant(undefined))
    }
    timer.current = setTimeout(() => unsaved.current?.(), 600)
  }
  return (
    <span className="pr-step">
      <Ghost label={less} disabled={now <= by} onClick={() => put(Math.max(by, (Math.ceil(now / by) - 1) * by))}>
        <I of={Minus} size={16} />
      </Ghost>
      <b className="num" aria-live="polite">
        {t("{n}", { n: now })}
      </b>
      <Ghost label={more} disabled={now >= max} onClick={() => put(Math.min(max, (Math.floor(now / by) + 1) * by))}>
        <I of={Plus} size={16} />
      </Ghost>
    </span>
  )
}

/** A folder by its own name, as sessions' folders are; the whole path is in the program's settings. */
export const lastOf = (folder?: string) => folder?.split("/").findLast(Boolean)
/** Where results go, as it is shown: a sign-in or a query in the address may be the program's secret. */
export const placeOf = (url: string) => url.replace(/^https?:\/\/([^/?#]*@)?/, "").replace(/[?#].*$/, "")
