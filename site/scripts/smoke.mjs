// 部署完核一遍，不开浏览器：node scripts/smoke.mjs [根地址]，不写就是线上。有不对的，退出码是 1
const root = (process.argv[2] ?? "https://imbo.dev").replace(/\/$/, ""), live = root === "https://imbo.dev"; let bad = 0;
const say = (ok, what, more = "") => { if (!ok) bad++; console.log(`${ok ? "✓" : "✗"} ${what}${more === "" ? "" : `：${more}`}`); };
/** 带浏览器的头：Cloudflare 只往浏览器要的页面里塞访问统计 */
const as = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", accept: "text/html,*/*" };
async function get(url, init = {}) {
  try {
    const r = await fetch(url.startsWith("/") ? root + url : url, { redirect: "manual", signal: AbortSignal.timeout(20000), ...init, headers: { ...as, ...init.headers } });
    return { is: r.status, to: r.headers.get("location") ?? "", h: (k) => r.headers.get(k) ?? "", body: await r.text() };
  } catch (e) { return { is: e.cause?.code ?? e.name, to: "", h: () => "", body: "" }; }
}
const all = (list, f) => Promise.all(list.map(f));

const pages = ["/", "/zh/", "/download", "/zh/download", "/docs/jobs", "/zh/docs/jobs", "/privacy", "/terms", ...["", "install", "first-message", "ask-a-teammate", "approve-from-phone", "start-from-phone", "channels", "topics", "connect-dot", "connect-grok-bot", "connect-duet", "troubleshooting"].flatMap((s) => [`/docs/${s}`, `/zh/docs/${s}`])], html = {};
for (const [p, r] of await all(pages, async (p) => [p, await get(p)])) {
  html[p] = r.body; say(r.is === 200 && r.body.includes('<meta property="og:site_name" content="Imbo"') && r.body.includes(`<link rel="canonical" href="https://imbo.dev${p}"`), p, r.is);
}
for (const [p, lang, r] of await all([["/no-such-page", "en"], ["/zh/no-such-page", "zh-CN"]], async ([p, lang]) => [p, lang, await get(p)])) say(r.is === 404 && r.body.includes(`<html lang="${lang}"`), `${p} 是 ${lang} 的 404 页`, r.is);
for (const [p, to, r] of await all([["/zh", "/zh/"], ["/privacy/", "/privacy"], ["/docs", "/docs/"], ["/zh/docs", "/zh/docs/"]], async ([p, to]) => [p, to, await get(p)])) say(r.is > 300 && r.is < 309 && new URL(r.to, root).pathname === to, `${p} 跳到 ${to}`, `${r.is} ${r.to}`);
const files = [["/robots.txt", "text/plain"], ["/sitemap.xml", "xml"], ["/llms.txt", "text/plain"], ["/og-en.png", "image/png"], ["/og-zh.png", "image/png"], ["/og-invite.png", "image/png"], ["/docs/jobs.md", "text/markdown"], ["/zh/docs/jobs.md", "text/markdown"], ["/.well-known/apple-app-site-association", "application/json"], ["/.well-known/assetlinks.json", "application/json"]];
for (const [p, type, r] of await all(files, async ([p, type]) => [p, type, await get(p)])) {
  say(r.is === 200 && r.h("content-type").includes(type), p, `${r.is} ${r.h("content-type")}`);
  if (p.endsWith("assetlinks.json")) console.log(`  安卓签名的指纹 ${r.body.match(/"([0-9A-F]{2}:){31}[0-9A-F]{2}"/g)?.length ?? 0} 个`);
}
const sh = await get("/install"), script = await get("/install", { redirect: "follow" });
say(sh.is === 302 && script.is === 200 && script.body.startsWith("#!"), "/install 是安装脚本", sh.to);
const ps = await get("/install.ps1"), windows = await get("/install.ps1", { redirect: "follow" });
say(ps.is === 302 && windows.is === 200 && windows.body.startsWith("# Imbo installer for Windows"), "/install.ps1 是 Windows 的安装脚本", ps.to);
// 这两类网址里有码：不能记进访问统计，也不能让别处看到从哪来
for (const [p, r] of await all(["/i/AbCd1234", "/q/AbCd1234"], async (p) => [p, await get(p)])) { html[p] = r.body; say(r.is === 200 && r.h("referrer-policy") === "no-referrer" && r.h("cache-control").includes("no-transform") && r.h("x-robots-tag").includes("noindex") && !r.body.includes("cloudflareinsights"), `${p} 不留痕迹`, r.is); }
if (live) {
  say(!Object.values(html).some((h) => h.includes("/cdn-cgi/l/email-protection")), "邮箱没被 Cloudflare 改写");
  const app = await all(["https://app.imbo.dev/login", "https://app.imbo.dev/i/AbCd1234"], async (p) => [p, await get(p)]);
  for (const [p, r] of app) say(r.is === 200 && !r.body.includes("cloudflareinsights"), `${p} 没有访问统计`, r.is);
  // 挡统计脚本的 no-transform 要是也落到脚本上，Cloudflare 就不压缩它们了
  const js = await get("https://app.imbo.dev" + app[0][1].body.match(/\/assets\/[^"]+\.js/)?.[0]); say(/br|gzip|zstd/.test(js.h("content-encoding")), "网页端的脚本是压缩过的", js.h("content-encoding"));
  const r = await get("https://api.imbo.dev/v1/links/AbCd1234", { headers: { origin: root } }); say(r.h("access-control-allow-origin") === root, "邀请页读得到服务端", r.is);
}

// 下载页写的是构建那一刻的版本，GitHub 上发了新的就要再部署一次
const newest = async (file) => { const r = await get(`https://github.com/imbo-dev/imbo/releases/latest/download/${file}`, { redirect: "follow" }); return r.is !== 200 ? "" : file.endsWith(".json") ? JSON.parse(r.body).version : r.body.trim().replace(/^v/, ""); };
const [mac, droid, cli] = await all(["desktop.json", "android.json", "version"], newest), cards = html["/download"].split('class="dl-t">').slice(1);
const card = (k) => cards.find(k)?.match(/class="dl-v"><span>([^<]+)<\/span>(?: <span>([^<]+)<)?/)?.slice(1).filter(Boolean).join(" ") ?? "没写";
for (const [name, want, has] of [["Mac", mac, card((c) => /^[^]{0,60}Mac<\/b>/.test(c))], ["安卓", droid, card((c) => /^[^]{0,60}Android<\/b>/.test(c))], ["命令行", cli, card((c) => c.includes("imbo.dev/install |"))], ["Windows 命令行", cli, card((c) => c.includes("imbo.dev/install.ps1"))]]) say(want ? has.startsWith(`${want} `) : has === "没写" || !/^\d+\./.test(has), `下载页的${name}`, `写着 ${has}，GitHub 上最新是 ${want || "还没有"}`);
console.log(`  法律页日期：${["/privacy", "/terms"].map((p) => html[p].match(/Last updated ([^<]+)</)?.[1]).join("、")}`);

const links = [...new Set(Object.values(html).flatMap((h) => [...h.matchAll(/<a\b[^>]*? href="(https:\/\/[^"]+)"/g)].map((m) => decodeURI(m[1].replaceAll("&amp;", "&")))))].filter((u) => !u.startsWith("https://imbo.dev"));
for (const [u, r] of await all(links, async (u) => [u, await get(u, { redirect: "follow", method: /\.(apk|zip|gz)$/.test(u) ? "HEAD" : "GET" })])) {
  const part = u.startsWith("https://github.com") && u.includes("#") ? u.split("#")[1] : "", full = /beta is full|accepting any new testers/i.test(r.body);
  if (r.is !== 200 || (part && !r.body.includes(`user-content-${part}`)) || full) say(false, u, full ? "TestFlight 不收人了" : r.is === 200 ? "页面在，那一节不在" : r.is);
}
console.log(`  外链看了 ${links.length} 个`); console.log(bad ? `${bad} 处不对` : "全对"); process.exitCode = bad ? 1 : 0;
