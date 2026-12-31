// 把 brand/next 里网页端用到的东西抄进 src/brand 和 public。品牌更新后跑一次：pnpm brand
// brand/next 只读；这里的副本不要手改。
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const app = fileURLToPath(new URL("..", import.meta.url))
let up = app
while (!fs.existsSync(path.join(up, "brand/next/tokens.css"))) {
  const next = path.dirname(up)
  if (next === up) throw new Error("往上找不到 brand/next")
  up = next
}
const brand = path.join(up, "brand/next")
const release = path.join(brand, "releases/2.0.0")
const dir = (from, to, ext = ".svg") => fs.readdirSync(from).filter((f) => f.endsWith(ext)).map((f) => [path.join(from, f), `${to}/${f}`])

const copies = [
  ...["tokens.css", "state-layer.css", "base.css", "imbo.css"].map((f) => [path.join(brand, f), `src/brand/${f}`]),
  [path.join(brand, "fonts/fonts.css"), "src/brand/fonts/fonts.css"],
  ...["Figtree-Latin.woff2", "Figtree-OFL.txt", "JetBrainsMono-VF.woff2", "JetBrainsMono-OFL.txt"].map((f) => [path.join(brand, "fonts", f), `src/brand/fonts/${f}`]),
  ...["imbo-wordmark-light.svg", "imbo-wordmark-dark.svg"].map((f) => [path.join(release, "logo", f), `src/brand/logo/${f}`]),
  [path.join(release, "icon/imbo-app-icon-rounded.svg"), "src/brand/logo/imbo-app-icon-rounded.svg"],
  ...["session", "channel", "dm", "me", "channel-mark"].flatMap((n) => [n, `${n}-16`]).map((n) => [path.join(brand, "assets/icons", `${n}.svg`), `src/brand/icons/${n}.svg`]),
  ...["session", "channel", "dm", "me"].flatMap((n) => [n, `${n}-16`]).map((n) => [path.join(brand, "assets/icons-filled", `${n}.svg`), `src/brand/icons-filled/${n}.svg`]),
  ...dir(path.join(brand, "examples/source/logos"), "src/brand/tools"),
  ...dir(path.join(release, "avatars/svg"), "src/brand/avatars"),
  [path.join(release, "icon/favicon.svg"), "public/favicon.svg"],
  [path.join(release, "icon/favicon.ico"), "public/favicon.ico"],
  [path.join(release, "icon/png/apple-touch-icon-180.png"), "public/apple-touch-icon.png"],
]
for (const d of ["src/brand/avatars", "src/brand/tools"]) fs.rmSync(path.join(app, d), { recursive: true, force: true })
for (const [from, to] of copies) {
  const out = path.join(app, to)
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.copyFileSync(from, out)
}
// 头像编号到名字的两种颜色：[亮, 暗]
const faces = JSON.parse(fs.readFileSync(path.join(release, "avatars/avatars.json"), "utf8"))
fs.writeFileSync(path.join(app, "src/brand/avatars/names.json"), JSON.stringify(Object.fromEntries(faces.map((f) => [f.id, [f.nameLight, f.nameDark]]))) + "\n")
console.log(`抄了 ${copies.length} 个文件，来自 ${brand}`)
