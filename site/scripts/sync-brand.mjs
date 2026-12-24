// 把 brand/next 里官网用到的东西抄进 src/brand 和 public。品牌更新后跑一次：pnpm brand
// brand/next 只读；这里的副本不要手改。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const site = fileURLToPath(new URL("..", import.meta.url));
let up = site;
while (!fs.existsSync(path.join(up, "brand/next/tokens.css"))) {
  const next = path.dirname(up);
  if (next === up) throw new Error("往上找不到 brand/next");
  up = next;
}
const brand = path.join(up, "brand/next");
const release = path.join(brand, "releases/2.0.0");

const copies = [
  ...["tokens.css", "state-layer.css", "base.css", "imbo.css"].map((f) => [path.join(brand, f), `src/brand/${f}`]),
  [path.join(brand, "fonts/Figtree-Latin.woff2"), "src/brand/fonts/Figtree-Latin.woff2"],
  [path.join(brand, "fonts/Figtree-OFL.txt"), "src/brand/fonts/Figtree-OFL.txt"],
  [path.join(brand, "fonts/JetBrainsMono-OFL.txt"), "src/brand/fonts/JetBrainsMono-OFL.txt"],
  [path.join(release, "logo/imbo-wordmark-light.svg"), "src/brand/logo/imbo-wordmark-light.svg"],
  [path.join(release, "logo/imbo-wordmark-dark.svg"), "src/brand/logo/imbo-wordmark-dark.svg"],
  [path.join(release, "icon/favicon.svg"), "public/favicon.svg"],
  [path.join(release, "icon/favicon.ico"), "public/favicon.ico"],
  [path.join(release, "icon/png/apple-touch-icon-180.png"), "public/apple-touch-icon.png"],
  [path.join(release, "icon/png/app-icon-512.png"), "public/icon-512.png"],
];
for (const n of ["arrow-right", "arrow-up", "check", "chevron-down", "chevron-left", "chevron-right", "circle-check", "copy", "ellipsis", "folder", "message-square", "paperclip", "plus", "refresh-cw", "search", "session", "settings", "users", "x"])
  copies.push([path.join(brand, "assets/icons", `${n}.svg`), `src/brand/icons/${n}.svg`]);
copies.push([path.join(brand, "assets/icons-filled/dm.svg"), "src/brand/icons/dm-filled.svg"]);
copies.push([path.join(brand, "assets/icons/LICENSE"), "src/brand/icons/LICENSE"]);
const logos = path.join(brand, "examples/source/logos");
for (const f of fs.readdirSync(logos)) if (f.endsWith(".svg")) copies.push([path.join(logos, f), `src/brand/tools/${f}`]);

// 会话头像用到哪张抄哪张，编号写在 src/config/faces.ts；名字的两种颜色一起带过来
const used = [...new Set(fs.readFileSync(path.join(site, "src/config/faces.ts"), "utf8").match(/\ba\d{3}\b/g))].sort();
const faces = JSON.parse(fs.readFileSync(path.join(release, "avatars/avatars.json"), "utf8")).filter((f) => used.includes(f.id));
fs.rmSync(path.join(site, "src/brand/faces"), { recursive: true, force: true });
for (const { id } of faces) copies.push([path.join(release, `avatars/svg/${id}.svg`), `src/brand/faces/${id}.svg`]);

for (const [from, to] of copies) {
  const out = path.join(site, to);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.copyFileSync(from, out);
}
fs.writeFileSync(path.join(site, "src/brand/faces/names.json"), JSON.stringify(Object.fromEntries(faces.map((f) => [f.id, [f.nameLight, f.nameDark]])), null, 1) + "\n");
console.log(`抄了 ${copies.length} 个文件，来自 ${brand}`);
