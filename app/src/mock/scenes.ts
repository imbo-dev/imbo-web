import { startPick } from "@/chat/message"
import { HOMES } from "@/assistants/homes"
import type { Conversation, Helper } from "@/data/contract"
import { hostile } from "./hostile"
import { attach, dataOf, forwardTo, getState, openDraft, replyTo, send, subscribe, type ThreadKey } from "@/data/store"
import { hear } from "@/data/online"
import { setLanguage, t } from "@/i18n"
import { fillIn } from "@/ui/frame"
import { getUi, openSheet, setUi, showBeside, toggleMenu } from "@/ui/state"
import { addHelper, asksIn, begun, finish, ties } from "./helpers"
import { dot, dot2, duet, grok, half, joined, LONG_NAME, says } from "./mates"
import { OFFERS, runs } from "./models"
import { ASKS, at, DEVICES, PEOPLE, PLACES, ref, TOPIC, type World } from "./world"

// The prototype's scenes (prototype/flows/0-scenes.js) under the same names: `path` is where one is, `before` what the
// world is like, `after` what has been done on the page once its lists are there.
type Scene = { path: string; before?: (w: World) => void; after?: (w: World) => unknown }

const G = "/groups/7042118", CANARY = `${G}/103`, canary: ThreadKey = "c:103"
const message = (w: World, n: number) => w.messages.find((m) => m.id === w.nr(n))!
const topic = (w: World) => {
  w.chats.push(w.talk(TOPIC))
  message(w, 5).topic = w.card(TOPIC)
}
const closed = (w: World) => {
  topic(w)
  const c = w.chats.find((x) => x.id === TOPIC.id)!, body = "旧字段 `user_id` 留到 12 月 30 日再停。网页端 3 处已经换完；iOS 还有 2 处，要等审核。", root = message(w, 5)
  const home = w.chats.find((x) => x.id === 103)!, m = { ...message(w, 7), id: 1999, body, created_at: at("14:08"), mentions: [], receipts: undefined, quote: undefined, closes: { id: TOPIC.id, title: TOPIC.title } }
  w.messages.push(m)
  Object.assign(home, { last: m, read_up_to: m.id, unread: 0 })
  Object.assign(c, { state: "closed", closed: { by: ref("me"), at: at("14:08"), message_id: m.id, body } })
  root.topic!.state = "closed"
}
const asks = (id: "a1" | "a2") => (w: World) => {
  w.asks.push({ ...ASKS[id] })
  Object.assign(w.agents.find((a) => a.id === "coupon")!, { state: undefined, doing: undefined })
}
/** Allowed here, and its tool asks the same in its own window all the same. */
const asksThere = (id: "a1" | "a2") => (w: World) => {
  asks(id)(w)
  const over = w.asks.at(-1)!.asked_at
  Object.assign(w.asks.at(-1)!, { answered_at: over, allow: true, by: "app" })
  Object.assign(w.agents.find((a) => a.id === "coupon")!, { state: "stuck", stuck_on: "other", state_at: over })
}
const jobAsks = (w: World) => {
  const j = w.jobs.find((x) => x.id === "j1")!
  Object.assign(j, { state: "waiting", question: { n: 1, about: "production", asked_at: at("14:06") }, due_at: new Date(Date.parse(at("14:06")) + 86_400_000).toISOString() })
  Object.assign(j.content, { question: "修好了，9 条测试都过。要现在发到线上吗？", command: "pnpm deploy --prod pay-gateway@2.3.2" })
  j.questions = [{ n: 1, about: "production", asked_at: at("14:06"), content: { text: "修好了，9 条测试都过。要现在发到线上吗？", command: "pnpm deploy --prod pay-gateway@2.3.2" } }]
}
/** The session a job is with: my list has it, closed since or not. */
const did = (id: string, online = false) => (w: World) => {
  const { session: x, program } = w.jobs.find((j) => j.id === id)!, p = w.programs.find((p) => p.id === program.id)!
  w.agents.push({ ...w.agents[0], id: x!.agent_id, session_id: x!.agent_id, short_id: id, title: x!.title, tool: p.tool, online, state: undefined, doing: undefined, wakeable: true, unread: 0, last: undefined, device_id: p.computer!.id, device_name: p.computer!.name })
}
/** Its tool asks on a card in the session. */
const jobOnCard = (w: World) => {
  did("j1", true)(w)
  const j = w.jobs.find((x) => x.id === "j1")!, asked_at = at("14:06"), content = { command: "pnpm deploy --prod pay-gateway@2.3.2" }
  Object.assign(j, { state: "waiting", question: { n: 1, about: "computer", asked_at, ask_id: "a3" }, due_at: new Date(Date.parse(asked_at) + 86_400_000).toISOString() })
  Object.assign(j.content, content)
  j.questions = [{ n: 1, about: "computer", asked_at, content }]
  w.asks.push({ id: "a3", agent_id: j.session!.agent_id, about: "command", content, partial: false, asked_at })
}
/** Closed; saying something to it opens it. */
const shut = (id: string) => (w: World) => void Object.assign(w.agents.find((x) => x.id === id)!, { online: false, state: undefined, wakeable: true })
/** Said something to while it was closed, and its computer couldn't open it. */
const missed = (id: string, body: string) => (w: World) => {
  shut(id)(w)
  const x = w.agents.find((x) => x.id === id)!, created_at = at("14:07")
  Object.assign(x, { unread: 0, last: undefined, last_message_at: created_at, wake: { state: "failed", detail: "It didn't come online within 30 seconds.", at: created_at } })
  w.messages.push({ ...message(w, 37), id: 1999, body, created_at, to: w.slim(x), receipts: { read: 0, total: 1 } })
}
const lose = (id: string) => (w: World) => {
  w.lost.push(id)
  for (const a of w.agents) if (a.device_id === id) Object.assign(a, { online: false, state: undefined, doing: undefined, wakeable: false })
  for (const p of w.programs) if (p.computer?.id === id) p.computer.online = false
}
/** As under the pointer. */
const showTools = (id: number) => void document.head.append(Object.assign(document.createElement("style"), { textContent: `[data-msg="${id}"] .tools { opacity: 1 !important; }` }))
/** Selects these words in the sheet to select in, once it is there. */
function select(words: string) {
  const el = document.querySelector(".part-t")
  if (!el) return void requestAnimationFrame(() => select(words))
  const all = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let n; (n = all.nextNode() as Text | null); ) {
    const i = n.data.indexOf(words)
    if (i >= 0) getSelection()!.setBaseAndExtent(n, i, n, i + words.length)
  }
}
const passOn = (w: World) => void forwardTo([7, 8, 9].map(w.nr), "这三条你先看看", [{ to: String(PEOPLE.lin.id) }], ["fwd-1"])
/** Sixty sessions with long names, two hundred members, eighty channels, five hundred messages. */
const heavy = (w: World) => {
  const names = ["修复 checkout 在 Safari 17.4 上偶发的双重提交（带重试队列与幂等键）", "Migrate the billing reconciliation job from cron to a queue with exactly-once semantics", "整理 2024—2026 年所有退款相关的客服工单并归类", "a", "🚀 发版前最后一轮回归 regression sweep for the 2.4 release candidate build"]
  for (let i = 0; i < 40; i++) w.agents.push({ ...w.agents[i % 20], id: `h${i}`, session_id: `h${i}`, short_id: `h${String(i).padStart(3, "0")}`, title: `${names[i % 5]} ${i}`, avatar: `a${String(i * 3 + 1).padStart(3, "0")}`, unread: i % 7 ? 0 : 120, project: { key: `heavy-${i % 9}`, name: ["monorepo-with-a-really-long-directory-name", "支付网关与对账平台（第二代）", "x"][i % 3] + (i % 9) } })
  const g = w.groups[0]
  g.name = "跨团队的发版协调与事故响应小组（含外包、法务和客服同学）Release & Incident"
  for (let i = 0; i < 196; i++) g.members.push({ id: 60000000 + i, name: i % 3 ? `成员 ${i}` : `Alexandria Papadopoulos-Montgomery ${i}`, active: true, role: "member", sessions: [] })
  for (let i = 0; i < 74; i++) w.chats.push({ ...w.chats[4], id: 5000 + i, to: `#${g.id}/${5000 + i}`, name: i % 4 ? `频道 ${i}` : `incident-2026-12-${i}-checkout-latency-postmortem`, section: [undefined, 1, 2][i % 3], unread: i % 5 ? 0 : 1300, at: i % 10 ? 0 : 104, last: undefined, read_up_to: 0 })
  const long = "这一段很长，用来看气泡在真实内容下的样子：里面有 `代码`、**重点**、一个很长的网址 https://example.com/a/really/long/path/that/should/wrap?with=a&lot=of&query=parameters&and=more ，还有 averyveryverylongidentifierwithoutanybreaksthatmusthaveitswaysomehowinsidethebubble。"
  const c = w.chats.find((x) => x.id === 103)!, some = w.messages.filter((m) => m.conversation.id === 103)
  for (let i = 0; i < 300; i++) w.messages.push({ ...some[i % some.length], id: 3000 + i, body: i % 3 ? some[i % some.length].body : long.repeat((i % 4) + 1), created_at: new Date(Date.parse(at("14:07")) + i).toISOString(), quote: undefined, topic: undefined, receipts: undefined })
  Object.assign(c, { last: w.messages.at(-1), unread: 240, read_up_to: 3059 })
}
/** Any scene with the longest names there can be, each still its own (`&worst`). */
function worst(w: World) {
  const to = new Map<string, string>(), all = <T,>(list: T[], name: (x: T) => string | undefined, long: (n: string, i: number) => string) => list.forEach((x, i) => name(x) && to.set(name(x)!, long(name(x)!, i)))
  const cut = (text: string, most: number) => [...text].slice(0, most).join("")
  all(Object.values(PEOPLE), (p) => p.name, (n, i) => cut(i % 2 ? `Aleksandra Wiśniewska-Kowalczyk ${n}` : `阿依古丽买买提江吐尔逊娜依古丽热合曼阿布都热依木${n}迪丽拜尔`, 32).replace(/.$/, String(i)))
  all(DEVICES, (d) => d.name, (n, i) => (i ? `MacBook Pro 16 英寸（公司发的备用机）${n}` : `MacBook Pro 16 英寸（公司发的那台）${n}`))
  all(PLACES, (p) => p.name, (n) => `northwind-storefront-checkout-address-${n}`)
  for (const h of w.helpers) h.title = [...`${h.title} 行程报销对账杂事 personal-assistant-for-travel-and-reimbursement `.repeat(2)].slice(0, 60).join("")
  all(w.agents, (a) => a.title, (n) => cut(`修复 checkout 在 Safari 17.4 上偶发的双重提交，带重试队列与幂等键，顺便把老浏览器上的表单校验也统一掉：${n} `.repeat(4), 200))
  all(w.groups, (g) => g.name, (n) => cut(`跨团队的发版协调与事故响应小组（含外包、法务和客服同学）Release & Incident ${n}`, 64))
  all(w.programs, (p) => p.name, (n) => cut(`${n} incident-response-and-billing-watcher`, 40))
  all(Object.values(OFFERS).flat(), (m) => m.name, (n) => `anthropic/claude-${n}-20261120-extended-thinking-preview`)
  all(w.chats, (c) => (c.kind === "channel" ? c.name : undefined), (n) => cut(`incident-2026-12-checkout-latency-postmortem-${n}`, 40))
  for (const { content } of w.jobs) if (content.question) content.question += "先回答再动手：".repeat(60)
  for (const { content } of [...w.asks, ...w.jobs]) if (content.command) content.command += ` --only ${Array.from({ length: 40 }, (_, i) => `t${i + 10}.test.ts`).join(" ")}`
  const seen = new Set<object>(), walk = (x: unknown) => {
    if (!x || typeof x !== "object" || seen.has(x)) return
    seen.add(x)
    for (const [k, v] of Object.entries(x)) {
      if (typeof v !== "string") walk(v)
      else if (["name", "title", "device_name", "from_name"].includes(k)) (x as Record<string, unknown>)[k] = to.get(v) ?? v
    }
  }
  ;[w, PEOPLE, DEVICES, PLACES, OFFERS].forEach(walk)
}
const linkOf = (id: number, group: number, by: "me" | "zhou", left: number, joined: number, note?: string) => {
  const code = by === "me" ? "7Qk2mX4p" : "Vb93tLw6"
  return { id, group, code, url: `https://imbo.dev/i/${code}`, by: ref(by), joined, note, created_at: at("昨天 10:00"), expires_at: new Date(Date.now() + left * 86_400_000).toISOString() }
}
const set = (...part: string[]) => ["/settings", ...part].join("/")

/** What is only code stands without a bubble: these alone are in the chat with a session. `re`: which of them it answers. */
const block = (name: string, ...lines: string[]) => [`\`\`\`${name}`, ...lines, "```"].join("\n")
const HERO = block("tsx ProductHero.tsx", "<Image", "  src={cover}", '  sizes="(max-width: 640px) 100vw, 640px"', "  priority", "/>"), SEED = block("ts seed.ts", 'const order = { customer_id: "c_208", total: 86.5 }')
const ORDER = block("diff orders.ts", "  type Order = {", "-   user_id: string", "+   customer_id: string", "    total: number", "  }"), DUMP = block("sh", "pg_dump shop_staging \\", "  --table orders > orders.sql")
const LONG = block("ts refund.ts", "export async function backfill(day: string) {", "  const rows = await bank.refunds(day)", "  const ours = await db.refunds.on(day)", "  const late = rows.filter((r) => !ours.has(r.no))", "  for (const r of late) {", "    await db.refunds.update({", "      no: r.no,", '      state: "done",', "      paidAt: r.at,", '      source: "bank",', "    })", '    await audit.log("refund.backfill", r.no)', "  }", "  return { day, fixed: late.length }", "}", "", 'await backfill("2026-12-21")', 'await backfill("2026-12-22")')
const bare = (...list: [from: "me" | "it", time: string, body: string, re?: number][]): Scene => ({
  path: "/sessions/checkout",
  before: (w) => {
    const its = w.messages.filter((m) => [m.from.agent?.id, m.to?.id].includes("checkout") && m.conversation.kind === "direct"), of = (from: string) => its.find((m) => !m.from.agent === (from === "me"))!
    const now = list.map(([from, time, body], i) => ({ ...of(from), id: 1900 + i, body, created_at: at(time), files: [], mentions: [], quote: undefined, receipts: from === "me" ? { read: 1, total: 1 } : undefined }) as World["messages"][number])
    for (const [i, [, , , re]] of list.entries()) if (re !== undefined) now[i].quote = { id: now[re].id, from_name: list[re][0] === "me" ? PEOPLE.me.name : "结账页改版", preview: now[re].body.replaceAll("\n", " ").slice(0, 80) }
    w.messages = [...w.messages.filter((m) => !its.includes(m)), ...now]
  },
})

/** A new account: nobody and nothing yet. */
function fresh(w: World) {
  w.chats = []
  w.groups = []
  w.requests = []
  w.agents = []
  w.contacts = []
  localStorage.removeItem("imbo.page")
}

// Who a channel is for (prototype/flows/0-scenes-seen.js): I own the first group, and am one of many in the other.
const BUDGET = 109, DEAL = 114, budget = `${G}/${BUDGET}`, PAY = "/groups/5530276"
type Line = [who: "lin" | "zhou" | "sasha" | "m42", time: string, body: string]
const lines = (w: World, c: Conversation, from: number, ...all: Line[]) => {
  const conversation = { kind: "channel" as const, id: c.id, name: c.name, group: { id: c.group!, name: w.groups.find((g) => g.id === c.group)!.name } }
  for (const [i, [who, time, body]] of all.entries()) {
    const its = w.agents.find((a) => a.id === who), p = PEOPLE[its ? "me" : (who as "lin")]
    w.messages.push({ ...message(w, 7), id: from + i, from: { account_id: p.id, name: p.name, agent: its && w.slim(its), via: its ? undefined : "desktop" }, from_me: false, conversation, body, created_at: at(time), files: [], mentions: [], quote: undefined, topic: undefined, receipts: its && { read: 1, total: 1 } })
  }
  Object.assign(c, { last: w.messages.at(-1), read_up_to: from + all.length - 1 })
}
const withBudget = (w: World) => {
  const like = w.chats.findIndex((c) => c.id === 103), c: Conversation = { ...w.chats[like], id: BUDGET, to: `#7042118/${BUDGET}`, name: "预算", about: "这一版的机器和外包花了多少", unread: 0, at: 0, viewers: [PEOPLE.lin.id], listening: w.heard(7042118).filter((x) => x.id === "m42" || x.title === "billing").map((x) => x.id) }
  w.chats.splice(like + 1, 0, c)
  lines(w, c, 1801, ["lin", "13:40", "外包这一版一共报了 4.6 万，比上一版多 8 千，多在回调重做。"], ["m42", "13:46", "临时库多开了 6 天，加起来 1,140 元。迁移跑完就能关。"], ["zhou", "13:52", "临时库我今晚关。外包那笔等验收完再付。"])
}
const withDeal = (w: World) => {
  const c: Conversation = { ...w.chats.find((c) => c.id === 113)!, id: DEAL, to: `#5530276/${DEAL}`, name: "合同", about: "条款和付款节点", unread: 0, at: 0, viewers: [PEOPLE.sasha.id, PEOPLE.me.id], listening: w.heard(5530276).filter((x) => x.title === "billing").map((x) => x.id) }
  w.chats.push(c)
  lines(w, c, 1811, ["lin", "11:12", "付款分三笔：签约三成，联调通过四成，上线三成。"], ["sasha", "11:18", "Works for us. Could the second one be tied to the callback suite passing?"], ["lin", "11:30", "可以，我把这条写进附件二。"], ["lin", "11:31", ""])
  Object.assign(w.messages.at(-1)!, { event: { kind: "pulled", by: { account: PEOPLE.lin.id, name: PEOPLE.lin.name }, accounts: [{ account: PEOPLE.me.id, name: PEOPLE.me.name }], sessions: [], seen: "added" } })
}
/** Someone takes me out of it while I am looking. */
const outOfDeal = (w: World) => {
  w.chats.find((c) => c.id === DEAL)!.viewers = [PEOPLE.sasha.id]
  w.shown.push({ conversation: DEAL, before: 1900, visible: false })
  w.tell("messages")
  w.tell("channels", undefined, 5530276)
}
// Assistants (prototype/flows/9-dot*.js).
/** Allowed or not at once, as hands would. */
const answered = (path: string, allow: boolean): Scene => ({ path: `/allow/${path}`, before: asksIn(path), after: () => press(allow ? t("Allow") : t("Don't allow")) })
/** On its way to being connected: how many steps it has got, and what was done about it here. */
const tying = (path: string, step: 1 | 2 | 3, { sent, said, offer, ...more }: Partial<Helper["assistant"]> & Parameters<typeof ties>[1] = {}, after?: Scene["after"]): Scene => ({
  path: `/connect/${path}`,
  before: (w) => {
    if (step > 1 || sent) begun(w, HOMES.find((h) => h.path === path)!.tool, step, more)
    ties(w, { sent, said, offer })
  },
  after,
})
/** Beside another session on a wide window, in the list on a phone. */
const among = (before: Scene["before"], after?: Scene["after"]): Scene => ({ path: innerWidth < 700 ? "/sessions" : "/sessions/lcp", before, after })
const withMate = (id: string, before: Scene["before"], after?: Scene["after"]): Scene => ({ path: `/sessions/${id}`, before, after })
/** Its details, beside its chat or over it. */
const about = (id: string, before: Scene["before"], after?: Scene["after"]): Scene => ({ path: `/sessions/${id}${innerWidth < 700 ? "/info" : ""}`, before, after: (w) => (innerWidth < 700 || showBeside("info", `a:${id}`), after?.(w)) })
/** What is typed to look for something, over the chats on a phone. */
const looking = (q: string, before?: Scene["before"]): Scene => ({ path: innerWidth < 700 ? "/chats" : "/sessions", before, after: () => setUi({ palette: q }) })
const some = { asks: "some" as const, projects: [{ device: "mbp", key: "mbp:~/code/storefront" }] }
/** What is pasted in the last step of Grok Bot, as it is typed. */
const pasting = (url: string, key: string) => async () => {
  for (const [name, value] of Object.entries({ url, key })) {
    const find = () => document.querySelector<HTMLInputElement>(`.tie-h [name=${name}]`)
    while (!find()) await new Promise(requestAnimationFrame)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(find(), value)
    find()!.dispatchEvent(new Event("input", { bubbles: true }))
  }
}
const HOOK = "https://api2.cursor.sh/automations/webhook/7f3a91c2", HOOK_KEY = "whk_7f3a91c2d8"
const crowd = (w: World) => ["许知远", "Marcus Lindqvist", "顾南", "沈一帆", "Aiko Tanaka", "程砚秋", "罗祎", "Priya Raman", "梁思成的小号", "唐果", "Oluwaseun Adeyemi", "叶子", "韩松", "Zoë Fournier", "苏木"].forEach((name, i) => w.groups[0].members.push({ id: 30000000 + i * 7919, name, active: true, role: "member", sessions: [] }))
/** As hands would: presses what has this name, one after another, each once it is there. */
async function press(...names: string[]) {
  for (const name of names) {
    const find = () => (getUi().sheet && !document.querySelector("[role=dialog]") ? undefined : [...(document.querySelector("[role=dialog]") ?? document).querySelectorAll<HTMLElement>("button")].findLast((x) => !x.closest("[inert]") && (name === "who" ? x.matches(".is-who") : [x.ariaLabel, x.textContent, x.querySelector("b")?.textContent].includes(name))))
    while (!find()) await new Promise(requestAnimationFrame)
    find()!.click()
    await new Promise((r) => setTimeout(r, 60))
  }
}
const SOME = () => t("Selected members")
/** A new channel that has its name. */
const adding = (...names: (string | (() => string))[]) => () => {
  openSheet({ name: "channel", group: 7042118, section: 1 })
  const field = () => document.querySelector<HTMLInputElement>("[role=dialog] .ch-name input")
  const write = () => {
    if (!field()) return void requestAnimationFrame(write)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), "预算")
    field()!.dispatchEvent(new Event("input", { bubbles: true }))
    void press(...names.map((x) => (typeof x === "string" ? x : x())))
  }
  write()
}
const seeing = (...names: (string | (() => string))[]): Scene => ({ path: budget, before: withBudget, after: () => (openSheet({ name: "channel", group: 7042118, id: BUDGET, seen: "alone" }), void press(...names.map((x) => (typeof x === "string" ? x : x())))) })
/** What a session of mine runs on, with the panel that changes it open: beside its key, or in a sheet. `picked`: what is pressed in it. */
const model = (id: string, before?: (w: World) => void, ...picked: (() => string)[]): Scene => ({
  path: `/sessions/${id}`,
  before,
  after: () => {
    if (innerWidth < 700) openSheet({ name: "model", agent: id })
    else toggleMenu(`model:${id}`)
    void press(...picked.map((x) => x()))
  },
})
const runsOn = (id: string, ...on: [model: string, effort?: string]) => (w: World) => {
  const a = w.agents.find((x) => x.id === id)!
  a.model = runs(a.tool, on)
}
/** A new session with its form as it stands once these were pressed. */
const newSession = (...picked: (() => string)[]) => {
  openSheet({ name: "new-session", device: "mini", project: { key: "mini:~/work/pay-gateway", name: "pay-gateway" } })
  setTimeout(() => void press(...picked.map((x) => x())), 400)
}

const SCENES: Record<string, Scene> = {
  main: { path: CANARY },
  daily: { path: `${G}/101` },
  "dm-note": { path: "/chats/133" },
  "p-dm-note": { path: "/chats/134" },
  dm: { path: "/chats/131" },
  channel: { path: CANARY, after: () => openSheet({ name: "channel", group: 7042118 }) },
  topics: { path: `${G}/104`, after: () => setUi({ side: "topics" }) },
  stuck: { path: "/sessions/cert", after: () => setUi({ info: true }) },
  ask: { path: "/sessions/coupon", before: asks("a1") },
  "ask-edit": { path: "/sessions/coupon", before: asks("a2") },
  "ask-again": { path: "/sessions/coupon", before: asksThere("a1") },
  "ask-again-small": { path: "/sessions/coupon", before: asksThere("a2") },
  "p-ask-again": { path: "/sessions/coupon", before: asksThere("a2") },
  long: { path: "/sessions/p95" },
  at: { path: CANARY, before: () => keepLater(canary, "@") },
  compose: {
    path: CANARY,
    before: () => keepLater(canary, "@billing 先恢复回调，数据在附件里。"),
    after: (w) => (replyTo(canary, message(w, 10)), attach(canary, [new File(["x".repeat(2150)], "灰度观察-1408.md"), new File(["x".repeat(38000)], "错误率.csv")])),
  },
  "bare-quote": bare(["me", "14:01", "头图那段改成什么样了？直接贴代码。"], ["it", "14:02", HERO, 0], ["me", "14:06", SEED, 1]),
  "bare-two": bare(["me", "14:01", "字段改名那处，和导表的命令，都贴给我。"], ["it", "14:02", ORDER], ["it", "14:02", DUMP], ["me", "14:06", SEED], ["me", "14:07", block("sh", "pnpm test orders")]),
  "bare-mix": bare(["me", "14:01", "把字段改名那处贴给我。"], ["it", "14:02", `只有这一处，旧名字周五停用：\n${ORDER}`], ["me", "14:06", `照这个补一条数据：\n${SEED}`]),
  "bare-words": bare(
    ["it", "13:40", "Look at ImboTextModule.swift for the reason"],
    ["me", "13:41", "看一下 ImboTextModule.swift 里怎么量的，再说别的"],
    ["it", "13:42", "Rename configuration_management first"],
    ["me", "13:43", "I pushed the authentication middleware to staging"],
    ["it", "13:44", "Deployment finished without problems, take a look"],
    ["me", "13:45", "把 notifications_enabled 改成 true 再试一次看看"],
    ["it", "13:46", "The internationalization work is done, please review it when you can"],
    ["me", "13:47", "orders-api 的 idempotency_key_expiration_seconds 改成 600 就行了"],
    ["it", "13:50", "改这两个：\n\n- 先改 notifications_enabled 这一项\n- 再改 idempotency_key_expiration_seconds，改完重启"],
    ["me", "13:51", "引用的那句先不管，authentication 那段再看一遍就好", 7],
    ["me", "13:52", "嗯", 0],
    ["it", "13:53", "好", 11],
  ),
  "bare-mine": bare(["me", "13:36", "结账页这次改六件事，按顺序来，做完一件跟我说一声。\n\n第一件，地址一步填完。现在分三步：先选省市，再填街道，最后填电话。能从账号里带出来的就带出来，带不出来的放在同一页，填错了在那一格底下说，别弹窗。\n\n第二件，优惠券。能用的排前面，不能用的收起来，写清为什么不能用。两张满减只算大的那张，运费券可以一起用。\n\n第三件，付款按钮。金额写在按钮上，点下去以后按钮变成「正在付款」，这时再点不会扣第二次。网断了要说清钱扣没扣。\n\n第四件，发票。默认开电子发票，抬头记住上一次的，换抬头不用回到上一页。公司抬头要填税号，格式不对当场说哪里不对。\n\n第五件，订单备注。最多 200 字，写到 180 字开始提醒，商家看得到，客服也看得到。\n\n第六件，付完款那一页。写清哪天发货，下面放「看订单」和「接着逛」，别再放广告。\n\n六件都做完，在预发上走一遍：新账号一次，老账号一次，没有地址的一次。截图发到「回调补发」那个频道，林晚会看。"]),
  "bare-long": bare(["me", "14:01", "补记那段写成什么样？直接贴代码。"], ["it", "14:04", LONG], ["me", "14:06", "可以，先在预发跑。"]),
  image: { path: CANARY, after: (w) => setUi({ view: { files: message(w, 8).files, i: 0, at: { key: canary, id: message(w, 8).id } } }) },
  doc: { path: CANARY, after: (w) => setUi({ view: { files: message(w, 1).files, i: 0 } }) },
  offline: { path: "/sessions/refund", after: (w) => ((w.net = "busy"), send("a:refund", "refund", "顺便把上周的也对一遍。"), void setTimeout(() => ((w.net = "down"), hear(false), send("a:refund", "refund", "按银行时间补记。")), 500)) },
  topic: { path: `${CANARY}/143`, before: topic },
  wrap: { path: `${CANARY}/143`, before: topic, after: () => (setUi({ wrap: { id: 143, text: "" } }), void openDraft(143)) },
  "hover-topic": { path: `${CANARY}/143`, before: topic, after: (w) => showTools(w.nr(202)) },
  hover: { path: CANARY, after: (w) => showTools(w.nr(10)) },
  seen: { path: CANARY, after: (w) => toggleMenu(`seen:${w.nr(7)}`) },
  "topic-done": { path: `${CANARY}/143`, before: closed },
  "seen-add": { path: CANARY, after: adding("0042 号迁移") },
  "seen-add-some": { path: CANARY, after: adding("0042 号迁移", "who", SOME, "林晚", () => t("Done")) },
  "seen-all": { path: CANARY, after: adding("who") },
  "seen-pick": { path: CANARY, after: adding("who", SOME, "林晚", "陈一诺") },
  "seen-none": { path: CANARY, after: adding("who", SOME) },
  "seen-many": { path: CANARY, before: crowd, after: adding("who", SOME, "林晚", "Marcus Lindqvist", "梁思成的小号", "Oluwaseun Adeyemi") },
  "seen-edit": { path: budget, before: withBudget, after: () => openSheet({ name: "channel", group: 7042118, id: BUDGET }) },
  "seen-swap": seeing("林晚", "陈一诺"),
  "seen-open": seeing(() => t("Everyone in the group")),
  "seen-ch": { path: budget, before: withBudget, after: () => void (innerWidth < 700 && openSheet({ name: "hears", id: BUDGET })) },
  "seen-list": { path: innerWidth < 700 ? G : CANARY, before: withBudget },
  "seen-menu": { path: budget, before: withBudget, after: () => (innerWidth < 700 ? openSheet({ name: "channel-menu", id: BUDGET }) : toggleMenu("talk")) },
  "seen-set": { path: `${G}/settings/channels`, before: withBudget },
  "seen-admin": { path: `${G}/settings/members`, before: withBudget, after: () => void press(t("Manage {name}", { name: "周牧" }), t("Remove admin role")) },
  "seen-in": { path: innerWidth < 700 ? PAY : `${PAY}/112`, before: (w) => (withDeal(w), void (w.chats.at(-1)!.marked_unread = true)) },
  "seen-in-ch": { path: `${PAY}/${DEAL}`, before: withDeal },
  "seen-out": { path: `${PAY}/${DEAL}`, before: withDeal, after: outOfDeal },
  "seen-keep": { path: "/chats/141", after: () => (innerWidth < 700 ? (openSheet({ name: "channel-menu", id: 141 }), void press(t("Make it a channel"), t("Participants only"))) : (toggleMenu("keep"), void press(t("Participants only")))) },
  sessions: { path: "/sessions/lcp" },
  // One that can't be woken; on a phone, one that opens once something is said to it.
  closed: { path: innerWidth < 700 ? "/sessions/launch" : "/sessions/survey", before: shut("launch") },
  "closed-new": { path: "/sessions/alert" },
  "closed-fail": innerWidth < 700 ? { path: "/sessions/launch", before: missed("launch", "弱网下再跑一遍。") } : { path: "/sessions/refund", before: missed("refund", "先都记成退款，明天我再核一遍。") },
  "session-info": { path: "/sessions/checkout", after: () => setUi({ info: true, ending: "checkout" }) },
  new: { path: CANARY, after: () => openSheet({ name: "new-session", device: "mini", project: { key: "mini:~/work/pay-gateway", name: "pay-gateway" } }) },
  model: model(innerWidth < 700 ? "refund" : "lcp"),
  "model-codex": model("p95"),
  "model-many": model("cert"),
  "model-plain": model("i18n"),
  "d-model-wait": model("lcp", (w) => (runsOn("lcp", "opus", "medium")(w), void (w.changes = "hangs")), () => "Sonnet 5.6"),
  "model-wait": model("lcp", (w) => (runsOn("lcp", "sonnet", "high")(w), void (w.changes = "hangs")), () => t("Medium")),
  "model-later": model("checkout", runsOn("checkout", "opus", "xhigh"), () => t("High")),
  "model-no": model("lcp", (w) => void (w.changes = "gone"), () => "Opus 5.6"),
  "model-load": model("lcp", (w) => void (w.offers = "hangs")),
  "model-lost": model("refund", (w) => void (w.offers = "silent")),
  "model-fixed": model("a11y"),
  "model-update": model("funnel"),
  "model-hand": model("proof"),
  "model-info": { path: "/sessions/lcp", after: () => (showBeside("info", "a:lcp"), void setTimeout(() => toggleMenu("model-info:lcp"), 400)) },
  "p-model-sub": { path: "/sessions/ab", before: (w) => (runsOn("ab", "opus", "xhigh")(w), void (w.agents.find((x) => x.id === "ab")!.project!.name = "growth-lab-landing-2026")) },
  "new-model": { path: CANARY, after: () => newSession(() => t("Default")) },
  "p-new-model": { path: CANARY, after: () => newSession(() => t("Default"), () => "Sonnet 5.6", () => t("Medium")) },
  "new-model-on": { path: CANARY, after: () => (fillIn("new-session", { tool: "codex", on: "mini", model: { ask: { model: "astra63", effort: "high" }, want: runs("codex", ["astra63", "high"]) } }), newSession()) },
  "new-shut": { path: CANARY, after: () => openSheet({ name: "new-session", device: "box" }) },
  bring: { path: CANARY, after: () => openSheet({ name: "bring", id: 103 }) },
  "bring-old": { path: CANARY, before: (w) => void (w.old = ["box"]), after: () => openSheet({ name: "bring", id: 103 }) },
  "bring-none": { path: CANARY, before: (w) => w.agents.forEach((a) => Object.assign(a, { online: false, wakeable: false })), after: () => openSheet({ name: "bring", id: 103 }) },
  pull: { path: CANARY, after: () => openSheet({ name: "temp" }) },
  temp: { path: "/chats/141" },
  find: { path: CANARY, after: () => setUi({ palette: "pay" }) },
  "no-hit": { path: CANARY, after: () => setUi({ palette: "海报" }) },
  person: { path: "/contacts" },
  empty: { path: "/chats", before: (w) => void (w.chats = []) },
  "empty-ses": { path: "/sessions", before: (w) => void (w.agents = []) },
  "empty-all": { path: "/chats", before: fresh },
  "empty-pick": { path: "/sessions" },
  chats: { path: "/chats", before: () => keepLater("c:133", "明天上午十点前把窗口定下来") },
  "group-menu": { path: CANARY, after: () => toggleMenu("group") },
  "group-new": { path: "/groups/new" },
  "group-wait": {
    path: "/groups/new",
    before: (w) => {
      w.requests.push({ id: 903, kind: "group", from: ref("sasha"), group: { id: 6121204, name: "Sandbox 联调", avatar_url: undefined }, note: "回调的问题都在这个群里对。", status: "pending", member_count: 3 })
      w.sent.push({ id: 904, kind: "join", from: ref("me"), group: { id: 6120931, name: "灰度与回滚 · 支付", avatar_url: undefined }, status: "pending", member_count: 9, group_owner: ref("he") })
    },
  },
  invite: { path: "/groups/5530276/invite" },
  "invite-link": { path: "/groups/5530276/invite", before: (w) => void w.links.push(linkOf(1, 5530276, "me", 5, 2, "支付回调这块请你来跟，沙箱怎么连都写在群里。")) },
  "invite-links": {
    path: `${G}/invite`,
    before: (w) => void w.links.push(linkOf(1, 7042118, "zhou", 3, 4), linkOf(2, 7042118, "me", 5, 0, "2.3 这周灰度，值班怎么排先看「值班」频道。")),
  },
  set: { path: `${G}/settings` },
  "set-mine": { path: `${G}/settings/sessions` },
  dissolve: { path: `${G}/settings/leave` },
  "set-folk": { path: `${G}/settings/members` },
  "set-hash": { path: `${G}/settings/channels`, before: (w) => void w.chats.push({ ...w.chats[4], id: 107, name: "2.2 灰度", archived: true, unread: 0, at: 0 }) },
  "hash-edit": { path: `${G}/104`, after: () => openSheet({ name: "channel", group: 7042118, id: 104 }) },
  add: { path: "/contacts/new", before: () => fillIn("new-contact", { key: "58820146" }) },
  "add-none": { path: "/contacts/new" },
  block: { path: `/contacts/${PEOPLE.sasha.id}?ask=block` },
  share: { path: `/contacts/${PEOPLE.lin.id}`, after: () => openSheet({ name: "share", account: PEOPLE.lin.id }) },
  report: { path: `/contacts/${PEOPLE.sasha.id}`, after: () => openSheet({ name: "report", account: PEOPLE.sasha.id, person: "Sasha Moreau" }) },
  blocked: { path: `/contacts/${PEOPLE.sasha.id}`, before: (w) => { w.blocks.push({ account: ref("sasha"), created_at: at("12:00") }); w.contacts.find((c) => c.id === PEOPLE.sasha.id)!.blocked = true } },
  "set-account": { path: set("account") },
  "set-computers": { path: set("computers") },
  "set-alerts": { path: set("alerts") },
  "set-look": { path: set("look") },
  "set-keys": { path: set("keys") },
  "set-about": { path: set("about") },
  "set-blocked": { path: set("blocked"), before: (w) => void w.blocks.push({ account: ref("sasha"), created_at: at("12:00") }) },
  prog: { path: set("programs") },
  "prog-ask": { path: set("programs"), before: jobAsks },
  "prog-one": { path: set("programs", "mon") },
  "prog-off": { path: set("programs", "night-00000002") },
  // The same on a card in its session: only that session counts it.
  "prog-card": { path: set("programs"), before: jobOnCard },
  "prog-job": { path: set("programs", "mon", "j1"), before: (w) => (did("j1", true)(w), jobAsks(w)) },
  "prog-done": { path: set("programs", "mon", "j2"), before: did("j2") },
  "prog-unsent": { path: set("programs", "mon", "j2"), before: (w) => (did("j2")(w), void (w.jobs.find((j) => j.id === "j2")!.calls = [{ type: "job.done", state: "given_up" }])) },
  "prog-late": { path: set("programs", "mon", "j4"), before: did("j4") },
  "prog-lost": { path: set("programs", "mon", "j1"), before: (w) => (did("j1")(w), lose("mini")(w), void (w.jobs.find((j) => j.id === "j1")!.computer_online = false)) },
  "prog-none": { path: set("programs"), before: (w) => ((w.programs = []), void (w.jobs = [])) },
  "prog-knock": { path: innerWidth < 700 ? "/sessions" : "/sessions/checkout", before: jobAsks },
  delete: { path: set("account"), after: () => openSheet({ name: "delete-account" }) },
  mail: { path: set("account"), after: () => openSheet({ name: "email" }) },
  lost: { path: "/sessions/refund", before: lose("mini") },
  loading: { path: "/sessions/refund", before: (w) => void (w.slow = true) },
  pick: { path: CANARY, after: (w) => (startPick(canary), setUi({ pick: { key: canary, ids: (innerWidth < 700 ? [7, 8, 9] : [8, 9, 10]).map(w.nr) } })) },
  "image-card": { path: CANARY, after: (w) => openSheet({ name: "image", key: canary, ids: [7, 8, 9].map(w.nr) }) },
  forward: { path: CANARY, after: (w) => openSheet({ name: "forward", key: canary, ids: [7, 8, 9].map(w.nr) }) },
  forwarded: { path: "/chats/131", after: passOn },
  seek: { path: CANARY, after: () => setUi({ seek: { key: canary, q: "灰度", hits: [] } }) },
  face: { path: "/sessions/refund", after: () => openSheet({ name: "face", agent: "refund" }) },
  heavy: { path: CANARY, before: heavy },
  // A phone's own.
  "pw-empty": { path: "/sessions", before: (w) => (fresh(w), (w.bare = true)) },
  "empty-pc": { path: "/sessions", before: fresh },
  "empty-chat": { path: "/chats", before: fresh },
  "empty-group": { path: "/groups", before: fresh },
  "p-sessions": { path: "/sessions" },
  "p-loading": { path: "/sessions", before: (w) => void (w.slow = true) },
  "p-chat": { path: CANARY },
  "p-person": { path: `/contacts/${PEOPLE.lin.id}` },
  "p-login": { path: "/login", before: (w) => void (w.signed = false) },
  "p-image-card": { path: CANARY, after: (w) => openSheet({ name: "image", key: canary, ids: [7, 8, 9].map(w.nr) }) },
  group: { path: "/groups/7042118" },
  hear: { path: CANARY, after: () => openSheet({ name: "hears", id: 103 }) },
  session: { path: "/sessions/refund" },
  press: { path: CANARY, after: (w) => openSheet({ name: "message", key: canary, message: message(w, 8) }) },
  part: { path: CANARY, after: (w) => openSheet({ name: "part", key: canary, message: message(w, 8) }) },
  "part-on": { path: CANARY, after: (w) => (openSheet({ name: "part", key: canary, message: message(w, 8) }), select("错误率没变")) },
  plus: { path: "/sessions", after: () => openSheet({ name: "plus" }) },
  contacts: { path: "/contacts" },
  me: { path: "/settings" },
  join: { path: `${CANARY}/143`, before: topic, after: () => openSheet({ name: "bring", id: 143 }) },
  "hash-menu": { path: "/groups/7042118", after: () => (innerWidth < 700 ? openSheet({ name: "channel-menu", id: 105 }) : toggleMenu("chan:105", { x: 118, y: 292 })) },
  ses: { path: "/sessions/refund", after: () => openSheet({ name: "session-menu", agent: "refund" }) },
  "group-find": { path: "/groups/new" },
  invites: { path: "/i/7Qk2mX4p7Qk2mX4p" },
  "invite-old": { path: "/i/gone" },
  invited: { path: "/i/7Qk2mX4p7Qk2mX4p", before: (w) => void (w.signed = false) },
  login: { path: "/login", before: (w) => void (w.signed = false) },
  reports: { path: "/admin" },
  dashboard: { path: "/admin/dashboard" },
  "dot-allow": { path: "/allow/dot", before: asksIn("dot") },
  "dot-allow-cold": { path: "/allow/dot", before: asksIn("dot", false) },
  "dot-allow-old": { path: "/allow/gone" },
  "dot-allow-word": answered("dot", true),
  "dot-allow-no": answered("dot", false),
  "dot-allow-late": {
    ...answered("dot", true),
    after: async (w) => {
      await press(t("Allow"))
      Object.assign(w.helpers[0].assistant, { allowed: false, lost: true })
      setTimeout(() => w.tell("agents"), 600)
    },
  },
  "dot-grok-allow": { path: "/allow/grok", before: asksIn("grok") },
  "dot-grok-word": answered("grok", true),
  "dot-duet-allow": { path: "/allow/duet", before: asksIn("duet") },
  "dot-duet-word": answered("duet", true),
  "dot-tie": tying("dot", 1, { offer: true }),
  "dot-tie-open": tying("dot", 1, { sent: "here" }),
  "dot-tie-mac": tying("dot", 1, { sent: "computer" }),
  "dot-tie-mail": tying("dot", 1, { sent: "mail" }),
  "dot-tie-2": tying("dot", 2, { sent: "here" }),
  "dot-tie-no": tying("dot", 2, { denied: true, sent: "here" }),
  "dot-tie-lost": tying("dot", 2, { lost: true, sent: "here" }),
  "dot-tie-3": tying("dot", 3),
  "dot-tie-wait": tying("dot", 3, { said: "14:07" }),
  "dot-tie-late": tying("dot", 3, { said: "14:01" }),
  "dot-tie-ok": tying("dot", 3, { said: "14:07" }, finish),
  "dot-pick": { path: "/connect", before: (w) => ties(w, { offer: true }) },
  "dot-pick-half": { path: "/connect", before: (w) => (addHelper(w, "dots"), begun(w, "grok-bot", 3), ties(w, { sent: "here" })) },
  "dot-grok-1": tying("grok", 1),
  "dot-grok-mac": tying("grok", 1, { sent: "computer" }),
  "dot-grok-no": tying("grok", 2, { denied: true, sent: "here" }),
  "dot-grok-lost": tying("grok", 2, { lost: true, sent: "here" }),
  "dot-grok-3": tying("grok", 3),
  "dot-grok-4": tying("grok", 3, { said: "14:07" }),
  "dot-grok-try": tying("grok", 3, { said: "14:07" }, (w) => void pasting(HOOK, HOOK_KEY)().then(() => setTimeout(() => (w.net = "hangs"), 500))),
  "dot-grok-url": tying("grok", 3, { said: "14:07" }, pasting("https://grok.com/bot/tasks/7f3a91c2", HOOK_KEY)),
  "dot-grok-key": tying("grok", 3, { said: "14:07" }, pasting(HOOK, "7f3a91c2")),
  "dot-grok-none": tying("grok", 3, { said: "14:07" }, pasting(`${HOOK}?away`, HOOK_KEY)),
  "dot-grok-ok": tying("grok", 3, { said: "14:07" }, finish),
  "dot-duet-1": tying("duet", 1),
  "dot-duet-3": tying("duet", 3),
  "dot-duet-wait": tying("duet", 3, { said: "14:07" }),
  "dot-duet-late": tying("duet", 3, { said: "12:50" }),
  "dot-duet-ok": tying("duet", 3, { said: "14:07" }, finish),
  dot: withMate("dot1", (w) => dot(w)),
  "dot-there": withMate("dot1", says.there),
  "dot-long": withMate("dot1", says.long),
  "dot-read": withMate("dot1", says.read),
  "dot-three": withMate("dot1", says.three),
  "dot-late": withMate("dot1", says.late),
  "dot-first": withMate("dot1", (w) => joined(w, "dots")),
  "dot-full": withMate("dot1", says.full),
  "dot-small": withMate("dot1", says.long),
  "dot-gone": withMate("dot1", says.gone),
  "dot-calls": among((w) => says.calls(w)),
  "dot-full-list": among((w) => says.calls(w, 128, LONG_NAME)),
  "dot-many": among(says.many),
  "dot-two": among((w) => (dot(w), dot2(w))),
  "dot-gone-list": among(says.gone),
  "dot-offer": among((w) => ties(w, { offer: true })),
  "dot-half": among((w) => half(w, "dots", 2)),
  "dot-info": about("dot1", (w) => dot(w)),
  "dot-info-cut": about("dot1", (w) => dot(w), () => press(t("Disconnect…"))),
  "dot-info-gone": about("dot1", (w) => dot(w, [], { assistant: { allowed: false, ready: false, gone: "person" } })),
  "dot-info-long": about("dot1", (w) => dot(w, [], { title: LONG_NAME, assistant: { ...some, sessions: ["refund", "canary"] } })),
  "dot-reach": about("dot1", (w) => dot(w, [], { assistant: { ...some, sessions: ["refund"] } }), () => (openSheet({ name: "reach", agent: "dot1" }), press("pay-gateway"))),
  "dot-face": about("dot1", (w) => dot(w), () => openSheet({ name: "face", agent: "dot1" })),
  "dot-asks": withMate("refund", says.asks),
  "dot-asks-it": withMate("dot1", says.asks),
  "dot-again": { path: "/connect/dot1", before: says.gone },
  "dot-find": looking("dot", (w) => (dot(w), dot2(w))),
  "dot-find-new": looking("dot"),
  "dot-find-blank": looking("", (w) => dot(w)),
  "dot-grok": withMate("grok1", (w) => grok(w)),
  "dot-grok-first": withMate("grok1", (w) => joined(w, "grok-bot")),
  "dot-grok-gone": withMate("grok1", says.grokGone),
  "dot-grok-again": { path: "/connect/grok1", before: says.grokGone },
  "dot-grok-two": among((w) => (grok(w), joined(w, "grok-bot"))),
  "dot-duet": withMate("duet1", (w) => duet(w)),
  "dot-duet-first": withMate("duet1", (w) => joined(w, "claude-duet")),
  "dot-duet-there": withMate("duet1", (w) => {
    says.duet(w, "14:08", "pending", undefined, undefined)
    w.messages.at(-1)!.created_at = new Date().toISOString()
  }),
  "dot-duet-long": withMate("duet1", (w) => says.duet(w, "14:08", "pending", undefined, undefined)),
  "dot-duet-hour": withMate("duet1", (w) => says.duet(w, "12:58", "pending", undefined, ["12:02", "12:31"], "12:31")),
  "dot-duet-held": withMate("duet1", (w) => says.duet(w, "13:05", "delivered", "13:12", ["11:40", "12:12"])),
  "dot-duet-info": about("duet1", (w) => duet(w)),
  "dot-duet-half": among((w) => half(w, "claude-duet", 3, "14:07")),
  "dot-trio": among(says.trio),
  "dot-trio-set": { path: "/settings/assistants", before: says.trio },
  "dot-trio-find": { ...looking(""), after: () => setUi({ palette: t("Assistants") }) },
  "dot-set": { path: "/settings/assistants" },
  "dot-set-on": { path: "/settings/assistants", before: (w) => (dot(w), dot2(w)) },
  "dot-tie-none": tying("dot", 1, { sent: "none" }),
}
/** What was being written when the page was last closed. */
function keepLater(key: ThreadKey, text: string) {
  localStorage.setItem(`imbo.kept.${PEOPLE.me.id}`, JSON.stringify({ drafts: { [key]: text } }))
}

/** Into the scene the address asks for, light or dark and in the language it asks for as the prototype does (`&theme=dark&lang=en`), with the longest names and commands (`&worst`), and cut off once it is there (`&down`). */
export function enter(w: World) {
  const asked = new URLSearchParams(location.search), name = asked.get("scene"), look = asked.get("theme"), lang = asked.get("lang"), it = name && (SCENES[name] ?? SCENES[name.replace(/^[dp]w?-/, "")])
  if (!it) return
  localStorage.removeItem(`imbo.kept.${PEOPLE.me.id}`)
  ties(w)
  setUi({ look: look === "light" || look === "dark" ? look : "auto" })
  setLanguage(lang === "zh" || lang === "en" ? lang : "system")
  it.before?.(w)
  if (asked.has("worst")) worst(w)
  if (asked.has("hostile")) hostile(w)
  history.replaceState(null, "", it.path)
  dispatchEvent(new PopStateEvent("popstate"))
  if (!it.after && !asked.has("down")) return
  const ready = () => {
    const s = getState(), at = location.pathname
    if (!s.account || !dataOf(s.agents) || !dataOf(s.groups) || !dataOf(s.conversations) || (/^\/groups\/\d/.test(at) && s.channels[Number(at.split("/")[2])]?.status !== "ready")) return
    off()
    setTimeout(() => (it.after?.(w), asked.has("down") && ((w.net = "down"), hear(false))), 300)
  }
  const off = subscribe(ready)
}
