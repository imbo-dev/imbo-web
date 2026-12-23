import type { ReactNode } from "react"
import type { State } from "@/data/store"
import type { View } from "@/ui/props"

/** My settings: a window of their own on a wide one, the page of `part` on a phone. */
export const Settings = (_: View & { part: string[] }): ReactNode => null
export const settingsTitle = (_s: State, _part: string[]) => ""
