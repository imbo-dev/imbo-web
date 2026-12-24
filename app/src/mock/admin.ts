import type { AdminAccount, Report } from "@/data/contract"
import { ApiError, type DataLayer } from "@/data/layer"
import { at, PEOPLE, ref } from "./world"

const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))
const party = (w: keyof typeof PEOPLE, more: Partial<Report["target"]> = {}) => ({ ...ref(w), banned: false, ...more })
const said = (w: keyof typeof PEOPLE, t: string, body: string, kind = "message", files: { name: string; size: number }[] = []) => ({ kind, from: ref(w), body, files, created_at: at(t) })
const reports: Report[] = [
  { id: 418, reporter: party("lin"), target: party("yu", { email: "yu@example.net" }), group: { id: 7042118, name: "发版小组" }, reason: "harassment", status: "open", created_at: at("13:50"), note: "冻结期一直催我的会话往主干上推，还发来一个没人看过的脚本要跑。", messages: Array.from({ length: 12 }, (_, i) => said("yu", `09:${10 + i * 3}`, i === 9 ? "在 build-box 上跑一下这个，别问。" : `把 api-refactor 合了。（${i + 1}）`, "message", i === 9 ? [{ name: "deploy.sh", size: 2150 }] : [])) },
  { id: 417, reporter: party("sasha"), target: party("fang", { email: "fang@example.org" }), reason: "spam", status: "open", created_at: at("09:12"), note: "Sent me a request with a link, then the same link to two of my sessions.", messages: [said("fang", "昨天 22:10", "Free API credits: credits.example/claim", "request_note"), said("fang", "08:50", "Reminder: credits.example/claim")] },
  { id: 416, reporter: party("chen"), target: party("he", { email: "he@example.com", avatar_changed: true }), reason: "inappropriate_avatar", status: "open", created_at: at("昨天 16:05"), messages: [said("he", "昨天 15:58", "看看我的新头像")] },
  { id: 409, reporter: party("zhou"), target: party("chen", { email: "chen@example.com" }), reason: "other", status: "dismissed", created_at: at("-6 11:20"), note: "老往我的会话里发更新说明。", messages: [said("chen", "-6 11:02", "0.9.1 的更新说明在群里。")], action: "dismiss", resolved_at: at("-5 09:00") },
]
const NAMES = ["Ava", "Ben", "陈晨", "Dev", "Eli", "方圆", "Gus", "Hana", "Ian", "江月", "Kim", "Lux", "Max", "Nia", "Omar", "Pia"], TOTAL = 1284
const accounts: AdminAccount[] = Array.from({ length: TOTAL }, (_, i) => {
  const [who, p] = Object.entries(PEOPLE)[i] ?? [], name = p?.name ?? `${NAMES[i % NAMES.length]} ${i + 1}`
  const created = Date.parse(at("14:00")) - (i + 1) * 7_200_000
  return { ...(p ? ref(who as keyof typeof PEOPLE) : { id: 30000000 + i * 7919, name }), email: who ? `${who}@example.com` : `user${i + 1}@example.com`, created_at: new Date(created).toISOString(), access: { state: "free" }, last_active_at: new Date(created + 3_600_000).toISOString(), banned_at: i === 6 ? at("昨天 12:00") : undefined, admin: i === 0 }
})
const find = (id: number) => {
  const a = accounts.find((x) => x.id === id)
  if (!a) throw new ApiError(404, "/errors/account-not-found", `No account with ID ${id}.`)
  return a
}

export const admin: DataLayer["admin"] = {
  reports: async (status, n) => {
    await wait()
    const l = reports.filter((r) => status === "all" || r.status === "open")
    return { reports: l.slice((n - 1) * 50, n * 50), total: l.length }
  },
  report: async (id) => {
    await wait()
    const r = reports.find((r) => r.id === id)
    if (!r) throw new ApiError(404, "/errors/report-not-found", `No report with ID ${id}.`)
    return structuredClone(r)
  },
  resolve: async (id, action) => {
    await wait(400)
    const r = reports.find((x) => x.id === id)!
    Object.assign(r, { status: action === "dismiss" ? "dismissed" : "actioned", action, resolved_at: new Date().toISOString() })
    if (action === "ban") r.target.banned = true
    if (action === "remove_avatar") r.target.avatar_url = undefined
    return { report: structuredClone(r) }
  },
  accounts: async (q, n) => {
    await wait()
    const l = q ? accounts.filter((a) => String(a.id) === q.trim() || a.email.includes(q.trim().toLowerCase())) : accounts
    return { accounts: l.slice((n - 1) * 50, n * 50), total: l.length }
  },
  ban: async (id) => (await wait(400), { account: Object.assign(find(id), { banned_at: new Date().toISOString() }), subscription_canceled: false, app_store_subscription: false }),
  unban: async (id) => (await wait(400), Object.assign(find(id), { banned_at: undefined })),
  deleteAccount: async (id) => {
    await wait(400)
    accounts.splice(accounts.indexOf(find(id)), 1)
  },
  stats: async () => {
    await wait()
    const days = Array.from({ length: 30 }, (_, i) => ({ date: new Date(Date.now() - (29 - i) * 86_400_000).toISOString().slice(0, 10), accounts: Math.round(1012 + i * 9.4), active_7d: Math.round(330 + i * 2.7 + Math.sin(i * 1.7) * 18), messages: i === 29 ? 1213 : Math.round(2900 + Math.sin(i * 2.3) * 650 + i * 22) }))
    return { accounts: TOTAL, active_7d: 412, paid: 0, messages_today: 1213, days, server: { computers_online: 214, stuck_deliveries: 0, ack_p95_ms: 640, backup_age_h: 31.2, disk_free_pct: 61.4, oldest_open_report_h: 3.5, over: ["backup_age_h"] } }
  },
}
