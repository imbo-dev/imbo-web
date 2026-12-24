import type { ReactNode } from "react"
import { CircleAlert, Clock, WifiOff } from "lucide-react"
import { t } from "@/i18n"
import { B, Spin, Swap } from "@/ui/bits"
import { I } from "@/ui/icons"
import dark from "@/brand/logo/imbo-wordmark-dark.svg"
import light from "@/brand/logo/imbo-wordmark-light.svg"
import type { Flow } from "./flow"

// What both layouts of signing in have.

export const SITE = "https://imbo.dev"
export const WRITE_TO = "support@imbo.dev"
export const COMMAND = "curl -fsSL https://imbo.dev/install | sh"

/** The word IMBO; `cls` goes on both of its colours. */
export const Mark = ({ cls = "", over }: { cls?: string; over?: boolean }) => (
  <>
    <img className={`${cls} is-l`} src={over ? dark : light} alt="IMBO" />
    <img className={`${cls} is-d`} src={over ? light : dark} alt="IMBO" />
  </>
)

/** A sentence with something of its own in the places called `{name}`. */
export function Parts({ text, of }: { text: string; of: Record<string, ReactNode> }) {
  return text.split(/(\{\w+\})/).map((x, i) => <span key={i}>{x[0] === "{" ? of[x.slice(1, -1)] : <Lines>{x}</Lines>}</span>)
}
export const Lines = ({ children }: { children: string }) => children.split("\n").flatMap((l, i) => (i ? [<br key={i} />, l] : [l]))

const Out = ({ to, children }: { to: string; children: ReactNode }) => (
  <a className="pw-link focus-ring" href={SITE + to} target="_blank" rel="noreferrer">
    {children}
  </a>
)
export const Agree = () => <Parts text={t("By sending the code you agree to the {terms} and the {privacy}.", { terms: "{terms}", privacy: "{privacy}" })} of={{ terms: <Out to="/terms">{t("Terms of Service")}</Out>, privacy: <Out to="/privacy">{t("Privacy Policy")}</Out> }} />

/** Under the box of the email: what is wrong with it, the ending it probably means, or what sending agrees to. */
export function MailHint({ f }: { f: Flow }) {
  return (
    <Hint k={f.err?.kind ?? String(!!f.meant)} bad={f.err && f.err.kind !== "net"} icon={f.err && <I of={f.err.kind === "net" ? WifiOff : CircleAlert} size={16} />}>
      {f.err ? (
        f.err.text
      ) : f.meant ? (
        <Parts
          text={t("Did you mean {mail}? {fix}", { mail: "{mail}", fix: "{fix}" })}
          of={{
            mail: <b>{f.meant}</b>,
            fix: (
              <B cls="pw-link" onClick={() => f.set({ mail: f.meant! })}>
                {t("Change it")}
              </B>
            ),
          }}
        />
      ) : (
        <Agree />
      )}
    </Hint>
  )
}
/** When another code can be sent, or the way to send it. `spam`: where else it may be. */
export function Another({ f, spam }: { f: Flow; spam?: boolean }) {
  if (f.left > 0) return <Parts text={t("Didn't get it? You can send another in {n} s.", { n: "{n}" })} of={{ n: <span className="num">{f.left}</span> }} />
  const again = (
    <B cls="pw-link" onClick={() => void f.send(true)}>
      {t("Send another")}
    </B>
  )
  return <Parts text={spam ? t("Didn't get it? {again}, or look in your spam.", { again: "{again}" }) : t("Didn't get it? {again}", { again: "{again}" })} of={{ again }} />
}
/** Under the six digits: why they were refused, or when another code can be sent. */
export function CodeHint({ f }: { f: Flow }) {
  // What was said of the last one stands until another can be sent.
  const sent = f.left > 0 ? f.sent : undefined
  return (
    <Hint k={f.err ? `${f.err.kind}${f.no}` : f.busy ? "busy" : (sent ?? String(f.left > 0))} bad={!!f.err && f.err.kind !== "net"} icon={f.err ? <I of={f.err.kind === "net" ? WifiOff : CircleAlert} size={16} /> : f.busy ? <Spin size={16} /> : sent === "before" ? <I of={Clock} size={16} /> : undefined}>
      {f.err ? (
        f.err.text
      ) : f.busy ? (
        t("Signing in")
      ) : sent === "before" ? (
        t("One code a minute. The last one still works.")
      ) : sent === "again" ? (
        t("Another one is on its way. If it isn't there, look in your spam.")
      ) : (
        <Another f={f} />
      )}
    </Hint>
  )
}
export const Hint = ({ k, bad, icon, children }: { k: string; bad?: boolean; icon?: ReactNode; children: ReactNode }) => (
  <Swap k={k} cls="pw-hints">
    <p className={`pw-hint ${bad ? "is-err" : ""}`} role={bad ? "alert" : "status"}>
      {icon}
      <span>{children}</span>
    </p>
  </Swap>
)

/** One field drawn as six: what is typed, pasted or filled in by the phone goes into the real one over them. */
export const Codes = ({ f, cls }: { f: Flow; cls: string }) => (
  <label key={f.err?.kind === "code" ? `c${f.no}` : "c"} className={`codes ${cls} is-field ${f.err ? "is-bad" : ""} ${f.err?.kind === "code" ? "is-shake" : ""} ${over(f) ? "is-dim" : ""}`}>
    <input data-first inputMode="numeric" autoComplete="one-time-code" aria-label={t("6-digit code")} autoFocus disabled={over(f)} value={f.code} onChange={(e) => void f.type(e.target.value)} />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <i key={i} className={`well ${!over(f) && !f.busy && !f.good && f.code.length === i ? "is-now" : ""}`}>
        {f.code[i] ?? ""}
      </i>
    ))}
  </label>
)
/** This code is of no use any more: another one has to be sent. */
export const over = (f: Flow) => f.err?.kind === "late" || f.err?.kind === "lock"
