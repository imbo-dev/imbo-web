import { useRef, useState, type ReactNode } from "react"
import { LogIn, Mail } from "lucide-react"
import { ApiError } from "@/data/layer"
import { emailSchema, problem } from "@/data/schema"
import { changeEmail, requestEmailChange } from "@/data/store"
import { t } from "@/i18n"
import { useSecondsUntil } from "@/lib/useSecondsUntil"
import { Bold, Key, Oops, Swap, useTry } from "@/ui/bits"
import { useDirty } from "@/ui/frame"
import { I } from "@/ui/icons"
import type { SheetOf } from "@/ui/props"
import { doneWith, toast } from "@/ui/state"

const typeOf = (e: unknown) => (e instanceof ApiError ? e.type : undefined)

/** The code sent to the new address; the sixth digit sends it. */
function Code({ email, next, onBack, onDone }: { email: string; next: number; onBack: (why?: string) => void; onDone: () => void }) {
  const [code, setCode] = useState(""), [locked, setLocked] = useState(false), [again, setAgain] = useState(next), [sent, setSent] = useState(false)
  const { error, busy, run, clear } = useTry(), wait = useSecondsUntil(again), field = useRef<HTMLInputElement>(null)
  const check = (code: string) =>
    run(async () => {
      try {
        const me = await changeEmail(email, code)
        if (!me) return
        onDone()
        toast(t("Email changed to {email}.", { email: me.email ?? email }), "success")
      } catch (e) {
        if (typeOf(e) === "/errors/email-taken") return onBack((e as ApiError).message)
        setCode("")
        setLocked(typeOf(e) === "/errors/code-locked")
        throw e
      }
    })
  const resend = () =>
    run(async () => {
      try {
        const r = await requestEmailChange(email)
        if (!r) return
        setAgain(Date.now() + r.retry_after_s * 1000)
        setLocked(false)
        setCode("")
        setSent(true)
        field.current?.focus()
      } catch (e) {
        if (e instanceof ApiError && e.retryAfter) setAgain(Date.now() + e.retryAfter * 1000)
        throw e
      }
    })
  return (
    <>
      <p className="lead">
        <Bold words={email} say={(email) => t("We sent a code to {email}. It's good for 10 minutes.", { email })} />
      </p>
      <label className="codes focus-ring is-field">
        <input
          ref={field}
          data-first=""
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label={t("6-digit code")}
          value={code}
          disabled={locked}
          onChange={(e) => {
            if (busy) return
            const now = e.target.value.replace(/\D/g, "").slice(0, 6)
            clear()
            setSent(false)
            setCode(now)
            if (now.length === 6) void check(now)
          }}
        />
        {Array.from({ length: 6 }, (_, i) => (
          <i key={i} className={`well ${code.length === i && !locked ? "is-now" : ""}`}>
            {code[i] ?? ""}
          </i>
        ))}
      </label>
      <Oops>{locked ? t("Five wrong tries. This code no longer works.") : error}</Oops>
      <div className="mail-more">
        <button type="button" className="link focus-ring" disabled={busy || wait > 0} onClick={() => void resend()}>
          {wait > 0 ? t("Send another in {n} s", { n: wait }) : t("Send a new code")}
        </button>
        <button type="button" className="link focus-ring" disabled={busy} onClick={() => onBack()}>
          {t("Use another email")}
        </button>
        <small role="status">{sent && t("We sent a new code.")}</small>
      </div>
    </>
  )
}

export function EmailForm({ s, sheet }: SheetOf<"email">): ReactNode {
  const [to, setTo] = useState(""), [next, setNext] = useState<number>(), [why, setWhy] = useState<string>()
  const { error, busy, run, clear } = useTry(), email = to.trim()
  useDirty(!!email)
  const send = () => {
    const wrong = email.toLowerCase() === s.account?.email?.toLowerCase() ? t("That's the email you have now.") : problem(emailSchema, email)
    setWhy(wrong)
    if (wrong) return
    void run(async () => {
      const r = await requestEmailChange(email)
      if (r) setNext(Date.now() + r.retry_after_s * 1000)
    })
  }
  return (
    <Swap k={next === undefined ? "to" : "code"} how={(from) => (from === "to" ? "next" : "prev")}>
      {next === undefined ? (
        <form
          className="make"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
        >
          <label className="well focus-ring is-field ch-name">
            <I of={Mail} size={18} />
            <input
              data-first=""
              type="email"
              placeholder={t("New email")}
              aria-label={t("New email")}
              value={to}
              readOnly={busy}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(e) => {
                clear()
                setWhy(undefined)
                setTo(e.target.value)
              }}
            />
          </label>
          <Oops>{why ?? error}</Oops>
          <footer>
            <small>
              <I of={LogIn} size={15} />
              <span>{t("You'll sign in with the new email. Contacts and groups stay.")}</span>
            </small>
            <Key look="send" type="submit" busy={busy} disabled={!email}>
              {t("Send the code")}
            </Key>
          </footer>
        </form>
      ) : (
        <div className="make">
          <Code
            email={email}
            next={next}
            onDone={() => doneWith(sheet)}
            onBack={(why) => {
              setWhy(why)
              setNext(undefined)
            }}
          />
        </div>
      )}
    </Swap>
  )
}
