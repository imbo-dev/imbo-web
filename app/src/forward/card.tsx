import type { ReactNode } from "react"
import type { Message } from "@/data/contract"
import type { State } from "@/data/store"
import type { Dev } from "@/ui/state"

/** A chat's record passed on, in the bubble of the message that has it. `time`: what stands at the end of the bubble. */
export const ForwardCard = (_: { s: State; m: Message; dev: Dev; still?: boolean; time?: ReactNode }): ReactNode => null
