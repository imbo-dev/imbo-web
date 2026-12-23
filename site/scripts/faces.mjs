// 表情表。从吉祥物那边的 faces.json 里只挑官网用得上的几个，写成 src/gl/faces.ts；要多用一个，先把名字加进 LIST。那边改了表，也再跑一次：
//   node scripts/faces.mjs <faces.json 的路径>
import fs from "node:fs";

const LIST = ["wake", "sleep", "done", "wink", "sorry", "refused", "lost", "cut"];
/** 不演表情时的三种眼睛。首屏也要用，单独写成 src/gl/eyes.ts，免得把整张表带进首屏 */
const EYES = { OPEN: "idle", SMILE: "done", SHUT: "sleep" };

const file = process.argv[2];
if (!file) throw new Error("用法：node scripts/faces.mjs <faces.json 的路径>");
const { rest, props, marks, faces } = JSON.parse(fs.readFileSync(file, "utf8"));
const find = (id) => { const f = faces.find((f) => f.id === id); if (!f) throw new Error(`表里没有 ${id}`); return f; };
const code = (o) => JSON.stringify(o).replace(/"([a-z]\w*)":/gi, "$1:").replace(/[{,:]/g, "$& ").replace(/}/g, " }");
const put = (name, lines) => fs.writeFileSync(new URL(`../src/gl/${name}`, import.meta.url), `// scripts/faces.mjs 从吉祥物的 faces.json 里挑出来写的，不手改\n${lines.join("\n")}\n`);
/** #RRGGBB → 着色器里算光用的线性颜色 */
const linear = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return +(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).toFixed(5); });

/** 静止的样子只写和 rest 不一样的数，气泡里写什么换成着色器里的号码 */
const pose = ({ still, bubble, ...o }) => `{ still: at(${code(still)}), ${code({ ...o, ...(bubble && { bubble: { ...bubble, mark: marks[bubble.mark] } }) }).slice(2)}`;
const picked = LIST.map(find), kinds = [...new Set(picked.flatMap((f) => [f.white.prop?.kind, f.ink.prop?.kind]).filter(Boolean))];
put("faces.ts", [
  `import type { Pose, Stills } from "./act";`,
  `import type { Prop } from "./stage";`,
  ``,
  `export type Face = ${LIST.map((id) => `"${id}"`).join(" | ")};`,
  `/** 什么表情都不做的样子 */`,
  `export const REST: Stills = ${code(rest)};`,
  `const at = (o: Partial<Stills>): Stills => ({ ...REST, ...o });`,
  `export const FACES: Record<Face, Record<"white" | "ink", Pose>> = {`,
  ...picked.map((f) => `  /* ${f.name} */ ${f.id}: {\n    white: ${pose(f.white)},\n    ink: ${pose(f.ink)},\n  },`),
  `};`,
  `/** 道具：着色器里的第几种，浅底、深底各什么颜色（线性） */`,
  `export const PROPS: Record<string, Pick<Prop, "shape" | "light" | "dark">> = {`,
  ...kinds.map((k) => `  ${k}: ${code({ shape: props[k].shape, light: linear(props[k].light), dark: linear(props[k].dark) })},`),
  `};`,
]);

put("eyes.ts", [
  `import type { Eye } from "./stage";`,
  ``,
  ...Object.entries(EYES).map(([name, id]) => {
    const { name: called, white: { still } } = find(id), side = (s) => Object.fromEntries(Object.keys(rest).flatMap((k) => (k.startsWith(`${s}.`) && k !== `${s}.shut` ? [[k.slice(s.length + 1), still[k] ?? rest[k]]] : [])));
    if (code(side("left")) !== code(side("right"))) throw new Error(`${id} 两只眼睛不一样，不能只写一只`);
    return `/** ${called} */\nexport const ${name}: Eye = ${code(side("left"))};`;
  }),
]);
console.log(`写了 ${LIST.length} 个表情、${kinds.length} 种道具、${Object.keys(EYES).length} 种眼睛`);
