import { useEffect, useRef, useState } from "react"
import { ApiError, messageOf } from "@/data/layer"
import { nameSchema, problem } from "@/data/schema"
import { requestCode, setAvatar, verify } from "@/data/store"
import { t } from "@/i18n"
import { useSecondsUntil } from "@/lib/useSecondsUntil"
import { attempt } from "@/ui/state"

// Signing in, which signs up too: the email, the six digits sent to it, and a name for an email that has no account yet.
// Both layouts are drawn from this.

export type Step = "hi" | "mail" | "code" | "name"
/** `net`: it waits for a connection and goes on by itself. `late`, `lock`: the code is of no use any more. */
export type Wrong = "form" | "net" | "late" | "lock" | "code" | "name" | "other"
type State = {
  step: Step
  mail: string
  code: string
  name: string
  face?: File
  busy?: boolean
  /** The code was right. */
  good?: boolean
  err?: { kind: Wrong; text: string }
  /** The account of this email was closed. */
  banned?: boolean
  /** When another code can be sent. */
  next: number
  /** How this code came: again, or a moment ago already. */
  sent?: "again" | "before"
  /** For the characters: one more and they hop, or shake their heads. */
  hop: number
  no: number
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i
/** Endings that are typed wrong most often. */
const MEANT: Record<string, string> = { "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gmail.con": "gmail.com", "qq.con": "qq.com", "163.con": "163.com", "outlok.com": "outlook.com", "hotmial.com": "hotmail.com" }
function meant(mail: string) {
  const [who, at] = mail.trim().toLowerCase().split("@")
  return who && at && MEANT[at] ? `${who}@${MEANT[at]}` : undefined
}
const typeOf = (e: unknown) => (e instanceof ApiError ? e.type.replace("/errors/", "") : "")
const offline = (e: unknown) => e instanceof ApiError && e.status === 0
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function useFlow(first: Step) {
  const [w, put] = useState<State>({ step: first, mail: "", code: "", name: "", next: 0, hop: 0, no: 0 })
  const set = (change: Partial<State>) => put((x) => ({ ...x, ...change }))
  const left = useSecondsUntil(w.next)
  // Which try is the last one: an answer to an earlier one changes nothing.
  const turn = useRef(0)
  useEffect(() => () => void turn.current++, [])

  const go = (step: Step, change: Partial<State> = {}) => (turn.current++, set({ step, err: undefined, busy: false, banned: false, ...change }))
  const refuse = (kind: Wrong, text: string, change: Partial<State> = {}) => put((x) => ({ ...x, busy: false, err: { kind, text }, no: x.no + 1, ...change }))

  /** Sends the code; without a connection it tries again until there is one. */
  const send = async (again?: boolean) => {
    const mail = w.mail.trim(), mine = ++turn.current
    if (!EMAIL.test(mail)) return refuse("form", t("That email isn't complete. Take another look."))
    set({ busy: true, err: undefined, banned: false })
    for (;;) {
      try {
        const { retry_after_s } = await requestCode(mail)
        if (mine === turn.current) set({ step: "code", busy: false, err: undefined, code: "", next: Date.now() + retry_after_s * 1000, sent: again ? "again" : undefined })
        return
      } catch (e) {
        if (mine !== turn.current) return
        if (offline(e)) {
          set({ err: { kind: "net", text: t("No connection. It goes out by itself once there is one.") } })
          await Promise.race([nap(4000), new Promise((r) => addEventListener("online", r, { once: true }))])
          if (mine !== turn.current) return
          continue
        }
        if (typeOf(e) === "account-banned") return refuse("other", t("The account with this email is inactive"), { banned: true })
        const wait = e instanceof ApiError ? (e.retryAfter ?? 0) : 0
        // One a minute: the one from before is still good.
        if (typeOf(e) === "rate-limited" && wait > 0 && wait <= 60) return set({ step: "code", busy: false, err: undefined, code: "", next: Date.now() + wait * 1000, sent: "before" })
        return refuse("other", messageOf(e))
      }
    }
  }

  /** A moment to be glad in before the App opens. */
  const glad = async () => {
    put((x) => ({ ...x, good: true, busy: false, hop: x.hop + 1 }))
    await nap(700)
  }
  const wrongCode = (e: unknown) => {
    const kind = typeOf(e), n = e instanceof ApiError ? e.left : undefined
    if (kind === "code-expired") return refuse("late", t("This code is more than 10 minutes old and no longer works."), { step: "code", code: "" })
    if (kind === "code-locked" || n === 0) return refuse("lock", t("Five wrong tries. This code no longer works."), { step: "code", code: "" })
    if (kind === "code-invalid") return refuse("code", n === undefined ? messageOf(e) : n === 1 ? t("That's not it. One more try.") : t("That's not it. {n} more tries.", { n }), { step: "code", code: "" })
    return refuse("other", messageOf(e))
  }
  const type = async (typed: string) => {
    const code = typed.replace(/\D/g, "").slice(0, 6)
    if (w.busy || w.good || w.err?.kind === "late" || w.err?.kind === "lock") return
    put((x) => ({ ...x, code, err: undefined, sent: undefined, hop: code.length > x.code.length ? x.hop + 1 : x.hop }))
    if (code.length < 6) return
    const mine = ++turn.current
    set({ busy: true })
    try {
      await verify(w.mail.trim(), code, undefined, glad)
    } catch (e) {
      if (mine !== turn.current) return
      if (typeOf(e) !== "name-required") return wrongCode(e)
      await glad()
      if (mine === turn.current) go("name", { good: false, code })
    }
  }
  const named = async () => {
    const bad = problem(nameSchema, w.name)
    if (bad) return refuse("name", bad)
    if (w.busy || w.good) return
    set({ busy: true, err: undefined })
    const { face } = w
    try {
      await verify(w.mail.trim(), w.code, w.name.trim(), glad)
      if (face) void attempt(() => setAvatar(face))
    } catch (e) {
      wrongCode(e)
    }
  }
  return { ...w, left, meant: meant(w.mail), set, go, send, type, named }
}
export type Flow = ReturnType<typeof useFlow>
