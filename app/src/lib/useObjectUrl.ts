import { useEffect, useState } from "react"

/** An address for `blob` while the component shows it, given back when it doesn't. */
export function useObjectUrl(blob?: Blob) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => {
      // What goes leaves a copy of itself that fades out (ui/move.tsx), and that asks for it once more.
      setTimeout(() => URL.revokeObjectURL(u), 1000)
      setUrl(undefined)
    }
  }, [blob])
  return url
}
