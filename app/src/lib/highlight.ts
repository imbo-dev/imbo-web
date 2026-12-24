import { common, createLowlight } from "lowlight"
import { isDiff } from "./markdown"

// highlight.js's common languages, for the code in messages. Only imported with import(), so it is a file of its own that
// loads when a message first needs it.

/** What a run of code is, which decides its color; `strong` is Markdown's own, inside a markdown block. */
export type Paint = "keyword" | "string" | "number" | "title" | "type" | "comment" | "addition" | "deletion" | "strong"
export type Run = { text: string; paint?: Paint }

const PAINT: Record<string, Paint> = {
  "hljs-keyword": "keyword",
  "hljs-selector-tag": "keyword",
  "hljs-tag": "keyword",
  "hljs-name": "keyword",
  "hljs-doctag": "keyword",
  "hljs-string": "string",
  "hljs-regexp": "string",
  "hljs-char": "string",
  "hljs-number": "number",
  "hljs-literal": "number",
  "hljs-symbol": "number",
  "hljs-bullet": "number",
  "hljs-link": "number",
  "hljs-title": "title",
  "hljs-section": "title",
  "hljs-selector-id": "title",
  "hljs-selector-class": "title",
  "hljs-type": "type",
  "hljs-built_in": "type",
  "hljs-attr": "type",
  "hljs-attribute": "type",
  "hljs-variable": "type",
  "hljs-template-variable": "type",
  "hljs-property": "type",
  "hljs-comment": "comment",
  "hljs-quote": "comment",
  "hljs-meta": "comment",
  "hljs-addition": "addition",
  "hljs-deletion": "deletion",
  "hljs-strong": "strong",
}

const lowlight = createLowlight(common)
type Nodes = ReturnType<typeof lowlight.highlight>["children"]

/**
 * A code block's text in runs, each with what it is in the language its fence names ("rust", "ts", "sh"…). One plain
 * run when the fence names no language or one that isn't known: the language is never guessed. In a diff that names its
 * file, the lines it leaves as they are have the colors of that file's language.
 */
export function runsOf(code: string, lang?: string): Run[] {
  const [name, file] = lang?.trim().toLowerCase().split(/\s+/) ?? []
  if (!name) return [{ text: code }]
  const of = file?.split(".").pop()
  if (isDiff(lang) && of && lowlight.registered(of))
    return code.split(/^/m).flatMap((l): Run[] => (l[0] === "+" ? [{ text: l, paint: "addition" }] : l[0] === "-" ? [{ text: l, paint: "deletion" }] : runsOf(l, of)))
  if (!lowlight.registered(name)) return [{ text: code }]
  const out: Run[] = []
  const walk = (nodes: Nodes, paint?: Paint) => {
    for (const n of nodes) {
      if (n.type === "text") out.push({ text: n.value, paint })
      else if (n.type === "element") walk(n.children, (n.properties.className as string[] | undefined)?.map((x) => PAINT[x]).find(Boolean) ?? paint)
    }
  }
  try {
    walk(lowlight.highlight(name, code).children)
  } catch {
    // Thousands of brackets inside one another are more than it can follow.
    return [{ text: code }]
  }
  return out
}
