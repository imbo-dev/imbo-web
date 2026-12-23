import type { ReactNode } from "react"
import type { State } from "@/data/store"
import type { View } from "@/ui/props"

/** Programs that hand my sessions work: all of them, one, or one of its jobs. It is the part `programs` of my settings. */
export const Programs = (_: View & { part: string[] }): ReactNode => null
export const programsTitle = (_s: State, _part: string[]) => ""
