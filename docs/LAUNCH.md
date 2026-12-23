# imbo.dev 上线清单

操作手册见 `docs/DEPLOY.md`；本清单管上线期打勾与遗留登记。执行者：**A**=Agent，**U**=用户。

## 1. 密钥配置清单

| 键名 | 配到哪 | 来源 | 配置动作（零回显） | 验证 | 状态 |
| --- | --- | --- | --- | --- | --- |
| `IMBO_PAGES_DEPLOY_TOKEN` | 不落地，发布时从 Bitwarden 取出注入 wrangler | Bitwarden（A 用 `CLOUDFLARE_ACCOUNT_TOKEN_RW` 经 API 造的账号 token，只给 Pages Write） | A：`site/deploy.sh`、`app/deploy.sh` 内 `bw get password` 读入变量，不打印 | 2026-10-27 实测能列出 Pages 项目、看不到任何 zone、读 R2 被拒 | ☑ |

## 2. 部署步骤清单

- [x] 1. 盘点完成、本清单建档（A）· 验证：密钥表一行，纯静态站无运行时密钥 · 2026-10-26
- [x] 2. 质量门（A）· 验证：`npm run build` 通过（含 `tsc --noEmit`）；与 Quilt 设计稿逐元素样式比对 1440、390 两宽 0 差异 · 2026-10-26
- [x] 7. 首次部署（★A1；A）· 验证：deployment `34e754b2` 成功，`https://imbo.dev/` 200 且含 `og:site_name` Imbo，`/install` 302 · 2026-10-26
- [x] 8. 线上冒烟一轮（★P2；A）· 验证：无测试文档，以下方最小冒烟集替代，全部通过 · 2026-10-26
- [x] 9. 回滚演练（★P3；A）· 验证：回到 `c8a5aac3`（`/` 404、`/install` 302）再切回 `34e754b2`（`/` 200）· 2026-10-26
- [ ] 10. 搭 push 即部署管线 · 不做：代码在 GitHub 公开仓 `imbo-dev/imbo-web`，用户 2026-10-27 定用 `deploy.sh` 发布

最小冒烟集（线上 2026-10-26 全部通过）：

1. 浏览器打开 `https://imbo.dev/`，1440 与 390 宽：返回 200，标题含 Imbo，h1 为「Inbox for agents.」，控制台无错误，无失败请求。
2. `curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' https://imbo.dev/install`：302 到 GitHub 最新 release 的 `install.sh`，跟随后是 shell 脚本。
3. `/robots.txt`、`/sitemap.xml`、`/llms.txt`、`/og.png`、`/privacy`、`/terms` 都返回 200；随机路径返回 404，页面是「No one here.」。
4. FAQ 点第二个问题，答案展开；Install 段的复制按钮点击后显示「Copied」。
5. 390 宽点菜单按钮，菜单展开。

## 3. 提速优化菜单（默认全不做）

- [x] 静态资源长缓存：`site/public/_headers` 给 `/assets/*` 设 `public, max-age=31536000, immutable`，HTML 设 `max-age=0, must-revalidate` · 验证：线上响应头实测 · 2026-10-26

## 4. 遗留与例外登记

| 日期 | 事项 | 说明 |
| --- | --- | --- |
| 2026-10-26 | 管线待搭 | 最小上线。未兑现的契约条款：自动质量门（靠 `deploy.sh` 先构建）、失败自动回滚（手动按 DEPLOY.md 第 4 节） |
| 2026-10-26 | 测试文档缺失 | 以最小冒烟集替代，未经用户确认 |
| 2026-10-26 | 软 404（已解决） | 用户定了加 404 页（D2），复刻成 `site/404.html`；2026-10-26 部署 `6d7b451d` 起线上未知路径返回 404 页，状态码 404 |

## 5. 官网 2.0 上线前

- [ ] 换掉 `site/src/config/links.ts` 里标「占位」的三处：iPhone 下载页、自架服务器说明（U 给地址，A 改），两张法律页的日期写发布当天（A）；同一个文件里的 `minMac` 和桌面端 `scripts/pack.sh`、`minIos` 和 `minAndroid` 和 App 仓库对一遍
- [ ] 桌面端、安卓包、命令行、`desktop.json` 和 `android.json` 都传完以后，官网再构建、部署一次：下载页上的版本和大小是构建那一刻从 GitHub 最新发布读的。`/download` 上 Mac 和安卓两颗键都写着版本和大小才算对；Mac 那颗没写就是构建时还没有桌面端的包，这时它只会带人去 GitHub 的发布页（A）
- [ ] 接入说明 `/docs/jobs` 里的代码对着要上线的那版服务端再跑一遍：`site/scripts/try-docs.py`，用法在它开头（A）
- [ ] `site/src/config/tools.ts` 的名单与上线当天真能用的工具一致；页面写的是免费，`../docs/DESIGN.md`、网页端和 GitHub 仓库 `imbo` 的 README 也都是免费（A）
- [ ] 网页端和官网一起发布：隐私政策写了不统计网页端的访问，靠 `app/public/_headers` 里的 `no-transform` 挡住 Cloudflare 自动塞的统计脚本。发布后在浏览器里打开 app.imbo.dev 核一遍：没有请求 `cloudflareinsights.com`，`/assets/` 下的脚本还是压缩过的（A）
- [ ] 在 `site/` 跑一次 `pnpm brand`，没有新变化（A）
- [ ] 发布后把 `../docs/SEO.md` 的站点事实、基线和变更日志补上（A）
- [ ] 邀请页 `/i/` 和扫码页 `/q/` 的网址里有码，不能被访问统计记下来：靠 `site/public/_headers` 里这两类地址的 `no-transform`。上线后在浏览器里打开一个邀请核一遍：没有请求 `cloudflareinsights.com`，发出去的请求都不带引用来源（A）
- [ ] 两页和 App 一起上：`https://imbo.dev/.well-known/apple-app-site-association` 和 `assetlinks.json` 返回 200、类型是 `application/json`、中间没有跳转。`assetlinks.json` 里是安卓安装包签名证书的指纹，换签名时这里跟着换，新旧两个都留着，等旧包没人用了再删旧的（A）
- [ ] 邀请页要服务端先上：`GET /v1/links/{code}` 要允许 `https://imbo.dev` 跨域读，网页端要有 `app.imbo.dev/i/<码>` 这一页（A）

2.0 的冒烟集，替代第 2 节那一套。发布前可以在 `site/` 用 `pnpm dlx wrangler@4 pages dev dist` 在本机按 Pages 的规则先走一遍：

1. `/`、`/zh/`、`/privacy`、`/terms`、`/download`、`/zh/download`、`/docs/jobs`、`/zh/docs/jobs` 返回 200；`/docs` 302 到 `/docs/jobs`；`/zh`、`/privacy/` 一跳到规范写法；不存在的地址返回 404，`/zh/` 下面的是中文 404 页。
2. `/install` 返回 302，跟过去是 shell 脚本。
3. `/robots.txt`、`/sitemap.xml`、`/llms.txt`、`/og-en.png`、`/og-zh.png` 返回 200；`/docs/jobs.md`、`/zh/docs/jobs.md` 返回 200，类型是 `text/markdown`。
4. 1440 和 390 宽各打开 `/` 和 `/zh/`，从头滚到尾：首屏两个头和蓝气泡都在，气泡跟着滚动往下送，控制台没有报错，页面不能左右拖动。
5. 点导航栏里的每一项，那一节从标题开始露出来，上一节不露头；手机上点节名能展开目录、按 Esc 或点外面能收起。
6. 复制安装命令后按钮显示已复制；价格那一节按加号，圈里多一个头像，旁边的个数跟着加；「整条消息」那只蓝气泡自己卷起来，卷筒拽得动；页尾的问题点一个，会有回答。
7. 用一个真的邀请链接打开 `/i/<码>`：看得到谁请的、哪个群、几个人。手机上点「下载Imbo」再回来，主按钮变成「装好了，打开Imbo进群」；电脑上点「在网页上进群」到网页端的入群那一步。随便改一个字符，显示「没有这个邀请」。
8. 打开 `/q/随便什么`：地址栏马上变成 `/q`，页面教人装好 App 再扫，没有任何能登录的按钮。
9. 首页按「下载 Mac 版」：到下载页，文件自己开始下，地址栏里没有 `?get=mac`；刷新不会再下一次。安卓手机按「下载安卓版」也一样。
10. `/docs/jobs` 换一种语言，全页的代码一起换；按 `/` 能搜，回车跳过去；复制一段代码，粘出来的和页面上一样。
