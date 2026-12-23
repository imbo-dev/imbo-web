// 静态海报图：头和气泡没有显卡、没有脚本、不想看动效时就用它们；还有三张分享图。改了着色器、造型或表情表以后重出一次：
//   1. pnpm dev   2. PLAYWRIGHT=<playwright 包的 index.mjs> node scripts/posters.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = await import(process.env.PLAYWRIGHT ?? "playwright");
const out = fileURLToPath(new URL("../src/assets/duo/", import.meta.url)), pub = fileURLToPath(new URL("../public/", import.meta.url)), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "posters-"));
fs.mkdirSync(out, { recursive: true });
const kinds = [["white", 420, 420], ["ink", 420, 420], ["bubble", 480, 440], ["white-asleep", 200, 200], ["ink-asleep", 200, 200], ["white-sorry", 420, 420], ["ink-sorry", 420, 420], ["ink-lost", 420, 420], ["ink-cut", 420, 420]];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu"] });
try {
  await Promise.all([0, 1].map(async (dark) => {
    const page = await browser.newPage({ deviceScaleFactor: 2 });
    for (const [kind, w, h] of kinds) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`http://127.0.0.1:4391/lab/poster?kind=${kind}&w=${w}&h=${h}&dark=${dark}`);
      await page.waitForFunction(() => document.title === "ready");
      const name = `${kind}${dark ? "-dark" : ""}`, png = path.join(tmp, `${name}.png`);
      await page.screenshot({ path: png, omitBackground: true });
      execFileSync("avifenc", ["-q", "60", "--qalpha", "80", "-s", "4", png, path.join(tmp, `${name}.avif`)], { stdio: "ignore" });
      execFileSync("cwebp", ["-quiet", "-q", "80", "-alpha_q", "90", "-m", "6", png, "-o", path.join(tmp, `${name}.webp`)]);
    }
  }));
  const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const [q, name] of [["", "og-en"], ["?zh", "og-zh"], ["?invite", "og-invite"]]) { await card.goto(`http://127.0.0.1:4391/lab/og${q}`); await card.waitForFunction(() => document.title === "ready"); await card.screenshot({ path: path.join(tmp, `${name}.png`) }); }
  // 截完再一起写进去：开发服务器看到这两个目录有变动就会刷新页面，把正在截的那张打断
  await browser.close();
  for (const f of fs.readdirSync(tmp)) if (!f.endsWith(".png")) fs.copyFileSync(path.join(tmp, f), path.join(out, f)); else if (f.startsWith("og")) fs.copyFileSync(path.join(tmp, f), path.join(pub, f));
} finally { await browser.close(); fs.rmSync(tmp, { recursive: true }); }
for (const f of [path.join(pub, "og-en.png"), path.join(pub, "og-zh.png"), path.join(pub, "og-invite.png"), ...fs.readdirSync(out).map((f) => path.join(out, f))]) console.log(path.basename(f), fs.statSync(f).size);
