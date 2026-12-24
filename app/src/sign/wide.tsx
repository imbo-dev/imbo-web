import { useEffect, useLayoutEffect, useRef, type FormEvent, type ReactNode } from "react"
import { ArrowUpRight, ChevronLeft, ImagePlus } from "lucide-react"
import { joinLink, mailDownloadLink } from "@/data/store"
import { t } from "@/i18n"
import { groupPath, navigate } from "@/lib/router"
import { useOwnPicture } from "@/lib/useObjectUrl"
import { Copied, CopyKey, Ghost, Key, Oops, sideOf, Spin, Swap, useTry, YesNo } from "@/ui/bits"
import { Avatar, Place } from "@/ui/faces"
import { I } from "@/ui/icons"
import { copy, toast } from "@/ui/state"
import { Cast, Stills, type Aim, type Face } from "./cast"
import type { Flow } from "./flow"
import { Agree, Another, CodeHint, Codes, COMMAND, Hint, Lines, MailHint, Mark, over, Parts, SITE, WRITE_TO } from "./parts"
import type { Invited } from "./sign"
import type { Account } from "@/data/contract"

// Signing in on a wide window (prototype/screens/d-welcome*.js): on the left one thing at a time, its title, what is
// said about it and what is filled in each on a line of their own that never moves; on the right the two characters, and
// what they look at.

/** The stage is laid out 724 wide and 760 tall and drawn smaller where there is less. */
const TALL = 760
const SPOT = { wide: { y: 408, r: 110, gap: 178 }, lift: { y: 316, r: 110, gap: 178 }, bye: { y: 408, r: 110, gap: 196 } }
type Mood = { white?: Face; ink?: Face; say?: "w" | "k"; card?: boolean; look?: "field" | "card"; hop?: number; no?: number }
const scaleOf = (w: number, h: number) => Math.min(1.2, w / 660, h / 640)
function pair(m: Mood, w: number, h: number): Aim {
  const k = scaleOf(w, h), { y, r, gap } = m.card ? SPOT.lift : m.white === "bye" ? SPOT.bye : SPOT.wide, x = w / 2, top = h / 2 - (TALL / 2) * k
  const look = m.look === "field" ? { x: -200, y: top + 304 * k } : m.look === "card" ? { x, y: top + 596 * k } : undefined
  const at = (side: number) => ({ x: x + side * gap * k, y: top + y * k, r: r * k, look, hop: m.hop, no: m.no })
  return {
    w: { ...at(-1), face: m.white ?? "open" },
    k: { ...at(1), face: m.ink ?? "open" },
    b: m.say && { x: x + (m.say === "k" ? 1 : -1) * (gap - r * 0.87) * k, y: top + (y - r * 1.58) * k, unit: (r / 74) * k, side: m.say === "k" ? 1 : -1 },
  }
}
function Stage({ mood, children }: { mood: Mood; children?: ReactNode }) {
  return (
    <section className={`hi-stage ${mood.card ? "has-card" : ""}`} aria-hidden={children ? undefined : "true"}>
      <Cast aim={(w, h) => pair(mood, w, h)}>
        <div className="hi-stills">
          <Stills {...pair(mood, 660, 640)} />
        </div>
      </Cast>
      {children}
    </section>
  )
}

type Pane = { k: string; title: string; lead?: ReactNode; back?: () => void; mood: Mood; body: ReactNode; card?: ReactNode }
const ORDER = ["invite", "mail", "code", "name", "welcome"]

/** While it goes on, its words make place for a turning ring. */
const Go = ({ children, ...of }: React.ComponentProps<typeof Key>) => (
  <Key {...of}>
    <span className="hi-lab">{children}</span>
    {of.busy && <Spin />}
  </Key>
)
const go = (run: () => void) => (e: FormEvent) => (e.preventDefault(), run())

function Name({ f }: { f: Flow }) {
  const src = useOwnPicture(f.face).src, pick = useRef<HTMLInputElement>(null), name = f.name.trim()
  return (
    <form noValidate onSubmit={go(() => void f.named())}>
      <div className="hi-faces" role="radiogroup" aria-label={t("Profile photo")}>
        <button type="button" role="radio" aria-checked={!f.face} aria-label={t("Use the first letter of your name")} title={t("Use the first letter of your name")} className="focus-ring" onClick={() => f.set({ face: undefined })}>
          <Avatar name={name || "?"} size={60} />
        </button>
        {src ? (
          <button type="button" role="radio" aria-checked aria-label={t("Chosen photo")} className="focus-ring" onClick={() => pick.current!.click()}>
            <Avatar name={name} src={src} size={60} />
          </button>
        ) : (
          <button type="button" className="hi-pick state-layer focus-ring" aria-label={t("Choose a photo")} title={t("Choose a photo")} onClick={() => pick.current!.click()}>
            <I of={ImagePlus} size={22} />
          </button>
        )}
        <Photo pick={pick} f={f} />
      </div>
      <label className={`well focus-ring is-field ${f.err ? "is-err" : ""}`}>
        <input data-first autoFocus aria-label={t("Name")} placeholder={t("Name")} autoComplete="nickname" value={f.name} onChange={(e) => f.set({ name: e.target.value, err: undefined })} />
      </label>
      <Hint k={f.err ? `e${f.no}` : ""} bad={!!f.err}>
        {f.err?.text ?? t("You can change your name and picture at any time.")}
      </Hint>
      <Go type="submit" busy={f.busy}>
        {t("Use this")}
      </Go>
    </form>
  )
}
export const Photo = ({ pick, f }: { pick: React.RefObject<HTMLInputElement | null>; f: Flow }) => (
  <input
    ref={pick}
    type="file"
    hidden
    accept="image/*"
    onChange={(e) => {
      const face = e.target.files?.[0]
      e.target.value = ""
      if (face) f.set({ face, hop: f.hop + 1 })
    }}
  />
)
/** What others see of me in a chat. */
function Seen({ f }: { f: Flow }) {
  const src = useOwnPicture(f.face).src, name = f.name.trim()
  return (
    <div className="hi-prev">
      <small>{t("What people see")}</small>
      <div>
        <Avatar name={name || "?"} src={src} size={44} />
        <span>
          <b>{name || t("Name")}</b>
          <span className="bubble is-tail">{t("Hi, I'm {name}.", { name: name || "…" })}</span>
        </span>
      </div>
    </div>
  )
}

function Join({ v, me }: { v: Invited; me?: Account }) {
  const { busy, error, run } = useTry()
  if (v.state === "over")
    return (
      <Key onClick={() => navigate(me ? "/" : "/login", { replace: true })}>{me ? t("Go to the App") : t("Sign in with email")}</Key>
    )
  if (v.state === "lost") return <Key onClick={v.again}>{t("Try again")}</Key>
  if (v.state === "wait") return null
  return (
    <>
      {v.link.note && (
        <div className="hi-note-by">
          <Avatar name={v.link.by.name} src={v.link.by.avatar_url} size={32} />
          <span className="bubble is-other is-tail">{v.link.note}</span>
        </div>
      )}
      {me ? (
        <YesNo yes={t("Join")} no={t("Don't join")} busy={busy} onYes={() => void run(() => joinLink(v.code).then((g) => navigate(groupPath(v.link.group.id, g), { replace: true })))} onNo={() => navigate("/", { replace: true })} />
      ) : (
        <Key onClick={() => navigate(`/login?next=${encodeURIComponent(location.pathname)}`)}>{t("Sign in with email and join")}</Key>
      )}
      <Oops>{error}</Oops>
    </>
  )
}

/** A new account, signed in: what it still needs is a computer. */
function Computer({ me, done }: { me: Account; done: () => void }) {
  const { busy, run } = useTry()
  return (
    <>
      <a className="key state-layer focus-ring" href={SITE} target="_blank" rel="noreferrer">
        {t("Get Imbo at {site}", { site: "imbo.dev" })}
        <I of={ArrowUpRight} size={18} />
      </a>
      <Go look="plain" busy={busy} onClick={() => void run(mailDownloadLink).then((ok) => ok && toast(t("The link went to {mail}", { mail: me.email ?? "" }), "success"))}>
        {t("Email it to me")}
      </Go>
      <hr className="hi-or" />
      <p className="hi-fine is-first">{t("Server with no screen? Use one command")}</p>
      <div className="hi-cmd well">
        <code>{COMMAND}</code>
        <Ghost label={t("Copy")} onClick={() => copy(COMMAND, COMMAND)}>
          <Copied k={COMMAND} />
        </Ghost>
      </div>
      <button type="button" className="hi-link focus-ring" onClick={done}>
        {t("Look around first")}
      </button>
    </>
  )
}
const IdCard = ({ me }: { me: Account }) => (
  <div className="hi-prev">
    <small>{t("Anyone you give it to can add you.")}</small>
    <div>
      <Avatar name={me.name} src={me.avatar_url} size={44} />
      <span>
        <b>{me.name}</b>
        <span className="hi-id num">
          {String(me.id)}
          <CopyKey label={t("Copy account ID")} text={String(me.id)} />
        </span>
      </span>
    </div>
  </div>
)

function paneOf(f: Flow, v: Invited | undefined, me: Account | undefined, isNew: boolean, bye: boolean, done: () => void): Pane {
  if (v)
    return {
      k: `invite/${v.state}/${!!me}`,
      title: v.state === "over" ? t("This invite no longer works") : v.state === "lost" ? t("No connection") : v.state === "here" ? t("{name} invites you to “{group}”", { name: v.link.by.name, group: v.link.group.name }) : "",
      lead: v.state === "over" ? <Lines>{t("It may be more than 7 days old, or was taken back.\nAsk for a new one.")}</Lines> : v.state === "lost" ? v.why : v.state === "here" ? v.about : undefined,
      mood: v.state === "over" ? { white: "sorry", ink: "sorry" } : v.state === "lost" ? { ink: "cut" } : { card: v.state === "here", look: v.state === "here" ? "card" : undefined },
      body: <Join v={v} me={me} />,
      card:
        v.state === "here" ? (
          <div className="hi-prev is-place">
            <Place name={v.link.group.name} src={v.link.group.avatar_url} size={56} />
            <b>{v.link.group.name}</b>
          </div>
        ) : undefined,
    }
  if (me && isNew) return { k: "welcome", title: t("Connect your computer"), lead: <Lines>{t("Your sessions run on your computer.\nConnect it and use them from anywhere.")}</Lines>, mood: { card: true, white: "smile", ink: "smile" }, body: <Computer me={me} done={done} />, card: <IdCard me={me} /> }
  const glad: Mood = f.good ? { white: "smile", ink: "smile" } : {}
  if (f.step === "name") return { k: "name", title: t("How people know it's you"), mood: { white: f.good ? "hello" : undefined, ink: glad.ink, card: true, look: f.good ? undefined : "card", hop: f.hop, no: f.no }, body: <Name f={f} />, card: <Seen f={f} /> }
  if (f.step === "code")
    return {
      k: "code",
      title: t("The code is in your email"),
      lead: (
        <>
          <b className="is-text">{f.mail.trim()}</b>
          <br />
          {over(f) ? t("Send a new one, then enter its 6 digits") : t("Good for 10 minutes. You're signed in once you fill it in.")}
        </>
      ),
      back: () => f.go("mail", { code: "" }),
      mood: { ...glad, ink: glad.ink ?? (f.err && (f.err.kind === "net" ? "cut" : "oops")), say: f.good || f.err ? undefined : "k", look: f.code && !f.good ? "field" : undefined, hop: f.good ? 1 : 0, no: f.no },
      body: (
        <>
          <Codes f={f} cls="hi-codes" />
          <CodeHint f={f} />
          {f.err?.kind === "code" && (
            <p className="hi-fine is-first">
              <Another f={f} spam />
            </p>
          )}
          {over(f) && (
            <Go busy={f.busy} disabled={f.left > 0} onClick={() => void f.send(true)}>
              {f.left > 0 ? t("You can send another in {n} s", { n: f.left }) : t("Send another")}
            </Go>
          )}
        </>
      ),
    }
  const mail: Mood = bye ? { white: "bye", ink: "bye" } : f.err?.kind === "net" ? { ink: "cut" } : f.banned ? { ink: "sorry" } : f.err ? { white: "oops" } : f.mail ? { say: "w", look: "field" } : {}
  return {
    k: "mail",
    title: t("Let your agent talk\nto other people's"),
    mood: { ...mail, no: f.no },
    body: (
      <form noValidate onSubmit={go(() => void f.send())}>
        <label className={`well focus-ring is-field ${f.err && f.err.kind !== "net" ? "is-err" : ""}`}>
          <input data-first autoFocus type="email" inputMode="email" autoComplete="email" placeholder={t("Email")} aria-label={t("Email")} value={f.mail} onChange={(e) => f.set({ mail: e.target.value, err: undefined, banned: false })} />
        </label>
        {f.err || f.meant ? <MailHint f={f} /> : <Hint k="">{t("No account yet? One is made for you.")}</Hint>}
        {f.err?.kind === "net" ? (
          <Key busy>
            {t("Waiting for a connection")}
            <Spin size={16} />
          </Key>
        ) : (
          <Go type="submit" busy={f.busy} disabled={!f.mail.trim()}>
            {t("Send the code")}
          </Go>
        )}
        <p className="hi-fine">{f.banned ? <Parts text={t("Think that's a mistake? Write to {mail}.", { mail: "{mail}" })} of={{ mail: <a className="pw-link focus-ring" href={`mailto:${WRITE_TO}`}>{WRITE_TO}</a> }} /> : <Agree />}</p>
      </form>
    ),
  }
}

export function Wide({ f, v, me, isNew, bye, done }: { f: Flow; v?: Invited; me?: Account; isNew: boolean; bye: boolean; done: () => void }) {
  const p = paneOf(f, v, me, isNew, bye, done), box = useRef<HTMLElement>(null)
  // Another step: what is filled in there gets the cursor.
  useEffect(() => box.current?.querySelector<HTMLInputElement>(".hi-b > :last-child [data-first]")?.focus(), [p.k])
  // A title of more than one line pushes what is under it down; the second one has the place of what isn't said about it.
  const lines = p.lead ? 1 : 2
  useLayoutEffect(() => box.current?.style.setProperty("--more", `${Math.max(0, box.current.querySelector<HTMLElement>(".hi-h > :last-child h1")!.offsetHeight - 40 * lines)}px`), [p.title, lines])
  return (
    <div className="hi">
      <section className="hi-pane" ref={box}>
        <div className="hi-frame">
          <div className={`hi-mark ${p.back || p.k === "name" ? "" : "is-shown"}`}>
            <Mark />
          </div>
          <Ghost cls={`hi-back ${p.back ? "is-shown" : ""}`} label={t("Back")} inert={!p.back} onClick={p.back}>
            <I of={ChevronLeft} size={20} />
          </Ghost>
          <Swap k={p.title} cls="hi-h">
            <h1>
              <Lines>{p.title}</Lines>
            </h1>
          </Swap>
          <Swap k={p.k} how={(a, b) => sideOf(...ORDER)(a.split("/")[0], b.split("/")[0])} cls="hi-b">
            <div className="hi-lead">{p.lead && <p>{p.lead}</p>}</div>
            {p.body}
          </Swap>
        </div>
      </section>
      <Stage mood={p.mood}>{p.card}</Stage>
    </div>
  )
}
