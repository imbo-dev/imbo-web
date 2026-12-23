import type { ReactNode } from "react"
import { t } from "@/i18n"
import type { Later } from "@/lib/later"
import { Failed } from "./bits"

/** What is drawn with a part that is a file of its own. Until it is here there is nothing; when it can't be had, the page is opened again. */
export function Part<M>({ of, children }: { of: Later<M>; children: (m: M) => ReactNode }) {
  const m = of.use()
  if (m) return children(m)
  return m === null ? (
    <div className="mem-none is-failed is-mid is-page">
      <Failed why={t("This page couldn't be loaded.")} again={() => location.reload()} />
    </div>
  ) : null
}
