import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react"
import { ChartColumn, Table2 } from "lucide-react"
import type { Stats } from "@/data/contract"
import { admin } from "@/data/store"
import { t } from "@/i18n"
import { shortDate } from "@/lib/format"
import { useQuery } from "@/lib/router"
import { useAsked } from "@/programs/parts"
import { Ghost } from "@/ui/bits"
import { I } from "@/ui/icons"
import type { Dev } from "@/ui/state"
import { Broken, count, Head, scrolls, turn, when } from "./parts"

// How Imbo is used (API-068): three numbers counted when the page opens, each over its last 30 days in Beijing time, on a
// scale of its own. `?view=table` has the days in a table instead. The server's own figures come after them, or first when
// one is past its limit: that is what the alarm sent an admin here for.

type Day = Stats["days"][number]
type Series = { key: "accounts" | "active_7d" | "messages"; bar?: boolean; title: () => string; note: () => string; short: () => string; now: (d: Stats) => number }
const SERIES: Series[] = [
  { key: "accounts", title: () => t("Accounts"), note: () => t("Deleted ones aren't counted"), short: () => t("Accounts"), now: (d) => d.accounts },
  { key: "active_7d", title: () => t("Active in the last 7 days"), note: () => t("Sent at least one message"), short: () => t("Active, 7 days"), now: (d) => d.days.at(-1)?.active_7d ?? d.active_7d },
  { key: "messages", bar: true, title: () => t("Messages today"), note: () => t("Since 00:00 Beijing time"), short: () => t("Messages|count"), now: (d) => d.messages_today },
]
type Server = NonNullable<Stats["server"]>
/** What each figure is called, and how it reads. */
const FIGURES: { [K in Exclude<keyof Server, "over">]-?: [name: () => string, reads: (n: number) => string] } = {
  computers_online: [() => t("Computers connected"), count],
  stuck_deliveries: [() => t("Messages waiting over 5 minutes for an open session"), (n) => (n < 1000 ? count(n) : "1,000+")],
  ack_p95_ms: [() => t("Delivery in the last hour, slowest 5%"), (n) => t("{n} s", { n: +(n / 1000).toFixed(1) })],
  backup_age_h: [() => t("Latest backup"), (n) => t("{n} h ago", { n })],
  disk_free_pct: [() => t("Disk space left"), (n) => `${n}%`],
  billing_webhook_errors_24h: [() => t("Payment notices that failed, last 24 hours"), count],
  oldest_open_report_h: [() => t("Oldest report still open"), (n) => t("{n} h", { n })],
}
/** `2026-10-27` is a day in Beijing; noon keeps it that day in any time zone. */
const dayName = (d: Day) => shortDate(`${d.date}T12:00:00`, false)

export function Dashboard({ dev }: { dev: Dev }) {
  const table = useQuery().get("view") === "table"
  const { data: d, why, again } = useAsked(async () => ({ ...(await admin.stats()), at: new Date().toISOString() }), [])
  const server = d?.server && <Figures of={d.server} />, first = !!d?.server?.over.length
  return (
    <>
      <Head dev={dev} name={t("Dashboard")}>
        <Ghost label={table ? t("Show as charts") : t("Show as a table")} onClick={() => turn({ view: table ? undefined : "table" })}>
          <I of={table ? ChartColumn : Table2} size={dev === "p" ? 24 : 20} />
        </Ghost>
      </Head>
      <div className={scrolls(dev)}>
        {why ? (
          <Broken why={why} again={again} />
        ) : (
          <div className="ad-board">
            {first && server}
            <div className="ad-nums" {...(d ? {} : { role: "status", "aria-label": t("Loading") })}>
              {SERIES.map((x) => (
                <section key={x.key}>
                  <h3>{x.title()}</h3>
                  {d ? <b className="num">{count(x.now(d))}</b> : <i className="ad-bone" />}
                  <small>{x.note()}</small>
                  {!table && (d ? d.days.length > 0 && <Chart x={x} days={d.days} /> : <i className="ad-bone is-chart" />)}
                </section>
              ))}
            </div>
            {table && (d ? <Days days={d.days} /> : <i className="ad-bone is-chart" />)}
            {d && (
              <div className="mem-none">
                <p>{t("Counted on {time}. An account is active when it sent a message in the 7 days up to that day. Today isn't over, so its messages are those so far.", { time: when(d.at) })}</p>
                {!table && <p>{t("Each chart has its own scale.")}</p>}
              </div>
            )}
            {!first && server}
          </div>
        )}
      </div>
    </>
  )
}

const Figures = ({ of }: { of: Server }) => (
  <table className="ad-days ad-server num">
    <caption>{t("The server")}</caption>
    <tbody>
      {(Object.keys(FIGURES) as (keyof typeof FIGURES)[]).map((k) => {
        const n = of[k], [name, reads] = FIGURES[k], over = of.over.includes(k)
        return (
          n !== undefined && (
            <tr key={k} className={over ? "is-over" : undefined}>
              <th scope="row">
                {name()}
                {over && <small>{t("Needs attention")}</small>}
              </th>
              <td>{reads(n)}</td>
            </tr>
          )
        )
      })}
    </tbody>
  </table>
)

/** Three or four round whole values over all of it. */
function ticks(lo: number, hi: number) {
  const span = Math.max(1, hi - lo), raw = span / 3, mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => Number.isInteger(s) && span / s <= 4)!
  const out: number[] = []
  for (let v = Math.floor(lo / step) * step; v < hi + step; v += step) out.push(v)
  return out
}
const H = 200, TOP = 8, RIGHT = 8, BOTTOM = 22, LEFT = 44
/** A mouse goes along it; a finger picks a day by a tap. */
const hovers = () => matchMedia("(hover: hover) and (pointer: fine)").matches

/** One line, over the range it has, or bars from zero. The day under the pointer, or picked with the arrow keys, says its number. */
function Chart({ x: { key, bar, title }, days }: { x: Series; days: Day[] }) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(0), [at, setAt] = useState<number>()
  useLayoutEffect(() => {
    const el = box.current!, watch = new ResizeObserver(() => setW(el.clientWidth))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const values = days.map((d) => d[key]), end = days.length - 1
  const ys = ticks(bar ? 0 : Math.min(...values), Math.max(...values)), lo = ys[0], hi = ys.at(-1)!
  const wide = Math.max(0, w - LEFT - RIGHT), tall = H - TOP - BOTTOM, slot = wide / days.length, thick = Math.min(24, Math.max(2, slot - 2))
  const x = (i: number) => LEFT + (bar ? slot * (i + 0.5) : (wide * i) / Math.max(1, end))
  const y = (v: number) => TOP + tall - ((v - lo) / Math.max(1, hi - lo)) * tall
  const clamp = (i: number) => Math.min(end, Math.max(0, i))
  const pick = (clientX: number) => {
    const from = clientX - box.current!.getBoundingClientRect().left - LEFT
    setAt(clamp(bar ? Math.floor(from / slot) : Math.round((from / Math.max(1, wide)) * end)))
  }
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!step) return
    e.preventDefault()
    setAt((i) => clamp((i ?? end) + step))
  }
  const column = (v: number, i: number) => {
    const top = y(v), foot = y(0), l = x(i) - thick / 2, r = Math.min(4, thick / 2, foot - top)
    return <path key={i} className={at === undefined || at === i ? "" : "is-dim"} d={`M${l},${foot}V${top + r}Q${l},${top} ${l + r},${top}H${l + thick - r}Q${l + thick},${top} ${l + thick},${top + r}V${foot}Z`} />
  }
  const shown = at ?? end
  return (
    <figure className="ad-chart">
      <div
        ref={box}
        className="focus-ring"
        tabIndex={0}
        role="img"
        aria-label={t("{title}. From {a} on {from} to {b} on {to}. The left and right arrow keys read each day.", { title: title(), a: count(values[0]), from: dayName(days[0]), b: count(values[end]), to: dayName(days[end]) })}
        style={{ height: H }}
        onPointerMove={(e) => hovers() && pick(e.clientX)}
        onPointerLeave={() => hovers() && setAt(undefined)}
        onClick={(e) => pick(e.clientX)}
        onKeyDown={onKey}
        onBlur={() => setAt(undefined)}
      >
        {w > 0 && (
          <svg width={w} height={H} aria-hidden="true">
            {ys.map((v) => (
              <g key={v} className="is-tick">
                <path d={`M${LEFT},${y(v)}H${w - RIGHT}`} />
                <text x={LEFT - 8} y={y(v)} dy=".32em" textAnchor="end">
                  {count(v)}
                </text>
              </g>
            ))}
            {[...new Set([0, Math.floor(end / 2), end])].map((i) => (
              <text key={i} x={i === 0 ? LEFT : i === end ? w - RIGHT : x(i)} y={H - 4} textAnchor={i > 0 && i < end ? "middle" : i ? "end" : "start"}>
                {dayName(days[i])}
              </text>
            ))}
            {at !== undefined && <path className="is-at" d={`M${x(at)},${TOP}V${TOP + tall}`} />}
            {bar ? (
              <g className="is-bars">{values.map(column)}</g>
            ) : (
              <>
                <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
                <circle cx={x(shown)} cy={y(values[shown])} r={4} />
              </>
            )}
          </svg>
        )}
      </div>
      <figcaption aria-live="polite">
        {at !== undefined && (
          <span className="ad-tip" style={{ left: Math.min(Math.max(x(at), 48), w - 48) }}>
            <small>{dayName(days[at])}</small>
            <b className="num">{count(values[at])}</b>
          </span>
        )}
      </figcaption>
    </figure>
  )
}

const Days = ({ days }: { days: Day[] }) => (
  <table className="ad-days num" aria-label={t("The last 30 days, newest first")}>
    <thead>
      <tr>
        <th scope="col">{t("Day")}</th>
        {SERIES.map((x) => (
          <th key={x.key} scope="col">
            {x.short()}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {days.toReversed().map((d) => (
        <tr key={d.date}>
          <th scope="row">{dayName(d)}</th>
          {SERIES.map((x) => (
            <td key={x.key}>{count(d[x.key])}</td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
)
