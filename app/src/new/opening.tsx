import type { ReactNode } from "react"
import type { Opening, State } from "@/data/store"
import type { Dev } from "@/ui/state"

/** After the first words of a session that is being opened: how far it is, or why it didn't open. */
export const OpeningFoot = (_: { s: State; o: Opening; dev: Dev }): ReactNode => null
