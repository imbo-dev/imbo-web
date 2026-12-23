import { Laptop, Monitor, Server, type LucideIcon, type LucideProps } from "lucide-react"
import type { Device } from "@/data/contract"

// Line icons are lucide's, 1.75 wide. The current page's icon in the rail and the tabs is a filled one of ours.

export function I({ of: Of, size = 20, w = 1.75, ...rest }: { of: LucideIcon; size?: number; w?: number } & Omit<LucideProps, "size">) {
  return <Of size={size} strokeWidth={w} aria-hidden="true" {...rest} />
}

/** A computer by what it seems to be: its name says whether it is a laptop. */
export const computerIcon = (d: Device) => (d.platform.startsWith("linux") ? Server : /book|laptop/i.test(d.name) ? Laptop : Monitor)

const filled = import.meta.glob<string>("../brand/icons-filled/*.svg", { query: "?raw", import: "default", eager: true })
export type Filled = "bell" | "message-square" | "terminal" | "user" | "users"
export const F = ({ name, size = 20 }: { name: Filled; size?: number }) => (
  <span className="fi" style={{ "--fi": `${size}px` } as React.CSSProperties} dangerouslySetInnerHTML={{ __html: filled[`../brand/icons-filled/${name}.svg`] }} />
)
