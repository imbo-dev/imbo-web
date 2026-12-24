import { useEffect, useRef, useState } from "react"
import { ApiError, messageOf } from "@/data/layer"
import { nameSchema, problem } from "@/data/schema"
import { answers, requestCode, setAvatar, UNANSWERED, verify } from "@/data/store"
import { t } from "@/i18n"
import { useSecondsUntil } from "@/lib/useSecondsUntil"
import { attempt } from "@/ui/state"

// Signing in, which signs up too: the email, the six digits sent to it, and a name for an email that has no account yet.
// Both layouts are drawn from this.

export type Step = "hi" | "mail" | "code" | "name"
/** `net`: it waits for a connection and goes on by itself. `lost`: no answer came. `late`, `lock`: the code is of no use any more. */
export type Wrong = "form" | "net" | "lost" | "late" | "lock" | "code" | "name" | "other"
type State = {
  step: Step
  mail: string
  code: string
  name: string
  face?: Blob
  busy?: boolean
  /** The code was right. */
  good?: boolean
  err?: { kind: Wrong; text: string }
  /** Nothing was said of the code that is filled in: it can be tried again. */
  again?: boolean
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
/** Not what the server says itself, as that the mail couldn't be sent. */
const unanswered = (e: unknown) => e instanceof ApiError && UNANSWERED.has(e.status) && !e.type.startsWith("/errors/")
const offline = (e: unknown) => e instanceof ApiError && e.status === 0 && e.type !== "timeout"
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** The last code, once it is of no use, and what is said of it: used, locked, or never mailed. The server still sends no other within its minute. */
let dead: { mail: string; kind: Wrong; text: string } | undefined
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** A moment, or less when the browser has a connection again. */
const whileOff = () => Promise.race([nap(4000), new Promise((r) => addEventListener("online", r, { once: true }))])

export function useFlow(first: Step) {
  const [w, put] = useState<State>({ step: first, mail: "", code: "", name: "", next: 0, hop: 0, no: 0 })
  const set = (change: Partial<State>) => put((x) => ({ ...x, ...change }))
  const left = useSecondsUntil(w.next)
  // Which try is the last one: an answer to an earlier one changes nothing.
  const turn = useRef(0)
  useEffect(() => () => void turn.current++, [])

  // That no answer came is said until the server answers again.
  const lost = w.err?.kind === "lost"
  useEffect(() => {
    if (!lost) return
    let on = true
    void (async () => {
      do await whileOff()
      while (on && !(await answers()))
      if (on) set({ err: undefined })
    })()
    return () => void (on = false)
  }, [lost])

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
        dead = undefined
        if (mine === turn.current) set({ step: "code", busy: false, err: undefined, code: "", next: Date.now() + retry_after_s * 1000, sent: again ? "again" : undefined })
        return
      } catch (e) {
        if (mine !== turn.current) return
        if (offline(e)) {
          set({ err: { kind: "net", text: t("No connection. It goes out by itself once there is one.") } })
          await whileOff()
          if (mine !== turn.current) return
          continue
        }
        if (typeOf(e) === "account-banned") return refuse("other", t("The account with this email is inactive"), { banned: true })
        const wait = e instanceof ApiError ? (e.retryAfter ?? 0) : 0
        if (typeOf(e) === "email-send-failed") dead = { mail, kind: "other", text: messageOf(e) }
        if (typeOf(e) === "rate-limited" && wait > 0 && wait <= 60) {
          const next = Date.now() + wait * 1000
          if (dead && same(dead.mail, mail)) return refuse(dead.kind, dead.text, dead.kind === "other" ? { next } : { step: "code", code: "", next })
          // One a minute: the one from before is still good.
          return set({ step: "code", busy: false, err: undefined, code: "", next, sent: "before" })
        }
        return refuse(unanswered(e) ? "lost" : "other", messageOf(e))
      }
    }
  }

  /** A moment to be glad in before the App opens. */
  const glad = async () => {
    put((x) => ({ ...x, good: true, busy: false, hop: x.hop + 1 }))
    await nap(700)
  }
  const useless = (kind: Wrong, text: string) => {
    dead = { mail: w.mail, kind, text }
    refuse(kind, text, { step: "code", code: "" })
  }
  const spent = () => void (dead = { mail: w.mail, kind: "late", text: t("That code was already used. Send another.") })
  const wrongCode = (e: unknown) => {
    const kind = typeOf(e), n = e instanceof ApiError ? e.left : undefined
    if (kind === "code-expired") return useless("late", t("This code is more than 10 minutes old and no longer works."))
    if (kind === "code-locked" || n === 0) return useless("lock", t("Five wrong tries. This code no longer works."))
    // Without a number of tries there is none left to try: it signed in, though the answer didn't get here.
    if (kind === "code-invalid" && n === undefined) return useless("late", t("That code was already used. Send another."))
    if (kind === "code-invalid") return refuse("code", messageOf(e), { step: "code", code: "" })
    return refuse(unanswered(e) ? "lost" : "other", messageOf(e), { again: unanswered(e) })
  }
  const type = async (typed: string) => {
    const code = typed.replace(/\D/g, "").slice(0, 6)
    if (w.busy || w.good || w.err?.kind === "late" || w.err?.kind === "lock") return
    put((x) => ({ ...x, code, err: undefined, sent: undefined, again: x.again && code === x.code, hop: code.length > x.code.length ? x.hop + 1 : x.hop }))
    if (code.length < 6) return
    const mine = ++turn.current
    set({ busy: true })
    try {
      await verify(w.mail.trim(), code, undefined, glad)
      spent()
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
      spent()
      if (face) void attempt(() => setAvatar(face))
    } catch (e) {
      wrongCode(e)
    }
  }
  return { ...w, again: w.again && w.code.length === 6, left, meant: meant(w.mail), set, go, send, type, named }
}
export type Flow = ReturnType<typeof useFlow>
