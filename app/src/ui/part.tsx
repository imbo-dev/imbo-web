import type { ReactNode } from "react"
import { t } from "@/i18n"
import type { Later } from "@/lib/later"
import { Failed } from "./bits"

/**
 * What is drawn with a part that is a file of its own. Until it is here there is nothing; when it can't be had, that is said, and
 * the page can be opened again. `lost`: the frame that is said in, where the part brings its own.
 */
export function Part<M>({ of, lost = (x) => x, children }: { of: Later<M>; lost?: (x: ReactNode) => ReactNode; children: (m: M) => ReactNode }) {
  const m = of.use()
  if (m) return children(m)
  if (m === undefined) return null
  return lost(
    <div className="mem-none is-failed is-mid is-page">
      <Failed why={t("This page couldn't be loaded.")} again={() => location.reload()} />
    </div>,
  )
}
