import { createElement, memo, useId, useMemo, type ReactNode } from "react"

import { art, viewBox, type ArtNode } from "./file-icon-art"
import "./file-icon.css"

export type FileHue = "red" | "orange" | "yellow" | "green" | "cyan" | "blue" | "purple" | "pink"
export type FileArt = keyof typeof art

/**
 * RULE-035: a page with a folded corner in its kind's hue, with the kind's mark on it (file-icon-art.ts, copied from
 * the Mimicset AI chat template). Brand rules keep shadows neutral, so the art's coloured shadow and its highlight are
 * left out; colours are in file-icon.css.
 */
export const FileIcon = memo(function FileIcon({ art: name, hue, className }: { art: FileArt; hue?: FileHue; className?: string }) {
  const id = `fi${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const drawn = useMemo(() => draw(art[name], id), [name, id])
  return (
    <svg className={className ? `file-icon ${className}` : "file-icon"} data-hue={hue} data-art={name} viewBox={viewBox} aria-hidden="true">
      {drawn}
    </svg>
  )
})

/** The art's elements without its filters. Gradients are found by id, so each icon gets ids of its own */
const draw = (nodes: (ArtNode | string)[], id: string): ReactNode[] =>
  nodes.flatMap((node, index): ReactNode[] => {
    if (typeof node === "string") return [node]
    const [tag, attributes, children] = node
    if (tag === "filter") return []
    const props: Record<string, unknown> = { key: index }
    for (const [name, value] of Object.entries(attributes)) {
      if (name !== "filter") props[name] = typeof value === "string" ? value.replaceAll("{id}", id) : value
    }
    return [createElement(tag, props, children && draw(children, id))]
  })
