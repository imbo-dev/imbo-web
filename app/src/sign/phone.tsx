import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { Camera, Check, ChevronLeft, CircleCheck, Mail, Server, User } from "lucide-react"
import type { Account } from "@/data/contract"
import { joinLink, mailDownloadLink } from "@/data/store"
import { t } from "@/i18n"
import { goUp, groupPath, navigate } from "@/lib/router"
import { useOwnPicture } from "@/lib/useObjectUrl"
import { B, Copied, Edges, Key, Spin, Stay, Swap, useTry, YesNo } from "@/ui/bits"
import { usePicture } from "@/ui/crop"
import { Avatar, Place } from "@/ui/faces"
import { BottomSheet } from "@/ui/frame"
import { I } from "@/ui/icons"
import { attempt, copy, useUi } from "@/ui/state"
import { Cast, Stills, type Aim, type Ball, type Face } from "./cast"
import type { Flow } from "./flow"
import { CodeHint, Codes, COMMAND, Hint, Lines, MailHint, Mark, over, Parts, WRITE_TO } from "./parts"
import type { Invited } from "./sign"
import { Laptop } from "./laptop"

// Signing in on a phone (prototype/screens/p-welcome*.js): the two characters sit on what is to be filled in and walk along
// with every step. Everything is laid out on a page 390 wide.

const WIDTH = 390
/** The canvas goes this much further on both sides, for the parts of them that stand outside. */
const SIDE = 160
/** The top of the drawing is a phone's own bar, which a browser has outside of the page. */
const BAR = 36
/** How tall a page is that has nothing to give up. */
const FULL = 736

/** The page as big as the screen lets it be. With the keyboard up it keeps its size and moves up as far as the key needs. */
function useFit(full: boolean) {
  const ref = useRef<HTMLDivElement>(null), [at, setAt] = useState({ k: 1, h: 844 })
  useLayoutEffect(() => {
    const el = ref.current!
    const fit = () => {
      const { offsetWidth: w, offsetHeight: h } = el, typing = document.activeElement instanceof HTMLInputElement
      setAt((x) => {
        const k = typing ? Math.min(x.k, w / WIDTH) : Math.min(1, w / WIDTH, full ? h / FULL : 1)
        return x.k === k && x.h === h / k ? x : { k, h: h / k }
      })
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    return () => watch.disconnect()
  }, [full])
  return { ref, ...at }
}

/** What the two say to each other on the first page, over and over. */
const TALK = () =>
  [
    [t("Callback check fixed.\nRun it again?"), t("All 26 passed")],
    [t("The field list changed.\nTwo places need to follow."), t("Done, and tested")],
    [t("When does staging go out\ntomorrow?"), t("At ten. I'll watch it")],
  ] as const
const BEATS = [900, 1500, 2600, 700]
function useTalk(on: boolean, from: 0 | 1) {
  const [n, setN] = useState<number>(from)
  useEffect(() => {
    if (!on) return
    const id = setTimeout(() => setN(n + 1), n ? BEATS[(n - 1) % 4] : 1700)
    return () => clearTimeout(id)
  }, [n, on])
  return n
}

type Pose = [x: number, y: number, wide: number, face?: "look" | "up" | "online" | Face, show?: number]
type Spot = { w: Pose; k: Pose; say?: [x: number, y: number, unit: number, dots?: 0 | 1]; lap?: [x: number, y: number] }
const ball = ([x, y, d, pose = "look", show = 1]: Pose, hop: number, no: number, side = 0): Ball => ({ x: x + side, y, r: d / 2, show, hop, no, face: pose === "look" || pose === "up" || pose === "online" ? "open" : pose, look: pose === "look" ? "other" : pose === "up" ? { x: x + side + d / 6, y: y - d * 0.55 } : undefined })
const aimOf = ({ w, k, say }: Spot, f: Flow, side: number): Aim => ({ w: ball(w, f.hop, f.no, side), k: ball(k, f.good ? f.hop : 0, f.no, side), b: say && { x: say[0] + side, y: say[1], unit: say[2], dots: say[3] ?? 1 } })
/** The middle of a digit's box. */
const cell = (i: number) => 52.5 + 57 * i

/** `back`, `main`, `alt`: the keys that don't go with the page but change their words. */
type Pane = { k: string; body: ReactNode; spot: Spot; full?: boolean; back?: () => void; main?: { name: string; go: () => void; off?: boolean; busy?: boolean }; alt?: { name: string; go: () => void } }
const Head = ({ title, children }: { title: string; children?: ReactNode }) => (
  <header className="pw-h">
    <h1>{title}</h1>
    {children && <p>{children}</p>}
  </header>
)
const at = (y: number) => ({ "--y": `${y}px` }) as React.CSSProperties

function Hi({ n }: { n: number }) {
  const [a, b] = TALK()[Math.floor((n - 1) / 4) % 3] ?? TALK()[0], k = n ? (n - 1) % 4 : 0
  return (
    <>
      <div className="pw-talk">
        {n > 0 && k < 3 && (
          <div key={a} className="pw-room">
            <span className="bubble is-own is-tail pw-say is-a">{a}</span>
          </div>
        )}
        {k === 1 && (
          <span key="dots" className="pw-say is-b is-dots">
            <i />
            <i />
            <i />
          </span>
        )}
        {k === 2 && (
          <span key={b} className="bubble is-other pw-say is-b">
            {b}
          </span>
        )}
      </div>
      <Mark cls="pw-wm" />
      <h1 className="pw-line">
        <Lines>{t("Let your agent talk\nto other people's")}</Lines>
      </h1>
    </>
  )
}
function Name({ f }: { f: Flow }) {
  const src = useOwnPicture(f.face).src, pick = usePicture((face) => f.set({ face, hop: f.hop + 1 }), true), name = f.name.trim()
  return (
    <>
      <Head title={t("What's your name?")} />
      <B cls="pw-face" aria-label={t("Choose a photo")} onClick={pick.ask}>
        {name || src ? (
          <Avatar name={name || "?"} src={src} size={112} />
        ) : (
          <span className="avatar" style={{ "--size": "112px" } as React.CSSProperties}>
            <I of={User} size={44} />
          </span>
        )}
        <i>
          {pick.busy ? <Spin size={17} /> : <I of={Camera} size={17} />}
        </i>
      </B>
      {pick.input}
      <div className="pw-at" style={at(302)}>
        <label className={`well focus-ring is-field ${f.err ? "is-bad" : ""}`}>
          <input data-first autoFocus placeholder={t("Name")} aria-label={t("Name")} autoComplete="nickname" enterKeyHint="done" value={f.name} onChange={(e) => f.set({ name: e.target.value, err: undefined })} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && void f.named()} />
        </label>
        <Hint k={f.err ? `e${f.no}` : (pick.why ?? "")} bad={!!(f.err ?? pick.why)}>
          {f.err?.text ?? pick.why ?? t("You can change your name and picture at any time.")}
        </Hint>
      </div>
    </>
  )
}
/** The account ID, its digits rolling in. */
const Card = ({ me, copied }: { me: Account; copied: () => void }) => (
  <>
    <Head title={t("Here's your account ID", { name: me.name })}>{t("Anyone you give it to can add you.")}</Head>
    <div className="pw-at pw-id" style={at(316)}>
      <div>
        <Avatar name={me.name} src={me.avatar_url} size={44} />
        <b>{me.name}</b>
        <Mark over />
      </div>
      <p className="pw-num" aria-label={String(me.id)}>
        {[...String(me.id)].map((c, i) => (
          <span key={i} style={{ "--i": i } as React.CSSProperties}>
            <i style={{ "--to": c } as React.CSSProperties}>
              {[..."0123456789"].map((n) => (
                <u key={n}>{n}</u>
              ))}
            </i>
          </span>
        ))}
      </p>
      <B onClick={() => void copy("me", String(me.id)).then((ok) => ok && copied())}>
        <Copied k="me" text={t("Copy")} />
      </B>
    </div>
  </>
)
function Computer({ me, sent, send, server }: { me: Account; sent: boolean; send: () => void; server: () => void }) {
  return (
    <>
      <Head title={t("Connect your computer")}>
        <Lines>{t("Your sessions run on your computer.\nConnect it and use them from anywhere.")}</Lines>
      </Head>
      <ol className="pw-do">
        <li>
          <i>1</i>
          <span>
            <b>
              <Parts text={t("Open {site} on it", { site: "{site}" })} of={{ site: <em>imbo.dev</em> }} />
            </b>
            <small>{sent ? t("The link went to {mail}", { mail: me.email ?? "" }) : t("Download it and install it")}</small>
          </span>
          {sent ? (
            <span className="pw-tick is-in">
              <I of={CircleCheck} size={22} />
            </span>
          ) : (
            <Key look="plain" sm onClick={send}>
              {t("Email it to me")}
            </Key>
          )}
        </li>
        <li>
          <i>2</i>
          <span>
            <b>{t("Open Imbo and sign in with this email")}</b>
            <small>{t("It takes a few minutes. You can put the phone down.")}</small>
          </span>
        </li>
      </ol>
      <B cls="pw-srv" onClick={server}>
        <I of={Server} size={16} />
        {t("Server with no screen? Use one command")}
      </B>
    </>
  )
}
const Shell = ({ close }: { close: () => void }) => (
  <BottomSheet k="server" title={t("Install on a server")} onClose={close}>
    <p className="pw-sub">{t("On the server, run this line, then enter your email and the code.")}</p>
    <div className="pw-cmd mono">{COMMAND}</div>
    <div className="pw-two">
      <Key cls="is-lg" onClick={() => copy(COMMAND, COMMAND)}>
        <Copied k={COMMAND} size={18} text={t("Copy")} />
      </Key>
    </div>
  </BottomSheet>
)
function Invite({ v, me }: { v: Extract<Invited, { state: "here" }>; me?: Account }) {
  const { group, by, note } = v.link, { busy, run, error } = useTry()
  return (
    <>
      <span className="pw-place">
        <Place name={group.name} src={group.avatar_url} size={92} />
      </span>
      <div className="pw-mid" style={at(304)}>
        <h1>{t("{name} invites you to “{group}”", { name: by.name, group: group.name })}</h1>
        <p>{v.about}</p>
      </div>
      {note && (
        <div className="pw-note-by">
          <Avatar name={by.name} src={by.avatar_url} size={32} />
          <span className="bubble is-other is-tail">{note}</span>
        </div>
      )}
      {me && (
        <footer className="pw-foot">
          {error && (
            <p className="oops" role="alert">
              {error}
            </p>
          )}
          <YesNo yes={t("Join")} no={t("Don't join")} busy={busy} onYes={() => void run(() => joinLink(v.code).then((g) => navigate(groupPath(group.id, g), { replace: true })))} onNo={() => navigate("/", { replace: true })} />
        </footer>
      )}
    </>
  )
}
const Say = ({ y, title, children }: { y: number; title: string; children?: ReactNode }) => (
  <div className="pw-mid" style={at(y)}>
    <h1>{title}</h1>
    {children && <p>{children}</p>}
  </div>
)

function inviteOf(v: Invited, me?: Account): Pane {
  if (v.state === "here")
    return {
      k: `invite${me ? "/in" : ""}`,
      body: <Invite v={v} me={me} />,
      full: true,
      spot: { w: [82, 228, 76], k: [308, 228, 76] },
      main: me ? undefined : { name: t("Sign in with email and join"), go: () => navigate(`/login?next=${encodeURIComponent(location.pathname)}`) },
    }
  if (v.state === "lost") return { k: "lost", body: <Say y={384} title={t("No connection")}>{v.why}</Say>, spot: { w: [128, 282, 124], k: [262, 282, 124, "cut"] }, main: { name: t("Try again"), go: v.again } }
  if (v.state === "wait") return { k: "wait", body: null, spot: { w: [128, 282, 124], k: [262, 282, 124] } }
  return {
    k: "over",
    body: (
      <Say y={384} title={t("This invite no longer works")}>
        <Lines>{t("It may be more than 7 days old, or was taken back.\nAsk for a new one.")}</Lines>
      </Say>
    ),
    spot: { w: [128, 282, 124, "sorry"], k: [262, 282, 124, "sorry"] },
    main: { name: me ? t("Go to the App") : t("Sign in with email"), go: () => navigate(me ? "/" : "/login", { replace: true }) },
  }
}

export function Phone({ f, v, me, isNew, bye, done }: { f: Flow; v?: Invited; me?: Account; isNew: boolean; bye: boolean; done: () => void }) {
  const [card, setCard] = useState(true), [winks, setWinks] = useState(0), [sent, setSent] = useState(false), [server, setServer] = useState(false), [hidden, setHidden] = useState(false)
  const first = !v && !me && f.step === "hi", talk = useTalk(first && !bye, bye ? 1 : 0), fromInvite = new URLSearchParams(location.search).get("next")?.startsWith("/i/")
  const p = ((): Pane => {
    if (v) return inviteOf(v, me)
    if (me && isNew)
      return card
        ? { k: "card", body: <Card me={me} copied={() => setWinks(winks + 1)} />, full: true, spot: { w: [126, 253, 126, winks ? "wink" : "smile"], k: [264, 253, 126, "smile"] }, main: { name: t("Connect a computer"), go: () => setCard(false) } }
        : {
            k: "comp",
            full: true,
            body: <Computer me={me} sent={sent} send={() => (setSent(true), void attempt(mailDownloadLink).then((ok) => ok || setSent(false)))} server={() => setServer(true)} />,
            spot: { lap: [226, 196], w: [64, 242, 84, sent ? "up" : "look"], k: [226, 200, 82, "sleep"], say: sent ? [66, 166, 0.7] : undefined },
            back: () => setCard(true),
            main: { name: t("Look around first"), go: done },
          }
    if (f.banned)
      return {
        k: "stop",
        body: (
          <Say y={430} title={t("This account is inactive")}>
            <Parts text={t("{mail} can't sign in or send and receive messages any more.\nIf you think that's a mistake, write to us.", { mail: "{mail}" })} of={{ mail: <b>{f.mail.trim()}</b> }} />
          </Say>
        ),
        full: true,
        spot: { w: [128, 300, 124, "sorry"], k: [262, 300, 124, "sorry"] },
        back: () => f.go("mail", { mail: "" }),
        main: { name: t("Write to us"), go: () => void (location.href = `mailto:${WRITE_TO}`) },
        alt: { name: t("Use another email"), go: () => f.go("mail", { mail: "" }) },
      }
    if (f.step === "hi") {
      const n = bye ? 0 : talk, face = bye ? "bye" : n && (n - 1) % 4 === 2 ? "smile" : "look"
      return { k: "hi", body: <Hi n={n} />, full: true, spot: { w: [92, 292, 236, n || bye ? face : "hello"], k: [302, 428, 236, face] }, main: { name: t("Sign in with email"), go: () => f.go("mail") } }
    }
    // Something wrong with what is filled in; without a connection it is the one at the other end that is cut off.
    const bad = f.err && f.err.kind !== "net", cut = f.err && !bad
    if (f.step === "code")
      return {
        k: "code",
        body: (
          <>
            <Head title={t("Enter the 6-digit code")}>
              <Parts text={t("Sent to {mail}", { mail: "{mail}" })} of={{ mail: <b>{f.mail.trim()}</b> }} />
            </Head>
            <div className="pw-at" style={at(262)}>
              <Codes f={f} cls="pw-codes" />
              <CodeHint f={f} />
            </div>
          </>
        ),
        spot: { w: [f.good ? 290 : cell(Math.min(f.code.length, 4)), 239, 46, f.good ? "smile" : bad ? "oops" : "look"], k: [cell(5), 239, 46, f.good ? "smile" : bad ? "oops" : cut ? "cut" : "look"], say: f.good ? [317, 178, 0.8, 0] : undefined },
        back: () => f.go("mail", { code: "" }),
        main: over(f) ? { name: f.left > 0 ? t("You can send another in {n} s", { n: f.left }) : t("Send another"), off: f.left > 0, busy: f.busy, go: () => void f.send(true) } : f.again ? { name: t("Try again"), busy: f.busy, go: () => void f.type(f.code) } : undefined,
      }
    if (f.step === "name") return { k: "name", body: <Name f={f} />, spot: { w: [195, 216, 108, "online", hidden ? 0 : 1], k: [322, 265, 74, f.good ? "smile" : f.face ? "shy" : "look"] }, main: { name: t("Done"), go: () => void f.named(), off: !f.name.trim(), busy: f.busy } }
    return {
      k: "mail",
      body: (
        <>
          <Head title={t("Sign in with email")}>{t("No account yet? One is made for you.")}</Head>
          <div className="pw-at" style={at(262)}>
            <label className={`well focus-ring is-field ${bad ? "is-bad" : ""}`}>
              <I of={Mail} size={20} />
              <input data-first autoFocus type="email" inputMode="email" autoComplete="email" enterKeyHint="send" placeholder={t("Email")} aria-label={t("Email")} value={f.mail} onChange={(e) => f.set({ mail: e.target.value, err: undefined })} onKeyDown={(e) => e.key === "Enter" && void f.send()} />
            </label>
            <MailHint f={f} />
          </div>
        </>
      ),
      spot: { w: [70, 224, 76, bad ? "oops" : "look"], k: [320, 224, 76, cut ? "cut" : "look"] },
      back: () => (fromInvite ? goUp(new URLSearchParams(location.search).get("next")!) : f.go("hi")),
      main: { name: f.err?.kind === "net" ? t("Waiting for a connection") : t("Send the code"), go: () => void f.send(), off: !f.mail.trim(), busy: f.busy },
    }
  })()
  useEffect(() => {
    if (!winks) return
    const id = setTimeout(() => setWinks(0), 2000)
    return () => clearTimeout(id)
  }, [winks])
  // The white one walks to where the picture is, and the picture lies over it.
  useEffect(() => {
    const id = setTimeout(() => setHidden(f.step === "name"), f.step === "name" ? 460 : 0)
    return () => clearTimeout(id)
  }, [f.step])

  const { ref, k, h } = useFit(!!p.full), needs = p.k === "name" ? 452 : 404
  const lift = p.full || !p.main ? 0 : Math.min(0, h - needs)
  const [was, setWas] = useState(p.k)
  const back = ORDER.indexOf(p.k) < ORDER.indexOf(was)
  useEffect(() => setWas(p.k), [p.k])
  // Kept while they fade: a key without its words would be empty first.
  const kept = useRef<Pick<Pane, "main" | "alt">>({})
  if (p.main) kept.current.main = p.main
  if (p.alt) kept.current.alt = p.alt
  const { main, alt } = kept.current, aim = aimOf(p.spot, f, SIDE), flat = aimOf(p.spot, f, 0)
  return (
    <div className={`pw ${back ? "is-back" : ""}`} ref={ref}>
      <div className="pw-col" style={{ height: h + BAR, transform: `translateX(-50%) scale(${k}) translateY(-${BAR}px)` }}>
        <div className="pw-all" style={{ transform: `translateY(${lift}px)` }}>
          <div className="pw-stage" aria-hidden="true">
            {p.spot.lap && <Laptop x={p.spot.lap[0] + SIDE} y={p.spot.lap[1]} />}
            <Cast aim={() => aim}>
              <div className="pw-stills">
                <Stills {...flat} />
              </div>
            </Cast>
            {f.step === "code" && f.good && (
              <span className="pw-yes">
                <I of={Check} size={24} w={2.5} />
              </span>
            )}
          </div>
          <Panes k={p.k}>{p.body}</Panes>
        </div>
        <B cls={`pw-back back ${p.back ? "" : "is-off"}`} aria-label={t("Back")} inert={!p.back} onClick={p.back}>
          <I of={ChevronLeft} size={26} />
        </B>
        {main && (
          <Key cls={`is-lg pw-main ${p.main ? "" : "is-off"}`} style={{ "--up": p.alt ? "42px" : "0px" } as React.CSSProperties} busy={p.main?.busy} disabled={!p.main || p.main.off} onMouseDown={(e) => e.preventDefault()} onClick={p.main?.go}>
            <Swap k={main.name} cls="pw-lab">
              {p.main?.busy && <i className="pw-spin" />}
              <span>{main.name}</span>
            </Swap>
          </Key>
        )}
        {alt && (
          <B cls={`pw-alt ${p.alt ? "" : "is-off"}`} inert={!p.alt} onClick={p.alt?.go}>
            {alt.name}
          </B>
        )}
      </div>
      <Stay on={server}>
        <Shell close={() => setServer(false)} />
      </Stay>
      <Edges is={useUi().crop ? "is-look" : server ? "is-dim" : ""} />
    </div>
  )
}
const ORDER = ["over", "lost", "wait", "invite", "invite/in", "hi", "mail", "stop", "code", "name", "card", "comp"]

/** A page goes out to one side before the next comes in from the other. */
function Panes({ k, children }: { k: string; children: ReactNode }) {
  const [now, setNow] = useState<{ k: string; old?: { k: string; body: ReactNode } }>({ k }), last = useRef(children)
  if (now.k !== k) setNow({ k, old: { k: now.k, body: last.current } })
  useLayoutEffect(() => {
    last.current = children
  })
  const { old } = now
  useEffect(() => {
    if (!old) return
    const id = setTimeout(() => setNow((x) => (x.old === old ? { k: x.k } : x)), 120)
    return () => clearTimeout(id)
  }, [old])
  // What is filled in on a page gets the cursor as it comes in, which brings the keyboard up where the browser lets it.
  const box = useRef<HTMLElement>(null)
  useEffect(() => {
    const field = box.current?.querySelector<HTMLInputElement>("[data-first]"), focus = () => field?.focus({ preventScroll: true })
    focus()
    if (field?.inputMode !== "numeric" || !/Android/.test(navigator.userAgent)) return
    // Some Android keyboards keep their letters when the cursor goes straight from one field to the next.
    field.blur()
    let id = requestAnimationFrame(() => (id = requestAnimationFrame(focus)))
    return () => cancelAnimationFrame(id)
  }, [k])
  return (
    <>
      {old && old.k !== k && (
        <section key={old.k} className={`pw-pane is-${old.k.split("/")[0]} is-gone`} inert>
          {old.body}
        </section>
      )}
      <section key={k} ref={box} className={`pw-pane is-${k.split("/")[0]} is-here`}>
        {children}
      </section>
    </>
  )
}
