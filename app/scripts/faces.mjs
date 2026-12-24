// The expressions this app uses, picked from the mascot's table into src/sign/gl/faces.ts. For one more, add it to LIST;
// after that, or after a change to the table:
//   node scripts/faces.mjs <the mascot's kit/faces.json>
// and then their still pictures again: scripts/stills.mjs.
import fs from "node:fs"

/** What it is called here, and in the table. */
const LIST = { open: "idle", smile: "done", sleep: "sleep", hello: "hello", wink: "wink", shy: "shy", oops: "oops", sorry: "sorry", cut: "cut", lost: "lost", warn: "warn", bye: "bye" }

const file = process.argv[2]
if (!file) throw new Error("usage: node scripts/faces.mjs <faces.json>")
const { rest, props, marks, faces, pairs } = JSON.parse(fs.readFileSync(file, "utf8"))
const code = (o) => JSON.stringify(o).replace(/"([a-z]\w*)":/gi, "$1:").replace(/[{,:]/g, "$& ").replace(/}/g, " }").replace(/\{  \}/g, "{}")
/** #RRGGBB as the linear light the shader counts in. */
const linear = (hex) => [1, 3, 5].map((i) => {
  const c = parseInt(hex.slice(i, i + 2), 16) / 255
  return +(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).toFixed(5)
})
const used = new Set()
function pose(id, { gaze, blink, pace, still, prop, bubble, in: come, hold, out }) {
  if (prop) used.add(prop.kind)
  const of = {
    gaze,
    blink,
    pace,
    ...(prop && { prop: { ...prop, kind: props[prop.kind].shape } }),
    ...(bubble && (({ mark, ...b }) => ({ bubble: { ...b, kind: marks[mark] } }))(bubble)),
    in: come,
    // Where one that has nothing to do looks is up to act.ts.
    hold: id === "idle" ? undefined : hold,
    out,
  }
  return `{ still: at(${code(still)}), ${code(of).slice(2)}`
}
const picked = Object.entries(LIST).map(([name, id]) => {
  const f = [...faces, ...pairs].find((f) => f.id === id)
  if (!f) throw new Error(`no ${id} in the table`)
  return `  ${name}: {\n    white: ${pose(id, f.white)},\n    ink: ${pose(id, f.ink)},\n  },`
})
const lines = [
  "// Written by scripts/faces.mjs from the mascot's faces.json, not by hand.",
  'import type { Pose, Springs } from "./play"',
  "",
  `const REST: Springs = ${code(rest)}`,
  "const at = (o: Springs): Springs => ({ ...REST, ...o })",
  `export type Id = ${Object.keys(LIST).map((n) => `"${n}"`).join(" | ")}`,
  'export const FACES: Record<Id, Record<"white" | "ink", Pose>> = {',
  ...picked,
  "}",
  "/** The colours of what they hold, by its number in the shader: on light and on dark. */",
  "export const PAINT: Record<number, [light: number[], dark: number[]]> = {",
  ...[...used].map((k) => `  ${props[k].shape}: ${code([linear(props[k].light), linear(props[k].dark)])},`),
  "}",
]
fs.writeFileSync(new URL("../src/sign/gl/faces.ts", import.meta.url), `${lines.join("\n")}\n`)
