import { useEffect, useState } from "react"
import { pictureTooBig, sizeOfPicture } from "./picture"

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

/** A picture of mine that is about to go, as it is: `src` once it is known to fit in memory, `heavy` when it doesn't. */
export function useOwnPicture(blob?: Blob) {
  const [read, setRead] = useState<{ of: Blob; heavy: boolean }>()
  useEffect(() => {
    if (!blob) return
    let here = true
    void sizeOfPicture(blob).then((size) => here && setRead({ of: blob, heavy: pictureTooBig(size ?? {}) }))
    return () => void (here = false)
  }, [blob])
  const now = read?.of === blob ? read : undefined
  return { src: useObjectUrl(now && !now.heavy ? blob : undefined), heavy: !!now?.heavy }
}
