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
- 下载页 `/download`：文案在 `src/copy/download.ts`；版本和大小由 `src/config/release.ts` 在构建时从 GitHub 最新发布读，页面写明是哪天的，所以发了新的桌面端、安卓包或命令行以后要重新部署一次官网。首页写明平台的下载键指到 `/download?get=mac|android|win`，一到就开始下；Windows 的桌面端要两种芯片的 `Imbo-windows-*.exe` 都在最新发布里，才露出那颗键、改掉全站「只有命令行」的说法、把三步换成 Windows 的，没有时按 `win` 只到下载页；看有桌面端的样子，用 `IMBO_RELEASES` 指一份假发布再构建；安卓 App 里的「去下载」也打开 `/download?get=android`（中文加 `/zh`），这个地址和做法要留着。
- 接入说明 `/docs/jobs`：正文只有 `src/docs/jobs.{en,zh}.md` 两份，网页和给 agent 读的 `/docs/jobs.md` 都从它出。中英标题一一对应，中文的锚点用英文的；连着的 sh、js、python 三块在网页上合成一组。改了代码要真跑一遍：`scripts/try-docs.py`。改了内容把开头的 `updated` 换成当天。
- 使用指南 `/docs/`：有哪些页、怎么分组在 `src/config/guide.ts`，正文在 `src/docs/guide/<页>.{en,zh}.md`，目录名、总览页的字在 `src/copy/guide.ts`。加一页：在 `guide.ts` 登记、写中英两份（标题数和层级要一样）、把网址补进 `scripts/smoke.mjs`；目录、上一页下一页、sitemap、llms.txt 自己会有。图写成 `![替代文字](shot:名字 "图注")`，文件是 `src/assets/guide/<名字>-<en|zh>[-dark].webp` 加同名 `.avif`，有同名 `.mp4` 的就是录像，点了才放。截图里的数据是演示数据，界面改了要重拍。
- `public/_redirects` 把 `/install` 跳到 GitHub 最新 release 的 `install.sh`，安装命令 `curl -fsSL https://imbo.dev/install | sh` 靠它；`/install.ps1` 跳到同一次发布的 `install.ps1`，Windows 的 `irm https://imbo.dev/install.ps1 | iex` 靠它。改页面时都保留。

部署在 Cloudflare Pages 项目 `imbo`，发布、回滚、排障见 `docs/DEPLOY.md`（入口 `site/deploy.sh`）。

`app/`：网页端 app.imbo.dev，Vite + React 的单页应用，样式是手写 CSS，部署在 Cloudflare Pages 项目 `imbo-app`（入口 `app/deploy.sh`，发布、回滚见 `docs/DEPLOY.md`）。范围和桌面端、App 相同：会话、频道、话题、临时群、私聊、联系人、群、点头卡片、新建会话、程序派的活、设置、登录、转发，另有管理后台。只有本机程序才做得到的不画：接管本机、在终端里接着用、用访达选文件夹、菜单栏小窗、自己更新、扫码登录。

- **两套版面**：宽屏（`src/shell/desk.tsx`）照原型 `../prototype` 的 `d-` 画面，窄屏（`src/shell/phone.tsx`）照 `p-` 画面，登录是 `dw-`、`pw-`。改界面先看原型那一张；网页自己加的东西写在 `src/styles/web*.css`，其余几份 CSS 是从原型抄来的，原型改了照着改。
- **数据**：走 imbo-server 的浏览器接口 `/v1`（`src/data/online.ts`；构建产物直接请求 `https://api.imbo.dev`，开发模式走下面的代理）。每个响应都用 `src/data/contract.ts` 的 zod schema 校验（字段名与 `docs/DESIGN.md` §8 一致），组件只经 `src/data/store.ts` 取数。
- **助理**（Dot、Grok Bot、Duet）：画面在 `src/assistants/`，三家不一样的地方只写在 `homes.ts`，画面里不判断是哪一家。它们在 store 里是单独一份 `helpers`，不进会话的名单、计数和筛选。授权页 `/allow/<id>` 是三家的云端打开的，不带引用来源，跳回去只认 https；`/connect/<id>` 是各家的步骤页。假数据的画面都以 `dot-` 开头，名字和原型相同。
- **看不见的字**：名字、文件名、路径、命令、问话里看不见的和会把后面倒过来的字，写成 `⟨U+202E⟩` 这样。只在画出来时写：`src/ui/jsx/` 是全站建元素的地方，字和 `title`、`aria-label` 这些都在那里过一遍，新画面不用自己处理；store 里的值、`value`、发回服务端的都是原样。别人说的话只写会倒过来的和控制字符，用 `src/ui/text.tsx` 的 `Text`、`Said`。规矩和样本同 imbo 仓的 `imbo-proto/src/text.rs`。
- **分包**：入口只有数据层、文字和通用零件；登录、首屏（名单和对话）、弹框与设置、管理后台、授权页、连接助理各是一个文件（`src/shell/parts.ts`），用 `src/ui/part.tsx` 的 `<Part>` 取。首屏的代码不要直接 import 这几个文件里的东西，一 import 就又并回入口。
- **文字**：代码里写英文，中文在 `src/i18n/zh.ts`，三端同一句，照《界面文字-中英》那张表。
- **品牌**：`pnpm run brand` 从 `../../brand/next/` 抄进 `src/brand/` 和 `public/`，副本不要手改。登录页和空页上两只头是 `src/sign/gl/` 里的 WebGL2 着色器，`src/sign/stills/` 是显卡用不了和「减少动态效果」时的静态图；换表情跑 `scripts/faces.mjs`，再跑 `scripts/stills.mjs`。

本地看界面：`cd app && pnpm dev:mock`（5191 端口）是假数据，`?scene=<名字>` 打开 `src/mock/scenes.ts` 里的一个画面（和原型一样能带 `&theme=dark&lang=en`），`heavy` 是几十个会话和长内容。普通构建不含 `src/mock/`。

连真服务端：`python3 tests/stage.py up` 在 `/tmp` 里起一台带数据的 2.0 服务器（要 imbo 仓库的 `scripts/`，路径给 `IMBO_SCRIPTS`），再 `IMBO_API=http://127.0.0.1:<端口> pnpm dev`。页面必须从 `WEB_ORIGIN` 写的那个地址打开，默认 `http://localhost:5190`，否则登录会被来源检查拒掉；构建产物连的是线上，不能拿来测。线上页面和接口不在一个源，图片、下载这类改动再加上 `VITE_API=http://localhost:<端口>` 跑一遍，页面就像线上那样跨源去取。

浏览器脚本都在 `app/tests/`，对着上面那台服务器跑：`node tests/main.mjs <截图目录>` 走主流程，`chat.mjs` 是对话里的事，`people.mjs` 是群、联系人和管理；`cases.mjs`（对话和会话）、`folk.mjs`（群、联系人、设置和管理）按测试文档的用例一条一段，段名就是编号，如 `tc362`。后面加名字只跑那几段；公用的在 `kit.mjs`，几份都用的动作在 `acts.mjs`。`visible.mjs`、`opens.mjs`、`there.mjs`、`answers.mjs`（`node --test`；`opens.mjs` 是消息里的链接开不开、写的和去的是不是一处，`src/lib/opens.ts` 和 App 同一份；`there.mjs` 是哪张点头卡片要去电脑上点；`answers.mjs` 是助理的回话要不要画出它在答的那句）和 `hostile.mjs`（对着 `pnpm dev:mock`）不用服务器：看不见的字怎么写、原值有没有被改，别人发来的坏东西画成什么样（假数据加 `&hostile` 就是那一份）。`pick.mjs` 也只要假数据：选哪家那一页各家写什么、点了从哪一步接着连，设置里助理那页名单没到、取不到时画什么。`edges.mjs` 也只要假数据：每个画面里圆角对没对齐、蓝圈和影子有没有被切掉（量法在原型仓的 `check/`），改了间距、圆角、会裁的框或能滚的列表就跑一遍；改了气泡怎么收窄跑它的 `words` 那段，查有没有把词断开。`model.mjs` 是换模型：前半 `node --test` 就行，查没说想多深时落到哪一档、连着点只认最后一次；后半要开着 `pnpm dev:mock` 的页面，看连点两下只算一下、上面的行不动。用法在文件开头。`prod.mjs` 是发版后的线上巡检（TC-104），只看不发。`seed.sh` 和 `wake-env.sh` 给 App 的界面用例用，不要删。

视觉事实源：官网和网页端都是 `../brand/next/BRAND.md`；产品设计与测试文档在 `../docs/`。代码推 GitHub 公开仓 `imbo-dev/imbo-web`，发布用 `site/deploy.sh`、`app/deploy.sh`；仓库里不放 workflow。

## 前端实现纪律
<!-- ui-constraints:前端实现纪律 rev 2026-10 -->
本项目任何 Web 前端改动——新建页面/组件、调样式、修 UI 缺陷、按截图还原、逐条体验优化——动码前必须加载 `ui-constraints` 技能并按它执行，交付前做它要求的真实浏览器验证。适用范围看**改到哪个文件**、不看措辞：碰 `.tsx/.jsx/.vue/.svelte/.css/.scss/.html` 或任何组件、样式文件即适用，「就改一行」「随手调一下」同样适用，拿不准时按适用处理；React Native / Expo 等原生 App 的界面文件不在本段范围，归 `mobile-ui-constraints`。长会话中每进入一次新的前端改动，都要重新按该技能查一遍规则，不要凭上一轮的记忆推进。把前端工作派给 subagent 时，任务里必须写明要加载 `ui-constraints`（subagent 不继承）。技能不可用时停下告知用户，不要凭记忆拼一套前端约束。

## SEO / GEO discipline
<!-- seo-geo:seo-geo-discipline rev 2026-12-18 -->
Any change in this project that affects public crawling, indexing or AI citation (editing `robots.*`, `sitemap.*`, the root layout `site/src/layouts/Page.astro`, `site/astro.config.mjs`, JSON-LD or public page metadata, or adding, rewriting, deleting or renaming public pages and URL routes) must load the `seo-geo` skill and follow the matching flow before starting: run `scan.mjs --strict` before building, and after launch or a local build preview run `audit.mjs` (with `--canonical-origin` for previews) to re-verify, and record the result in `../docs/SEO.md`. When delegating related tasks to a subagent, state that it loads `seo-geo`; if the current runtime cannot load the skill, at minimum never introduce `noindex`, never let a shallow clone break `lastmod`, never pass off the build time as a date, and state in the delivery that a check-up is still owed.
