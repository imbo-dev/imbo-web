import type { ReactNode } from "react"
import type { Subject } from "@/chat/subject"
import type { View } from "@/ui/props"

/** Over what is said in a topic or a huddle: who is in it, and the key that brings in more. */
export const TopicHead = (_: View & { sub: Subject }): ReactNode => null
/** In the header of a topic: wraps it up. */
export const WrapKey = (_: View & { sub: Subject }): ReactNode => null
/** In the header of a huddle: makes a channel of it. */
export const KeepKey = (_: View & { sub: Subject }): ReactNode => null
/** What stands in place of the box: what came of it while that is written, or once it is wrapped up. */
export const topicDock = (_: View & { sub: Subject }): { k: string; node: ReactNode } | undefined => undefined
