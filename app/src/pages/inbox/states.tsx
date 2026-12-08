import type { ReactNode } from "react"
import { CircleAlert, RotateCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { ApiError } from "@/data/layer"
import { t } from "@/i18n"
import { cn } from "@/lib/cn"

/**
 * Rows shaped like the list they stand in for, at its sizes: an avatar, then a title line and a second line, 20 px each.
 * By default a left-column list's (ListRow): 60 px rows 2 px apart and 8 px in from the box, a 40 px avatar. A list of
 * another shape says how it differs: `avatar` "md", a 32 px one in a 52 px row; `check`, a 16 px box before it, as a
 * dialog's tick rows (Pick); `flush`, rows from the box's own edge with no gap, for a list that sits flush; `row`, the
 * row's own padding.
 */
export function ListSkeleton({ rows = 6, avatar = "lg", check, flush, row }: { rows?: number; avatar?: "md" | "lg"; check?: boolean; flush?: boolean; row?: string }) {
  const lg = avatar === "lg"
  return (
    <div role="status" aria-label={t("Loading")} className={cn("skeleton-group flex flex-col", !flush && "gap-0.5 p-2")}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={cn("flex items-center gap-3 px-2", lg ? "py-2.5" : "py-1.5", row)}>
          {check && <span className="skeleton size-4 flex-none" />}
          <span className={cn("skeleton flex-none rounded-full!", lg ? "size-10" : "size-8")} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex h-5 items-center">
              <span className="skeleton h-3.5" style={{ width: `${55 - (i % 3) * 12}%` }} />
            </span>
            <span className="flex h-5 items-center">
              <span className="skeleton h-3" style={{ width: `${88 - (i % 2) * 20}%` }} />
            </span>
          </span>
        </div>
      ))}
    </div>
  )
}

/**
 * Message rows while a thread loads, laid out as a thread is (messages.tsx): groups 20px apart, each a picture level
 * with its route line, the line over the bubbles, the bubbles 8px apart.
 */
export function ThreadSkeleton() {
  return (
    <div role="status" aria-label={t("Loading messages")} className="skeleton-group flex flex-col gap-5 p-4">
      {[[70, 45], [85], [60, 35]].map((group, i) => (
        <div key={i} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
          <span className="skeleton size-8 rounded-full!" />
          <span className="flex flex-col gap-2">
            <span className="-mb-1 flex h-4.5 items-center">
              <span className="skeleton h-3 w-32" />
            </span>
            {group.map((w, j) => (
              <span key={j} className="skeleton h-10.5 rounded-lg!" style={{ width: `${w}%` }} />
            ))}
          </span>
        </div>
      ))}
    </div>
  )
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <span aria-hidden="true" className="text-(--semantic-color-text-tertiary)">{icon}</span>
      <h2 className="text-body-strong text-balance text-foreground">{title}</h2>
      {children && <div className="flex w-full max-w-80 flex-col gap-3 text-body text-pretty text-muted-foreground">{children}</div>}
    </div>
  )
}

/**
 * Laid out as EmptyState, with an alert mark: `title` says what didn't load; `error.message` is the server's own
 * explanation, or the no-answer line when there was no reply.
 */
export function ErrorState({ title, error, onRetry }: { title: string; error: ApiError; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <CircleAlert size={24} aria-hidden="true" className="text-(--semantic-color-text-tertiary)" />
      <h2 className="text-body-strong text-balance text-foreground">{title}</h2>
      <p className="text-body text-pretty text-muted-foreground">{error.message}</p>
      <Button variant="outline" onClick={onRetry}>
        <RotateCw size={16} aria-hidden="true" />
        {t("Try again")}
      </Button>
    </div>
  )
}
