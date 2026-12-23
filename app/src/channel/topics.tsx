import type { ReactNode } from "react"
import type { Conversation } from "@/data/contract"
import type { View } from "@/ui/props"

/** The topics opened from a channel: those going on and those wrapped up. */
export const TopicList = (_: View & { c: Conversation }): ReactNode => null
/** The files sent in a channel, newest first. */
export const FileList = (_: View & { c: Conversation }): ReactNode => null
