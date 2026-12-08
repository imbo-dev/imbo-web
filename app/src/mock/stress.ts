import type { AgentRef, Block, Contact, Conversation, Device, Group, Message, Receipt } from "@/data/contract"
import * as f from "./data"

// The Demo panel's "stress" content: the same fixtures under the longest names the server takes, more rows than fit,
// counts past 99 and the mix of scripts real accounts have, to see where the layout gives. `long` renames what the
// normal fixtures answer by ID; the rest is added next to them.

const MIN = 60_000
const ago = (minutes: number) => new Date(Date.now() - minutes * MIN).toISOString()

/** Account and group names by ID. Account names keep to the server's 32 characters, group names to its 64. */
const NAMES: Record<string, string> = {
  [f.account.id]: "Dana Kowalczyk-Featherstonehaugh",
  31570264: "Mia Wójcik-Hernández · 王美雅",
  77120458: "Leopold Montgomery-Vanderbilt",
  50928413: "欧阳诗涵 Ivy Ouyang-Richardson",
  [f.kai.id]: "kai_free_api_credits_claim_now_x",
  [f.noor.id]: "Noor Al-Hashimi 努尔·哈希米",
  5520183: "Winbox 客服项目总控 · production-eu-west-1 release coordination",
  [f.infraOncall.id]: "infra-oncall-根因分析与值班轮换-asia-pacific-southeast-1",
  // Computers, 30 characters.
  d1: "dana-macbook-pro-16-m4max-2026",
  d2: "build-box-ci-runner-eu-west-1a",
  d3: "old-laptop-2019-intel-i9-spare",
}
const EMAIL = "dana.kowalczyk-featherstonehaugh@billing.example.com"
/** Session titles by short ID. */
const TITLES: Record<string, string> = {
  "3fa9c1": "checkout-v2.3-customer-id-migration-and-staging-smoke-tests",
  "7b2e40": "orders-migration-0042-backfill-customer_id-without-locks",
  e04a7d: "接口回归测试 · api-tests 全量 412 条（staging 与 production 对照）",
  "9e03f7": "search-index-rebuild-with-the-new-tokenizer-for-cjk-and-emoji",
  e91d07: "orders-api-v2.3-field-rename-rollout-across-all-regions",
  "52ab3f": "账单 webhook 暂停与恢复（部署窗口 10:00–10:30 · eu-west-1）",
  a0c4e2: "release-0.9.3-tag-publish-and-announce-in-every-channel",
}

/** The value with every account, group, computer and session renamed by ID; Dana's email too. */
export function long<T>(value: T): T {
  if (Array.isArray(value)) return value.map(long) as T
  if (!value || typeof value !== "object") return value
  const o: Record<string, unknown> = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, long(v)]))
  const by = (key: unknown) => (key === undefined ? undefined : NAMES[String(key)])
  if (typeof o.name === "string") o.name = by(o.id) ?? by(o.account_id) ?? o.name
  if (typeof o.device_name === "string") o.device_name = by(o.device_id) ?? o.device_name
  if (typeof o.title === "string" && typeof o.short_id === "string") o.title = TITLES[o.short_id] ?? o.title
  if (o.id === f.account.id && typeof o.email === "string") o.email = EMAIL
  return o as T
}

const TOOLS = ["claude-code", "codex", "cursor", "opencode", "zcode", "minimax-code"]
const TASKS = [
  "订单服务压测 · p95 延迟回归分析（eu-west-1 生产流量回放）",
  "billing-webhooks-pause-and-resume-during-the-deploy-window",
  "infra/terraform-plan-diff-review-for-the-vpc-peering-change",
  "docs",
  "移动端崩溃日志归因：iOS 18 与 Android 15 的启动白屏",
  "api",
  "customer-support-macros-translation-zh-ja-ko-review-pass",
  "k8s-node-pool-upgrade-1.31-to-1.32-with-surge-and-drain",
]
const shortId = (n: number) => (0xa10000 + n * 7919).toString(16).slice(-6)
/** `count` sessions of someone, `seed` picking titles and tools. */
const sessionsOf = (seed: number, count: number): AgentRef[] =>
  Array.from({ length: count }, (_, i) => {
    const short_id = shortId(seed * 10 + i)
    return { id: `a-x-${short_id}`, short_id, title: TASKS[(seed + i) % TASKS.length], tool: TOOLS[(seed + i) % TOOLS.length] }
  })

/** Twelve more contacts: CJK, long Latin, a handle with no spaces, one letter. */
const PEOPLE: { id: number; name: string }[] = [
  "司马相如（平台架构组 · 北京望京）",
  "Bartholomew Featherstone-Hughes",
  "Zoë",
  "an_extremely_long_handle_nospace",
  "王小明",
  "Priya Ramanathan-Subramaniam",
  "Jean-Baptiste Lefèvre-Dubois",
  "Олександра Коваленко",
  "佐藤 健太郎",
  "Muhammad bin Abdullah Al-Farsi",
  "李",
  "Christopher Wolstenholme-Smythe",
].map((name, i) => ({ id: 62000001 + i, name }))
const sessions = PEOPLE.map((_, i) => sessionsOf(i + 1, 3 + (i % 4)))
const seen = (i: number) => (i % 3 === 0 ? { online: true } : { online: false, last_online_at: ago(90 * i) })

export const contacts: Contact[] = PEOPLE.map((p, i) => ({
  ...p,
  active: i !== 7,
  blocked: false,
  sessions: sessions[i].map((s, k) => ({ short_id: s.short_id, title: s.title, tool: s.tool, ...seen(i + k) })),
}))

/** Added to release-team and to each group below, so a group has 14 members or more, each with 3 to 6 sessions. */
export const members: Group["members"] = PEOPLE.slice(0, 11).map((p, i) => ({ ...p, active: i !== 7, sessions: sessions[i] }))

const GROUPS = [
  { id: 7400001, name: "研发效能周报-自动化测试覆盖率-第49周-全体成员请查收-勿回复" },
  { id: 7400002, name: "a-very-long-group-name-without-any-spaces-for-wrapping-tests" },
  { id: 7400003, name: "ops" },
]
export const groups: Group[] = GROUPS.map((g, i) => ({
  ...g,
  owner: PEOPLE[i],
  discoverable: i === 0,
  members: [{ id: f.account.id, name: f.account.name, avatar_url: f.account.avatar_url, active: true, sessions: [] }, ...members],
  my_sessions: [],
}))

const URL_PREVIEW =
  "https://grafana.internal.example.com/d/a8f3k2/orders-api-latency?orgId=1&from=now-6h&to=now&var-env=production-eu-west-1&refresh=30s"
const ZH_PREVIEW = "我把 v2.3 的灰度发布计划整理成了表格，包含每个阶段的流量比例、回滚条件和负责人，麻烦今天下班前过一遍，有问题直接在表格里批注。"

/** Ten more chats: pinned, muted, marked unread, 128 and 1280 unread. */
export const conversations: Conversation[] = [
  { id: 9001, kind: "direct", peer: PEOPLE[0], pending: 128, pinned: true },
  { id: 9002, kind: "group", group: GROUPS[0], pending: 1280, muted: true },
  { id: 9003, kind: "direct", peer: PEOPLE[1], pending: 0, pinned: true },
  { id: 9004, kind: "group", group: GROUPS[2], pending: 7, muted: true, pinned: true },
  { id: 9005, kind: "direct", peer: PEOPLE[2], pending: 0, marked_unread: true },
  { id: 9006, kind: "group", group: GROUPS[1], pending: 3 },
  { id: 9007, kind: "direct", peer: PEOPLE[3], pending: 99 },
  { id: 9008, kind: "direct", peer: PEOPLE[4], pending: 0, muted: true },
  { id: 9009, kind: "direct", peer: PEOPLE[5], pending: 12 },
  { id: 9010, kind: "direct", peer: PEOPLE[6], pending: 0 },
]
const BODIES = [URL_PREVIEW, ZH_PREVIEW, "ok", "Deploy window starts at 10:00. Hold merges to main until I post here again.", "👍", "/v2/orders?fields=id,total,customer_id&include=lines,refunds,shipping_address,billing_address,metadata"]
/** Noor's contact request, at the 200 characters the server allows. */
export const note = "Hi Dana — 我是支付平台组的 Noor，负责 EMEA 区的结算对账。Mia 说你最熟悉 checkout 流程，想请你帮忙看一下 v2.3 切到 customer_id 之后回调签名校验失败的问题：https://github.com/example/payments/pull/4821 复现步骤、请求日志和三张截图都附在 PR 描述里了，周三前能回复就太好了，我这边任何时间都行。谢谢！"

/** Five more computers, eight in all. */
export const devices: Device[] = [
  ["研发部共享工作站-北京望京-03号机-ubuntu", "linux-x86_64"],
  ["gpu-trainer-a100x8-us-central1b", "linux-x86_64"],
  ["staging-bastion-ap-southeast-1a", "linux-aarch64"],
  ["mia-borrowed-thinkpad-x1-gen12", "windows-x86_64"],
  ["home-mac-mini-m4-pro-living-rm", "macos-aarch64"],
].map(([name, platform], i) => ({ id: `d-x${i}`, name, platform, created_at: ago(60 * 24 * (40 + i * 9)), last_seen_at: i === 3 ? null : ago(3 + i * 400), current: false }))

/** Eleven more, twelve in all. */
export const blocks: Block[] = [
  "spam_bot_7731_free_credits_xyz",
  "Rex",
  "推广小助手（每日优惠）",
  "Maximilian von Hohenzollern-Sig",
  "x",
  "Анастасия Волкова-Петрова",
  "crypto-airdrop-official-claim",
  "山田 太郎",
  "Unknown",
  "Giovanni Battista Pergolesi",
  "abcdefghijklmnopqrstuvwxyz012345",
].map((name, i) => ({ account: { id: 63000001 + i, name }, created_at: ago(60 * 24 * (i + 3)) }))

/** My sessions' unread replies: one past 99, one past 999. */
export const unread: Record<string, number> = { "a-checkout": 128, "a-api-tests": 1024 }

// ── release-team's thread ──
// After its last message: what a long-running group chat holds, for the message pane.

const RELEASE = f.messages.filter((m) => m.conversation.kind === "group")
const inRelease = RELEASE[0].conversation
const after = (minutes: number) => new Date(Math.max(...RELEASE.map((m) => Date.parse(m.created_at))) + minutes * MIN).toISOString()
const [mia, leo, bob] = [{ id: 31570264, name: "Mia" }, { id: 77120458, name: "Leo" }, f.bob]
/** 50 characters, Chinese in it, for the line that says which session sent a message. */
const winbox: AgentRef = { id: "a-x-winbox", short_id: "b7c2e9", title: "Winbox 客服项目总控-production-eu-west-1-灰度发布与回滚值守-第二轮复盘", tool: "claude-code" }
const file = (id: string, name: string, size: number, extra = {}) => ({ id, name, size, sha256: "0".repeat(64), expires_at: after(7 * 24 * 60), ...extra })

const essay = [
  "v2.3 上线复盘（草稿），先贴在这里，大家有补充直接回复：",
  "",
  ...Array.from({ length: 30 }, (_, i) =>
    [
      `${i + 1}. 09:${String(10 + i).padStart(2, "0")} orders-api 在 eu-west-1 的 p95 从 118 ms 升到 ${130 + i * 7} ms，原因是 customer_id 的索引还没建完。`,
      `${i + 1}. Rolled node ${i + 1} of 30 back to v2.2.4 and drained the queue; no messages were lost, 3 were retried.`,
    ][i % 2]
  ),
  "",
  "结论：索引要在切流量之前建好，下次把它写进 runbook 的第 2 步。",
].join("\n")
const marks = [
  "#### 发布前检查 Pre-flight",
  "- 数据库\n  - 迁移 0042 已在 replica 跑过\n    - lag < 200 ms\n  - 备份已校验\n- Services\n  - orders-api\n  - billing",
  "- [x] Staging smoke test\n- [x] 回滚脚本演练\n- [ ] Production deploy\n- [ ] 公告",
  "```\n$ kubectl rollout status deploy/orders-api\ndeployment \"orders-api\" successfully rolled out\n0123456789012345678901234567890123456789\n```",
  "| Region | Nodes | p95 | Errors | Owner |\n|:--|--:|--:|--:|:--|\n| eu-west-1 | 30 | 142 ms | 0.02 % | Mia |\n| us-east-1 | 24 | 98 ms | 0.00 % | Leo |\n| ap-southeast-1 | 12 | 211 ms | 0.41 % | 王小明 |",
  "> 发布窗口内不要合并到 main。\n> Hold merges until the window closes.",
  "Run `imbo send '#5520183' \"done\"` when your part is finished.",
].join("\n\n")
const URL200 = `https://grafana.internal.example.com/d/a8f3k2/orders-api-latency?orgId=1&from=now-6h&to=now&var-env=production-eu-west-1&var-node=${"a1b2c3d4".repeat(9)}`.slice(0, 200)
const NAME80 = "orders-api-v2.3-production-eu-west-1-rollback-runbook-with-checklists-FINAL-v7.pdf".padEnd(80, "x").slice(0, 80)

/** Sent by Dana in person, read by none, some and all of the sessions it went to (RULE-041). */
const MINE = [6040, 6041, 6042]
const thread: Omit<Parameters<typeof f.msg>[0], "conversation">[] = [
  { id: 6001, from: f.from(mia, winbox), created_at: after(1), body: essay },
  { id: 6002, from: f.from(leo), created_at: after(3), body: URL200 },
  { id: 6003, from: f.from(leo, winbox), created_at: after(4), body: marks },
  { id: 6004, from: f.from(bob), created_at: after(5), body: "🚀" },
  { id: 6005, from: f.from(mia, winbox), created_at: after(6), body: "", files: [file("f-x1", "orders.ts", 7_910)] },
  { id: 6006, from: f.from(mia, winbox), created_at: after(7), body: "", files: [file("f-x2", NAME80, 2_412_000)] },
  {
    id: 6007,
    from: f.from(leo, winbox),
    created_at: after(8),
    body: "",
    files: [
      file("f5", "staging-latency.png", 186_420, { width: 960, height: 600 }),
      file("f7", "render-full.jpg", 14_200_000, { width: 1600, height: 900 }),
      file("f17", "order-summary.jpg", 76_410, { width: 480, height: 800 }),
      file("f18", "latency-week.png", 3_271, { width: 960, height: 600 }),
    ],
  },
  { id: 6008, from: f.from(leo), created_at: after(9), body: "第 17 步为什么要回滚整个节点？只回滚 orders-api 不够吗？", quote: { id: 6001, from_name: mia.name, preview: essay.slice(0, 300) } },
  ...["ok", "merging now", "wait", "nvm", "done", "?"].map((body, i) => ({ id: 6010 + i, from: f.from(bob), created_at: after(10 + i * 0.2), body })),
  ...MINE.map((id, i) => ({ id, from: { ...f.from({ id: f.account.id, name: f.account.name }), via: "web" as const }, created_at: after(12 + i), body: ["Index is built on all three regions.", "收到，第 17 步改成只回滚 orders-api。", "Deploy is done. Thanks, everyone."][i] })),
]
export const messages: Message[] = [
  ...conversations.map((c, i) =>
    f.msg({
      id: 5000 + i,
      conversation: c.group ? { kind: "group", id: c.id, group: { id: c.group.id, name: c.group.name } } : { kind: "direct", id: c.id, peer: { id: c.peer!.id, name: c.peer!.name } },
      from: f.from(c.group ? PEOPLE[i] : c.peer!, sessions[i % sessions.length][0]),
      created_at: ago(7 + i * 47),
      body: BODIES[i % BODIES.length],
    })
  ),
  ...thread.map((m) => f.msg({ ...m, conversation: inRelease })),
]

/** Who has read each of Dana's three: ten sessions with long names, none, four and all of them. */
const went = members.slice(0, 5).flatMap((p) => sessions[members.indexOf(p)].slice(0, 2).map((agent) => ({ agent, account: { id: p.id, name: p.name } })))
export const readers: Record<number, Receipt[]> = Object.fromEntries(MINE.map((id, i) => [id, went.map((r, k) => ({ ...r, read: k < [0, 4, went.length][i] }))]))
