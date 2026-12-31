import type { AgentRef, Ask, Change, Contact, Conversation, FileRef, Grant, Group, GroupLink, HeldSession, Helper, Job, Member, Message, MyAgent, Program, Request, Someone, TopicCard } from "@/data/contract"
import { modelFor } from "./models"

// Made-up people, sessions and chats: those of the prototype (prototype/parts/0-data.js, 1-threads.js), as the server
// would tell them. The page's clock is taken as 14:08 of today.

const DAY = 86_400_000
const midnight = new Date().setHours(0, 0, 0, 0)
/** "14:06", "昨天 18:02", "-3 09:00": today, yesterday, three days ago. */
export const at = (t: string) => {
  const [a, b] = t.split(" "), clock = b ?? a, [h, m] = clock.split(":").map(Number)
  const day = b === undefined ? 0 : a === "昨天" ? 1 : -Number(a)
  return new Date(midnight - day * DAY + (h * 60 + m) * 60_000).toISOString()
}
const ago = (minutes: number) => new Date(new Date(at("14:08")).getTime() - minutes * 60_000).toISOString()

const svg = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`)}`
type Person = { id: number; name: string; avatar_url?: string }
export const PEOPLE = {
  me: { id: 48213907, name: "阿原", avatar_url: svg('<rect width="64" height="64" fill="#f2b277"/><circle cx="44" cy="22" r="8" fill="#fff1d6"/><path d="M0 46 18 28l13 12 10-9 23 17v16H0z" fill="#5a7f6b"/><path d="M0 57l17-10 13 7 34-12v22H0z" fill="#35503f"/>') },
  lin: { id: 31570264, name: "林晚", avatar_url: svg('<rect width="64" height="64" fill="#bfe0d2"/><path d="M32 42c-11-3-15-14-11-24 9 2 12 13 11 24z" fill="#3e7d5e"/><path d="M32 42c11-3 15-14 11-24-9 2-12 13-11 24z" fill="#5fa985"/><path d="M23 42h18l-3 13H26z" fill="#d6704a"/>') },
  zhou: { id: 77120458, name: "周牧", avatar_url: svg('<rect width="64" height="64" fill="#33478a"/><path d="M0 64 24 26l14 21 8-11 18 28z" fill="#8fa5e6"/><path d="M24 26l6 9-6 4-6-3z" fill="#fff"/><circle cx="48" cy="16" r="5" fill="#ffe08a"/>') },
  chen: { id: 50928413, name: "陈一诺" },
  fang: { id: 41298730, name: "方禾" },
  he: { id: 30711965, name: "何川", avatar_url: svg('<rect width="64" height="64" fill="#d9dff0"/><path d="M0 44c11-9 21-9 32 0s21 9 32 0v20H0z" fill="#5b79c9"/><path d="M0 53c11-7 21-7 32 0s21 7 32 0v11H0z" fill="#33478a"/><circle cx="46" cy="19" r="7" fill="#f4a65f"/>') },
  yu: { id: 58820146, name: "于小满" },
  sasha: { id: 66204719, name: "Sasha Moreau", avatar_url: svg('<rect width="64" height="64" fill="#e7c6d8"/><circle cx="32" cy="34" r="17" fill="#c25b86"/><circle cx="32" cy="34" r="9" fill="#f6dfe9"/><circle cx="32" cy="34" r="4" fill="#c25b86"/>') },
} satisfies Record<string, Person>
export type Who = keyof typeof PEOPLE
export const ME = PEOPLE.me
export const ref = (w: Who): Person => ({ ...PEOPLE[w] })

export const DEVICES = [
  { id: "mbp", name: "MacBook Pro", platform: "macos-aarch64", os: "macOS 26.2", spawns: true },
  { id: "mini", name: "工作室 Mac mini", platform: "macos-aarch64", os: "macOS 26.2", spawns: true },
  { id: "box", name: "build-box", platform: "linux-x86_64", os: "Ubuntu 24.04", spawns: false },
]

// The order they first got a face in.
const FACES = ["结账页改版", "优惠券叠加规则", "商品页首屏提速", "多语言文案", "埋点核对", "无障碍走查", "老浏览器兼容", "p95 排查", "退款对账", "风控规则回放", "证书轮换", "沙箱环境", "v2 接口迁移", "夜间回归", "0042 号迁移", "v2 接口联调", "billing", "灰度发布", "sandbox", "走查记录", "回调监控"]
const face = (title: string) => {
  if (!FACES.includes(title)) FACES.push(title)
  return `a${String(((FACES.indexOf(title) * 7) % 160) + 1).padStart(3, "0")}`
}
const TOOL = { claude: "claude-code", codex: "codex", cursor: "cursor", opencode: "opencode", agy: "antigravity" } as const
type Tool = keyof typeof TOOL
let shorts = 0
const agent = (id: string, title: string, tool: Tool): AgentRef => ({ id, short_id: `${(++shorts * 7919).toString(36).padStart(4, "k")}`.slice(-4), title, tool: TOOL[tool], avatar: face(title) })

const LAST: Record<string, string> = { lcp: "首屏 3.1 秒降到 1.4 秒，还要接着做吗", refund: "有 2 笔对不上，要你定怎么记" }
const DOING: Record<string, MyAgent["doing"]> = {
  checkout: { about: "edit", text: "AddressForm.tsx" },
  coupon: { about: "read", text: "coupon-rules.ts" },
  p95: { about: "command", text: "k6 run peak.js" },
  v2: { about: "edit", text: "export.ts" },
  ios26: { about: "command", text: "xcodebuild" },
  risk: { about: "command", text: "python replay.py" },
  canary: { about: "command", text: "pnpm test" },
}
type S = [id: string, title: string, tool: Tool, state: "busy" | "idle" | "off" | "stuck", minutes: number, unread: number]
const H = 60, D = 24 * H
const PROJECTS: [name: string, device: string, path: string, list: S[]][] = [
  ["storefront", "mbp", "~/code/storefront", [["checkout", "结账页改版", "claude", "busy", 0, 0], ["coupon", "优惠券叠加规则", "codex", "busy", 0, 0], ["lcp", "商品页首屏提速", "claude", "idle", 6, 1], ["i18n", "多语言文案", "opencode", "idle", 2 * H, 0], ["track", "埋点核对", "claude", "idle", 5 * H, 0], ["a11y", "无障碍走查", "claude", "idle", D, 0], ["legacy", "老浏览器兼容", "cursor", "idle", D, 0]]],
  ["pay-gateway", "mini", "~/work/pay-gateway", [["p95", "p95 排查", "codex", "busy", 0, 0], ["refund", "退款对账", "claude", "idle", 14, 2], ["risk", "风控规则回放", "codex", "busy", 0, 0], ["cert", "证书轮换", "opencode", "stuck", 0, 0], ["sandbox", "沙箱环境", "claude", "idle", 2 * D, 0]]],
  ["orders-api", "box", "/srv/orders-api", [["v2", "v2 接口迁移", "claude", "busy", 0, 0], ["nightly", "夜间回归", "agy", "idle", 9 * H, 0], ["m42", "0042 号迁移", "codex", "idle", D, 0], ["export", "导出任务卡住", "claude", "idle", D, 0], ["slow", "慢查询清单", "codex", "off", 3 * D, 0]]],
  ["ios-app", "mbp", "~/code/ios-app", [["ios26", "iOS 26 适配", "codex", "busy", 0, 0], ["apns", "推送证书", "claude", "idle", 3 * H, 0], ["launch", "启动速度", "claude", "idle", D, 0], ["shots", "截图用例", "agy", "idle", 2 * D, 0]]],
  ["infra", "box", "/srv/infra", [["canary", "发版脚本", "claude", "busy", 0, 0], ["logs", "日志归档", "codex", "idle", D, 0], ["drill", "备份演练", "claude", "idle", 2 * D, 0], ["alert", "告警降噪", "opencode", "off", 4 * D, 0]]],
  ["growth-lab", "mini", "~/work/growth-lab", [["funnel", "注册漏斗分析", "claude", "idle", H, 0], ["ab", "落地页第二轮实验的文案与配图", "claude", "idle", D, 0], ["weekly", "周报数据", "codex", "idle", D, 0], ["survey", "问卷归类", "opencode", "off", 5 * D, 0]]],
  ["docs-site", "mbp", "~/code/docs-site", [["notes", "2.3 更新说明", "opencode", "idle", 40, 0], ["proof", "接口文档校对", "claude", "idle", D, 0]]],
]
export const PLACES = PROJECTS.map(([name, device, path]) => ({ name, device, path, key: `${device}:${path}` }))

/** Other people's sessions, by whose they are. */
const THEIRS: Partial<Record<Who, [title: string, tool: Tool, online: boolean][]>> = {
  lin: [["v2 接口联调", "codex", true], ["billing", "claude", true]],
  zhou: [["灰度发布", "cursor", true]],
  sasha: [["sandbox", "opencode", true]],
  chen: [["走查记录", "claude", false]],
  he: [["回调监控", "codex", true]],
}

type Block = string | { code: string[]; lang?: string } | { diff: string[] } | { list: string[] } | { todo: [boolean, string][] } | { table: string[][] }
type File = [name: string, size: string, width?: number, height?: number]
type From = "me" | "mine" | "it" | Who | `${"my" | Who}:${string}`
type Line = { n: number; from: From; t: string; b?: Block[]; files?: File[]; to?: string; read?: [number, number]; quote?: number; topic?: string; at?: string[]; event?: string | { kind: string; group: { id: number; name: string }; accounts?: Who[] }; closes?: string; program?: string }

const bytes = (s: string) => Number.parseFloat(s) * (s.endsWith("MB") ? 1 << 20 : s.endsWith("KB") ? 1024 : 1)
let files = 0
export const file = ([name, size, width, height]: File): FileRef => ({ id: `f${++files}`, name, size: Math.round(bytes(size)), sha256: "0".repeat(64), expires_at: new Date(midnight + 6 * DAY).toISOString(), width, height })
const md = (b: Block): string =>
  typeof b === "string" ? b
  : "code" in b ? "```" + (b.lang ?? "") + "\n" + b.code.join("\n") + "\n```"
  : "diff" in b ? "```diff\n" + b.diff.join("\n") + "\n```"
  : "list" in b ? b.list.map((x, i) => `${i + 1}. ${x}`).join("\n")
  : "todo" in b ? b.todo.map(([on, x]) => `- [${on ? "x" : " "}] ${x}`).join("\n")
  : [b.table[0], b.table[0].map(() => "---"), ...b.table.slice(1)].map((r) => `| ${r.join(" | ")} |`).join("\n")

/** `c`: where it stands on a wide window; the first word is `s` a session of mine, `p` a person, `g` a channel, `t` a topic or a huddle. */
const THREADS: Record<string, Line[]> = {
  "g:canary": [
    { n: 1, from: "zhou:灰度发布", t: "昨天 18:02", b: ["2.3 的安装包打好了，更新说明和校验和在附件里。"], files: [["CHANGELOG-2.3.md", "6.8 KB"], ["checksums.txt", "1.1 KB"]] },
    { n: 2, from: "my:m42", t: "昨天 18:05", b: ["迁移在预发跑完了，用时 3.1 秒，锁表最长 200 毫秒，没有影响下单。"], read: [3, 3] },
    { n: 3, from: "lin", t: "13:40", b: ["两点开始灰度，各自的 agent 盯住自己那一块，有问题直接在群里说。"] },
    { n: 4, from: "lin:billing", t: "13:42", b: ["账单回调已经暂停，灰度结束后我来恢复。"] },
    { n: 5, from: "lin:v2 接口联调", t: "13:51", b: ["`/v2/orders` 的 400 变多了，原因是 `user_id` 改名成了 `customer_id`，旧字段周五停用。调用方改一行就行：", { diff: ["  type Order = {", "-   user_id: string", "+   customer_id: string", "    total: number", "  }"] }] },
    { n: 6, from: "my:checkout", t: "13:55", quote: 5, b: ["收到。结账页有 3 处用到，已经换成 `customer_id`，本地 412 个测试全过。"], read: [2, 3] },
    { n: 7, from: "me", t: "13:57", b: ["先别合，等 @灰度发布 确认。"], at: ["zhou:灰度发布"], read: [3, 3] },
    { n: 8, from: "zhou:灰度发布", t: "14:04", b: ["灰度到 25%，**p95 从 182 毫秒降到 118 毫秒**，错误率没变。"], files: [["p95-灰度后.png", "86 KB", 1440, 760]] },
    { n: 9, from: "zhou:灰度发布", t: "14:05", b: ["剩下的步骤：", { todo: [[true, "25% 观察 15 分钟"], [false, "全量"], [false, "恢复账单回调"], [false, "通知客服"]] }] },
    { n: 10, from: "lin:billing", t: "14:06", b: ["我这边随时能恢复，就等你们。"] },
  ],
  "s:checkout": [
    { n: 21, from: "me", t: "13:12", b: ["结账页的地址要填三步，太长了。看看能不能一步填完，先给我方案，别急着改。"], read: [1, 1] },
    { n: 22, from: "it", t: "13:18", b: ["看过了，现在三步是省市区、街道、收件人，中间各等一次接口。两个办法：", { list: ["**合成一页**：字段不变，省两次等待，改动约 1 天。", "**贴一段文字自动拆**：粘贴快递地址就填好，要多接一个解析，约 2 天。"] }, "我建议先做第一个，第二个以后加在同一页上。"] },
    { n: 23, from: "me", t: "13:30", b: ["先把地址栏改成一步填完，做完把前后录屏都给我。"], read: [1, 1] },
  ],
  "s:lcp": [
    { n: 31, from: "me", t: "12:40", b: ["商品页首屏太慢了，手机上要三秒多。找出最大的那一处先改。"], read: [1, 1] },
    { n: 32, from: "it", t: "14:02", b: ["首屏从 3.1 秒降到 1.4 秒。最大的一处是头图：原来传的是 2400 像素的原图，现在按屏幕宽度给，格式换成 AVIF。", { lang: "tsx", code: ["<Image", "  src={cover}", '  sizes="(max-width: 640px) 100vw, 640px"', "  priority", "/>"] }, "还剩评论区的字体没处理，要不要接着做？"] },
  ],
  "s:coupon": [
    { n: 33, from: "me", t: "13:50", b: ["优惠券加一个「能不能叠加」的开关，先在预发试。"], read: [1, 1] },
    { n: 34, from: "it", t: "13:58", b: ["规则写好了：同类不叠加，满减和运费券可以叠。接着改表。"] },
  ],
  "s:p95": [
    { n: 37, from: "me", t: "12:20", b: ["下单接口的 p95 从上周开始变慢，查清楚是哪一步，先不改。"], read: [1, 1] },
    { n: 38, from: "it", t: "12:47", b: ["查清楚了，慢在扣库存那一步，不在支付。", "**怎么查的**", { list: ["拿上周和这周各一万次下单对比，每一步单独计时。", "校验、风控、算价三步没有变化，都在 20 毫秒以内。", "扣库存从 31 毫秒涨到 96 毫秒，占了多出来的 64 毫秒里的 59 毫秒。"] }, "**为什么变慢**", "上周四上线的预售功能，在扣库存前多查了一次预售表。这张表没有按商品建索引，每次都要扫 41 万行。", "**怎么改**", { list: ["给预售表按商品和状态建索引，预计回到 35 毫秒。", "或者只在商品有预售标记时才查，改两行，绝大多数下单不用查。"] }, "建议两个都做，先上第二个，今天就能发。索引要在夜里建，大约锁表 4 秒。", "压测脚本和原始数据都放在 `bench/p95/`，要复查可以直接跑。"] },
    { n: 39, from: "me", t: "12:52", b: ["两个都做。改之前先压一轮，改完再压一轮，给我对比。"], read: [1, 1] },
  ],
  "s:refund": [
    { n: 41, from: "it", t: "13:53", b: ["昨天的退款对完了，一共 214 笔，212 笔对得上。"] },
    { n: 42, from: "it", t: "13:54", b: ["有 2 笔对不上，银行已经退了，我们这边还是「处理中」：", { table: [["订单", "金额", "银行时间"], ["A-20931", "¥ 1,280.00", "12-21 23:58"], ["A-20947", "¥ 86.50", "12-22 00:03"]] }, "按银行时间补记，还是等明天的账单再对一次？"] },
  ],
  "s:cert": [{ n: 68, from: "me", t: "10:15", b: ["证书下周二到期，按上次的步骤换一遍。"], read: [1, 1] }],
  "s:v2": [
    { n: 35, from: "me", t: "11:05", b: ["新旧接口的字段对一遍，列成表发给林晚那边核对。"], read: [1, 1] },
    { n: 36, from: "it", t: "13:44", b: ["对完了，林晚那边也核过。现在在改调用方，13 个文件改了 9 个，剩下的都在导出那块。"] },
  ],
  "s:notes": [{ n: 71, from: "it", t: "09:48", b: ["2.3 的更新说明写好了，中英各一份。"], files: [["更新说明-2.3.zh.md", "3.4 KB"], ["release-notes-2.3.en.md", "3.1 KB"]] }],
  "s:nightly": [{ n: 81, from: "it", t: "05:12", b: ["昨晚 38 条全过，最慢的一条是「导出一年账单」，41 秒。"] }],
  "s:survey": [
    { n: 101, from: "me", t: "-6 15:20", b: ["把这 214 份问卷按原因归类，每类挑三句原话。"], read: [1, 1] },
    { n: 102, from: "it", t: "-6 15:31", b: ["归好了，一共 5 类。最多的是「找不到入口」，78 份；其次是「加载慢」，51 份。"] },
    { n: 103, from: "me", t: "13:36", b: ["再按新老用户拆一遍，看是不是新用户更找不到。"], read: [0, 1] },
  ],
  "s:launch": [
    { n: 104, from: "me", t: "昨天 17:02", b: ["冷启动要 2.1 秒，压到 1 秒以内。"], read: [1, 1] },
    { n: 105, from: "it", t: "昨天 17:48", b: ["现在 0.9 秒。慢在启动时读了全部草稿，改成打开对话时再读。"] },
  ],
  "p:lin": [
    { n: 51, from: "lin", t: "11:20", to: "me", b: ["中午一起吃饭？顺便把灰度的顺序对一下。"] },
    { n: 52, from: "me", t: "11:24", to: "lin", b: ["好，十二点楼下。"], read: [1, 1] },
    { n: 53, from: "my:v2", t: "13:36", to: "lin:v2 接口联调", b: ["新接口的字段我列了一张表，和旧的一一对上了，麻烦核对第 4 行：退款单号是不是也改名了？"], files: [["v2-字段对照.md", "4.2 KB"]], read: [1, 1] },
    { n: 54, from: "lin:v2 接口联调", t: "13:41", to: "my:v2", b: ["字段表已经对过一遍。第 4 行没有改名，还叫 `refund_no`，其余都对。"] },
  ],
  "p:chen": [
    { n: 55, from: "chen", t: "11:06", to: "me", files: [["首页走查-第二轮.pdf", "3.6 MB"]] },
    { n: 56, from: "chen", t: "11:08", to: "me", b: ["首页走查第二轮你先看标红的两处，剩下 7 处不急。"] },
  ],
  "p:zhou": [{ n: 92, from: "zhou", t: "10:18", event: { kind: "dissolved", group: { id: 8842735, name: "双十一值班" } } }, { n: 57, from: "zhou", t: "10:20", to: "me", b: ["全量的窗口定在哪天？我要提前跟客服说。"] }],
  "p:sasha": [{ n: 93, from: "sasha", t: "昨天 16:20", event: { kind: "removed", group: { id: 7507606, name: "结账改版" }, accounts: ["me"] } }, { n: 58, from: "sasha:sandbox", t: "昨天 16:50", to: "my:sandbox", b: ["26 callbacks re-run, all green."] }],
  "t:refund": [
    { n: 45, from: "me", t: "13:46", b: ["这两笔退款银行退了、我们没更新。你们三个查查卡在哪一步。"], read: [3, 3] },
    { n: 46, from: "my:risk", t: "13:49", b: ["这两笔都不是风控拦的，回调根本没进来。"], read: [2, 2] },
  ],
  "g:daily": [
    { n: 90, from: "me", t: "09:00", event: "migrated" },
    { n: 91, from: "chen", t: "10:02", b: ["2.3 的首页走查图我放在设计群的「日常」了，发版前请大家再看一眼。"] },
  ],
  "g:duty": [
    { n: 85, from: "zhou:灰度发布", t: "09:00", b: ["本周值班：周一、周二周牧，周三阿原，周四陈一诺，周五林晚。"] },
    { n: 86, from: "chen", t: "13:20", at: ["me"], b: ["@阿原 周四的班能和你换一下吗？我那天下午在外面。"] },
  ],
  "g:callback": [{ n: 95, from: "lin:billing", t: "昨天 16:20", b: ["沙箱的回调从 16:05 开始验签失败，一共 26 条。"], topic: "t:keys" }, { n: 99, from: "me", t: "昨天 16:45", b: ["两边密钥对齐，重跑 26 条全过"], closes: "t:keys" }],
  "t:keys": [
    { n: 97, from: "my:sandbox", t: "昨天 16:24", b: ["我这边下午换过密钥，你们用的还是旧的。新的已经放进配置中心。"], read: [1, 1] },
    { n: 98, from: "lin:billing", t: "昨天 16:41", b: ["换上了，26 条重跑全过。"] },
  ],
  "g:notes": [
    { n: 87, from: "lin", t: "12:30", b: ["更新说明里别写内部接口名，用户看不懂。"] },
    { n: 88, from: "lin:v2 接口联调", t: "12:36", b: ["改好了，三处接口名都换成了功能名。"] },
  ],
  "g:review": [{ n: 89, from: "zhou", t: "-4 16:40", b: ["上次复盘定的两件事：灰度前先跑一遍夜间回归；回滚步骤写进发版脚本。"] }],
  "g:pay-daily": [{ n: 61, from: "sasha", t: "11:52", b: ["Sandbox keys rotated, please re-run the callback suite before 3 pm."] }],
  "g:pay-sandbox": [
    { n: 63, from: "my:sandbox", t: "昨天 16:24", b: ["下午换过密钥，新的已经放进配置中心。"], read: [1, 1] },
    { n: 64, from: "sasha:sandbox", t: "昨天 16:50", b: ["Picked up the new key. 26 callbacks re-run, all green."] },
  ],
  "g:pay-bill": [{ n: 62, from: "me", program: "night-00000002", t: "08:30", b: ["把昨天的退款和银行流水对一遍，对不上的一笔一笔列出来。", "材料：", "- 日期：12 月 23 日\n- 笔数：214"] }, { n: 65, from: "lin:billing", t: "09:00", b: ["昨天 214 笔退款，212 笔对得上，差 2 笔：`A-20931`、`A-20947`。"] }],
  "g:design-daily": [{ n: 66, from: "chen", t: "昨天 15:10", b: ["首页走查第二轮放在附件里，一共 9 处，标红的 2 处请先改。"], files: [["首页走查-第二轮.pdf", "3.6 MB"]] }],
  "g:design-icons": [{ n: 67, from: "chen", t: "昨天 17:32", b: ["图标的线宽统一成 1.75。"] }],
}
/** The topic of the scenes d-topic and those after it. */
const F400: Line[] = [
  { n: 201, from: "me", t: "14:07", b: ["旧字段周五就停，来得及吗？你们各自查一下还有哪里在用。"], read: [3, 3] },
  { n: 202, from: "my:checkout", t: "14:08", b: ["网页端 3 处都换完了，没有别的。"], read: [2, 2] },
  { n: 203, from: "my:ios26", t: "14:08", b: ["iOS 还有 2 处。改好要等审核，没更新的用户周五会下不了单。"], read: [2, 2] },
  { n: 204, from: "lin:v2 接口联调", t: "14:08", b: ["那旧字段留到下周三，也就是 12 月 30 日，我现在就改停用时间。"] },
]

type Chan = [key: string, id: number, name: string, section: number | undefined, about: string, unread: number, at: number, quiet?: string[]]
/** Which sessions don't listen, by channel; those of the group do in the others. */
const GROUPS: { id: number; name: string; owner: Who; admins: Who[]; who: Who[]; mine: string[]; avatar_url?: string; open?: boolean; sections: [number, string][]; channels: Chan[] }[] = [
  {
    id: 7042118, name: "发版小组", owner: "me", admins: ["zhou"], who: ["me", "lin", "zhou", "chen"], mine: ["checkout", "v2", "m42"], open: true, sections: [[1, "2.3 发版"], [2, "每周"]],
    channels: [
      ["g:daily", 101, "日常", undefined, "通知、约时间、闲聊", 0, 0, ["checkout", "v2", "m42", "v2 接口联调", "billing", "灰度发布", "走查记录"]],
      ["g:duty", 102, "值班", undefined, "谁值班、出过什么事", 1, 1, ["checkout", "v2", "m42", "v2 接口联调", "billing"]],
      ["g:canary", 103, "灰度", 1, "2.3 灰度的进度和问题", 3, 0, ["m42"]],
      ["g:callback", 104, "支付回调", 1, "回调验签和重跑", 0, 0, ["checkout", "v2", "m42", "灰度发布"]],
      ["g:notes", 105, "更新说明", 1, "对外的文案，中英各一份", 2, 0, ["checkout", "v2", "m42", "billing", "灰度发布"]],
      ["g:review", 106, "复盘", 2, "周五下午四点", 0, 0, ["checkout", "v2", "m42", "v2 接口联调", "billing", "灰度发布"]],
    ],
  },
  {
    id: 5530276, name: "支付联调", owner: "lin", admins: [], who: ["me", "lin", "sasha"], mine: ["sandbox"], sections: [[3, "对接"]],
    avatar_url: svg('<rect width="64" height="64" fill="#dfe7fb"/><rect x="12" y="19" width="40" height="27" rx="5" fill="#33478a"/><path d="M12 26h40v6H12z" fill="#8fa5e6"/><circle cx="44" cy="39" r="3" fill="#ffe08a"/>'),
    channels: [["g:pay-daily", 111, "日常", undefined, "两边的通知", 12, 0], ["g:pay-sandbox", 112, "沙箱", 3, "密钥、回调、重跑", 0, 0], ["g:pay-bill", 113, "对账", 3, "每天九点出前一天的差异", 0, 0, ["sandbox"]]],
  },
  { id: 6618340, name: "设计 × 工程 每周对齐（含外包同学）", owner: "chen", admins: [], who: ["me", "chen", "zhou"], mine: [], sections: [], channels: [["g:design-daily", 121, "日常", undefined, "每周对齐的通知", 0, 0, ["灰度发布"]], ["g:design-icons", 122, "图标", undefined, "线宽、尺寸、交付", 0, 0]] },
]
const DIRECT: [key: string, id: number, who: Who, unread: number][] = [["p:lin", 131, "lin", 0], ["p:chen", 132, "chen", 2], ["p:zhou", 133, "zhou", 0], ["p:sasha", 134, "sasha", 0]]
const TOPICS: { key: string; id: number; title: string; channel?: number; group?: number; root?: number; sessions: string[]; people: Who[]; end?: string }[] = [
  { key: "t:refund", id: 141, title: "两笔退款对不上", sessions: ["my:refund", "my:risk", "lin:billing"], people: ["me"] },
  { key: "t:keys", id: 142, title: "回调验签失败", channel: 104, group: 7042118, root: 95, sessions: ["my:sandbox", "lin:billing"], people: ["me"], end: "两边密钥对齐，重跑 26 条全过" },
]
export const TOPIC = { key: "t:f400", id: 143, title: "旧字段周五就停", channel: 103, group: 7042118, root: 5, sessions: ["lin:v2 接口联调", "my:checkout", "my:ios26"], people: ["me"] as Who[] }

const PAY = { task: "支付回调验签失败，过去 10 分钟 214 次。找出原因，能修就修。", input: "TypeError: signature.verify is not a function\n    at verifyCallback (src/callback/verify.ts:88:21)\n    at handle (src/callback/index.ts:41:9)\n\ncount=214  first=13:51  release=2.3.1-rc2" }
const PROGRAMS: Program[] = [
  { id: "mon", name: "报错监控", on: true, access: "ask_first", computer: { id: "mini", name: "工作室 Mac mini", online: true, at_once: 3 }, tool: "claude-code", folder: "~/work/pay-gateway", per_day: 20, today: 6, open: 1, questions: 0, on_cards: 0, callback: "https://ops.yuan.example/imbo", key_hint: "7c2f", created_at: at("-13 10:20"), last_job_at: at("14:01") },
  { id: "desk-00000001", name: "客服台", on: true, access: "full", computer: { id: "mbp", name: "MacBook Pro", online: true, at_once: 3 }, tool: "codex", folder: "~/code/storefront", per_day: 30, today: 11, open: 0, questions: 0, on_cards: 0, callback: "https://desk.yuan.example/jobs", key_hint: "e19a", created_at: at("-22 10:20"), last_job_at: at("14:03") },
  { id: "night-00000002", name: "每夜巡检", on: false, access: "ask_first", computer: { id: "box", name: "build-box", online: true, at_once: 3 }, tool: "claude-code", folder: "/srv/infra", per_day: 5, today: 0, open: 0, questions: 0, on_cards: 0, callback: "https://ops.yuan.example/nightly", key_hint: "03bd", created_at: at("-34 10:20") },
]
const job = (id: string, by: string, created: string, state: Job["state"], title: string, content: Job["content"], more: Partial<Job> = {}): Job => ({ id, program: { id: by, name: PROGRAMS.find((p) => p.id === by)!.name }, state, access: "ask_first", session: { agent_id: `job-${id}`, title, online: state === "working" }, rejections: 0, computer_online: true, created_at: at(created), started_at: at(created), content, questions: [], calls: [], ...more })
const JOBS: Job[] = [
  job("k1", "desk-00000001", "14:03", "done", "订单 8841", { task: "订单 8841 的退款到哪一步了，用一句客人看得懂的话回。", input: "order=8841", result: { 回客人: "退款 129 元已经在 13:20 退回原卡，银行一般 1 到 3 天到账。" } }, { finished_at: at("14:05") }),
  job("j1", "mon", "14:01", "working", "回调验签失败", PAY),
  job("k2", "desk-00000001", "13:47", "done", "换地址", { task: "客人要把没发货的订单改到新地址。", input: "order=8852", result: { 改了: "8852 的收货地址" } }, { finished_at: at("13:51") }),
  job("j2", "mon", "13:12", "done", "退款接口报 500", { task: "退款接口返回 500，找出原因。", input: "POST /v2/refund → 500\norder=8841  amount=129.00", result: { 原因: "银行返回的时间没带时区，存库时报错", 改了: "src/refund/parse.ts，补了 2 条测试", 要跟进: "没有" }, note: "只影响今天 12:40 以后的 3 笔，已经补上。" }, { finished_at: at("13:18") }),
  job("j3", "mon", "11:40", "expired", "对账任务变慢", { task: "对账任务从 4 分钟变成 31 分钟，看是哪一步慢了。", input: "job=reconcile  p50=31m" }, { error: "too_long", finished_at: at("13:40"), questions: [{ n: 1, about: "computer", asked_at: at("11:52"), answered_at: at("11:54"), by: "terminal", content: { text: "Claude Code: waiting for approval" } }] }),
  job("j4", "mon", "昨天 09:12", "failed", "沙箱证书", { task: "沙箱环境的证书还有 3 天到期，换掉。", input: "cn=sandbox.pay  notAfter=2026-12-24" }, { error: "no_answer", finished_at: at("09:20"), questions: [{ n: 1, about: "production", asked_at: at("昨天 09:20"), content: { text: "要替换沙箱网关上的证书，会断开大约 5 秒。" } }] }),
  job("j5", "mon", "昨天 08:40", "done", "日志告警", { task: "日志里反复出现 pool exhausted，看要不要调大连接数。", input: "pool=20  waiting=57", result: { 改了: "config/pool.yaml，20 → 40" }, note: "高峰时最多用到 31。" }, { finished_at: at("昨天 08:43"), questions: [{ n: 1, about: "other", asked_at: at("昨天 08:41"), answered_at: at("昨天 08:42"), by: "app", content: { text: "连接数调到 40 还是 60？数据库最多给 200。", answer: "40" } }] }),
  job("j6", "night-00000002", "08:30", "done", "billing", { task: "把昨天的退款和银行流水对一遍，对不上的一笔一笔列出来。", input: { 日期: "12 月 23 日", 笔数: 214 }, result: { 对上了: 212, 差的: ["A-20931", "A-20947"] }, note: "214 笔退款，212 笔对得上，差 2 笔。" }, { finished_at: at("09:00"), sheet: "对账", by: { tool: "claude-code", session: "billing", owner: "林晚" }, channel: { id: 113, name: "对账", group: "支付联调", message: 1 } }),
]

/** A line that was sent; `c`: the conversation as a message names it. */
export type World = ReturnType<typeof build>
export function build() {
  files = shorts = 0
  const agents: MyAgent[] = PROJECTS.flatMap(([name, device, path, list]) =>
    list.map(([id, title, tool, state, minutes, unread]) => ({
      ...agent(id, title, tool),
      session_id: `${id}-0000`,
      online: state !== "off",
      device_id: device,
      device_name: DEVICES.find((d) => d.id === device)!.name,
      last_online_at: ago(minutes),
      unread,
      wakeable: state === "off" && tool === "claude",
      project: { key: `${device}:${path}`, name },
      model: state === "off" ? undefined : modelFor(TOOL[tool], id),
      state: state === "busy" ? ("busy" as const) : state === "stuck" ? ("stuck" as const) : undefined,
      doing: state === "busy" ? DOING[id] : undefined,
      stuck_on: state === "stuck" ? ("login" as const) : undefined,
      // Cursor and Antigravity don't say whether they work.
      state_at: state === "busy" ? ago(3) : tool === "cursor" || tool === "agy" ? undefined : ago(minutes),
      last_message_at: ago(minutes),
    })),
  )
  const mine = new Map(agents.map((a) => [a.id, a])), theirs = new Map<string, AgentRef & { online: boolean; who: Who }>()
  for (const [who, list] of Object.entries(THEIRS) as [Who, [string, Tool, boolean][]][]) for (const [title, tool, online] of list) theirs.set(`${who}:${title}`, { ...agent(`${who}-${title}`, title, tool), online, who })
  const slim = ({ id, short_id, title, tool, avatar }: AgentRef): AgentRef => ({ id, short_id, title, tool, avatar })
  /** `my:checkout`, `lin:billing`: a session; `lin`: a person. */
  const sess = (x: string): HeldSession => {
    const [who, id] = x.split(/:(.*)/s)
    if (who === "my") return { ...slim(mine.get(id)!), account_id: ME.id, online: mine.get(id)!.online }
    const a = theirs.get(x)!
    return { ...slim(a), account_id: PEOPLE[a.who].id, online: a.online }
  }
  const one = (x: string): Someone => (x.includes(":") ? { session: sess(x).id, name: sess(x).title, avatar: sess(x).avatar } : { account: PEOPLE[x as Who].id, name: PEOPLE[x as Who].name, avatar_url: ref(x as Who).avatar_url })

  // Messages get their numbers in the order they were sent, in every chat together.
  const lines = [...Object.entries(THREADS), [TOPIC.key, F400] as const].flatMap(([key, list]) => list.map((l) => ({ key, l })))
  lines.sort((a, b) => at(a.l.t).localeCompare(at(b.l.t)) || a.l.n - b.l.n)
  /** By the prototype's numbers. */
  const nr = new Map(lines.map(({ l }, i) => [l.n, 1000 + i]))
  const chans = GROUPS.flatMap((g) => g.channels.map((c) => ({ g, c })))
  const refOf = (key: string): Message["conversation"] => {
    const ch = chans.find((x) => x.c[0] === key), dm = DIRECT.find((x) => x[0] === key), tp = [...TOPICS, TOPIC].find((x) => x.key === key)
    if (ch) return { kind: "channel", id: ch.c[1], group: { id: ch.g.id, name: ch.g.name }, name: ch.c[1] === ch.g.channels[0][1] ? undefined : ch.c[2] }
    if (dm) return { kind: "direct", id: dm[1], peer: { id: PEOPLE[dm[2]].id, name: PEOPLE[dm[2]].name } }
    if (tp) return { kind: tp.group ? "topic" : "temp", id: tp.id, title: tp.title, channel: tp.channel, group: tp.group ? { id: tp.group, name: GROUPS[0].name } : undefined }
    return { kind: "direct", id: 130, peer: { id: ME.id, name: ME.name } }
  }
  const messages: Message[] = lines.map(({ key, l }) => {
    const self = key.startsWith("s:") ? `my:${key.slice(2)}` : undefined
    const from = l.from === "it" ? self! : l.from, bySession = from.includes(":"), who = bySession ? (from.startsWith("my:") ? "me" : theirs.get(from)!.who) : (from as Who)
    const to = l.to ?? (self && l.from === "me" ? self : undefined), body = (l.b ?? []).map(md).join("\n\n")
    return {
      id: nr.get(l.n)!,
      from: { account_id: PEOPLE[who].id, name: PEOPLE[who].name, agent: bySession ? slim(sess(from)) : undefined, via: bySession || l.program ? undefined : "desktop", program: PROGRAMS.find((p) => p.id === l.program) },
      conversation: refOf(key),
      body,
      created_at: at(l.t),
      reply_to: String(PEOPLE[who].id),
      files: (l.files ?? []).map(file),
      to: to?.includes(":") ? slim(sess(to)) : to || self ? { id: `inbox-${to ?? "me"}`, short_id: "", title: PEOPLE[(to ?? "me") as Who].name, tool: "terminal" } : undefined,
      from_me: from === "me" && !l.program,
      state: self && from === "me" ? "delivered" : undefined,
      receipts: l.read && { read: l.read[0], total: l.read[1] },
      quote: undefined,
      mentions: (l.at ?? []).map(one),
      closes: TOPICS.filter((x) => x.key === l.closes).map(({ id, title }) => ({ id, title }))[0],
      event: typeof l.event === "string" ? { kind: l.event, accounts: [], sessions: [] } : l.event && { sessions: [], by: { account: PEOPLE[who].id, name: PEOPLE[who].name }, ...l.event, accounts: (l.event.accounts ?? []).map((w) => ({ account: PEOPLE[w].id, name: PEOPLE[w].name })) },
    } satisfies Message
  })
  const byId = new Map(messages.map((m) => [m.id, m]))
  for (const { l } of lines)
    if (l.quote) {
      const q = byId.get(nr.get(l.quote)!)!
      byId.get(nr.get(l.n)!)!.quote = { id: q.id, from_name: q.from.agent?.title ?? q.from.name, preview: "调用方改一行就行" }
    }

  const chats: Conversation[] = [], groups: Group[] = []
  const held = (g: (typeof GROUPS)[number]) => [...g.mine.map((x) => `my:${x}`), ...g.who.flatMap((w) => (THEIRS[w] ?? []).map(([title]) => `${w}:${title}`))]
  for (const g of GROUPS) {
    const role = (w: Who) => (w === g.owner ? "owner" : g.admins.includes(w) ? "admin" : "member")
    groups.push({
      id: g.id,
      name: g.name,
      owner: { id: PEOPLE[g.owner].id, name: PEOPLE[g.owner].name },
      members: g.who.map((w): Member => ({ ...ref(w), active: true, role: role(w), sessions: w === "me" ? g.mine.map((x) => slim(mine.get(x)!)) : (THEIRS[w] ?? []).map(([title]) => slim(theirs.get(`${w}:${title}`)!)) })),
      my_sessions: g.mine.filter((x) => !g.channels[0][7]?.includes(x)).map((x) => slim(mine.get(x)!)),
      avatar_url: g.avatar_url,
      discoverable: !!g.open,
      main: g.channels[0][1],
      unread: 0,
      at: 0,
      muted: false,
    })
    g.channels.forEach(([key, id, name, section, about, unread, named, quiet = []], i) => {
      const all = messages.filter((m) => m.conversation.id === id), others = all.filter((m) => m.from.account_id !== ME.id)
      chats.push({
        id, kind: "channel", to: `#${g.id}/${id}`, unread, at: named, read_up_to: unread ? (others.at(-unread - 1)?.id ?? 0) : (all.at(-1)?.id ?? 0), notify: key === "g:callback" ? "none" : i ? "mentions" : "all", group: g.id,
        name: i ? name : undefined, about, section, main: i === 0, archived: false, last: all.at(-1),
        listening: held(g).filter((x) => !quiet.includes(x.split(/:(.*)/s)[1])).map((x) => sess(x).id),
      })
    })
  }
  for (const [key, id, who, unread] of DIRECT) {
    const all = messages.filter((m) => m.conversation.id === id)
    void key
    chats.push({ id, kind: "direct", to: String(PEOPLE[who].id), unread, at: 0, read_up_to: unread ? all[0].id - 1 : all.at(-1)!.id, notify: "all", peer: ref(who), last: all.at(-1), pinned: false, marked_unread: false })
  }
  const talk = (x: (typeof TOPICS)[number]): Conversation => {
    const all = messages.filter((m) => m.conversation.id === x.id)
    return {
      id: x.id, kind: x.group ? "topic" : "temp", unread: 0, at: 0, read_up_to: all.at(-1)?.id ?? 0, notify: "all", title: x.title, channel: x.channel, group: x.group, root: x.root ? nr.get(x.root) : undefined, state: x.end ? "closed" : "open",
      closed: x.end ? { at: at("昨天 16:45"), by: ref("me"), body: x.end } : undefined, messages: all.length, joined: true, quiet_at: x.group ? undefined : at("13:49").replace(/^\d{4}-\d\d-\d\d/, new Date(midnight + DAY + 12 * 3600_000).toISOString().slice(0, 10)),
      people: x.people.map(ref), sessions: x.sessions.map(sess), last: all.at(-1),
    }
  }
  const card = (x: (typeof TOPICS)[number]): TopicCard => ({ id: x.id, title: x.title, state: x.end ? "closed" : "open", messages: messages.filter((m) => m.conversation.id === x.id).length + 1, last_at: messages.findLast((m) => m.conversation.id === x.id)?.created_at, who: [...x.people, ...x.sessions].slice(0, 3).map(one) })
  for (const x of TOPICS) {
    chats.push(talk(x))
    if (x.root) byId.get(nr.get(x.root)!)!.topic = card(x)
  }
  for (const a of agents) {
    a.last = messages.findLast((m) => m.conversation.id === 130 && (m.from.agent?.id === a.id || m.to?.id === a.id))
    if (LAST[a.id] && a.last) a.last = { ...a.last, body: LAST[a.id] }
    if (a.last) a.last_message_at = a.last.created_at
  }

  const contacts: Contact[] = (["lin", "zhou", "chen", "sasha"] as Who[]).map((w) => ({ ...ref(w), active: true, blocked: false, sessions: (THEIRS[w] ?? []).map(([title, , online]) => ({ ...slim(theirs.get(`${w}:${title}`)!), online, last_online_at: online ? undefined : ago(D) })) }))
  const requests: Request[] = [
    { id: 901, kind: "contact", from: ref("fang"), to: ref("me"), note: "我在支付组，林晚说你熟悉结账这块。", status: "pending", created_at: at("13:02") },
    { id: 902, kind: "join", from: ref("he"), group: { id: 7042118, name: "发版小组" }, note: "我接手支付回调，周牧让我进来跟灰度。", status: "pending", created_at: at("12:30") },
  ]
  return {
    /** Hangs, refuses or answers. */
    /** `busy`: one message is refused, for too many in a minute. */
    net: "up" as "up" | "down" | "hangs" | "busy",
    /** My sessions and what was said to them are still on their way. */
    slow: false,
    /** Which models there are never comes, or its computer doesn't answer. */
    offers: "up" as "up" | "hangs" | "silent",
    /** Another model that is picked: no answer comes, or its tool hasn't got it any more. */
    changes: "up" as "up" | "hangs" | "gone",
    /** Computers that can't be reached. */
    lost: [] as string[],
    /** Computers whose Imbo is from before channels. */
    old: [] as string[],
    signed: true,
    /** No computer is connected yet. */
    bare: false,
    account: { ...ref("me"), email: "yuan@example.com", admin: true },
    /** Invite links that stand, by the group they are into. */
    links: [] as (GroupLink & { group: number })[],
    agents, messages, chats, groups, contacts, requests,
    helpers: [] as Helper[],
    /** Those who ask to be let in, by the number in the address of the page that asks me. */
    grants: {} as Record<string, Grant>,
    /** Channels that others let me into or took me out of. */
    shown: [] as { conversation: number; before: number; visible: boolean }[],
    /** Says that something changed, as if someone else had done it. */
    tell: (() => {}) as (area: Change["area"], conversation?: number, group?: number) => void,
    sections: Object.fromEntries(GROUPS.map((g) => [g.id, g.sections.map(([id, name]) => ({ id, name }))])) as Record<number, { id: number; name: string }[]>,
    sent: [] as Request[],
    blocks: [] as { account: Person; created_at: string }[],
    asks: [] as Ask[],
    programs: structuredClone(PROGRAMS),
    jobs: structuredClone(JOBS),
    share: { [PEOPLE.lin.id]: { share: "chosen", projects: PLACES.filter((p) => ["storefront", "orders-api"].includes(p.name)).map((p) => ({ device: p.device, key: p.key })) }, [PEOPLE.zhou.id]: { share: "chosen", sessions: ["canary"] }, [PEOPLE.chen.id]: { share: "none" }, [PEOPLE.sasha.id]: { share: "chosen", projects: PLACES.filter((p) => p.name === "pay-gateway").map((p) => ({ device: p.device, key: p.key })) } } as Record<number, { share: "all" | "chosen" | "none"; devices?: string[]; sessions?: string[]; projects?: { device: string; key: string }[] }>,
    /** By the prototype's numbers. */
    nr: (n: number) => nr.get(n)!,
    sess, one, talk, card, slim,
    heard: (g: number) => held(GROUPS.find((x) => x.id === g) ?? GROUPS[2]).map(sess),
  }
}
export const ASKS: Record<"a1" | "a2", Ask> = {
  a1: { id: "a1", agent_id: "coupon", about: "command", content: { command: "pnpm db:migrate --env staging", why: "预发库要先加一列，才能存「能不能叠加」。只动预发，不碰线上。" }, partial: false, asked_at: at("14:07") },
  a2: { id: "a2", agent_id: "coupon", about: "edit", content: { files: [{ path: "src/coupon/rules.ts", added: 42, removed: 8 }, { path: "src/coupon/CouponForm.tsx", added: 17, removed: 3 }, { path: "test/coupon.test.ts", added: 64, removed: 0 }], why: "把开关接到结账页，补 9 条测试。" }, partial: false, asked_at: at("14:08") },
}
/** What is in the files that can be looked at. */
export const TEXTS: Record<string, string> = {
  "CHANGELOG-2.3.md": "# 2.3\n\n2026 年 12 月 22 日\n\n## 新功能\n\n- 结账页的地址一步填完\n- 订单列表可以按退款状态筛\n\n## 变快了\n\n- 下单接口 p95 从 182 毫秒降到 118 毫秒\n- 商品页首屏从 3.1 秒降到 1.4 秒\n\n## 要留意\n\n- 接口里的 `user_id` 改名叫 `customer_id`，旧名字用到 12 月 30 日\n",
  "checksums.txt": "9f2c41d7e0a1b6835f0e7c92  storefront-2.3.0.tar.gz\n1b77ae05c4d29f836e10aa54  orders-api-2.3.0.tar.gz\n",
}
/** Folders on each computer. */
export const DIRS: Record<string, Record<string, string[]>> = {
  mbp: { "~": ["code", "Desktop", "Documents", "Downloads"], "~/code": ["storefront", "ios-app", "docs-site", "brand-kit", "coupon-lab", "mock-orders", "playground", "scripts"], "~/code/scripts": ["backup", "release"], "~/Documents": ["发布会", "合同", "笔记"] },
  mini: { "~": ["work", "Documents"], "~/work": ["pay-gateway", "growth-lab", "ledger", "mock-bank", "reports"], "~/work/reports": ["2025", "2026"] },
  box: { "/srv": ["orders-api", "infra", "metrics", "registry"], "/srv/infra": ["ansible", "terraform"] },
}
