import type { ReactNode } from "react"
import type { Group } from "@/data/contract"
import type { ThreadKey } from "@/data/store"
import type { View } from "@/ui/props"

/** The channels of a group, by section, each with its open topics under it. `at`, `topic`: what is open beside them. */
export const Channels = (_: View & { g: Group; at?: ThreadKey; topic?: ThreadKey }): ReactNode => null
