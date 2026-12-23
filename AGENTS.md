# Imbo web

`site/`：官网 imbo.dev，Astro 静态站，没有前端框架和动画库。`cd site && pnpm dev` 在 4391 端口打开，`pnpm build` 先做类型检查再出静态文件。

- `/` 英文、`/zh/` 中文，版块共用 `src/sections/`，文案各写各的，在 `src/copy/en.ts` 和 `src/copy/zh.ts`。法律页正文在 `src/legal/*.html`，只有英文；`404.html` 两种语言各一份。
- 外链、安装命令、桌面端最低的系统版本、法律页的日期只写在 `src/config/links.ts`，注释里标「占位」的在 2.0 上线那天换；工具名单只写在 `src/config/tools.ts`，页面上的数量从它算；哪几种能在手机上点头、能从手机开新会话、会报自己在忙还是闲着也标在那里，前两样跟着主仓 README 里那张表改，后一样看主仓 `imbo/src/adapters/`。
- 立体的头和气泡是 `src/gl/` 里手写的 WebGL2 着色器。`src/assets/duo/` 是同一套造型的静态图，没有显卡、关掉脚本或「减少动态效果」时用；改了着色器、造型或表情，按 `scripts/posters.mjs` 开头的说明重出，分享图也一起出。
- 两个头的表情和 App、桌面端是同一套，源头在吉祥物的仓库 `mascot/`，要改先改那边再搬过来：`src/gl/shader.ts` 的正文整份取自它的 `kit/native/shader.ts`；怎么演在 `src/gl/act.ts`，和它的 `src/act.js` 算法一致；`src/gl/faces.ts`、`eyes.ts` 由 `node scripts/faces.mjs <它的 kit/faces.json>` 写出，不手改。场景里给 `Actor.face` 写表情的名字就会演，去掉就收回平常的样子。
- 各版块的动画在 `src/scenes/`，由 `src/main.ts` 在快滚到时才加载。页面不等脚本就能读完，新加的内容也要这样。等某处进了视口再动，用 `src/lib/clock.ts` 的 `once`、`sight`，不直接写 `IntersectionObserver` 去读第一条通知：浏览器忙的时候会把几条攒成一批送来，第一条是旧的，漏掉「到了」那一节就点什么都没反应。
- 品牌的 token、字体、图标由 `pnpm brand` 从 `../../brand/next/` 抄进 `src/brand/` 和 `public/`，副本不要手改。会话头像只抄 `src/config/faces.ts` 里写到的编号，换编号以后再跑一次。
- 中文正文用 `<T s={…} />` 输出，它按词换行。各版块的样式是全局的，类名不要和别的版块重。
- 邀请页 `/i/<码>` 和扫码页 `/q/<码>` 在 `src/door/`，文案在 `src/copy/door.ts`。两种语言在同一个网址里，进来时按浏览器的语言露一种；哪块什么时候露，写在元素的 `when("…")` 里。网址里有码，所以这两页不写 canonical 和 og:url，不带引用来源，也不进访问统计（`public/_headers`）。`/i/*` 靠 `_redirects` 应答，开发服务器不认，要看就先构建，再 `pnpm dlx wrangler@4 pages dev dist`。
- `public/.well-known/` 里两个文件让装了 App 的手机点这两类链接直接进 App。
- 下载页 `/download`：文案在 `src/copy/download.ts`；版本和大小由 `src/config/release.ts` 在构建时从 GitHub 最新发布读，页面写明是哪天的，所以发了新的桌面端、安卓包或命令行以后要重新部署一次官网。首页写明平台的下载键指到 `/download?get=mac|android`，一到就开始下；安卓 App 里的「去下载」也打开 `/download?get=android`（中文加 `/zh`），这个地址和做法要留着。
- 接入说明 `/docs/jobs`：正文只有 `src/docs/jobs.{en,zh}.md` 两份，网页和给 agent 读的 `/docs/jobs.md` 都从它出。中英标题一一对应，中文的锚点用英文的；连着的 sh、js、python 三块在网页上合成一组。改了代码要真跑一遍：`scripts/try-docs.py`。改了内容把开头的 `updated` 换成当天。
- `public/_redirects` 把 `/install` 跳到 GitHub 最新 release 的 `install.sh`，安装命令 `curl -fsSL https://imbo.dev/install | sh` 靠它，改页面时保留。

部署在 Cloudflare Pages 项目 `imbo`，发布、回滚、排障见 `docs/DEPLOY.md`（入口 `site/deploy.sh`）。

`app/`：网页端 app.imbo.dev，Vite + React + Tailwind，部署在 Cloudflare Pages 项目 `imbo-app`（入口 `app/deploy.sh`，发布、回滚见 `docs/DEPLOY.md`）。范围：登录注册、对话（能给联系人和群发文字和文件，能给没说过话的联系人开新对话）、我的会话（能给自己的会话发文字和文件、改名，回复记为已读）、联系人（按账号 ID 或邮箱加，能删）、群（建群、邀请；群主换群头像、改群名、移人、转让、解散，成员退群）、账户（改名字、让已登录的电脑退出、删除账号）与订阅。数据走 imbo-server 的浏览器接口 `/v1`（`src/data/online.ts`；构建产物直接请求 `https://api.imbo.dev`，开发模式走下面的代理），每个响应都用 `src/data/contract.ts` 的 zod schema 校验（字段名与 `docs/DESIGN.md` §8 一致），组件只经 `src/data/store.ts` 取数。本地运行 `cd app && IMBO_API=http://127.0.0.1:18081 npm run dev`：开发服务器固定在 5190 端口，把 `/v1` 代理到 `IMBO_API`（默认 `http://127.0.0.1:18080`）；服务器要设 `IMBO_WEB_ORIGIN=http://localhost:5190`，页面也必须从 `http://localhost:5190` 打开，否则登录会被来源检查拒掉。`npm run dev:mock`（5191 端口）换成 `src/mock/` 的假数据，左下角「Demo」面板切套餐、加载 / 空 / 出错状态、发送被拒和模拟来信；普通构建不含 `src/mock/`。

视觉事实源：官网是 `../brand/next/BRAND.md`，网页端是 `../brand/DESIGN.md`；产品设计与测试文档在 `../docs/`。代码推 GitHub 公开仓 `imbo-dev/imbo-web`，发布用 `site/deploy.sh`、`app/deploy.sh`；仓库里不放 workflow。

## 前端实现纪律
<!-- ui-constraints:前端实现纪律 rev 2026-10 -->
本项目任何 Web 前端改动——新建页面/组件、调样式、修 UI 缺陷、按截图还原、逐条体验优化——动码前必须加载 `ui-constraints` 技能并按它执行，交付前做它要求的真实浏览器验证。适用范围看**改到哪个文件**、不看措辞：碰 `.tsx/.jsx/.vue/.svelte/.css/.scss/.html` 或任何组件、样式文件即适用，「就改一行」「随手调一下」同样适用，拿不准时按适用处理；React Native / Expo 等原生 App 的界面文件不在本段范围，归 `mobile-ui-constraints`。长会话中每进入一次新的前端改动，都要重新按该技能查一遍规则，不要凭上一轮的记忆推进。把前端工作派给 subagent 时，任务里必须写明要加载 `ui-constraints`（subagent 不继承）。技能不可用时停下告知用户，不要凭记忆拼一套前端约束。

## SEO / GEO discipline
<!-- seo-geo:seo-geo-discipline rev 2026-12-18 -->
Any change in this project that affects public crawling, indexing or AI citation (editing `robots.*`, `sitemap.*`, the root layout `site/src/layouts/Page.astro`, `site/astro.config.mjs`, JSON-LD or public page metadata, or adding, rewriting, deleting or renaming public pages and URL routes) must load the `seo-geo` skill and follow the matching flow before starting: run `scan.mjs --strict` before building, and after launch or a local build preview run `audit.mjs` (with `--canonical-origin` for previews) to re-verify, and record the result in `../docs/SEO.md`. When delegating related tasks to a subagent, state that it loads `seo-geo`; if the current runtime cannot load the skill, at minimum never introduce `noindex`, never let a shallow clone break `lastmod`, never pass off the build time as a date, and state in the delivery that a check-up is still owed.
