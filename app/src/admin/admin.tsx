import { useState, type ReactNode } from "react"
import { ChartColumn, ChevronLeft, Flag, Users as People, type LucideIcon } from "lucide-react"
import { admin } from "@/data/store"
import { t } from "@/i18n"
import { navigate, useQuery } from "@/lib/router"
import { useAsked } from "@/programs/parts"
import { B, Key, layer, sideOf, Swap, useStay } from "@/ui/bits"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { shutSet, useBand } from "@/ui/state"
import { Dashboard } from "./dashboard"
import { count, None, numberIn, turn } from "./parts"
import { ReportList, ReportPage } from "./reports"
import { Users } from "./users"
import "@/styles/web-admin.css"

// `/admin` (PAGE-WEB-ADMIN), for the few who may: reports, accounts, and how Imbo is used. A place of its own, opened from
// my settings. What is open, picked, looked for and turned to is all in the address; the report emails link to
// `/admin?report=<id>`.

const PARTS = {
  reports: [() => t("Reports"), Flag],
  users: [() => t("Users"), People],
  dashboard: [() => t("Dashboard"), ChartColumn],
} satisfies Record<string, [() => string, LucideIcon]>
type Part = keyof typeof PARTS
const ALL = Object.keys(PARTS) as Part[]
const pathOf = (k: Part) => (k === "reports" ? "/admin" : `/admin/${k}`)

/** The list of reports again: the browser's Back when this one was opened from it. */
const shutReport = () => {
  if ((history.state as { from?: string } | null)?.from === "/admin") history.back()
  else turn({ report: undefined })
}

/** To anyone who isn't an admin there is no such page: the server says so too. */
const Missing = ({ dev }: Pick<View, "dev">) => {
  const body = (
    <div className="t-box">
      <div className="mem-none is-failed is-mid">
        <p>{t("This page isn't here.")}</p>
        <Key look="plain" sm onClick={shutSet}>
          {t("Back to my chats")}
        </Key>
      </div>
    </div>
  )
  return dev === "p" ? (
    <div className="mob">
      <section className="root">{body}</section>
    </div>
  ) : (
    <div className="win">
      <section className="chat">{body}</section>
    </div>
  )
}

function Rail({ at, open }: { at: Part; open: number }) {
  const place = (k: Part) => (
    <B key={k} cls="rail-i" aria-current={at === k ? "page" : undefined} onClick={() => navigate(pathOf(k))}>
      <span className="rail-ic">
        <I of={PARTS[k][1]} size={22} w={at === k ? 2.5 : undefined} />
        {k === "reports" && open > 0 && <em className="unread">{count(open)}</em>}
      </span>
      <small>{PARTS[k][0]()}</small>
    </B>
  )
  return (
    <nav className="rail ad-rail" aria-label={t("Admin console")}>
      <B cls="rail-i" onClick={shutSet}>
        <span className="rail-ic">
          <I of={ChevronLeft} size={22} />
        </span>
        <small>{t("Back")}</small>
      </B>
      <hr />
      {ALL.map(place)}
    </nav>
  )
}

function Tabs({ at, open }: { at: Part; open: number }) {
  return (
    <div className="ptabs ad-tabs">
      <nav aria-label={t("Admin console")} style={{ "--at": ALL.indexOf(at), "--past": 0 } as React.CSSProperties}>
        <i />
        {ALL.map((k) => (
          <button key={k} type="button" className="focus-ring" aria-current={at === k ? "page" : undefined} onClick={() => navigate(pathOf(k))}>
            <span key={at === k ? "on" : "off"}>
              <I of={PARTS[k][1]} size={24} w={at === k ? 2.5 : undefined} />
              {k === "reports" && open > 0 && <em className="unread">{count(open)}</em>}
            </span>
            {PARTS[k][0]()}
          </button>
        ))}
      </nav>
    </div>
  )
}

function Console({ u, dev, at }: Omit<View, "s"> & { at: Part }) {
  const band = useBand(), [turns, setTurns] = useState(0), changed = () => setTurns((n) => n + 1)
  const { data: open, gone } = useAsked(() => admin.reports("open", 1), [at, turns])
  const id = numberIn(useQuery(), "report"), report = at === "reports" ? id : undefined
  const title = report === undefined ? undefined : t("Report #{n}", { n: report })
  const page = report !== undefined && <ReportPage key={report} id={report} dev={dev} changed={changed} shut={shutReport} />
  const pages = useStay(page ? [{ key: `r:${report}`, cls: "is-top", node: <section className="page" aria-label={title}>{page}</section> }] : [], 480)
  if (gone) return <Missing dev={dev} />

  const n = open?.total ?? 0
  const body: Record<Part, () => ReactNode> = {
    reports: () => <ReportList dev={dev} at={report} turns={turns} />,
    users: () => <Users u={u} dev={dev} changed={changed} />,
    dashboard: () => <Dashboard dev={dev} />,
  }
  if (dev === "p")
    return (
      <div className="mob">
        <div className={`root ${page ? "is-under" : ""}`} inert={!!page}>
          <Swap k={at} how={sideOf(...ALL)} cls="is-full">
            {body[at]()}
          </Swap>
          <Tabs at={at} open={n} />
        </div>
        {pages.map(layer)}
      </div>
    )
  const small = band === "small"
  return (
    <div className={`win ${small ? "is-small" : ""} ${small && at === "reports" && !page ? "is-list" : ""}`}>
      <Rail at={at} open={n} />
      {at === "reports" ? (
        <>
          <section className="list ad-list" aria-label={t("Reports")}>
            {body.reports()}
          </section>
          <section key={report ?? "none"} className="chat" aria-label={title}>
            {page || <None title={t("Pick a report to read it.")} />}
          </section>
        </>
      ) : (
        <section key={at} className="chat" aria-label={PARTS[at][0]()}>
          {body[at]()}
        </section>
      )}
    </div>
  )
}

export function AdminPage({ s, u, dev, at }: View & { at?: string }) {
  if (!s.account?.admin) return <Missing dev={dev} />
  return <Console u={u} dev={dev} at={at !== undefined && Object.hasOwn(PARTS, at) ? (at as Part) : "reports"} />
}
