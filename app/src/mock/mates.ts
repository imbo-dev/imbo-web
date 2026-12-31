import type { Message } from "@/data/contract"
import { addHelper, begun, talk, ties } from "./helpers"
import { at, type World } from "./world"

// What the scenes say with an assistant (prototype/parts/3-dot-demo.js, flows/9-dot*.js).

type Of = Parameters<typeof addHelper>[2]
type Line = Parameters<typeof talk>[2]
/** What the prototype says of it: a list, or the same with dots. */
const list = (...l: string[]) => l.map((x, i) => `${i + 1}. ${x}`).join("\n")
const dots = (...l: string[]) => l.map((x) => `- ${x}`).join("\n")

export const ASK = "周牧下午那个会，帮我把灰度的数据先整理成三条。"
export const LONG_NAME = "阿原的行程、报销、对账和杂事小助手（工作号）"
const CALL = "财务回了：两笔都今天补记。要我转告「退款对账」吗？"
const LEFT = `还差 2 笔，订单号已经发给财务，说四点前回。\n\n${dots("`A-20931`，¥1,280.00", "`A-20947`，¥86.50")}`
const USUAL: Line[] = [
  ["me", "昨天 21:40", "明天上午有什么安排？"],
  ["it", "昨天 21:41", `两件：\n\n${list("09:30 和周牧对灰度的时间", "11:00 看牙，10:30 得出门")}`],
  ["it", "08:05", "周牧把早上的会挪到了 10:00，离你出门只剩半小时。要我问问能不能改到下午吗？"],
  ["me", "08:12", "改到下午三点。"],
  ["it", "08:13", "约好了，日历也改了。"],
  ["me", "14:05", "问一下「退款对账」昨天还差几笔，把订单号发给财务。"],
  [{ ask: "refund" }, "14:06", "昨天还差几笔？把订单号给我。"],
  ["it", "14:07", LEFT],
]
/** Dot after a day with it, and what was said since; `keep`: how much of that day. */
export const dot = (w: World, since: Line[] = [], of: Of = {}, keep = USUAL.length) => {
  const h = addHelper(w, "dots", { ...of, assistant: { ready_at: at("-12 10:00"), ...of.assistant } })
  talk(w, h, ...USUAL.slice(0, keep), ...since)
  return h
}
/** The one of my other account. */
export const dot2 = (w: World, title = "工作 Dot", avatar = "a005", time = "昨天 18:20", line: Line = ["me", time, "周报发出去了吗？"], unread = 0) => {
  const h = addHelper(w, "dots", { title, avatar, unread, assistant: { ready_at: at("09:10") } })
  talk(w, h, line)
  return h
}
export const grok = (w: World, of?: Of, since: Line[] = []) => {
  const h = addHelper(w, "grok-bot", { ...of, assistant: { ready_at: at("-4 10:00"), ...of?.assistant } })
  talk(w, h, ["me", "14:02", "「接口文档校对」昨天做完了吗？"], [{ ask: "proof" }, "14:02", "昨天的校对做完了吗？还差什么？"], ["it", "14:03", "校对完了，改了 14 处，还有 2 处等你确认。"], ...since)
  return h
}
/** `was`: when that was said. */
export const duet = (w: World, of?: Of, since: Line[] = [], was = ["12:20", "13:12"]) => {
  const h = addHelper(w, "claude-duet", { ...of, assistant: { ready_at: at("-4 10:00"), heard_at: at("13:12"), ...of?.assistant } })
  talk(w, h, ["me", was[0], "把早上开会的记录整理成待办。"], ["it", was[1], `整理好了，一共 4 条，你名下的有两条：\n\n${list("今天下班前定全量的时间", "周三前回复财务的两笔退款")}`], ...since)
  return h
}
/** Just connected. */
export const joined = (w: World, tool: string) => addHelper(w, tool, { assistant: { ready_at: at("14:08") } })

/** What I said last, and how far it got since `when`. */
const mine = (body: string, time: string, state: string, when = time): Line => ["me", time, body, { state, state_at: when === "now" ? new Date().toISOString() : at(when), receipts: { read: Number(state === "delivered"), total: 1 } }]
export const says = {
  there: (w: World) => dot(w, [mine(ASK, "14:08", "pushed", "now")]),
  long: (w: World) => dot(w, [mine(ASK, "14:08", "pushed")]),
  read: (w: World) => dot(w, [mine(ASK, "14:08", "delivered")]),
  late: (w: World) => dot(w, [mine(ASK, "14:04", "pushed")], {}, 5),
  three: (w: World) => {
    const h = dot(w, [["me", "14:05", ASK], ["me", "14:05", "顺便看看今晚有没有空的会议室。"], mine("再提醒我六点前交周报。", "14:06", "pushed")], {}, 5), [a, b] = w.messages.slice(-3)
    const quote = (m: Message): Partial<Message> => ({ quote: { id: m.id, from_name: m.from.name, preview: m.body } })
    talk(w, h, ["it", "14:06", list("灰度 25%，p95 从 182 毫秒降到 118 毫秒", "错误率 0.02%，和灰度前一样", "全量还差值班的人点头"), quote(a)], ["it", "14:07", "三楼小会议室 19:00 到 21:00 空着，要订吗？", quote(b)])
  },
  full: (w: World) =>
    dot(w, [["me", "14:08", "把灰度到现在的情况写成一段，我要发给老板。"], ["it", "14:08", ["2.3 版从 13:40 开始灰度，14:04 放到 25%。放量以后接口的 p95 从 182 毫秒降到 118 毫秒，错误率 0.02%，和灰度前没有差别。", "这一版改了三处：结账页把地址合成一步，优惠券按能用的排前面，支付回调的验签换成了新密钥。前两处已经在线上走过新账号和老账号，回调那边把昨天失败的 26 条重跑了一遍，全部通过。", "接下来还有两件事没定：全量之前要不要再看 15 分钟；旧字段留到 12 月 30 日还是等 iOS 新版本上架。第一件等值班的人点头，第二件等林晚。", "要我直接发出去，还是你先改？"].join("\n\n")]], { title: LONG_NAME }),
  calls: (w: World, unread = 1, title?: string) => dot(w, [["it", "14:08", CALL]], { unread, ...(title && { title }) }),
  many: (w: World) => {
    dot(w)
    dot2(w)
    dot2(w, "行程", "a009", "12:08")
    dot2(w, "采购", "a061", "昨天 17:05", ["it", "昨天 17:05", "投影仪有货了，按上次的地址下单吗？"], 2)
    dot2(w, "值班", "a020", "-3 09:30")
  },
  /** Gone while something waited for it. */
  gone: (w: World) => dot(w, [mine(ASK, "14:08", "pending")], { assistant: { ready: false, gone: "silent", gone_at: at("14:07") } }),
  /** Asked of `refund`, which answered. */
  asks: (w: World) => {
    const h = dot(w), last = w.messages.at(-1)!
    talk(w, h, [{ answer: "refund" }, "14:06", `还差 2 笔，都是银行已退、我们这边还没记：\n\n${dots("`A-20931`，¥1,280.00", "`A-20947`，¥86.50")}`])
    h.last = last
  },
  grokGone: (w: World) => grok(w, { assistant: { ready: false, gone: "silent", gone_at: at("14:07"), hook: { url: "https://api2.cursor.sh/automations/webhook/7f3a91c2", error: "key" } } }, [mine("那 2 处先发我看看。", "14:08", "pending")]),
  duet: (w: World, time: string, state: string, when: string | undefined, was: string[] | undefined, heard?: string) => duet(w, heard ? { assistant: { heard_at: at(heard) } } : {}, [mine("顺便看看周三的会还开不开。", time, state, when)], was),
  trio: (w: World) => (dot(w), grok(w), duet(w, { unread: 1 })),
}
export const half = (w: World, tool: string, step: 1 | 2 | 3, said?: string) => (begun(w, tool, step), ties(w, { said }))
