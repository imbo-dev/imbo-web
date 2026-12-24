import { useSyncExternalStore } from "react"

/**
 * A part of the app in a file of its own. `get` asks for it; `use` asks too, and gives it once it is here, or `null` when it
 * can't be had: a release that came out meanwhile took the old file away, or there is no connection.
 */
export function later<M>(load: () => Promise<M>) {
  let now: M | null | undefined, asked = false
  const heard = new Set<() => void>()
  const put = (x: M | null) => {
    now = x
    heard.forEach((l) => l())
  }
  const get = () => {
    if (asked) return
    asked = true
    load().then(put, () => put(null))
  }
  const listen = (l: () => void) => {
    heard.add(l)
    get()
    return () => void heard.delete(l)
  }
  return { get, use: () => useSyncExternalStore(listen, () => now) }
}
export type Later<M> = ReturnType<typeof later<M>>

/**
 * Opens the page again, for a file of the app that couldn't be had. To Safari a file that failed once has failed for good,
 * however often the page is opened, until something else fetches it: those that aren't among what came are.
 */
export async function reopen() {
  const came = new Set(performance.getEntriesByType("resource").map((x) => x.name))
  const lost = [...document.querySelectorAll<HTMLLinkElement>("link[rel=modulepreload], link[rel=stylesheet]")].filter((x) => !came.has(x.href))
  await Promise.allSettled(lost.map((x) => fetch(x.href, { cache: "reload", signal: AbortSignal.timeout(20_000) })))
  location.reload()
}
