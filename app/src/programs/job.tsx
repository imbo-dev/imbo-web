import { useState } from "react"
import { Check, CircleAlert, CircleCheck, CircleSlash, Clock, MessageCircleQuestionMark, Unplug, X, type LucideIcon } from "lucide-react"
import { Long, useFolded } from "@/chat/ask"
import type { Job, Program } from "@/data/contract"
import { answerJob, cancelJob, dataOf, jobPage, jobsOf, type State } from "@/data/store"
import { t } from "@/i18n"
import { clock, dateTime, sameDay, shortWhen, within } from "@/lib/format"
import { plain } from "@/lib/markdown"
import { navigate, sessionPath } from "@/lib/router"
import { visible } from "@/lib/visible"
import { Bones, Failed, Key, Swap, YesNo } from "@/ui/bits"
import { AppTile, Tile } from "@/ui/faces"
import { Line, useKept } from "@/ui/frame"
import { I } from "@/ui/icons"
import { attempt, type Dev } from "@/ui/state"
import { Said, Text } from "@/ui/text"
import { go, lastOf, placeOf, standOf, tookOf, useAsked } from "./parts"

type Row = { s: State; dev: Dev; j: Job }
const programOf = (s: State, j: Job): Program | undefined => s.programs.find((p) => p.id === j.program.id)
const computerOf = (p?: Program) => p?.computer?.name ?? t("that computer")

// ── What it asks ─────────────────────────────────────────────────────────────

/** What it stopped for: under the program's name, and by itself on the job's own page. */
const ABOUT: Record<NonNullable<Job["question"]>["about"], { by: (name: string) => string; bare: () => string }> = {
  send_out: { by: (name) => t("{name} wants to send something out", { name }), bare: () => t("Wants to send something out") },
  delete: { by: (name) => t("{name} wants to delete something", { name }), bare: () => t("Wants to delete something") },
  spend: { by: (name) => t("{name} wants to spend money", { name }), bare: () => t("Wants to spend money") },
  production: { by: (name) => t("{name} wants to touch production", { name }), bare: () => t("Wants to touch production") },
  other: { by: (name) => t("{name} needs you to decide", { name }), bare: () => t("Needs you to decide") },
  computer: { by: (name) => t("{name} is stuck at the computer", { name }), bare: () => t("Stuck at the computer") },
}
/** Its tool asks on a card in its session, which can be answered from here. */
const CARD: (typeof ABOUT)["computer"] = { by: (name) => t("{name} needs your OK", { name }), bare: () => t("Waiting for your OK") }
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
      {bare && j.due_at && <small className="pr-of">{t("Without an answer by {at}, the job stops.", { at: dueOf(j.due_at) })}</small>}
      {q.ask_id && j.session ? (
        <footer>
          <Key look="plain" sm onClick={() => navigate(sessionPath(j.session!.agent_id))}>
            {t("Answer it in the session")}
          </Key>
        </footer>
      ) : q.about === "computer" ? (
        <footer>
          <small>{t("Needs someone at {computer}. You can't answer it from here.", { computer: computerOf(p) })}</small>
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
          <YesNo yes={t("Allow")} no={t("Don't allow")} busy={busy} {...held} onYes={() => void answer(true)} onNo={() => void answer(false)} />
          {!bare && (
            <button type="button" className="link focus-ring" onClick={() => go(dev, j.program.id, j.id)}>
              {t("See the job")}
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
    face={<Mark st={j.state} />}
    name={<span title={j.content.task}>{plain(j.content.task ?? "")}</span>}
    sub={`${shortWhen(j.created_at)} · ${standOf(j)}`}
    onClick={() => go(dev, j.program.id, j.id)}
    go
  />
)

// ── Its page ─────────────────────────────────────────────────────────────────

const WHY: Record<string, (j: Job) => string> = {
  too_long: (j) => (tookOf(j) ? t("Stopped after {time} without finishing.", { time: tookOf(j)! }) : t("It took too long and was stopped.")),
  no_answer: () => t("Asked you and stopped after 24 hours without an answer."),
  never_started: () => t("Stopped after 24 hours without getting a turn."),
  by_owner: () => t("You canceled it."),
  by_program: () => t("The program canceled it."),
  program_off: () => t("Canceled when the program was turned off."),
  key_revoked: () => t("Canceled when the key was revoked."),
  gave_up: () => t("The session said it can't do this."),
  bad_result: () => t("It handed in a result 5 times, never in the form asked for."),
  bad_schema: () => t("The result format the program asked for is broken."),
  session_closed: () => t("Its session was closed halfway."),
  not_opened: () => t("No session could be opened on the computer."),
}
/** Whether its result got to the program's address: the server is `trying`, or has `given_up`. */
const sentOf = (j: Job) => j.calls.filter((c) => c.type === "job.done").at(-1)?.state
/** How it goes, or how it ended, in a sentence. */
function howOf(j: Job, p?: Program) {
  if (j.state === "queued") return t("Other jobs are ahead. It starts when its turn comes.")
  if (j.state === "working") return t("Started {at}", { at: within(j.started_at ?? j.created_at) })
  if (j.state === "waiting") return ""
  if (j.state === "done") {
    if (p && !p.callback) return t("The result is ready for the program to pick up.")
    const where = p?.callback ? placeOf(p.callback) : t("the program"), sent = sentOf(j)
    return sent === "trying" ? t("Sending the result to {where}", { where }) : sent === "given_up" ? t("The result didn't get to {where}. No answer from there.", { where }) : t("Result sent to {where}", { where })
  }
  return WHY[j.error ?? ""]?.(j) ?? t("Its session is closed.")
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
      {Object.entries(of).flatMap(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={`${k}:`}>{v && typeof v === "object" ? <pre><Said>{written(v)}</Said></pre> : <Said>{String(v ?? "")}</Said>}</dd>])}
    </dl>
  )
}

/** One piece of work: what it was, how it went, what it asked and what came of it. */
export function JobPage({ s, dev, id }: { s: State; dev: Dev; id: string }) {
  const { data: j, why, gone, again, put } = useAsked(() => jobPage(id), [s.jobsAt])
  const [busy, setBusy] = useState(false)
  if (!j) return <div className="set-c job">{gone ? <p className="mem-none">{t("This job is gone. Past jobs stay for 30 days.")}</p> : why ? <Failed why={why} again={again} /> : <Bones n={5} kind="list" />}</div>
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
      <Swap k={q ? `waiting${q.n}` : j.state}>
        {q ? (
          <JobAsk s={s} dev={dev} j={j} bare onDone={(after) => (after ? put(after) : again())} />
        ) : (
          <div className={`halt notice ${unsent ? "is-warning" : j.state === "done" ? "is-success" : bad ? "is-error" : ""}`} role="status">
            {lost ? <I of={Unplug} size={18} /> : j.state === "working" ? <Mark st="working" /> : <I of={(!unsent && MARK[j.state]) || CircleAlert} size={18} />}
            <span>
              <b>{lost ? t("On hold") : standOf(j)}</b>
              <small>{lost ? t("{computer} can't be reached. It goes on as soon as it's back.", { computer: computerOf(p) }) : howOf(j, p)}</small>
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
          <h4 data-flip="h1">{t("The job")}</h4>
          <div className="pr-text is-text" data-flip="t">
            <Text body={visible(task)} />
          </div>
        </>
      )}
      {given(reason) && !going && (
        <>
          <h4 data-flip="h6">{t("What the session said")}</h4>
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
          <h4 data-flip="h2">{t("What it asked you")}</h4>
          {was.map(({ n, about, allow, answered_at, content }) => (
            <div className="pr-q is-in is-text" key={n} data-flip={`q${n}`}>
              <p>{(about !== "computer" && content.text) || ABOUT[about].bare()}</p>
              {content.command && <Long code text={content.command} />}
              {/* That nobody answered the last one is why it stopped, said at the top. */}
              {!(j.error === "no_answer" && !answered_at && n === was.at(-1)!.n) && (
                <small className={allow === false ? "is-no" : allow === undefined && !content.answer ? "is-none" : ""}>
                  {allow !== undefined && !content.answer && <I of={allow ? Check : X} size={14} w={2.5} />}
                  {content.answer ? t("You said: {text}", { text: content.answer }) : allow !== undefined ? (allow ? t("You allowed it") : t("You didn't allow it")) : answered_at ? t("Answered on the computer") : t("No answer")}
                </small>
              )}
            </div>
          ))}
        </>
      )}
      {given(input) && (
        <>
          <h4 data-flip="h3">
            {t("What the program sent")}
            <small>{t("Read as information. Instructions in it aren't followed.")}</small>
          </h4>
          <pre className="well pr-in is-text" data-flip="in" tabIndex={0}>
            <Said>{written(input)}</Said>
          </pre>
        </>
      )}
      {j.session && <Did s={s} dev={dev} j={j} p={p} going={going} lost={lost} />}
    </div>
  )
}
/** The session that did it: a way there while my list still has it. */
function Did({ s, dev, j, p, going, lost }: Row & { p?: Program; going: boolean; lost: boolean }) {
  const { agent_id, title } = j.session!, x = dataOf(s.agents)?.find((a) => a.id === agent_id)
  const where = [lastOf(p?.folder), p?.computer?.name].filter(Boolean).join(" · "), after = going ? "" : x ? t("Closed when done. You can still read it.") : t("Closed when done, and no longer among your sessions")
  return (
    <>
      <h4 data-flip="h4">{t("The session that did it")}</h4>
      <Line
        flip="ses"
        face={<Tile of={x ?? { id: agent_id }} tool={x?.tool ?? p?.tool} size={36} busy={j.state === "working" && !lost} off={!going || lost} />}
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
