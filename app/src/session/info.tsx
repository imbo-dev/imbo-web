import type { ReactNode } from "react"
import type { MyAgent } from "@/data/contract"
import type { View } from "@/ui/props"

/** The column beside a session: its tool, computer and folder, and how it is ended. */
export const Info = (_: View & { x: MyAgent }): ReactNode => null
