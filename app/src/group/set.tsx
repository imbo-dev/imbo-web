import type { ReactNode } from "react"
import type { Group } from "@/data/contract"
import type { State } from "@/data/store"
import type { View } from "@/ui/props"

/** A group's settings: a window of their own on a wide one, the page of `part` on a phone. */
export const GroupSet = (_: View & { g: Group; part: string[] }): ReactNode => null
export const groupSetTitle = (_s: State, g: Group, _part: string[]) => g.name
