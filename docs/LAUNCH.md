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

## 5. 官网 2.0 那天怎么发

官网要部署三次，每次都是这两条命令。`smoke.mjs` 不开浏览器，几秒跑完：页面、404、跳转、分享图、校验文件、外链、统计脚本、下载页的版本，不对的打 ✗，最后一行是「全对」才算数。

```sh
BW_SESSION="$(cat ~/.bw_session)" site/deploy.sh
node site/scripts/smoke.mjs
```

| 次 | 等到什么时候 | 部署前改什么 | 部署后除了「全对」还要看 |
| --- | --- | --- | --- |
| 1 | 服务端 2.0 已经上线；GitHub 仓库 `imbo` 的 2.0 已经合进 `main`，中文自架说明和三个派活例子的链接才打得开；网页端已经用 `app/deploy.sh` 发好，邀请页要把人带到 `app.imbo.dev/i/<码>` | 下面「第一次之前」 | 下面「用浏览器走一遍」。这时桌面端的包还没传，下载页上 Mac 那颗键没有版本，只带人去 GitHub 的发布页；安卓那颗只写着大小，下到的还是上一版。两样都正常 |
| 2 | 桌面端、安卓包、命令行、`desktop.json`、`android.json` 都传到 GitHub 最新发布了 | 不改 | `/download` 上 Mac、安卓、命令行都写着这次的版本，两颗键点了都直接下文件 |
| 3 | iPhone 版过审上架 | `site/src/config/links.ts` 的 `ios` 换成商店地址，去掉「占位」 | iPhone 上点首页的下载键，打开的是商店 |

下载页上的版本和大小是构建那一刻从 GitHub 最新发布读的，所以每发一次新包都要再部署一次。

第一次之前：

- [ ] 推主仓 `imbo` 的 `v2.0.0-rc.1`、`v2.0.0` 标签之前，在主仓跑一次 `scripts/notes-check.sh`，打出「No comments left」才推：README 中英两份和 `docs/release/` 里不能留一条 `<!-- … -->`，里面写着内部分支名，推上去谁都看得到。功能合了的照注释放出来，没合的整条删掉（A）
- [ ] 在 `main` 上 `git merge --ff-only v2`，把 `main` 快进到 `v2`，推到 GitHub。官网和网页端都在 `v2` 里（A）
- [ ] `site/src/config/links.ts` 的 `lawDate` 写成当天，照 `December 23, 2026` 这个写法，去掉「占位」（A）
- [ ] `site/public/.well-known/assetlinks.json` 加上安卓新钥匙的指纹。老的留着，装着旧包的手机点邀请链接还靠它（A）
- [ ] 手机 App 退出登录后留不留聊天记录、会不会自己下载文件，照要上线的那版写：`site/src/legal/privacy.html` 第 7、8 节，`site/src/copy/` 两种语言的「能传文件吗」，`site/src/pages/llms.txt.ts` 的 Storage 一条（A）
- [ ] 下载页上「登录」「接上工具」两步的截图和要上线的桌面端一样，不一样就重拍 `site/src/assets/download/step-*`（A）
- [ ] `site/scripts/try-docs.py` 对着要上线的那版服务端把接入说明的代码中英各跑一遍，用法在它开头（A）
- [ ] `site/src/config/tools.ts` 的名单和主仓 `imbo/src/adapters/mod.rs` 一致；`links.ts` 的 `minMac` 和桌面端 `scripts/pack.sh`、`minIos` 和 `minAndroid` 和 App 仓库一致（A）
- [ ] 在 `site/` 跑一次 `pnpm brand`，没有新变化（A）

用浏览器走一遍，发布前也可以在 `site/` 用 `pnpm dlx wrangler@4 pages dev dist` 在本机先走：

1. 1440 和 390 宽各打开 `/` 和 `/zh/`，从头滚到尾：首屏两个头和蓝气泡都在，气泡跟着滚动往下送，控制台没有报错，页面不能左右拖动。
2. 点导航栏里的每一项，那一节从标题开始露出来，上一节不露头；手机上点节名能展开目录、按 Esc 或点外面能收起。
3. 复制安装命令后按钮显示已复制；价格那一节按加号，圈里多一个头像，旁边的个数跟着加；「整条消息」那只蓝气泡自己卷起来，卷筒拽得动；页尾的问题点一个，会有回答。
4. 用一个真的邀请链接打开 `/i/<码>`：看得到谁请的、哪个群、几个人，发出去的请求都不带引用来源。手机上点「下载Imbo」再回来，主按钮变成「装好了，打开Imbo进群」；电脑上点「在网页上进群」到网页端的入群那一步。随便改一个字符，显示「没有这个邀请」。
5. 打开 `/q/随便什么`：地址栏马上变成 `/q`，页面教人装好 App 再扫，没有任何能登录的按钮。
6. 首页按「下载 Mac 版」：到下载页，文件自己开始下，地址栏里没有 `?get=mac`；刷新不会再下一次。安卓手机按「下载安卓版」也一样。第一次部署时还没有桌面端的包，Mac 这条留到第二次再走。
7. `/docs/jobs` 换一种语言，全页的代码一起换；按 `/` 能搜，回车跳过去；复制一段代码，粘出来的和页面上一样。
8. 拿一台 iPhone，用 Safari 打开线上的 `/zh/`，从头滚到尾：最上面显示时间和电量的那一条，一直和正在看的那一节同一个颜色，手机是深色外观时最容易看出来。电脑上的浏览器查不出这一条。

三次都做完：`docs/DEPLOY.md` 第 7 节每次登记一行，`../docs/SEO.md` 补上站点事实、基线和变更日志（A）。要退回去照 `docs/DEPLOY.md` 第 4 节，2.0 之前线上是 `e68ef07a`。
