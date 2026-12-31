# imbo.dev 部署手册

官网 imbo.dev 是 `site/` 构建出的静态站，网页端 app.imbo.dev 是 `app/` 构建出的单页应用，都用 wrangler 手动发布到 Cloudflare Pages，没有 push 即部署管线。代码推 GitHub 公开仓 `imbo-dev/imbo-web`，发布用 `site/deploy.sh`、`app/deploy.sh`；仓库里不放 workflow。

## 1. 环境信息表

| 项 | 值 |
| --- | --- |
| 部署目标 | `paas` |
| 平台与项目 | Cloudflare Pages 项目 `imbo`，账号 `627a6218f132dffc9cb22dd50c2fe1a6`，生产分支 `main` |
| 源码与产物 | `site/`（Astro 7，纯静态输出），产物 `site/dist/` |
| 发布策略 | 平台内建原子切换：新部署成功后一次性接管流量，旧部署保留可回滚 |
| 域名 | `imbo.dev`（自定义域名，规范地址）。`www.imbo.dev` 与 `imbo-6vs.pages.dev`（项目默认域名）一跳 301 到 `https://imbo.dev/`，保留路径与查询参数；单次部署地址 `<id>.imbo-6vs.pages.dev` 不跳转。`imbo.pages.dev` 是别人的项目，与本站无关 |
| DNS | Cloudflare zone `imbo.dev`：根域由 Pages 自定义域名接管；`www` 是只为跳转存在的 AAAA `100::`（代理） |
| 跳转规则 | www：zone `imbo.dev` 的 Single Redirect（`http_request_dynamic_redirect` 阶段，规则「www.imbo.dev -> imbo.dev」）；pages.dev：账号级 Bulk Redirect 列表 `imbo_pages_dev` 加 `http_request_redirect` 阶段规则「imbo-6vs.pages.dev -> imbo.dev」 |
| 健康检查 | `curl -sS "https://imbo.dev/?v=$(date +%s)"` 返回 200 且含 `<meta property="og:site_name" content="Imbo"`；`curl -sS -o /dev/null -w '%{http_code}' https://imbo.dev/install` 返回 302，`/install.ps1` 也是 |
| 版本标识 | commit 哈希：工作区干净时 `deploy.sh` 发布，Pages 部署元数据记录当时的 commit；每次发布在第 7 节登记 deployment id 与 commit |
| 网页项目 | Cloudflare Pages 项目 `imbo-app`，生产分支 `main`；源码 `app/`，产物 `app/dist/`。产物里没有 `404.html`，Pages 把未知路径都交给 `index.html`，由前端路由处理 |
| 网页域名 | `app.imbo.dev`（Pages 自定义域名）；DNS 是 zone `imbo.dev` 里代理的 CNAME `app` → `imbo-app.pages.dev`。`imbo-app.pages.dev` 与单次部署地址也能打开页面，但服务端只认 `https://app.imbo.dev` 这个来源，在别的地址登录会被拒 |
| 网页接口 | 构建产物直接请求 `https://api.imbo.dev`（`app/src/data/online.ts`），服务端以 `IMBO_WEB_ORIGIN=https://app.imbo.dev` 放行跨域并带 cookie；本地开发仍走 Vite 的 `/v1` 代理 |
| 网页健康检查 | `curl -sS "https://app.imbo.dev/login?v=$(date +%s)"` 返回 200 且含 `<title>Imbo</title>`（官网首页的标题更长，以此区分）；`curl -sS -o /dev/null -w '%{http_code}' -X OPTIONS -H 'Origin: https://app.imbo.dev' -H 'Access-Control-Request-Method: POST' https://api.imbo.dev/v1/auth/code` 返回 204 |
| CI | 无，手动发布 |

## 2. 日常发布（也是手动部署兜底）

```sh
site/deploy.sh
```

脚本先跑 `pnpm install --frozen-lockfile` 和 `pnpm run build`（`astro check` 类型检查、Astro 静态构建），任一步失败即中止；再从 Bitwarden 取 `IMBO_PAGES_DEPLOY_TOKEN`，以 `CLOUDFLARE_API_TOKEN` 注入 wrangler 发布 `site/dist/`。Bitwarden 锁着时先由人执行 `bw unlock`。输出末行的 `https://<id>.imbo-6vs.pages.dev` 里的 `<id>` 就是本次版本。发布后跑 `node site/scripts/smoke.mjs`，最后一行是「全对」再在第 7 节登记一行。

网页端用 `app/deploy.sh` 发布，步骤与上面相同，发到项目 `imbo-app`，末行地址形如 `https://<id>.imbo-app.pages.dev`；发布后跑第 1 节的网页健康检查和 `../docs/TEST.md` 的 TC-104（`node app/tests/prod.mjs <截图目录>`，用线上测试账号登录走一遍），在第 7 节登记。

`site/public/_redirects` 让 `/install` 与 `/install.sh` 302 到 GitHub 最新 release 的 `install.sh`，安装命令 `curl -fsSL https://imbo.dev/install | sh` 依赖它；`/install.ps1` 跳到同一次发布的 `install.ps1`，Windows 的安装命令 `irm https://imbo.dev/install.ps1 | iex` 依赖它。改页面时都保留。`site/public/_headers` 让 `/assets/*` 长缓存、HTML 每次回源校验。

## 3. 查日志 / 排障

- 部署列表与状态：Cloudflare 面板 Workers & Pages → `imbo`（网页端是 `imbo-app`）→ Deployments；或 API `GET /accounts/<账号>/pages/projects/<项目>/deployments?env=production`。
- 某次部署的内容：直接打开 `https://<id>.imbo-6vs.pages.dev/`（这类地址 Pages 会自动加 `x-robots-tag: noindex`，正常）。
- curl 和浏览器看到的 HTML 不一样：zone 开着 Cloudflare Web Analytics（只给浏览器请求注入 `static.cloudflareinsights.com` 信标）和邮箱地址混淆（把邮箱改写成 `[email protected]`，`src/layouts/Page.astro` 用 `<!--email_off-->` 包住整个 body 避开）。查页面内容以浏览器为准，或带浏览器 User-Agent 与 `Accept: text/html` 请求。
- 怀疑边缘缓存：带随机查询参数请求 `https://imbo.dev/?v=<随机>` 会绕过缓存直达当前部署，和不带参数的结果对比。

## 4. 回滚

回滚到某个旧部署（id 从第 3 节的部署列表取；网页端把路径里的 `imbo` 换成 `imbo-app`）：

```sh
CLOUDFLARE_API_TOKEN=$(bw get password CLOUDFLARE_ACCOUNT_TOKEN_RW) sh -c 'curl -sS -X POST \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  https://api.cloudflare.com/client/v4/accounts/627a6218f132dffc9cb22dd50c2fe1a6/pages/projects/imbo/deployments/<完整 deployment id>/rollback'
```

也可以在面板对应部署的菜单里点 Rollback。回滚后跑第 1 节健康检查，在第 7 节登记。2026-10-26 演练过一次：回到 `c8a5aac3` 后 `/` 为 404、`/install` 为 302，再切回 `34e754b2` 恢复，各约 8 秒生效。网页端同日演练：从 `32e5950f` 回到 `71dcf420` 再切回，各 4 秒、7 秒生效，期间 `/login` 一直是 200。

## 5. 密钥清单（只有键名，无值）

| 层 | 键名 | 用途 |
| --- | --- | --- |
| Bitwarden（本机执行） | `IMBO_PAGES_DEPLOY_TOKEN` | `deploy.sh` 发布用。Cloudflare 账号 token「imbo-web Pages deploy」，只有 Pages Write；注入时变量名为 `CLOUDFLARE_API_TOKEN` |
| Bitwarden（本机执行） | `CLOUDFLARE_ACCOUNT_TOKEN_RW` | 全权限 token：第 4 节回滚，以及建 Pages 项目、加自定义域名、改 DNS 与跳转规则；注入时变量名为 `CLOUDFLARE_API_TOKEN` |
| 运行时 | 无 | 纯静态站，没有运行时密钥 |

## 6. 数据库备份与恢复

N/A — 本站没有数据库。

## 7. 变更记录

| 日期 | 事件 | 记录 |
| --- | --- | --- |
| 2026-10-26 | 发布 | `site/` 首次上线，deployment `34e754b2`，替换只有 `/install` 跳转的 `c8a5aac3`；健康检查通过 |
| 2026-10-26 | 回滚演练 | 回到 `c8a5aac3` 再切回 `34e754b2`，见第 4 节 |
| 2026-10-26 | 补登版本 | `34e754b2` 的源码是 commit `c57bab5`（发布时 `site/` 尚未提交，Pages 元数据里记的是 `684248f`，以本行为准） |
| 2026-10-26 | 发布 | deployment `2395eea9`，commit `f232ad8`：页头下滚收起、首屏复制按钮、FAQ 02 新说法；健康检查通过 |
| 2026-10-26 | 跳转 | 新增 `www` 记录、www 跳转规则、pages.dev 跳转列表与规则（见第 1 节「跳转规则」）；curl 实测都是一跳 301，部署地址仍 200 |
| 2026-10-26 | 发布 | deployment `6d7b451d`，commit `8c60f4d`：首屏引言、Safety、Pricing 按 Quilt 新稿；新增 `/privacy`、`/terms` 与 404 页（未知路径返回 404 状态码）；健康检查通过，线上 `/privacy` 出现 React 水合报错 #418 |
| 2026-10-26 | 发布 | deployment `9c4666db`，commit `32c2e3a`：预渲染页面加 `<!--email_off-->`，修掉上一行的水合报错；健康检查通过，浏览器冒烟无报错 |
| 2026-10-26 | 发布 | deployment `3620e38a`，commit `614c505`：首屏、安装段、Pricing、FAQ、Terms 写上年付 $10（Quilt 落地页 `06a14f1e`、Terms `67941218`），meta、llms.txt、JSON-LD 加年付；健康检查通过，浏览器冒烟无报错 |
| 2026-10-26 | 发布 | deployment `80d6a376`，commit `8dd1bfc`：隐私政策第 2、3、6、8 节写明 Cloudflare Web Analytics（Quilt Privacy `86c13007`）；健康检查通过，浏览器冒烟无报错 |
| 2026-10-26 | 发布 | deployment `b245c52f`，commit `9553670`：服务条款第 9 节删掉「关停中央服务器时退还未用完的预付费」，只留提前 30 天通知（D74，Quilt Terms `e0641e68`）；健康检查通过，浏览器冒烟无报错 |
| 2026-10-26 | 发布 | 网页端首次上线：新建 Pages 项目 `imbo-app`（wrangler 4.152 的 `pages project create` 会转去建 Workers 形态的项目并失败，改用 API `POST /accounts/<账号>/pages/projects` 建成旧版 Pages 项目，与 `imbo` 相同），自定义域名 `app.imbo.dev`，DNS 加代理的 CNAME `app`；deployment `71dcf420`，commit `cebc758`；健康检查通过，浏览器打开登录页、发验证码无报错 |
| 2026-10-26 | 回滚演练 | 网页端再发一次同一提交得到 `32e5950f`，回到 `71dcf420` 再切回 `32e5950f`，见第 4 节；线上是 `32e5950f` |
| 2026-10-27 | 发布 | deployment `148d09eb`，commit `6c95283` + `f4b814d`：落地页写上六个工具（Quilt 落地页 `ab29e3f4`、Privacy `815ed92c`，标题、meta、分享图、JSON-LD、llms.txt 同步）；导航跳转后内容停在页头下方 24px（原来多空出区块上边距 120px），页头上滚满 120px 才出现，手机菜单点后收起；健康检查通过，浏览器冒烟无报错，导航检查 12 项全过 |
| 2026-10-27 | 发布 | deployment `58e025d7`，commit `298c9f3`：安装段复制按钮复制后宽度不变，旧文字淡出、「Copied successfully!」淡入 2 秒；健康检查通过，浏览器冒烟无报错，复制按钮检查 18 项全过 |
| 2026-10-27 | 发布令牌 | `site/deploy.sh`、`app/deploy.sh` 改用只有 Pages 发布权限的 `IMBO_PAGES_DEPLOY_TOKEN`；代码推 GitHub 私有仓 `Bearisbug/imbo-web` 存档 |
| 2026-10-27 | 发布 | 网页端 deployment `cfde2548`，commit `89e4f06`：对话与会话页能发文字（服务端 0.2.12 起放开）；健康检查通过，TC-104 线上 9 项全过（RUN-083） |
| 2026-10-28 | 发布 | deployment `53ac8a62`，commit `ddad45b`：页脚加「Support」一列，链接 `mailto:support@imbo.dev`（支付平台入驻审核要求页脚有联系入口）；四个页面线上都有该链接、未被邮箱混淆改写，健康检查通过，1440 与 390 宽浏览器检查无报错 |
| 2026-10-28 | 发布 | deployment `6405ed1d`，commit `0a547b8`～`f2a3c5a`：官网改成和网页端一致的 $2/月、$20/年，收款方由 Creem 改为 Waffo Pancake；条款与隐私换成新稿（Quilt 条款 `1b3f95d8`、隐私 `dc82fc6d`，加头像、屏蔽、举报、封号），日期 October 28, 2026；试用期统一写成 30 天（Quilt 落地页 `9b87db34`，meta、JSON-LD、llms.txt、terms.html 同步）。三页 compare.mjs 页高相等，条款与隐私 styleDiffs 0，落地页 2 处是安装段复制按钮；线上四页没有 $1、$10、Creem、first month，`mailto:support@imbo.dev` 都在且未被混淆；1440 与 390 宽浏览器检查无报错、无横向溢出 |
| 2026-10-31 | 发布 | 网页端 deployment `8591f3d2`，commit `9519c7a`：网页补齐终端功能（按账号 ID 或邮箱加联系人、删联系人、给没说过话的联系人开对话并选收件人、消息带文件、会话改名、改名字、让电脑退出、删除账号、群主换群头像与改群名、移人、转让、解散、成员退群），服务端 0.2.16；健康检查通过，TC-041、TC-104 线上全过（RUN-254），另用临时账号走了加联系人、开新对话、群改名 |
| 2026-11-01 | 发布 | 网页端 deployment `ea57d2c0`，commit `0d382f9`：带输入框的面板改抽屉、建群与群详情的会话先列 20 个、去掉左栏的 Your ID、中文界面与语言开关、多选消息分享成图片、对话页改气泡（本人亲手发的靠右，其余靠左）、会话头像用产品图标，服务端 0.2.16；健康检查通过，TC-041、TC-104 线上全过（RUN-283） |
| 2026-11-01 | 发布 | 网页端 deployment `a5f9086c`，commit `0a55b10`：登录后连 `/v1/events`，只重新取服务器说变了的那一块（1 秒内合并，后台标签页切回来再取）；粘贴图片或文件即附上；群里打 @ 列出成员与会话；红点只数收件箱未读，打开对话记已读；消息写明从哪发出，服务端 0.2.17；健康检查通过，RUN-308 线上冒烟 9/9（含 TC-104），smoke-a 登录后 `wss://api.imbo.dev/v1/events` 连上并保持 35 秒 |
| 2026-11-01 | 发布 | deployment `c9b97e4e`，commit `e052104`：首屏安装按钮旁加 TestFlight 按钮，悬停或键盘聚焦时显示 TestFlight 二维码（H 级纠错，中间是 Imbo 图标），点按钮打开 TestFlight，Esc 收起；健康检查通过，线上 1440 宽悬停、移入二维码、Esc、Tab 聚焦检查全过，截图解码得到 TestFlight 链接，390 宽无横向溢出，两种宽度控制台无报错 |
| 2026-11-01 | 发布 | deployment `afd12b25`，commit `332d8e9`：顶栏跳动的数字后面只写一遍 msg/s（原来是「0x4a0 msg/s msg/s」，设计文档 v0.2.156）；健康检查通过，TC-376、TC-041 线上通过（RUN-288） |
| 2026-11-02 | 发布 | 网页端 deployment `97d43a72`，commit `92a3ecf`：联系人页选这个人能看到你的哪些会话（全部、只看我选的、都不给看，按电脑分组勾选，整台电脑含之后新开的会话）；群输入框里删「@名字」整块删、中文标点后也能打 @、@名字高亮；别人亲手发的消息用本人头像；赠送订阅写到期日；支付宝时长包的购买与显示（服务端配了爱猹收才出按钮，生产没配），服务端 0.2.18；健康检查通过，RUN-387 线上 TC-041、TC-104 2/2 |
| 2026-11-03 | 发布 | 网页端 deployment `d8ae643d`，commit `8e1f8e0`：会话页先列最近 20 个，点加载更多每次再列 20 个，最多 200 个，下面写明只列最近 200 个（账号积了 4000 多个会话时一次全列）；服务端 0.2.18；app.imbo.dev 与部署地址返回的都是新包 `index-IIr9FEaP.js`，本地 RUN-402 TC-513 已过，线上没有另跑用例 |
| 2026-11-04 | 发布 | 网页端 deployment `5a3b412f`，commit `486494d`：会话页列满 200 个时也写「只列出最近的 200 个会话」，配合服务端 0.2.19 起最多列 200 个（API-014）；发布时服务端 0.2.18；app.imbo.dev 与部署地址返回的都是新包 `index-B-uIVDgy.js`，与本地构建逐字节相同；本地 TC-513 在服务端 0.2.19 候选 `edcb4b2` 上 5/5 过（未登记轮次），线上没有另跑用例 |
| 2026-11-04 | 发布 | 网页端 deployment `4d276587`，commit `a1a9e39`：账户页的支付宝时长包改成月卡、年卡两个按钮，直接跳到服务器签好的支付宝收银台；付完跳回 `/account?paid=alipay` 时交订单号补查，支付宝还没确认就等付款通知；生产还没配支付宝变量，按钮不出现；服务端 0.2.20；app.imbo.dev 与部署地址返回的都是新包 `index-v3QdpoFi.js`，与本地构建逐字节相同；RUN-422 线上 TC-041、TC-104 2/2 |
| 2026-11-05 | 发布 | 网页端 deployment `95e21a02`，commit `bf07b97`：消息里的图片显示缩略图，超过 10 MB 的点了才加载，点开全屏可缩放、可下载；视频显示播放卡片，下载完再播放；服务端 0.2.22；app.imbo.dev 与部署地址返回的都是新包 `index-DryhjkOt.js`，与本地构建逐字节相同；RUN-436 线上 TC-041、TC-104 2/2 |
| 2026-11-05 | 发布 | 网页端 deployment `8879d67b`，commit `bc89118`：对话页和会话页的输入框空着时三行高，随字长高，最高到聊天区高度的 40%，再多在框里滚动；服务端 0.2.22；app.imbo.dev 与部署地址返回的都是新包 `index-DL4bwTSW.js`，与本地构建逐字节相同；RUN-458 线上 TC-041、TC-104 2/2 |
| 2026-11-06 | 发布 | 网页端 deployment `4768a347`，commit `504719e`：消息正文里 `http://`、`https://` 开头的网址显示成蓝色链接，新标签页打开；全屏看图时点图外的空白处关掉；服务端 0.2.23；app.imbo.dev 与部署地址返回的都是新包 `index-CJZP7FPY.js`，与本地构建逐字节相同；RUN-479 线上 TC-041、TC-104 2/2 |
| 2026-11-06 | 发布 | 网页端 deployment `f8a3dafc`，commit `66ee586`：管理端用户页搜索时，先发出、后回来的全部账号列表不再盖掉搜索结果，举报页的列表与详情同样只认最后一次取的结果；服务端 0.2.23；app.imbo.dev 与部署地址返回的都是新包 `index-BZ15KhAy.js`，与本地构建逐字节相同；RUN-483 线上 TC-041、TC-104 2/2 |
| 2026-11-24 | 发布 | deployment `539eb372`，commit `c52a01b`（官网改动在 `67e3bfb`）：支持的工具加上 Antigravity CLI，首屏徽章与工具名单写 11 个，llms.txt 同步；服务端 0.2.27；imbo.dev 首页有 6 处 Antigravity CLI，与本地构建只差 Cloudflare 去掉的 `email_off` 注释；RUN-577 线上 TC-041 通过 |
| 2026-11-24 | 发布 | 网页端 deployment `d4e2256f`，commit `c52a01b`：Antigravity CLI 的会话显示工具名；对话列表的红点改由服务端 0.2.27 算（别人发来、本人还没读的消息，点进对话清零，迁移 0019），网页只显示；app.imbo.dev 与部署地址返回的都是新包 `index-DaBDGlLm.js`，与本地构建逐字节相同；RUN-577 线上冒烟 7/7（含 TC-041、TC-104） |
| 2026-11-24 | 发布 | deployment `4e70ec68`，commit `ffd5b0d`：首屏徽章的图标叠排在 Cursor 后加上 Antigravity CLI 的标，共 7 个；窄于 30rem 时圆圈从 2.5rem 缩到 2rem，360 宽两边各留 18px；imbo.dev 首页 7 个圆圈，1440 与 360 宽线上截图核对，控制台无报错 |
| 2026-11-25 | 发布 | 网页端 deployment `a07dff7d`，commit `506f361`：网页去掉给消息点 👍，旧版 App 点的 👍 不显示；主工作区有别的会话没提交的改动，所以从 `506f361` 的干净副本（`git worktree`）构建发布；app.imbo.dev 与部署地址返回的都是新包 `index-Cl_6s_LE.js`，与本地构建逐字节相同；服务端 0.2.28；RUN-604 线上 TC-041、TC-104 2/2。上一个 deployment 是 `33b228c7`（commit `0a13568`，`index-Dfrlhkue.js`，11-24 发布，本表没有它的行，RUN-589 线上冒烟 7/7 在它上面跑），回滚回它 |
| 2026-11-27 | 仓库迁移 | 仓库迁到 GitHub 组织 imbo-dev 并公开（imbo-dev/imbo-web，Apache-2.0），发布方式不变 |
| 2026-12-02 | 发布 | 网页端 deployment `745128dc`，commit `6683ff2`～`8238b71` 共 14 个：气泡里的 Markdown 与代码着色；同一人连发的消息合在一个标题下、未读分隔线、「跳到最新」带条数、单独的 emoji 放大、长文字折叠、文件卡片写类型并用按类型上色的图标、气泡宽度贴合最宽一行；主工作区有别的会话没提交的改动，所以从 `8238b71` 的干净副本（`git worktree`）构建发布；app.imbo.dev 与部署地址返回的都是新包 `index-DcjXzbV_.js`，与本地构建逐字节相同；服务端 0.2.31；RUN-664 线上 TC-041 通过，TC-104 8 步里 7 步符合、第 4 步失败（冒烟账号 smoke-a 的试用 2026-11-27 到期，对话页按停用规则不显示输入框）。上一个 deployment 是 `a07dff7d`，回滚回它 |
| 2026-12-03 | 发布 | 网页端 deployment `e1a9fd50`，commit `195563f`～`3b0abd5` 共 8 个：改成三栏工作台（窄导航栏、对话列表、对话区，宽屏再加详情栏；手机宽度导航变成底部页签）；每组消息第一条气泡里写一行路由（发件会话 → 收件处，群里写「人名 · 会话」）；时间写在气泡右下角、跟在最后一行行尾；我这边发送中、已送到改成时间后面的图标；页头副行去掉账号 ID 和群号；拖文件进页面当附件；输入框改成底部通栏、收件人条移到框上方；全屏看图能前后翻本对话的图片和视频；主工作区有没提交的改动，所以从 `3b0abd5` 的干净副本（`git worktree`）构建发布；app.imbo.dev 与部署地址返回的都是新包 `index-DCPLMXyg.js`，与本地构建逐字节相同；服务端 0.2.32；RUN-681 线上 TC-041、TC-104 2/2。上一个 deployment 是 `745128dc`，回滚回它 |
| 2026-12-03 | 发布 | 网页端 deployment `3b62dd2f`，commit `c2c19a4`：单独一张图片按服务器给的宽高留框（长宽比夹在 1:2 到 2:1 之间），图到了框不变；视频有封面时显示封面加播放键，发视频时网页截一帧当封面传上去；主工作区多一个还没定是否上线的提交 `36ec9e7`，所以从 `607ff33` 的干净副本（`git worktree`）构建发布；app.imbo.dev 返回的是新包 `index-D71OJl1H.js`，与本地构建逐字节相同；服务端 0.2.33；RUN-686 线上 TC-041、TC-104 通过；要回滚就回到 `e1a9fd50` |
| 2026-12-07 | 发布 | 网页端 deployment `5bed230b`，commit `c670ee5`（主干上是 `979466f`～`188e3c4`）：每条消息旁边改成已读小圆圈，点开看谁读过、谁没读（REQ-156、RULE-041、API-098），原来那行「等你的会话 X 上线」去掉；主干还多一个 12-03 起没定是否上线的提交 `36ec9e7`（导航栏套餐状态下的到期日），所以从 `607ff33` 的干净副本（`git worktree`）加这三个提交构建发布；app.imbo.dev 与 `5bed230b.imbo-app.pages.dev` 返回的都是新包 `index-vl52P6cO.js`，与本地构建逐字节相同；服务端 0.2.34；RUN-702 线上 TC-041、TC-104 通过；要回滚就回到 `3b62dd2f` |
| 2026-12-08 | 发布 | 网页端 deployment `d5a41708`，commit `e28843b`～`7e8e0e6` 共 3 个：收件人按钮与待发的附件移进输入框，占位文字不再重复按钮上的话，选完去向后光标回到输入框；对话页头写在线会话数、窄的成员行只留角色图标、空的会话列表写「No sessions here」、选择消息时不画已读标记；长消息在对话滚到底时不再闪动（RULE-034、RULE-036、TC-778）；未读线改按本页已经读到哪儿算，不再用对话列表里过期的计数（RULE-031）。工作区干净，直接从主干构建；app.imbo.dev 与 `d5a41708.imbo-app.pages.dev` 返回的都是新包 `index-D5EF8fSC.js`，与本地 `app/dist/` 的构建同名；服务端 0.2.34；线上 TC-104 八步全通过、无控制台报错（本机没有 `mail-read`，验证码用只读 IMAP 替身读，跑完删掉）；要回滚就回到 `5bed230b` |
| 2026-12-08 | 发布 | 网页端 deployment `61e0b1d0`，commit `0d1324e`：分享成图里分享人的会话发的消息移到分享人这侧（右），主色留给他亲手发的、会话用次要色，气泡右侧带会话的产品图标，与对话里一致（TC-430 第 3 步）。工作区干净，直接从主干构建；app.imbo.dev 与 `61e0b1d0.imbo-app.pages.dev` 返回的都是新包 `index-DTqMwt2A.js`，与本地 `app/dist/` 的构建同名；服务端 0.2.34；本机 TC-430 31 项断言全通过，线上 `/login` 返回 200 带 `<title>Imbo</title>`、api.imbo.dev 的跨域预检返回 204；要回滚就回到 `d5a41708` |
| 2026-12-08 | 发布 | 网页端 deployment `1486476d`，commit `73ce3e2`：群聊和我的会话页的输入框带着附件时，文字不再被挤到框外（源自缺陷：附件一行占满后，文字区以 0 宽留在同一行、贴在框的右边外面；私聊有收件人按钮占宽所以没事）；附件单独成块，收件人按钮与文字另起一行。工作区干净，直接从主干构建；app.imbo.dev 与 `1486476d.imbo-app.pages.dev` 返回的都是新包 `index-V51dQ3xQ.js`，与本地 `app/dist/` 的构建逐字节相同；服务端 0.2.34；本机假数据预览里群聊、私聊、会话页各粘贴一张图再输入，文字都在框内、在附件下面，带附件的消息发得出去，控制台无报错；线上 `/login` 返回 200 带 `<title>Imbo</title>`、api.imbo.dev 的跨域预检返回 204，没有登录线上走一遍；要回滚就回到 `61e0b1d0` |
| 2026-12-09 | 发布 | 网页端 deployment `7ac231e6`，commit `d9aab81`：分享成图的气泡改成与对话里一样的三档，别人的消息是描边浅底，分享人亲手发的是主色，分享人的会话发的是选中色（TC-430 第 7 步；原来别人的消息和分享人会话的消息同色）；横向滚动的代码块和表格带 `data-hscroll="intended"` 标记，页面自查探针据此不把它们报成溢出。工作区干净，直接从主干构建；app.imbo.dev 与 `7ac231e6.imbo-app.pages.dev` 返回的都是新包 `index-CuXVFefs.js`，与本地 `app/dist/` 的构建逐字节相同；服务端 0.2.34；本机真服务端 TC-429～TC-435 共 31 步全通过（RUN-736），线上 `/login` 返回 200 带 `<title>Imbo</title>`、api.imbo.dev 的跨域预检返回 204，没有登录线上走一遍；要回滚就回到 `1486476d` |
| 2026-12-14 | 发布 | 官网 deployment `e68ef07a`，commit `a6c585d`：Safety 第 3 点、FAQ 02 和 `llms.txt` 改成收件 agent 照对方的请求做、不先问你，改文件和跑命令仍走各工具自己的权限设置，与客户端 0.2.35 一致。工作区干净，直接从主干构建；imbo.dev 首页返回 200 带 `og:site_name`，新句子出现 3 次、旧句子 0 次，`llms.txt` 已是新句，`/install` 返回 302；服务端 0.2.35；要回滚就回到 `eec1db98` |
| 2026-12-25 | 发布 | 网页端 deployment `28b8bb7c`，commit `84ccdcb`（19:08）：2.0，和同日 19:06 换到 2.0.0 的服务端一起上。工作区干净，直接从主干构建；app.imbo.dev 返回的是新包 `index-COMjLYvf.js`，与本地 `app/dist/` 的构建同名；`prod.mjs` 六步全过。1.x 的网页也能连 2.0 的服务端，要回滚就回到 `7ac231e6` |
| 2026-12-25 | 发布 | 官网 deployment `2364e5c6`，commit `84ccdcb`（19:09）：2.0 的新首页、下载页、接入说明、法律页，中英两份；`smoke.mjs` 全对，线上与本地构建只差 Cloudflare 去掉的 `email_off` 注释。桌面端还没发，下载页的 Mac 键先去发布页。要回滚就回到 `e68ef07a` |
| 2026-12-25 | 发布 | 官网 deployment `9331b734`，commit `aa7b1d8`（21:49）：桌面端 2.0.0（构建号 589）21:46 发布后重新构建，Mac 键直接下 `Imbo-macos-aarch64.zip`，写着 2.0.0、28 MB；下载页 8 张图和首页仿画窗口的三个键换成眼下的桌面端。`smoke.mjs` 全对，下载页 25 项检查全过。安卓还是 1.x，2.0 传上去以后再构建一次。要回滚就回到 `2364e5c6` |
| 2026-12-26 | 发布 | 官网 deployment `9e04e4b4`，commit `3df2f1c`（18:21）：加 Windows 试用版（两种芯片的安装包、PowerShell 一行命令、怎么点过系统的拦截），`/install.ps1` 跳转，Mac 写着 2.0.2；下载页二维码不再撑出格子。`smoke.mjs` 全对。安卓还是 1.x。要回滚就回到上一次部署，同时 `/install.ps1` 会没有 |
| 2026-12-27 | 发布 | 官网 deployment `d8baab4e`，与 `9e04e4b4` 同一份源码（00:42）：安卓 2.0.0（22）00:41 传上发布页后重新构建，下载页写着 2.0.0、64 MB。`smoke.mjs` 全对。要回滚就回到 `9e04e4b4` |
| 2026-12-27 | 发布 | 网页端 deployment `7a2c65dd`，commit `9d77775`（14:03）：频道可以只给选中的人看，Safari 里刚写进框的字不再被抹掉，频道列表不再漏掉「有新消息」；和 14:02 换到 2.1.0 的服务端一起上。从 `wt/imbo-web-seen` 的干净工作区构建；app.imbo.dev 返回的是 `index-DCxcKh4N.js`。要回滚就回到上一次网页端部署 |
| 2026-12-27 | 发布 | 官网 deployment `e6a202ad`，commit `9d77775`（14:05）：2.1.0 的发布页好了以后重新构建，命令行、Windows、安卓都写着 2.1.0。`smoke.mjs` 全对。要回滚就回到 `d8baab4e` |
| 2026-12-30 | 发布 | 网页端 deployment `eb8f7703`，commit `945a915`。精简中英文提示，统一操作名称。入口 `index-w9hpoKa3.js`，16 个线上脚本与构建产物一致。跨域预检返回 204，TC-104 通过。可回滚至 `7a2c65dd`。 |
| 2026-12-30 | 发布 | 官网 deployment `6a351c27`（`7e5dc75`），随后部署 `431f9d68`（`b7f6a2e`）。精简中英文首页、下载、邀请、扫码与 404 页。中文首页标题缩短为「让助手对话。」，中英文首页与下载页已在 390、768、1024、1280、1440 像素宽度检查。命令行 2.1.1，桌面与安卓 2.1.0。整次回滚可回到 `e6a202ad`。 |
| 2026-12-30 | 发布 | 官网 deployment `750ceb1f`，commit `8f97a9f`。桌面端、安卓及命令行 2.1.1 发布后重新构建下载页。线上 37 项检查和 18 个外链通过。回滚至 `431f9d68` 会显示旧版下载信息。 |
| 2026-12-31 | 发布 | 网页端 deployment `b36b0a31`，commit `dd29378`，入口 `index-D7YVVxTQ.js`，服务端 2.2.0 上线后发。会话换模型和思考强度、频道名右边的未读条数、任务单派到频道的活。TC-104 线上 6 步通过。可回滚至 `eb8f7703`。 |
| 2026-12-31 | 发布 | 官网 deployment `948b9751`，commit `dd29378`。新增使用指南 `/docs/`、`/zh/docs/`，首页和下载页文案再精简，下载页读到命令行和桌面端 2.2.0，安卓仍是 2.1.1。`smoke.mjs` 通过。安卓 2.2.0 发出后要重新部署一次。可回滚至 `750ceb1f`。 |
