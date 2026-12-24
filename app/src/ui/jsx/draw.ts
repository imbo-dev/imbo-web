import { Fragment } from "react"
import { visible } from "@/lib/visible"

// Where every element the page draws is made (`jsxImportSource`): words on their way to the screen have the characters
// nobody can see written out here, so no place that draws a name, a path or a command has to remember to. What a
// component is handed, and what a box to type in holds (`value`), are as they came: they are compared and sent back.
// What someone wrote in a message is drawn by ui/text.tsx, which has its own way of it.

/** What is read, or read out, besides what is in an element. */
const READ = ["title", "aria-label", "alt", "placeholder"]

/** The same thing when nothing in it changes. */
function words(of: unknown): unknown {
  if (typeof of === "string") return visible(of)
  if (!Array.isArray(of)) return of
  const now = of.map(words)
  return now.some((x, i) => x !== of[i]) ? now : of
}

export function drawn<P>(type: unknown, props: P): P {
  if (typeof type !== "string" && type !== Fragment) return props
  const was = props as Record<string, unknown>, now: Record<string, unknown> = {}
  for (const k of ["children", ...READ]) {
    const seen = words(was[k])
    if (seen !== was[k]) now[k] = seen
  }
  return Object.keys(now).length ? { ...props, ...now } : props
}
