import type { ReactNode } from "react"
import type { SheetOf } from "@/ui/props"

/** On a phone: who gets what is said in a channel. */
export const Hears = (_: SheetOf<"hears">): ReactNode => null
/** On a phone: who to bring into a topic or a huddle. */
export const Join = (_: SheetOf<"join">): ReactNode => null
