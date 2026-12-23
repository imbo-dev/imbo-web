import type { ReactNode } from "react"
import type { Conversation } from "@/data/contract"
import type { View } from "@/ui/props"

/** Which sessions get what is said in a channel, with a switch for each of mine, and who is in it. */
export const Members = (_: View & { c: Conversation }): ReactNode => null
