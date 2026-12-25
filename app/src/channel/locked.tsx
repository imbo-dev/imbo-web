import type { ReactNode } from "react"
import { Lock } from "lucide-react"
import type { Conversation } from "@/data/contract"
import { t } from "@/i18n"
import { I } from "@/ui/icons"

/** A channel's name, with a lock after it when only those picked in its group can see it (prototype/parts/9-seen.js). */
export const Locked = ({ c, size = 14, children }: { c?: Pick<Conversation, "viewers">; size?: number; children: ReactNode }) =>
  c?.viewers ? (
    <span className="ch-lock">
      <b>{children}</b>
      <span role="img" aria-label={t("Only people who were picked can see it")} title={t("Only people who were picked can see it")}>
        <I of={Lock} size={size} />
      </span>
    </span>
  ) : (
    children
  )
