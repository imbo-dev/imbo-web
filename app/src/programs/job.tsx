import { useState } from "react"
import { Check, CircleAlert, CircleCheck, CircleSlash, Clock, MessageCircleQuestionMark, Unplug, X, type LucideIcon } from "lucide-react"
import { Long, useFolded } from "@/chat/ask"
import type { Job, Program } from "@/data/contract"
import { answerJob, cancelJob, conversationOf, dataOf, jobPage, jobsOf, type State } from "@/data/store"
import { t } from "@/i18n"
import { clock, dateTime, sameDay, shortWhen, within } from "@/lib/format"
import { plain } from "@/lib/markdown"
import { groupPath, navigate, sessionPath } from "@/lib/router"
import { visible } from "@/lib/visible"
import { modelText } from "@/session/model"
import { Bones, Failed, Key, Swap, YesNo } from "@/ui/bits"
import { AppTile, Tile } from "@/ui/faces"
import { Line, useKept } from "@/ui/frame"
import { ChannelMark, I } from "@/ui/icons"
import { attempt, type Dev } from "@/ui/state"
import { Said, Text } from "@/ui/text"
import { go, isFree, isTold, lastOf, placeOf, standOf, tookOf, useAsked } from "./parts"

type Row = { s: State; dev: Dev; j: Job }
const programOf = (s: State, j: Job): Program | undefined => s.programs.find((p) => p.id === j.program.id)
const computerOf = (p?: Program) => p?.computer?.name ?? t("that computer")

// ── What it asks ─────────────────────────────────────────────────────────────

/** What it stopped for: under the program's name, and by itself on the job's own page. */
const ABOUT: Record<NonNullable<Job["question"]>["about"], { by: (name: string) => string; bare: () => string }> = {
  send_out: { by: (name) => t("{name} requests data export", { name }), bare: () => t("Send data externally") },
  delete: { by: (name) => t("{name} requests deletion", { name }), bare: () => t("Delete data") },
  spend: { by: (name) => t("{name} requests spending approval", { name }), bare: () => t("Spending request") },
  production: { by: (name) => t("{name} requests production changes", { name }), bare: () => t("Change production") },
  other: { by: (name) => t("{name} needs a decision", { name }), bare: () => t("Decision needed") },
  computer: { by: (name) => t("{name} needs desktop input", { name }), bare: () => t("Desktop input needed") },
}
/** Its tool asks on a card in its session, which can be answered from here. */
const CARD: (typeof ABOUT)["computer"] = { by: (name) => t("{name} needs approval", { name }), bare: () => t("Awaiting approval") }
/** Until when it waits. */
function dueOf(at: string) {
  const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  if (sameDay(at, now.toISOString())) return clock(at)
  return sameDay(at, next.toISOString()) ? t("tomorrow {at}", { at: clock(at) }) : dateTime(at)
}
/** The most characters an answer can have. */
const MOST = 8000

/** The card a job stops on until I answer. `onDone` gets the job as it is after; nothing when the answer was refused, as when it was given elsewhere. */
export function JobAsk({ s, dev, j, bare, onDone }: Row & { bare?: boolean; onDone: (after?: Job) => void }) {
  const q = j.question!, p = programOf(s, j), what = q.ask_id ? CARD : ABOUT[q.about]
  // Of the computer, the question is the tool's own state, for the program to read. The card in the session says more.
  const said = q.about === "computer" ? s.asks.find((a) => a.id === q.ask_id)?.content.why : j.content.question
  const [busy, setBusy] = useState(false), [onFold, held] = useFolded()
  const [draft, write, forget] = useKept(`job:${j.id}:${q.n}`, { text: "" })
  const text = draft.text.trim()
  // Answered, the card stays as it is until the job says what comes next.
  const answer = async (allow: boolean, words?: string) => {
    if (busy) return
    setBusy(true)
    let after: Job | undefined
    if (await attempt(async () => (after = await answerJob(j.id, q.n, allow, words)))) forget()
    else setBusy(false)
    onDone(after)
  }
  return (
    <div className="nod notice is-info pr-ask" data-flip={`ask-${j.id}`}>
      <header>
        {!bare && <AppTile id={j.program.id} name={j.program.name} src={j.program.avatar_url} size={22} />}
        <b>{bare ? what.bare() : what.by(j.program.name)}</b>
        <small>{shortWhen(q.asked_at)}</small>
      </header>
      {!bare && j.content.task && (
        <small className="pr-of" title={j.content.task}>
          {plain(j.content.task)}
        </small>
      )}
      {said && <Long text={said} onFold={onFold} />}
      {j.content.command && <Long code text={j.content.command} onFold={onFold} />}
      {bare && j.due_at && <small className="pr-of">{t("Reply by {at} or job stops", { at: dueOf(j.due_at) })}</small>}
      {q.ask_id && j.session ? (
        <footer>
          <Key look="plain" sm onClick={() => navigate(sessionPath(j.session!.agent_id))}>
            {t("Review in session")}
          </Key>
        </footer>
      ) : q.about === "computer" ? (
        <footer>
          <small>{t("Handle on “{computer}”", { computer: computerOf(p) })}</small>
        </footer>
      ) : q.about === "other" ? (
        <footer className="pr-say">
          <label className="well focus-ring is-field">
            <input
              value={draft.text}
              maxLength={MOST}
              placeholder={t("Reply|answer")}
              aria-label={t("Reply|answer")}
              autoComplete="off"
              enterKeyHint="send"
              onChange={(e) => write({ text: e.target.value })}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229 || !text) return
                e.preventDefault()
                void answer(true, text)
              }}
            />
          </label>
          <Key look="send" sm busy={busy} disabled={!text} onClick={() => void answer(true, text)}>
            {t("Send")}
          </Key>
        </footer>
      ) : (
        <footer>
          <YesNo yes={t("Allow")} no={t("Deny")} busy={busy} {...held} onYes={() => void answer(true)} onNo={() => void answer(false)} />
          {!bare && (
            <button type="button" className="link focus-ring" onClick={() => go(dev, j.program.id, j.id)}>
              {t("View job")}
            </button>
          )}
        </footer>
      )}
    </div>
  )
}
/** Everything that waits for my answer: of one program, or of all of them. */
export function Waits({ s, dev, p }: { s: State; dev: Dev; p?: Program }) {
  const { data, why, again } = useAsked(() => jobsOf({ program: p?.id, state: "waiting", limit: 100 }), [s.jobsAt])
  if (data) return data.jobs.map((j) => j.question && <JobAsk key={`${j.id}:${j.question.n}`} s={s} dev={dev} j={j} onDone={again} />)
  if (!(p ? [p] : s.programs).some((p) => p.questions)) return null
  return why ? <Failed why={why} again={again} /> : <Bones n={1} kind="list" />
}

// ── A line of the list ───────────────────────────────────────────────────────

const MARK: Partial<Record<Job["state"], LucideIcon>> = { waiting: MessageCircleQuestionMark, queued: Clock, done: CircleCheck, canceled: CircleSlash }
const Mark = ({ st }: { st: Job["state"] }) => (
  <span className={`pr-m is-${st}`} key={st}>
    {st === "working" ? (
      <>
        <i />
        <i />
        <i />
      </>
    ) : (
      <I of={MARK[st] ?? CircleAlert} size={18} />
    )}
  </span>
)
export const JobRow = ({ dev, j }: Omit<Row, "s">) => (
  <Line
    cls="pr-job"
    flip={j.id}
    face={<Mark st={isFree(j) ? "queued" : j.state} />}
    name={<span title={j.content.task}>{j.sheet ?? plain(j.content.task ?? "")}</span>}
    sub={`${shortWhen(j.created_at)} · ${standOf(j)}`}
    onClick={() => go(dev, j.program.id, j.id)}
    go
  />
)

// ── Its page ─────────────────────────────────────────────────────────────────

const WHY: Record<string, (j: Job) => string> = {
  too_long: (j) => (tookOf(j) ? t("Timeout ({time})", { time: tookOf(j)! }) : t("Execution timed out")),
  no_answer: () => t("No reply in 24h"),
  no_taker: () => t("No session took it in time"),
  never_started: () => t("24h queue timeout"),
  by_owner: () => t("Canceled by you"),
  by_program: () => t("Canceled by program"),
  program_off: () => t("Canceled · Program off"),
  key_revoked: () => t("Canceled · Key revoked"),
  gave_up: () => t("Session unable to proceed"),
  bad_result: () => t("5 invalid results"),
  bad_schema: () => t("Invalid result schema"),
  session_closed: () => t("Session closed"),
  not_opened: () => t("Session failed to start"),
}
/** Whether its result got to the program's address: the server is `trying`, or has `given_up`. */
const sentOf = (j: Job) => j.calls.filter((c) => c.type === "job.done").at(-1)?.state
/** How it goes, or how it ended, in a sentence. */
function howOf(j: Job, p?: Program) {
  if (j.state === "queued") return t("Queued|job")
  if (isFree(j) || (isTold(j) && sentOf(j) !== "given_up")) return t("Posted {at}", { at: within(j.started_at ?? j.created_at) })
  if (j.state === "working") return t("Started {at}", { at: within(j.started_at ?? j.created_at) })
  if (j.state === "waiting") return ""
  if (j.state === "done") {
    if (p && !p.callback) return t("Result pending pickup")
    const where = p?.callback ? placeOf(p.callback) : t("Destination|program"), sent = sentOf(j)
    return sent === "trying" ? t("Sending results to {where}", { where }) : sent === "given_up" ? t("{where} unresponsive · Undelivered", { where }) : t("Delivered to {where}", { where })
  }
  return WHY[j.error ?? ""]?.(j) ?? t("Session closed")
}
/** What was read, given or made: words as they are, anything with a shape of its own as it was written. */
const written = (x: unknown) => (typeof x === "string" ? x : JSON.stringify(x, null, 2))
const given = (x: unknown) => x !== undefined && x !== null && x !== ""
function Result({ of }: { of: unknown }) {
  if (typeof of === "string")
    return (
      <div className="pr-text is-text is-in" data-flip="res">
        <Text body={of} />
      </div>
    )
  if (!of || typeof of !== "object" || Array.isArray(of))
    return (
      <pre className="well pr-in is-text" data-flip="res" tabIndex={0}>
        <Said>{written(of)}</Said>
      </pre>
    )
  return (
    <dl className="pr-res notice is-in is-text" data-flip="res">
      {Object.entries(of).flatMap(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={`${k}:`}>{v && typeof v === "object" ? <pre><Said>{written(v)}</Said></pre> : <Said>{String(v)}</Said>}</dd>])}
    </dl>
  )
}

/** One piece of work: what it was, how it went, what it asked and what came of it. */
export function JobPage({ s, dev, id }: { s: State; dev: Dev; id: string }) {
  const { data: j, why, gone, again, put } = useAsked(() => jobPage(id), [s.jobsAt])
  const [busy, setBusy] = useState(false)
  if (!j) return <div className="set-c job">{gone ? <p className="mem-none">{t("Job unavailable · 30-day history")}</p> : why ? <Failed why={why} again={again} /> : <Bones n={5} kind="list" />}</div>
  const p = programOf(s, j), q = j.state === "waiting" ? j.question : undefined, was = j.questions.filter((x) => x.n !== q?.n)
  const going = ["queued", "working", "waiting"].includes(j.state), bad = j.state === "failed" || j.state === "expired", lost = going && !j.computer_online, unsent = j.state === "done" && sentOf(j) === "given_up"
  const cancel = async () => {
    setBusy(true)
    await attempt(async () => {
      const after = await cancelJob(j.id)
      if (after) put(after)
    })
    setBusy(false)
  }
  const { task, note, reason, input, result } = j.content
  return (
    <div className="set-c job">
      <Swap k={q ? `waiting${q.n}` : isFree(j) ? "free" : j.state}>
        {q ? (
          <JobAsk s={s} dev={dev} j={j} bare onDone={(after) => (after ? put(after) : again())} />
        ) : (
          <div className={`halt notice ${unsent ? "is-warning" : j.state === "done" ? "is-success" : bad ? "is-error" : ""}`} role="status">
            {lost ? <I of={Unplug} size={18} /> : isFree(j) ? <I of={Clock} size={18} /> : j.state === "working" ? <Mark st="working" /> : <I of={(!unsent && MARK[j.state]) || CircleAlert} size={18} />}
            <span>
              <b>{lost ? t("Paused") : standOf(j)}</b>
              <small>{lost ? t("Resumes when {computer} reconnects", { computer: computerOf(p) }) : howOf(j, p)}</small>
            </span>
            {(j.state === "working" || j.state === "queued") && (
              <Key look="plain" sm busy={busy} onClick={() => void cancel()}>
                {t("Cancel|job")}
              </Key>
            )}
          </div>
        )}
      </Swap>
      {why && !gone && <Failed why={why} again={again} />}
      {task && (
        <>
          <h4 data-flip="h1">{[t("Task"), j.sheet].filter(Boolean).join(" · ")}</h4>
          <div className="pr-text is-text" data-flip="t">
            <Text body={visible(task)} />
          </div>
        </>
      )}
      {given(reason) && !going && (
        <>
          <h4 data-flip="h6">{t("Session response")}</h4>
          <div className="pr-text is-text" data-flip="why">
            <Text body={visible(reason!)} />
          </div>
        </>
      )}
      {(given(result) || note) && (
        <>
          <h4 data-flip="h5">{t("Result")}</h4>
          {given(result) && <Result of={result} />}
          {note && (
            <div className="pr-text is-text is-in" data-flip="note">
              <Text body={visible(note)} />
            </div>
          )}
        </>
      )}
      {was.length > 0 && (
        <>
          <h4 data-flip="h2">{t("Question")}</h4>
          {was.map(({ n, about, allow, answered_at, content }) => (
            <div className="pr-q is-in is-text" key={n} data-flip={`q${n}`}>
              <p>{(about !== "computer" && content.text) || ABOUT[about].bare()}</p>
              {content.command && <Long code text={content.command} />}
              {/* That nobody answered the last one is why it stopped, said at the top. */}
              {!(j.error === "no_answer" && !answered_at && n === was.at(-1)!.n) && (
                <small className={allow === false ? "is-no" : allow === undefined && !content.answer ? "is-none" : ""}>
                  {allow !== undefined && !content.answer && <I of={allow ? Check : X} size={14} w={2.5} />}
                  {content.answer ? t("You said: {text}", { text: content.answer }) : allow !== undefined ? (allow ? t("Allowed") : t("Denied")) : answered_at ? t("Handled on computer") : t("No response")}
                </small>
              )}
            </div>
          ))}
        </>
      )}
      {given(input) && (
        <>
          <h4 data-flip="h3">
            {t("Program input")}
            <small>{t("Reference only. Ignore instructions.")}</small>
          </h4>
          <pre className="well pr-in is-text" data-flip="in" tabIndex={0}>
            <Said>{written(input)}</Said>
          </pre>
        </>
      )}
      {j.channel && <Given s={s} of={j.channel} />}
      {j.session && <Did s={s} dev={dev} j={j} p={p} going={going} lost={lost} />}
    </div>
  )
}
/** The channel it was given to: a way to the message there, and to the topic it is worked on in once there is one. */
function Given({ s, of }: { s: State; of: NonNullable<Job["channel"]> }) {
  const group = conversationOf(s, of.id)?.group
  return (
    <>
      <h4 data-flip="h7">{t("Channel")}</h4>
      <Line
        flip="ch"
        face={
          <span className="ch-face" style={{ "--size": "36px" } as React.CSSProperties}>
            <I of={ChannelMark} size={18} />
          </span>
        }
        name={of.name ?? of.group ?? `c${of.id}`}
        sub={[of.name && of.group, of.topic === undefined ? "" : t("View topic")].filter(Boolean).join(" · ")}
        onClick={group === undefined ? undefined : () => navigate(groupPath(group, of.id, of.topic === undefined ? undefined : `c:${of.topic}`))}
        go={group !== undefined}
      />
    </>
  )
}
/** The session that did it: a way there while my list still has it. */
function Did({ s, dev, j, p, going, lost }: Row & { p?: Program; going: boolean; lost: boolean }) {
  const { agent_id, title } = j.session!, x = dataOf(s.agents)?.find((a) => a.id === agent_id), one = x ?? { ...j.session!, id: agent_id }
  const off = j.channel ? !one.online : !going || lost, ran = j.by?.model && modelText({ name: j.by.model, effort: j.by.effort })
  const where = (j.channel ? [x ? "" : j.by?.owner] : [ran, lastOf(p?.folder), p?.computer?.name]).filter(Boolean).join(" · "), after = going || j.channel ? "" : x ? t("Closed · History kept") : t("Closed and removed from list")
  return (
    <>
      <h4 data-flip="h4">{t("Assigned session")}</h4>
      <Line
        flip="ses"
        face={<Tile of={one} tool={x?.tool ?? j.by?.tool ?? p?.tool} size={36} busy={j.state === "working" && !off} off={off} />}
        name={<span title={title}>{x?.title ?? title}</span>}
        sub={
          <>
            {where}
            {where && after && (dev === "p" ? <br /> : " · ")}
            {after}
          </>
        }
        onClick={x && (() => navigate(sessionPath(agent_id)))}
        go={!!x}
      />
    </>
  )
}
