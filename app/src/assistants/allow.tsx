import { useEffect, useRef, useState, type ReactNode } from "react"
import { ArrowRight, Check, CircleCheck, CircleSlash, Clock, Copy, Eye, MessageCircle, ShieldCheck, TriangleAlert } from "lucide-react"
import imbo from "@/brand/logo/imbo-app-icon-rounded.svg"
import type { Account, Grant } from "@/data/contract"
import { ApiError, messageOf } from "@/data/layer"
import { answerGrant, grantOf, saidTo, signOut } from "@/data/store"
import { t, type Key as Text } from "@/i18n"
import { Failed, Key, Oops, Swap, useTry, YesNo } from "@/ui/bits"
import { Avatar, Mark } from "@/ui/faces"
import { I } from "@/ui/icons"
import type { View } from "@/ui/props"
import { attempt, copy, useUi } from "@/ui/state"
import { homeOf, type Home } from "./homes"
import { Words } from "./words"

// Where an assistant's own site sends me to let it into my Imbo (FLOW-ASSISTANT; prototype/screens/d-dot-web.js): what it
// will be able to do, my yes or no, and back to it. After a yes the words it has yet to be told are copied on the way.

type Got = { state: "wait" } | { state: "over" } | { state: "lost"; why: string } | { state: "ask"; home: Home; grant: Grant } | { state: "yes" | "no"; home: Home; to: string; its?: string }

const CAN: [typeof Eye, Text, Text?][] = [
  [Eye, "See your sessions", "Names, folders and whether they're busy. You can limit this later."],
  [MessageCircle, "Message your sessions and reply to you in Imbo", "What you and your sessions say to it goes to {name}."],
  [ShieldCheck, "Can't see chats or channels, or approve anything for you"],
]
/** What the way back carries is good for one time: it is set out on once, and again only by who is still here after this. */
const AGAIN = 10_000
/** Where it says to go on to, unless that is no site: over http only on this very computer, where Grok Bot waits for it. */
function goodUrl(to: string) {
  try {
    const { protocol, hostname } = new URL(to)
    return protocol === "https:" || (protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(hostname)) ? to : undefined
  } catch {
    return undefined
  }
}

const Card = ({ icon, no, title, children }: { icon?: typeof Eye; no?: boolean; title: string; children?: ReactNode }) => (
  <div className="w-card">
    {icon && (
      <span className={`w-ok ${no ? "is-no" : ""}`}>
        <I of={icon} size={48} />
      </span>
    )}
    <h1>{title}</h1>
    {children}
  </div>
)

function Ask({ me, home, cold, answer }: { me: Account; home: Home; cold: boolean; answer: (allow: boolean) => Promise<void> }) {
  const { busy, error, run } = useTry(), mine = t("If you didn't start this, choose Don't allow.")
  return (
    <div className="w-card">
      <span className="pr-how">
        <span className="tile is-mate">{home.web ? <img src={home.web.site} alt={home.app} /> : <Mark home={home} />}</span>
        <I of={ArrowRight} size={18} />
        <img className="app-i" src={imbo} alt="Imbo" />
      </span>
      <h1>{t("Let {name} connect to your Imbo?", { name: home.app })}</h1>
      <p className="w-me">
        <Avatar name={me.name} src={me.avatar_url} size={24} />
        <span>{me.email ? `${me.name} · ${me.email}` : me.name}</span>
        <button type="button" className="link focus-ring" onClick={() => attempt(signOut)}>
          {t("Switch account")}
        </button>
      </p>
      <ul>
        {CAN.map(([icon, what, more]) => (
          <li key={what}>
            <I of={icon} size={20} />
            <span className="line-t">
              <b>{t(what)}</b>
              {more && <small>{t(more, { name: home.by })}</small>}
            </span>
          </li>
        ))}
      </ul>
      {cold && (
        <div className="halt notice is-warning">
          <I of={TriangleAlert} size={18} />
          <span>{t("You haven't set out to connect an assistant in Imbo lately. If you didn't start this, choose Don't allow.")}</span>
        </div>
      )}
      <YesNo yes={t("Allow")} no={t("Don't allow")} busy={busy} onYes={() => run(() => answer(true))} onNo={() => run(() => answer(false))} />
      <Oops>{error}</Oops>
      {!cold && <small>{mine}</small>}
    </div>
  )
}

/** Once it is answered: on to where its site waits for that. `late`: it was allowed, but never came for what it was given. */
function Answered({ home, to, its, yes, late }: { home: Home; to: string; its?: string; yes: boolean; late: boolean }) {
  const copied = useUi().copied === "allow", url = goodUrl(to), name = home.app, held = useRef(0)
  const go = (after = 0) => {
    if (!url || performance.now() < held.current) return
    held.current = performance.now() + AGAIN
    setTimeout(() => location.assign(url), after)
  }
  if (!yes || late)
    return (
      <Card icon={yes ? Clock : CircleSlash} no title={yes ? t("Didn't finish connecting") : t("Not connected")}>
        <p>{yes ? t("You didn't return to {name} within 5 minutes. Please add Imbo again.", { name }) : t("{name} can't access your Imbo.", { name })}</p>
        {url && (
          <Key look={yes ? undefined : "plain"} cls="is-lg" onClick={() => go()}>
            {t("Go to {name}", { name })}
          </Key>
        )}
      </Card>
    )
  return (
    <Card icon={CircleCheck} title={home.steps === 3 ? t("Allowed. One step left.") : t("Allowed. Two steps left.")}>
      <p>
        {t(home.after)
          .match(/[^。.]+[。.]/g)!
          .map((x) => (
            <span key={x} className="w-line">
              {x.trim()}
            </span>
          ))}
      </p>
      <div className="well is-field pr-cmd">
        <span className="is-text">
          <Words home={home} />
        </span>
      </div>
      <Key
        cls="is-lg"
        disabled={!url}
        onClick={async () => {
          if ((await copy("allow", t(home.word))) && its) saidTo(its)
          go(800)
        }}
      >
        <Swap k={copied ? "copied" : ""} cls="w-lab">
          <I of={copied ? Check : Copy} size={16} w={copied ? 2.5 : undefined} />
          {copied ? t("Copied") : t("Copy and go to {name}", { name })}
        </Swap>
      </Key>
      <Oops>{url ? undefined : t("The return address is wrong. Go back to {name} and add Imbo again.", { name })}</Oops>
    </Card>
  )
}

export function Allow({ s, id }: View & { id: string }) {
  const [got, setGot] = useState<Got>({ state: "wait" }), [n, again] = useState(0), me = s.account!.id
  useEffect(() => {
    let on = true
    grantOf(id).then(
      (grant) => {
        const home = grant && homeOf(grant.tool)
        if (on && grant) setGot(home ? { state: "ask", home, grant } : { state: "over" })
      },
      (e: ApiError) => on && setGot(e.status === 404 ? { state: "over" } : { state: "lost", why: messageOf(e) }),
    )
    return () => void (on = false)
  }, [id, me, n])
  const answer = (home: Home) => async (allow: boolean) => {
    try {
      const r = await answerGrant(id, allow)
      if (!r) return
      setGot({ state: allow ? "yes" : "no", home, to: r.redirect, its: r.agent?.id })
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) throw e
      setGot({ state: "over" })
    }
  }
  return (
    <main className="w-page">
      <Swap k={got.state}>
        {got.state === "ask" ? (
          <Ask me={s.account!} home={got.home} cold={!got.grant.expected} answer={answer(got.home)} />
        ) : got.state === "yes" || got.state === "no" ? (
          <Answered {...got} yes={got.state === "yes"} late={!!s.helpers.find((h) => h.id === got.its)?.assistant.lost} />
        ) : got.state === "over" ? (
          <Card icon={Clock} no title={t("This request has expired")}>
            <p>{t("Go back to the app you came from and add Imbo again.")}</p>
          </Card>
        ) : got.state === "lost" ? (
          <div className="w-card mem-none is-failed is-mid">
            <Failed why={got.why} again={() => (setGot({ state: "wait" }), again(n + 1))} />
          </div>
        ) : null}
      </Swap>
    </main>
  )
}
