import { useEffect, useState } from "react"

/** Whether `ms` have gone by since `from`; what uses it is drawn again once they have. */
export function useAfter(from: string | undefined, ms: number) {
  const due = from === undefined ? undefined : Date.parse(from) + ms, [, tick] = useState(0)
  useEffect(() => {
    const left = (due ?? 0) - Date.now()
    if (left <= 0) return
    const id = setTimeout(() => tick((n) => n + 1), left + 20)
    return () => clearTimeout(id)
  }, [due])
  return due !== undefined && Date.now() >= due
}
/** Draws again every half minute: how long ago is in words. */
export function useClock() {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(id)
  }, [])
}
