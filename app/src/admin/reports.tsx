import { Fragment, useEffect, useRef, useState } from "react"
import { ChevronLeft, CircleCheck } from "lucide-react"
import type { Report } from "@/data/contract"
import { ApiError, type ResolveAction } from "@/data/layer"
import { admin } from "@/data/store"
import { t } from "@/i18n"
import { clock, dateLabel, dateTime, fileSize, langOf, sameDay, shortWhen } from "@/lib/format"
import { useQuery } from "@/lib/router"
import { useAsked } from "@/programs/parts"
import { Row } from "@/shell/lists"
import { B, Bones, CopyKey, Ghost, Key, Oops, Swap, Tabs, useTry } from "@/ui/bits"
import { Avatar } from "@/ui/faces"
import { FileArt } from "@/ui/file"
import { I } from "@/ui/icons"
import { toast, type Dev } from "@/ui/state"
import { Asked, banning, banWords, Broken, Head, isGone, isLong, nameOf, None, numberIn, Pager, scrolls, spanOf, turn, usePages, when } from "./parts"

// Reports (API-062 to API-064): the list, and one of them with what was copied into it and what can be done about it.

const REASONS: Record<string, () => string> = {
  spam: () => t("Spam"),
  harassment: () => t("Harassment"),
  inappropriate_avatar: () => t("Inappropriate picture or name"),
  other: () => t("Something else"),
}
/** A reason newer than this page shows as sent. */
const reasonOf = (r: Report) => REASONS[r.reason]?.() ?? r.reason

// ── The list ─────────────────────────────────────────────────────────────────

/** Among all of them, how each one stands. What was done isn't in the list, only whether the account is banned now. */
const standOf = (r: Report) =>
  r.status === "open" ? <small className="is-link">{t("Open|report")}</small> : <small>{r.status === "dismissed" ? t("Dismissed") : r.target.banned ? t("Banned") : t("Handled")}</small>
const fromOf = (r: Report) => {
  const words = { reason: reasonOf(r), name: nameOf(r.reporter) }
  return r.group ? t("{reason}, from {name} in “{group}”", { ...words, group: r.group.name }) : t("{reason}, from {name} in a direct chat", words)
}

/** `at`: the one that is open. `turns`: goes up when one was handled. */
export function ReportList({ dev, at, turns }: { dev: Dev; at?: number; turns: number }) {
  const q = useQuery(), status = q.get("status") === "all" ? "all" : "open", page = numberIn(q, "page") ?? 1, key = `${status} ${page}`
  const { data, why, again } = useAsked(async () => ({ ...(await admin.reports(status, page)), key, page }), [key, turns])
  const box = useRef<HTMLDivElement>(null), here = data?.key === key ? data : undefined
  usePages(box, page, here)
  useEffect(() => void box.current!.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" }), [at, data?.key])
  return (
    <>
      <Head dev={dev} name={t("Reports")} />
      <Tabs
        label={t("Which reports")}
        value={status}
        pick={(k) => turn({ status: k === "all" ? k : undefined, page: undefined })}
        options={[
          ["open", t("Open|report")],
          ["all", t("All")],
        ]}
      />
      {data && isLong(data.total) && (
        <Pager page={page} total={data.total}>
          {t("{from}–{to} of {n}, newest first", spanOf(data.page, data.total))}
        </Pager>
      )}
      <div ref={box} className={scrolls(dev)}>
        {why && !here ? (
          <Broken why={why} again={again} />
        ) : !data ? (
          <Bones kind="list" />
        ) : !data.total ? (
          status === "open" ? <None title={t("No open reports")} sub={t("New ones show up here.")} /> : <None title={t("No reports yet")} />
        ) : (
          <div className="rows ad-rows" aria-busy={!here} inert={!here}>
            {data.reports.map((r) => (
              <Row
                key={r.id}
                id={`r:${r.id}`}
                on={dev === "d" && r.id === at}
                face={<Avatar name={nameOf(r.target)} src={r.target.avatar_url} size={dev === "p" ? 48 : 40} />}
                title={nameOf(r.target)}
                time={shortWhen(r.created_at)}
                prev={fromOf(r)}
                right={status === "all" && standOf(r)}
                onClick={() => turn({ report: r.id }, at === undefined)}
              />
            ))}
          </div>
        )}
      </div>
    </>
  )
}

// ── One of them ──────────────────────────────────────────────────────────────

/** Its own page on a phone, beside the list on a wide window. `changed`: it was handled. */
export function ReportPage({ id, dev, changed, shut }: { id: number; dev: Dev; changed: () => void; shut: () => void }) {
  const { data: r, why, gone, again, put } = useAsked(() => admin.report(id), [id])
  const done = useRef<HTMLDivElement>(null), mine = useRef(false)
  // The keys are gone once it is handled: the cursor goes to what says so.
  useEffect(() => {
    if (mine.current && r?.status !== "open") done.current?.focus()
  }, [r?.status])
  const link = <CopyKey label={t("Copy link")} text={`${location.origin}/admin?report=${id}`} />
  const name = (
    <span className="bar-t">
      <b>{t("Report #{n}", { n: id })}</b>
      {r && <small>{when(r.created_at)}</small>}
    </span>
  )
  return (
    <>
      {dev === "p" ? (
        <header className="ph is-chat">
          <B cls="back" aria-label={t("Back")} onClick={shut}>
            <I of={ChevronLeft} size={26} />
          </B>
          {name}
          {r && link}
        </header>
      ) : (
        <header className="bar">
          <Ghost cls="back-l" label={t("Back to the list")} onClick={shut}>
            <I of={ChevronLeft} size={20} />
          </Ghost>
          {name}
          {r && link}
        </header>
      )}
      <div className={scrolls(dev)}>
        {r ? (
          <div className="ad-doc">
            {r.status !== "open" && (
              <div ref={done} tabIndex={-1} className="halt notice is-info focus-ring">
                <I of={CircleCheck} size={18} />
                <span>
                  <b>{outcomeOf(r)}</b>
                  {r.resolved_at && <small>{when(r.resolved_at)}</small>}
                </span>
              </div>
            )}
            <About r={r} />
            <Copied r={r} />
          </div>
        ) : gone ? (
          <None title={t("This report isn't here.")} sub={t("Check the number in the link.")} />
        ) : why ? (
          <Broken why={why} again={again} />
        ) : (
          <Bones n={5} kind="talk" />
        )}
      </div>
      {r?.status === "open" && (
        <Actions
          r={r}
          onDone={(now) => {
            mine.current = true
            put(now)
            changed()
          }}
          onLate={() => {
            again()
            changed()
          }}
        />
      )}
    </>
  )
}

function outcomeOf(r: Report) {
  const name = nameOf(r.target)
  if (r.status === "dismissed") return t("Dismissed")
  return r.action === "ban" ? t("{name} was banned", { name }) : r.action === "remove_avatar" ? t("{name}'s photo was removed", { name }) : t("Handled")
}

/** Who. `big`: its picture is what the report is about. */
const Party = ({ label, p, big }: { label: string; p: Report["target"]; big?: boolean }) => (
  <div className="ad-who">
    <Avatar name={nameOf(p)} src={p.avatar_url} size={big ? 96 : 48} />
    <span>
      <small>{label}</small>
      <b className="is-text">
        {nameOf(p)}
        {p.banned && <em className="role is-red">{t("Banned")}</em>}
      </b>
      <small className="is-text num">
        {t("ID {id}", { id: p.id })}
        {p.email && !isGone(p) && ` · ${p.email}`}
      </small>
      {p.avatar_changed && <small className="is-warn">{t("The picture changed after this report")}</small>}
    </span>
  </div>
)
function About({ r }: { r: Report }) {
  return (
    <>
      <section className="ad-why">
        <h3>{reasonOf(r)}</h3>
        <p>{r.group ? t("In the group “{name}”, ID {id}", { name: r.group.name, id: r.group.id }) : t("In a direct chat")}</p>
      </section>
      <section className="ad-two">
        <Party label={t("Reported")} p={r.target} big={r.reason === "inappropriate_avatar" && !!r.target.avatar_url} />
        <Party label={t("Reported by")} p={r.reporter} />
      </section>
      {r.note && (
        <section>
          <h4>{t("What {name} wrote", { name: nameOf(r.reporter) })}</h4>
          <p className="well ad-note is-text" lang={langOf(r.note)}>
            {r.note}
          </p>
        </section>
      )}
    </>
  )
}

type Said = NonNullable<Report["messages"]>[number]
/** Shown before the rest is asked for. */
const FIRST = 7
/** The messages that were copied when it was made (ADR-039): the newest few, and those before them on request. */
function Copied({ r }: { r: Report }) {
  const [whole, setWhole] = useState(false), all = r.messages ?? [], more = all.length - FIRST, list = whole ? all : all.slice(-FIRST)
  const face = (id: number) => [r.target, r.reporter].find((p) => p.id === id)?.avatar_url
  /** They stand together: the same person, on the same day. */
  const runs = (a?: Said, b?: Said) => !!a && !!b && a.from.id === b.from.id && a.kind === b.kind && sameDay(a.created_at, b.created_at)
  return (
    <section>
      <h4>{t("Messages|report")}</h4>
      {all.length ? <small>{t("Copied when it was reported, 20 at most. Files show their name and size only.")}</small> : <p className="mem-none">{t("No messages were copied.")}</p>}
      {more > 0 && (
        <B cls="link ad-more" aria-expanded={whole} onClick={() => setWhole(!whole)}>
          {whole ? t("Show less") : more === 1 ? t("1 earlier message") : t("{n} earlier messages", { n: more })}
        </B>
      )}
      <div className="ad-talk">
        {list.map((m, i) => (
          <Fragment key={all.length - list.length + i}>
            {(!i || !sameDay(list[i - 1].created_at, m.created_at)) && <div className="day">{dateLabel(m.created_at)}</div>}
            <OneSaid m={m} src={face(m.from.id)} first={!runs(list[i - 1], m)} last={!runs(m, list[i + 1])} />
          </Fragment>
        ))}
      </div>
    </section>
  )
}
/** One of them, as it would stand in a chat: the words as they were sent, and files that can't be opened. */
function OneSaid({ m, src, first, last }: { m: Said; src?: string; first: boolean; last: boolean }) {
  const name = nameOf(m.from), files = m.files.length > 0
  const who = first && (
    <div className="who">
      <b title={name}>{name}</b>
      {m.kind === "request_note" && <span>{t("With a contact request")}</span>}
    </div>
  )
  const time = (cls = "") => (
    <time className={cls} dateTime={m.created_at} title={dateTime(m.created_at)}>
      {clock(m.created_at)}
    </time>
  )
  return (
    <div className={`m is-other ${first ? "is-first" : ""} ${last ? "is-last" : ""} ${files ? "has-more" : ""}`}>
      <span className="m-face">{last && <Avatar name={name} src={src} size={32} />}</span>
      <div className="m-body">
        {m.body ? (
          <div className="m-line">
            <div className={`bubble is-x ${first ? "" : "is-join-top"} ${last && !files ? "is-tail" : "is-join-bottom"}`}>
              {who}
              <div>
                <p lang={langOf(m.body)}>
                  {m.body}
                  <i className="t-gap" />
                </p>
              </div>
              {time("is-in-line")}
            </div>
          </div>
        ) : (
          who
        )}
        {files && (
          <div className="files">
            {m.files.map((f, i) => (
              <div key={i} className="filecard is-old">
                <FileArt name={f.name} />
                <span>
                  <b title={f.name}>{f.name}</b>
                  <small>{fileSize(f.size)}</small>
                </span>
              </div>
            ))}
          </div>
        )}
        {!m.body && <div className="m-after">{time()}</div>}
      </div>
    </div>
  )
}

/** What can be done with an open one. `onLate`: someone else handled it first. */
function Actions({ r, onDone, onLate }: { r: Report; onDone: (now: Report) => void; onLate: () => void }) {
  const { error, busy, run, clear } = useTry(), [asks, setAsks] = useState(false), [doing, setDoing] = useState<ResolveAction>()
  const box = useRef<HTMLElement>(null), back = useRef(false), name = nameOf(r.target), left = isGone(r.target)
  useEffect(() => {
    if (!asks && back.current) box.current!.querySelector<HTMLElement>("[data-ban]")?.focus()
    back.current = asks
  }, [asks])
  const go = (what: ResolveAction) => {
    if (busy) return
    setDoing(what)
    void run(async () => {
      const send = () => admin.resolve(r.id, what)
      try {
        onDone((await (what === "ban" ? banning(send) : send())).report)
      } catch (e) {
        if (!(e instanceof ApiError && e.type === "/errors/report-closed")) throw e
        toast(t("Someone handled this report already."), "warning")
        onLate()
      }
    })
  }
  const key = (what: ResolveAction) => ({ busy: busy && doing === what, "aria-disabled": busy || undefined, onClick: () => go(what) })
  return (
    <footer ref={box} className="dock ad-dock">
      <Swap k={asks ? "sure" : "keys"}>
        {asks ? (
          <Asked yes={t("Ban")} busy={busy} error={error} onYes={() => go("ban")} onNo={() => (clear(), setAsks(false))}>
            {banWords(name)}
          </Asked>
        ) : (
          <>
            <Oops>{error}</Oops>
            <div className="ad-keys">
              {!left && (
                <>
                  <Key look="danger" data-ban="" aria-disabled={busy || undefined} onClick={() => !busy && (clear(), setAsks(true))}>
                    {t("Ban…")}
                  </Key>
                  <Key look="plain" disabled={!r.target.avatar_url} {...key("remove_avatar")}>
                    {t("Remove photo")}
                  </Key>
                </>
              )}
              <Key look="plain" {...key("dismiss")}>
                {t("Dismiss")}
              </Key>
              {left ? <small>{t("This account was deleted.")}</small> : !r.target.avatar_url && <small>{t("They have no photo.")}</small>}
            </div>
          </>
        )}
      </Swap>
    </footer>
  )
}
