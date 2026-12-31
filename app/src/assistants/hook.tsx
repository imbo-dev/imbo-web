import { useEffect, useRef, useState } from "react"
import { ApiError, messageOf } from "@/data/layer"
import { hookHelper } from "@/data/store"
import { t } from "@/i18n"
import { Fold } from "@/ui/bits"

// Grok Bot's fourth step: its webhook, pasted here (prototype/parts/9-dot-hook.js). With something in both boxes and nothing
// typed for 0.6 s it is tried by itself. What is wrong with either is said under it; no answer at all, in the step.

type Hook = { url: string; key: string; /** What came of the last try. */ now: "" | "try" | "url" | "key" | "none"; why?: string }

/** The whole `Authorization: Bearer …` will do. */
const clean = (k: "url" | "key", v: string) => (k === "key" ? v.replace(/^\s*(authorization\s*:\s*)?bearer\s+/i, "") : v).trim()

export function useHook(id: string | undefined) {
  const [hook, setHook] = useState<Hook>({ url: "", key: "", now: "" }), { url, key, now } = hook, n = useRef(0)
  const send = async () => {
    const mine = ++n.current
    setHook((h) => ({ ...h, now: "try" }))
    try {
      await hookHelper(id!, url, key)
    } catch (e) {
      const why = e instanceof ApiError ? e.reason : undefined
      if (mine === n.current) setHook((h) => ({ ...h, now: why === "url" || why === "key" ? why : "none", why: why === "unreachable" ? undefined : messageOf(e) }))
    }
  }
  const go = useRef(send)
  useEffect(() => {
    go.current = send
  })
  useEffect(() => {
    if (!url || !key || now) return
    const wait = setTimeout(() => void go.current(), 600)
    return () => clearTimeout(wait)
  }, [url, key, now])
  return { ...hook, send, put: (k: "url" | "key", v: string) => (n.current++, setHook((h) => ({ ...h, [k]: clean(k, v), now: "" }))) }
}

export function HookFields({ hook, open }: { hook: ReturnType<typeof useHook>; open: boolean }) {
  const { now, put } = hook, box = useRef<HTMLDivElement>(null)
  // Its box was shut while it was tried, which took the cursor out of it.
  useEffect(() => {
    if ((now === "url" || now === "key") && document.activeElement === document.body) box.current?.querySelector<HTMLElement>(`[name=${now}]`)?.focus()
  }, [now])
  const cell = (k: "url" | "key", name: string, wrong: string) => (
    <>
      <label className="tie-f">
        <small>{name}</small>
        <span className={`well focus-ring is-field ${now === k ? "is-err" : ""}`}>
          <input name={k} className={k === "key" ? "is-secret" : ""} inputMode={k === "url" ? "url" : undefined} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-invalid={now === k || undefined} disabled={now === "try"} value={hook[k]} onChange={(e) => put(k, e.target.value)} />
        </span>
      </label>
      <Fold open={now === k}>
        <p className="tie-e" role={now === k ? "alert" : undefined}>
          {wrong}
        </p>
      </Fold>
    </>
  )
  return (
    <Fold open={open}>
      <div className="tie-h" ref={box}>
        {cell("url", "Webhook URL", t("Wrong URL. Copy the Webhook URL again"))}
        {cell("key", "Webhook key", t("Wrong key. Copy the Webhook key again"))}
      </div>
    </Fold>
  )
}
