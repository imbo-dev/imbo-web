import * as React from "react"
import { Dialog as DialogPrimitive } from "radix-ui"
import { X } from "lucide-react"
import { t } from "@/i18n"
import { cn } from "@/lib/cn"
import { Button } from "./button"

// Radix Dialog in the brand's dress: a plain scrim (brand/DESIGN.md has no blur, see 遮罩), a popover-surface panel
// centered on wide screens and a bottom sheet on phones. Every dialog needs a DialogTitle. A dialog with fields to fill
// in is a drawer instead (DrawerContent). Motion lives in index.css.

const Dialog = DialogPrimitive.Root
const DialogClose = DialogPrimitive.Close
const DialogTrigger = DialogPrimitive.Trigger

// On the panels' layer, so a dialog opened from inside a drawer dims the drawer too: its scrim comes later in the page
// than the drawer's panel.
const SCRIM = "dialog-scrim fixed inset-0 z-(--semantic-layout-z-index-modal) bg-(--semantic-color-surface-scrim)"

/**
 * Where focus goes back to when a dialog that nothing triggers in Radix's sense closes: what has it now, or, for an item
 * of a menu (gone once the menu closes), the button that opened the menu.
 */
export function focusOrigin() {
  const el = document.activeElement
  const menu = el?.closest("[role=menu]")
  return (menu && document.getElementById(menu.getAttribute("aria-labelledby") ?? "")) || el
}

/** The Close button in a dialog's or a drawer's top corner. */
const CloseButton = () => (
  <DialogPrimitive.Close asChild>
    <Button variant="ghost" size="icon" className="flex-none" aria-label={t("Close")}>
      <X size={20} aria-hidden="true" />
    </Button>
  </DialogPrimitive.Close>
)

/**
 * The part of a dialog or drawer between its head and its foot, which scrolls when it doesn't fit. The scrollbar's
 * room is kept whether or not it shows, and taken from the right padding (the panel is the size container, so 100cqw
 * less the scroller's 100% is that room): head, fields and foot keep one left and one right edge.
 */
function Body({ className, children }: { className?: string; children: React.ReactNode }) {
  const pane = React.useRef<HTMLDivElement>(null)
  // A hairline shows where content passes under the head or the foot, only while there is some.
  const [under, setUnder] = React.useState({ top: false, bottom: false })
  const measure = React.useCallback(() => {
    const el = pane.current
    if (!el) return
    const top = el.scrollTop > 0
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 1
    setUnder((u) => (u.top === top && u.bottom === bottom ? u : { top, bottom }))
  }, [])
  React.useEffect(() => {
    const el = pane.current
    if (!el) return
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    if (el.firstElementChild) watch.observe(el.firstElementChild)
    return () => watch.disconnect()
  }, [measure])
  return (
    <div
      ref={pane}
      onScroll={measure}
      className={cn(
        "scroll-pane min-h-0 flex-1 overscroll-contain border-y-(length:--semantic-layout-hairline) border-transparent",
        under.top && "border-t-border",
        under.bottom && "border-b-border"
      )}
    >
      <div className={cn("flex flex-col gap-4 pl-6 pr-[calc(1.5rem_-_(100cqw_-_100%))] max-sm:pl-5 max-sm:pr-[calc(1.25rem_-_(100cqw_-_100%))]", className)}>{children}</div>
    </div>
  )
}

/** A dialog's children as written: the first is its head (its title, or a block holding it), a last DialogFooter its foot. */
function parts(children: React.ReactNode) {
  const flat = (n: React.ReactNode): React.ReactNode[] =>
    React.Children.toArray(n).flatMap((c) => (React.isValidElement<{ children?: React.ReactNode }>(c) && c.type === React.Fragment ? flat(c.props.children) : [c]))
  const all = flat(children)
  const last = all.at(-1)
  const foot = all.length > 1 && React.isValidElement(last) && last.type === DialogFooter ? all.pop() : undefined
  return { head: all.shift(), body: all, foot }
}

/**
 * A dialog: its head (the first child) and its foot (a last DialogFooter) stay put while what is between them scrolls.
 * `close` puts the Close button in the corner, on the title's first line, for a dialog without a Cancel.
 */
function DialogContent({ className, children, close, ...props }: React.ComponentProps<typeof DialogPrimitive.Content> & { close?: boolean }) {
  const { head, body, foot } = parts(children)
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={SCRIM} />
      <DialogPrimitive.Content
        className={cn(
          "dialog-panel @container fixed z-(--semantic-layout-z-index-modal) flex max-h-[min(90dvh,48rem)] flex-col border-(length:--semantic-layout-hairline) border-border bg-popover text-popover-foreground shadow-overlay outline-none",
          "sm:top-1/2 sm:left-1/2 sm:w-[min(28rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg",
          "max-sm:inset-x-0 max-sm:bottom-0 max-sm:rounded-t-lg max-sm:border-b-0",
          className
        )}
        {...props}
      >
        <span aria-hidden="true" className="mx-auto mt-4 h-1 w-9 flex-none rounded-full bg-border sm:hidden" />
        <div className="flex flex-none items-start gap-3 px-6 pt-6 max-sm:px-5 max-sm:pt-5">
          <div className="min-w-0 flex-1">{head}</div>
          {close && (
            <span className="-mr-3 flex h-lh flex-none items-center text-heading3">
              <CloseButton />
            </span>
          )}
        </div>
        {body.length > 0 && (
          <Body className="pt-4">
            {body.map((c, i) => (
              <React.Fragment key={i}>{c}</React.Fragment>
            ))}
          </Body>
        )}
        <div className={cn("flex-none px-6 max-sm:px-5", foot ? "pt-4 pb-6 max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]" : "pb-6")}>{foot}</div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

// How many drawers are open, so the page's notices can keep clear of a drawer's top bar on phones (App.tsx).
let drawers = 0
const drawerListeners = new Set<() => void>()
const countDrawers = (n: number) => ((drawers += n), drawerListeners.forEach((l) => l()))
export const useDrawerOpen = () =>
  React.useSyncExternalStore((l) => (drawerListeners.add(l), () => drawerListeners.delete(l)), () => drawers > 0)
/** Counts its drawer while the drawer is on screen: rendered inside Radix's Content, which mounts only then. */
function Counted() {
  React.useEffect(() => (countDrawers(1), () => countDrawers(-1)), [])
  return null
}

/**
 * A panel with fields to fill in (RULE-017, prototype B): the title and the line under it at its top with Close in the
 * corner, then the fields, which scroll when they don't fit, then Cancel and the main button (`action`) in a bar at its
 * foot. Wider than 40rem it slides in from the right at full height, 448 px wide (w-drawer); narrower it rises to 12 px
 * below the window's top and keeps that height, so a keyboard opening doesn't move it. `header` takes the place of the
 * title and its line, and holds a DialogTitle of its own; `footer` takes the place of the bar's buttons; `cancel`
 * renames Cancel. Without a field marked data-autofocus, focus starts on Cancel, or on Close when there is no bar.
 */
function DrawerContent({
  className,
  title,
  description,
  header,
  action,
  footer,
  cancel = t("Cancel"),
  children,
  onOpenAutoFocus,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  title?: React.ReactNode
  description?: React.ReactNode
  header?: React.ReactNode
  action?: React.ReactNode
  footer?: React.ReactNode
  cancel?: string
}) {
  // A title by itself sits in a bar as tall as a page's header (56 px with its hairline), centered on Close.
  const plain = !header && !description
  const bar =
    footer ??
    (action && (
      <>
        <DialogPrimitive.Close asChild>
          <Button variant="ghost" className="text-foreground" data-cancel>
            {cancel}
          </Button>
        </DialogPrimitive.Close>
        {action}
      </>
    ))
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={SCRIM} />
      <DialogPrimitive.Content
        {...(description ? {} : { "aria-describedby": undefined })}
        className={cn(
          "drawer-panel @container fixed z-(--semantic-layout-z-index-modal) flex flex-col border-(length:--semantic-layout-hairline) border-border bg-popover text-popover-foreground shadow-overlay outline-none",
          "sm:inset-y-0 sm:right-0 sm:w-[min(var(--spacing-drawer),100vw)] sm:border-y-0 sm:border-r-0",
          "max-sm:inset-x-0 max-sm:top-3 max-sm:h-[calc(100dvh-0.75rem)] max-sm:rounded-t-lg max-sm:border-b-0",
          className
        )}
        {...props}
        onOpenAutoFocus={(e) => {
          onOpenAutoFocus?.(e)
          // The field marked data-autofocus takes focus, without scrolling: the drawer is still sliding in, and
          // scrolling to where the field is mid-slide would leave the page or the drawer's fields out of place.
          const field = (e.target as HTMLElement).querySelector<HTMLElement>("[data-autofocus]") ?? (e.target as HTMLElement).querySelector<HTMLElement>("[data-cancel]")
          if (e.defaultPrevented || !field) return
          e.preventDefault()
          field.focus({ preventScroll: true })
        }}
      >
        <Counted />
        <div
          className={cn(
            "flex flex-none items-start gap-3 border-b-(length:--semantic-layout-hairline) border-border pr-3 pl-6 max-sm:pl-5",
            plain ? "pt-3 pb-[calc(0.75rem_-_var(--semantic-layout-hairline))]" : "py-4"
          )}
        >
          <div className="min-w-0 flex-1">
            {header ?? (
              <div className="flex flex-col gap-1">
                <DialogTitle className="mt-[calc((2rem_-_1lh)/2)] wrap-anywhere">{title}</DialogTitle>
                {description && <DialogDescription>{description}</DialogDescription>}
              </div>
            )}
          </div>
          <CloseButton />
        </div>
        <Body className={cn("gap-6 pt-6 max-sm:pt-5", bar ? "pb-6 max-sm:pb-5" : "pb-[max(1.5rem,env(safe-area-inset-bottom))]")}>{children}</Body>
        {bar && <div className={cn(BAR, "flex-none border-t-(length:--semantic-layout-hairline) border-border px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:px-5")}>{bar}</div>}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn("text-heading3 text-foreground", className)} {...props} />
}

function DialogDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn("text-body text-muted-foreground", className)} {...props} />
}

/**
 * Buttons at the end, Cancel first and the main one last; on phones they share the row equally. When they don't fit
 * on one row they stack, the main one on top.
 */
const BAR = "flex flex-wrap-reverse items-center justify-end gap-2 max-sm:[&>a]:flex-1 max-sm:[&>button]:flex-1"

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn(BAR, className)} {...props} />
}

export { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger, DrawerContent }
