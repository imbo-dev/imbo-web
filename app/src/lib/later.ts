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
