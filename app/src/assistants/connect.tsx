import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { CircleCheck, Clock, Lock } from "lucide-react"
import type { Helper } from "@/data/contract"
import { connectHelper, helperOnComputer, mailHelperLink, retry, saidTo, sentOff, type State } from "@/data/store"
import { t } from "@/i18n"
import { useAfter } from "@/lib/after"
import { goUp, navigate, sessionPath } from "@/lib/router"
import { Copied, Failed, Fold, Key, Swap, useTry } from "@/ui/bits"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { copy, useUi, type Dev } from "@/ui/state"
import { TieArt } from "./art"
import { addressOf, bare, HOMES, homeOf, type Home } from "./homes"
import { HookFields, useHook } from "./hook"
import { PickRows } from "./pick"
import { connectPath, isMet, openOf, stepOf } from "./steps"
import { Words } from "./words"

// Connecting an assistant (prototype/parts/9-dot-tie.js): Imbo is added where it lives, allowed on Imbo's own page, and it is told
// to listen; Grok Bot's webhook is brought back besides. The server sees each of them done, so the numbers turn into ticks by
// themselves, from whichever device it was; left and come back to, it goes on from there.

const Only = ({ children }: { children: string }) => (
  <p className="h-only">
    <I of={Lock} size={15} />
    <span>{children}</span>
  </p>
)

type Sub = { k: string; body: ReactNode; warn?: boolean }
/**
 * One step. Its key keeps its place while it isn't its turn, so that no words are folded anew as they are ticked off. The words it
 * is told are the longest there is: a row that has had them stays that high, and what is under it stays where it is; `slim`: all is
 * done and the boxes under it go, and it goes back along with them. As its turn ends its key goes the way it looked.
 */
function Step({ n, now, ok, name, sub, act, slim, children }: { n: number; now: boolean; ok: boolean; name: string; sub: Sub; act?: string; slim?: boolean; children?: ReactNode }) {
  const li = useRef<HTMLLIElement>(null), tall = useRef(0), says = sub.k === "word", kept = useRef({ act, children }), key = now ? { act, children } : kept.current
  useLayoutEffect(() => {
    kept.current = key
    const { style } = li.current!
    if (says) {
      style.minHeight = ""
      tall.current = li.current!.offsetHeight
    } else if (tall.current) {
      Object.assign(style, { transition: "none", minHeight: `${tall.current}px` })
      if (!slim) return
      void li.current!.offsetHeight
      tall.current = 0
      Object.assign(style, { transition: "", minHeight: "" })
    }
  })
  return (
    <li ref={li} className={`${now ? "is-now" : ok ? "is-ok" : ""} ${slim ? "is-slim" : ""}`} aria-current={now ? "step" : undefined}>
      <span className="tie-n">
        <i>{n}</i>
        <I of={CircleCheck} size={28} />
      </span>
      <span className="line-t">
        <b data-flip={`tie${n}`}>{name}</b>
        <small className={sub.warn ? "is-warn" : ""} aria-live="polite">
          <Swap k={sub.k}>{sub.body}</Swap>
        </small>
      </span>
      <span className="tie-k" inert={!now}>
        <Swap k={key.act ?? ""}>{key.children}</Swap>
      </span>
    </li>
  )
}

/** Pressed once it goes white: it is their turn, not to be pressed again. `again`: what it says from then on, once the tick has gone. */
function CopyGo({ n, text, done, again, onClick }: { n: number; text: string; done: boolean; again?: string; onClick: () => void }) {
  const k = `tie${n}`, ticked = useUi().copied === k
  return (
    <Key look={done ? "plain" : undefined} sm cls={again ? "" : "is-short"} onClick={onClick}>
      <Copied k={k} size={15} text={done && !ticked && again ? again : text} />
    </Key>
  )
}
/** "Paste" and the address after it stay on one line. */
const whole = (text: string) => text.split(/(?=(?:粘贴|paste) )/).map((x, i) => (i ? <span key={x} className="tie-w">{x}</span> : x))
const open = (url: string) => void window.open(url, "_blank", "noopener")

function Steps({ s, dev, home, h }: { s: State; dev: Dev; home: Home; h?: Helper }) {
  const { busy, error, run } = useTry(), [going, setGoing] = useState(false), id = h?.id, a = h?.assistant, far = dev === "p"
  const at = stepOf(home, h), done = at > home.steps, four = home.steps === 4, hook = useHook(id)
  // Once it was let in again nothing says any more that it had been here, but the title stays.
  const [back, setBack] = useState(!!h && isMet(h))
  if (!back && a?.gone) setBack(true)

  const said = id && !done ? s.ties.said[id] : undefined, late = useAfter(said, home.slow ? 3_600_000 : 180_000) && !!home.miss, wait = !!said && !late
  // One that fell silent has its task still, as far as is known: only what it is woken by is to be pasted anew.
  const made = four && at === 3 && a?.gone === "silent", paste = made || (four && at === 3 && !!said), mute = !done && hook.now === "none"
  const sent = going ? ({ by: "here" } as const) : id ? s.ties.sent[id] : undefined, here = sent?.by === "here", away = !!sent && !here

  const opened = useRef(done)
  useEffect(() => {
    if (!done) return
    // Both are glad for a moment first; one that was connected before has nothing to be done here.
    const wait = setTimeout(() => goUp(sessionPath(id!)), opened.current ? 0 : 1100)
    return () => clearTimeout(wait)
  }, [done, id])

  /** That I set out to connect it is told once a key is pressed; looking at the page doesn't count. */
  const begin = () => connectHelper(id ? { id } : { tool: home.tool })
  const fromHere = () => {
    if (busy) return
    setGoing(true)
    void run(async () => {
      const mine = await begin()
      if (mine) sentOff(mine.id, { by: "here" })
    }).then(() => setGoing(false))
  }
  const toComputer = () =>
    run(async () => {
      const mine = await begin()
      if (mine) sentOff(mine.id, { by: "computer", on: await helperOnComputer(mine.id) })
    })
  const toMail = () =>
    run(async () => {
      if (await mailHelperLink(id!)) sentOff(id!, { by: "mail" })
    })

  const address = a?.address ?? addressOf(home), url = bare(address), name = home.app
  const oops: Sub | undefined = error ? { k: error, body: error, warn: true } : undefined
  const onIt = (): Sub => (sent?.by === "computer" && sent.on ? { k: "on", body: t("Continue on {name}", { name: sent.on }) } : { k: "off", body: t("No computer online") })

  // The first: on this very computer, or, from a phone, on one of mine; with nobody at it, by mail.
  const first = (): Sub =>
    far
      ? !away
        ? { k: "", body: home.web ? t("Browser only") : t("On your computer", { name }) }
        : sent.by === "mail"
          ? { k: "mail", body: t("Link sent to {mail}|assistants", { mail: s.account?.email ?? "" }) }
          : onIt()
      : home.web && here
        ? { k: "sent", body: whole(t("Copied {url}. Paste it in plugins", { url })) }
        : { k: "", body: whole(t(home.add, { url })) }
  const firstKey = far ? (
    <Key look={away ? "plain" : undefined} sm busy={busy} onClick={away ? toMail : toComputer}>
      {!away ? t("Use computer") : sent.by === "mail" ? t("Resend|assistants") : t("Send by email")}
    </Key>
  ) : (
    <CopyGo
      n={1}
      text={home.web ? t("Copy & open") : t("Copy URL")}
      done={here}
      again={home.web ? t("Reopen") : t("Copy URL")}
      onClick={() => {
        void copy("tie1", address)
        if (home.web) open(home.web.page)
        fromHere()
      }}
    />
  )

  // The second comes up by itself once it is added. One that was connected before has to be gone to; so has one that came to nothing.
  const no = !!a?.denied || !!a?.lost, anew = !!a?.gone && !sent
  const second = (): Sub => {
    if (no) {
      const app = a!.lost ? t("Didn't finish connecting. Reconnect in {name}", { name }) : t("You chose Don't allow. Reconnect in {name}", { name })
      return { k: a!.lost ? "lost" : "no", body: home.web ? (a!.lost ? t("Didn't finish connecting") : t("You chose Don't allow")) : app, warn: true }
    }
    if (at === 2 && far && sent?.by === "computer") return onIt()
    if (anew) return { k: "anew", body: !home.web ? t("Reconnect Imbo in {name}", { name }) : far ? t("Browser only") : t("In your browser") }
    return { k: "", body: t("Opens by itself once added") }
  }
  const secondKey = home.web && (
    <Key
      look={no || anew ? undefined : "plain"}
      sm
      busy={busy}
      onClick={() => {
        if (far) return void toComputer()
        open(home.web!.page)
        fromHere()
      }}
    >
      {no ? t("Reconnect") : !anew ? t("Reopen") : far ? t("Use computer") : t("Open page")}
    </Key>
  )

  const quote = (
    <>
      <Words home={home} quoted />
      {home.rule && !late && <span className="tie-r">{t(home.rule)}</span>}
    </>
  )
  const art = <TieArt dev={dev} homes={[home]} done={done} />
  return (
    <div className={`make tie is-${home.path}`}>
      {/* It makes room for the boxes, and is back once they are gone. */}
      {four ? <Fold open={!paste}>{art}</Fold> : art}
      <h2>{back ? t("Reconnect {name}", { name: h?.title ?? home.mate }) : t("Connect your {name}", { name: home.mate })}</h2>
      <p className="tie-p">{back ? t("Your chat is still here, ready to pick up.") : t("Chat in Imbo. It can ask your sessions for you.")}</p>
      <ol>
        <Step n={1} now={at === 1} ok={at > 1} name={t("Add Imbo in {name}", { name })} sub={at > 1 ? { k: "ok", body: t("Added") } : (oops ?? first())} act={far ? (sent?.by ?? "") : ""}>
          {firstKey}
        </Step>
        <Step n={2} now={at === 2} ok={at > 2} name={t("Allow on Imbo's page")} sub={at > 2 ? { k: "ok", body: t("Allowed") } : (at === 2 && oops) || second()} act={no ? "no" : anew ? "anew" : ""}>
          {secondKey}
        </Step>
        <Step
          n={3}
          now={at === 3 && !made}
          ok={done || made}
          name={t(home.tell)}
          slim={four && (done || made)}
          sub={done || made ? { k: "ok", body: t(home.heard) } : wait && home.wait ? { k: "wait", body: t(home.wait) } : { k: "word", body: quote }}
          act={late ? "late" : ""}
        >
          <CopyGo
            n={3}
            text={home.web ? t("Copy & open") : t("Copy")}
            done={wait}
            again={home.web ? t("Copy & open") : undefined}
            onClick={() => {
              void copy("tie3", t(home.word)).then((ok) => ok && saidTo(id!))
              if (home.web) open(home.web.chat)
            }}
          />
        </Step>
        {four && (
          <>
            <Step
              n={4}
              now={paste}
              ok={done}
              name={t("Paste the webhook")}
              sub={
                done
                  ? { k: "ok", body: t("Connected") }
                  : hook.now === "try"
                    ? { k: "try", body: t("Connecting to Grok Bot…") }
                    : mute
                      ? { k: "none", body: hook.why ?? t("No response. Check that the task was created"), warn: true }
                      : { k: "", body: t("Copy the Webhook URL and Webhook key from the task panel") }
              }
              act={mute ? "none" : ""}
            >
              {mute && (
                <Key sm onClick={() => void hook.send()}>
                  {t("Retry")}
                </Key>
              )}
            </Step>
            <li className="tie-more">
              <HookFields hook={hook} open={paste} />
            </li>
          </>
        )}
      </ol>
      {home.miss && (
        <Fold open={late && at === 3}>
          <div className="halt notice is-warning">
            <I of={Clock} size={18} />
            <span>
              <b>{t(home.miss[0], { name: home.mate })}</b>
              {t(home.miss[1])}
            </span>
          </div>
        </Fold>
      )}
      <Only>{t("Only you can find it and talk to it")}</Only>
    </div>
  )
}

/** `at`: whose steps, by the last part of its address or the ID of one that is begun; without it, which one is asked. */
export function Connect({ s, dev, at }: View & { at?: string }) {
  const kind = HOMES.find((x) => x.path === at), h = kind ? openOf(s, kind) : s.helpers.find((x) => x.id === at), home = kind ?? (h && homeOf(h.tool)), lost = !!at && !home && s.agents.status === "ready"
  // Once there is one, the page is its own: by the time it is connected this address would mean another one.
  const to = lost ? connectPath() : kind && h ? connectPath(h.id) : undefined
  useEffect(() => {
    if (to) navigate(to, { replace: true })
  }, [to])
  if (s.agents.status === "error" && !h) return <Failed why={s.agents.error.message} again={() => void retry("agents")} />
  if (s.agents.status === "loading" || lost) return null
  if (home) return <Steps key={home.path} s={s} dev={dev} home={home} h={h} />
  return (
    <div className="make tie">
      <TieArt dev={dev} homes={HOMES} />
      <h2>{t("Connect an assistant")}</h2>
      <p className="tie-p">{t("Chat in Imbo. They can ask your sessions for you.")}</p>
      <PickRows s={s} />
      <Only>{t("Only you can find them and talk to them")}</Only>
    </div>
  )
}
