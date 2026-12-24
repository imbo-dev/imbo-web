import { Laptop, Monitor, Server, type LucideIcon, type LucideProps } from "lucide-react"
import type { Device } from "@/data/contract"

// Line icons are lucide's, 1.75 wide, but for the rail's, the tabs' and the # before a channel's name: those are ours, filled in for the current page.

export function I({ of: Of, size = 20, w = 1.75, ...rest }: { of: LucideIcon; size?: number; w?: number } & Omit<LucideProps, "size">) {
  return <Of size={size} strokeWidth={w} aria-hidden="true" {...rest} />
}

/** A computer by what it seems to be: its name says whether it is a laptop. */
export const computerIcon = (d: Device) => (d.platform.startsWith("linux") ? Server : /book|laptop/i.test(d.name) ? Laptop : Monitor)

const drawn = import.meta.glob<string>("../brand/{icons,icons-filled}/*.svg", { query: "?raw", import: "default", eager: true })
const shape = (file: string) => {
  const [, box, line, body] = /width="(\d+)".*?stroke-width="([\d.]+)"[^>]*>(.*)<\/svg>/s.exec(drawn[`../brand/${file}.svg`])!
  return { box, line, body }
}
/** One of ours, used like lucide's: drawn once for 18 and up and once for smaller. */
function own(name: string) {
  const shapes = [shape(name), shape(`${name}-16`)]
  return (({ size = 24, strokeWidth: _, ...rest }: LucideProps) => {
    const { box, line, body } = shapes[Number(size) < 18 ? 1 : 0]
    return <svg width={size} height={size} viewBox={`0 0 ${box} ${box}`} fill="none" stroke="currentColor" strokeWidth={line} strokeLinecap="round" strokeLinejoin="round" {...rest} dangerouslySetInnerHTML={{ __html: body }} />
  }) as unknown as LucideIcon
}
/** My agents' sessions. */
export const SessionIcon = own("icons/session"), SessionSolid = own("icons-filled/session")
/** The groups' channels, as a tab. */
export const ChannelIcon = own("icons/channel"), ChannelSolid = own("icons-filled/channel")
/** Chats with a person. */
export const ChatIcon = own("icons/dm"), ChatSolid = own("icons-filled/dm")
/** Me, as a tab. */
export const MeIcon = own("icons/me"), MeSolid = own("icons-filled/me")
/** The # before a channel's name. */
export const ChannelMark = own("icons/channel-mark")
