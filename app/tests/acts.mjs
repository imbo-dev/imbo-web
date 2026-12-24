// What the scripts do on a page and through the server, over and over (main.mjs has its own); how a script runs is in kit.mjs.
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import http from "node:http"
import net from "node:net"
import os from "node:os"
import path from "node:path"
import { at, chrome, kept, L, once, rest, stage, takes, tools, until, visit } from "./kit.mjs"

export const server = process.env.WEB_ORIGIN ?? "http://localhost:5190"
export const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "imbo-web-"))
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }))

// ── People and groups of a part's own ────────────────────────────────────────

/** Any call, as someone's App. */
export const api = (who, method, to, body) => JSON.parse(stage("api", who, method, to, ...(body ? [JSON.stringify(body)] : [])))
/** The codes sent to them so far. */
export const codes = (who) => [...fs.readFileSync(`${L}/server.log`, "utf8").matchAll(/mail-log-only code=(\d{6}) email=(\S+)$/gm)].filter((m) => m[2] === `${who}@imbo.test`).map((m) => m[1])
export async function newCode(who, was) {
  for (let i = 0; i < 80 && codes(who).length === was; i++) await rest(100)
  return codes(who).at(-1)
}
async function post(to, body) {
  const r = await fetch(server + to, { method: "POST", headers: { "content-type": "application/json", "imbo-api": "2" }, body: JSON.stringify(body) })
  if (!r.ok) throw new Error(`${to}: ${r.status}`)
  return r.json()
}
/** Signs them in at `to` without a page: as an App, or as a computer. */
export async function signs(who, to, more) {
  const was = codes(who).length, email = `${who}@imbo.test`
  await post("/v1/auth/code", { email })
  return post(to, { email, code: await newCode(who, was), ...more })
}
export const made = {}
export const named = (who) => who[0].toUpperCase() + who.slice(1)
export const idOf = (who) => made[who] ?? kept().people[who]
/** Someone new, by the name `visit` knows them by. */
export async function person(first) {
  const who = first + once
  made[who] = (await signs(who, "/v1/app/session", { name: named(who), platform: "ios" })).account.id
  return who
}
/** The two are contacts: each asked the other. */
export function friends(one, other) {
  api(one, "POST", "/v1/contacts/requests", { account_id: idOf(other) })
  api(other, "POST", "/v1/contacts/requests", { account_id: idOf(one) })
}
/** A new group of someone's, with contacts and sessions of theirs in it. */
export function group(who, name, others = [], sessions = []) {
  const { group: g } = api(who, "POST", "/v1/groups", { name, sessions })
  for (const other of others) {
    api(who, "POST", `/v1/groups/${g.id}/invites`, { account_id: idOf(other) })
    const r = api(other, "GET", "/v1/requests").requests.find((r) => r.kind === "group" && r.group.id === g.id)
    api(other, "POST", `/v1/requests/${r.id}/accept`, {})
  }
  return g
}
export const channel = (who, g, name, sessions = []) => api(who, "POST", `/v1/groups/${g.id}/channels`, { name, sessions }).conversation.id

// ── On a page ────────────────────────────────────────────────────────────────

/** A page of someone's, signed in. */
export async function inside(who, more) {
  // The words `enter` signs in by are English.
  if (more?.lang && !fs.existsSync(`${L}/${who}.state.json`)) await (await visit(who)).enter()
  const v = await visit(who, more)
  await v.enter()
  return v
}
/** The key called just that; of two the last one, as a question comes after the key that asks it. */
export const press = (v, name) => v.page.getByRole("button", { name, exact: true }).last()
export const field = (v, name) => v.page.getByLabel(name, { exact: true }).last()
export const one = (v, role, name, more) => v.page.getByRole(role, { name, ...more }).last()
export const rail = (v, name) => v.page.getByRole("navigation", { name: "Go to" }).getByRole("button", { name })
export const gone = (x, timeout) => x.first().waitFor({ state: "hidden", timeout })
/** An open page is told of what others do, and looks by itself every 10 s where it isn't. */
export const LATE = 15_000
/** Where the top of something is once it has come to rest, in whole pixels. */
export async function top(x) {
  let was, now = -1
  await until("it stands still", async () => ((was = now), (now = Math.round((await x.boundingBox()).y)), was === now))
  return now
}
/** Says why something is refused without moving what is under it. */
export async function stays(x, does) {
  const was = await top(x)
  await does()
  if ((await top(x)) !== was) throw new Error(`it went from ${was} to ${await top(x)}`)
}
export async function none(x) {
  if (await x.count()) throw new Error(`still there: ${x}`)
}
/** Opens the menu of a channel, by its row. */
export const channelMenu = (v, name) => v.key(`Channel ${name}`).click({ button: "right" })
/** Opens the menu of the group that is open, by its name over the channels. */
export const groupMenu = (v, name) => one(v, "region", name).getByRole("button", { name: new RegExp(`^${name}`) }).click()

/**
 * The same site at another address (`url`), as if it were far away: the live connection takes `live` ms to come up (`up`: how many
 * did) and what a page changes is `writes` ms on its way. A change its page lets go of on the way never arrives.
 */
export async function far() {
  const to = new URL(server), it = { live: 0, writes: 0, up: 0 }
  const ours = (h) => ({ ...h, host: to.host, ...(h.origin && { origin: to.origin }) })
  const s = http.createServer((q, r) => {
    let gone = false
    r.on("close", () => (gone = true))
    const on = () => {
      if (gone) return
      const p = http.request({ host: to.hostname, port: to.port, path: q.url, method: q.method, headers: ours(q.headers) }, (x) => (r.writeHead(x.statusCode, x.headers), x.pipe(r)))
      p.on("error", () => r.destroy())
      q.pipe(p)
    }
    if (q.method === "GET") on()
    else setTimeout(on, it.writes)
  })
  s.on("upgrade", (q, a) =>
    setTimeout(() => {
      const b = net.connect(to.port, to.hostname, () => {
        it.up++
        b.write(`GET ${q.url} HTTP/1.1\r\n${Object.entries(ours(q.headers)).map(([k, v]) => `${k}: ${v}\r\n`).join("")}\r\n`)
        a.pipe(b).pipe(a)
      })
      for (const [x, y] of [[a, b], [b, a]]) x.on("error", () => y.destroy()), x.on("close", () => y.destroy())
    }, it.live))
  await new Promise((r) => s.listen(0, to.hostname, r))
  return Object.assign(it, { url: `http://${to.hostname}:${s.address().port}` })
}

// ── In a chat ────────────────────────────────────────────────────────────────

/** A small file to attach: where it is. */
export function file(name, data) {
  const to = path.join(tmp, name)
  fs.writeFileSync(to, data)
  return to
}
/** A picture in one colour, drawn by the page. */
export const picture = async (v, colour) =>
  Buffer.from(
    await v.page.evaluate((c) => {
      const el = Object.assign(document.createElement("canvas"), { width: 320, height: 240 }), pen = el.getContext("2d")
      pen.fillStyle = c
      pen.fillRect(0, 0, 320, 240)
      return el.toDataURL("image/png").split(",")[1]
    }, colour),
    "base64",
  )

/** Picks a picture for the person, the group or the program whose settings are open, and uses it as it comes. */
export async function puts(v, picture) {
  await v.page.locator(".g-top input[type=file], .field input[type=file]").setInputFiles(picture)
  const open = v.page.getByRole("dialog", { name: "Adjust picture" })
  await open.getByRole("button", { name: "Use this" }).click()
  await gone(open)
}

export const must = (ok, what) => {
  if (!ok) throw new Error(`not so: ${what}`)
}

/** Where a picture or a video is looked at, by its name. */
export const looked = (v, name) => v.page.getByRole("dialog", { name })
export const log = (v) => v.page.getByRole("log").first()
export const box = (v) => v.page.getByPlaceholder(/^Message /).last()
/** A message by what it says; the newest, as an answer has the start of what it answers in it. */
export const msg = (v, words) => v.page.locator(".m[data-msg]", { hasText: words }).last()
/** The same once the server has it: until then its number is below 0. */
export const stored = (v, words) => v.page.locator('.m[data-msg]:not([data-msg^="-"])', { hasText: words }).last()
export async function sends(v, words) {
  await box(v).fill(words)
  await box(v).press("Enter")
  await stored(v, words).waitFor()
}
/** Opens the chat with someone; something was said in it before. */
export async function chat(v, name) {
  await v.go(`/chats/p${kept().people[name]}`)
  await at(v, /\/chats\/\d+$/)
  await log(v).waitFor()
}
/** Whether all that moves has come to rest and the letters are in their own font; what goes on for good, as a wait does, and what goes with the scrolling don't count. */
export const still = (v) => v.page.evaluate(() => document.fonts.status === "loaded" && document.getAnimations().every((a) => a.timeline !== document.timeline || a.playState !== "running" || a.effect.getComputedTiming().endTime === Infinity))
/** Not that of the page that is still going. */
export const attach = (v, ...files) => v.page.locator('.comp input[type="file"]:not([inert] input)').setInputFiles(files)
/** `n` lines, more than 12 of which are measured; over 16 fold. */
export const lines = (name, n) => [`${name} (${once})`, ...Array.from({ length: n - 1 }, (_, i) => `${name} ${i + 2} of ${once}`)].join("\n")
export const clip = (v) => v.page.evaluate(() => navigator.clipboard.readText())
/** Whether any of a message is in sight. */
export const inSight = (m) =>
  m.evaluate((el) => {
    const a = el.getBoundingClientRect(), b = el.closest(".thread").getBoundingClientRect()
    return a.bottom > b.top && a.top < b.bottom
  })
/** How far under the upper edge of what shows of the thread it is. */
export const fromTop = (el) => el.evaluate((x) => x.getBoundingClientRect().top - x.closest(".thread").getBoundingClientRect().top)

// The list of chats beside a page that is no chat: the contacts'.
export const list = (v) => v.page.getByRole("region", { name: "Chats", exact: true })
export const row = (v, name) => list(v).locator(".row", { has: v.page.getByText(name, { exact: true }) }).first()
/** Out of the chat, on the same page. */
export async function leave(v) {
  await list(v).getByRole("button", { name: /^Contacts/ }).click()
  await at(v, /\/contacts/)
}
/** Presses a line of the menu a chat in the list has. */
export async function does(v, name, line) {
  await row(v, name).click({ button: "right" })
  await v.page.getByRole("group", { name: "More" }).getByRole("button", { name: line, exact: true }).click()
}

export const seekbar = (v) => v.page.getByRole("search")
export async function seeks(v, words) {
  await v.key("Search here").click()
  await seekbar(v).getByRole("textbox").fill(words)
}
export const found = (v, count) => until(`"${count}" beside what is looked for`, async () => (await seekbar(v).getByRole("status").innerText()) === count)

export const finder = (v) => v.page.getByRole("dialog", { name: "Jump to" })
/** Opens the finder and looks for `words`. */
export async function finds(v, words) {
  await v.page.keyboard.press("Meta+k")
  await finder(v).getByRole("combobox").fill(words)
}

// ── For the cases of docs/TEST.md one by one (cases.mjs, folk.mjs) ───────────

export const zh = { lang: "zh-CN" }, small = { w: 390, h: 844 }, night = { ...small, dark: true }, hand = { ...small, touch: true }
export const agent = (title) => kept().agents[title]
/** One of alice's sessions, as the server has it. */
export const session = (id) => api("alice", "GET", "/v1/agents").agents.find((x) => x.id === id)
/** Whether all of it is on the screen. */
export const whole = (v, x) =>
  until("all of it is on the screen", async () => {
    const b = await x.boundingBox(), s = v.page.viewportSize()
    return b && b.x >= -0.5 && b.y >= -0.5 && b.x + b.width <= s.width + 0.5 && b.y + b.height <= s.height + 0.5
  })
/** What is written with too little contrast to what it stands on (WCAG 4.5; what can't be pressed isn't counted). */
export const faint = (v) =>
  v.page.evaluate(() => {
    const pen = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })
    const rgba = (c) => (pen.clearRect(0, 0, 1, 1), (pen.fillStyle = c), pen.fillRect(0, 0, 1, 1), [...pen.getImageData(0, 0, 1, 1).data])
    const lum = (c) => [0.2126, 0.7152, 0.0722].reduce((n, k, i) => n + k * ((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))(c[i] / 255), 0)
    const over = (a, b) => [0, 1, 2].map((i) => a[i] * (a[3] / 255) + b[i] * (1 - a[3] / 255)).concat(255)
    const behind = (el) => {
      const all = []
      for (let x = el; x; x = x.parentElement) all.push(rgba(getComputedStyle(x).backgroundColor))
      return all.reverse().reduce((b, a) => over(a, b), [255, 255, 255, 255])
    }
    const bad = []
    for (const el of document.querySelectorAll("body *")) {
      const words = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()).join("")
      if (!words || el.closest(":disabled, [aria-disabled=true], [inert], svg, style, script")) continue
      const b = el.getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
      if (!b.width || !hit || !(el.contains(hit) || hit.contains(el))) continue
      const bg = behind(el), fg = over(rgba(getComputedStyle(el).color), bg), [x, y] = [lum(fg), lum(bg)].sort((a, b) => b - a), k = (x + 0.05) / (y + 0.05)
      if (k < 4.5) bad.push(`${words.slice(0, 30)} ${k.toFixed(1)}`)
    }
    return bad
  })
export const clear = async (v) => {
  await v.snap("last")
  const bad = await faint(v)
  must(!bad.length, `it can all be read: ${bad.join("; ")}`)
}
/** Nothing goes over the right edge, unless it is in something that is scrolled. */
export const flat = (v) =>
  until("nothing is wider than the screen", () =>
    v.page.evaluate(() => {
      const held = (el) => (el ? (/(auto|scroll|hidden|clip)/.test(getComputedStyle(el).overflowX) && el.getBoundingClientRect().right <= innerWidth + 1) || held(el.parentElement) : false)
      return document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll("body *")].every((el) => el.getBoundingClientRect().right <= innerWidth + 1 || held(el.parentElement))
    }),
  )
/** Where bob writes to one of alice's sessions. */
export const reach = (id) => (share("alice", "bob", "all"), `${kept().people.alice}/${session(id).short_id}`)
/** Opens what I let them see, by the sentence that says it. */
export const opens = async (v, now) => {
  await v.key(now).click()
  await v.sheet().getByRole("radiogroup").waitFor()
  return v.sheet()
}
export const done = (v) => press(v, "Done").click()
export const share = (who, other, to) => api(who, "PUT", `/v1/contacts/${idOf(other)}/share`, typeof to === "string" ? { share: to } : to)
export const NONE = "None. They can only message your inbox.", ALL = "All sessions, new ones too", NOTHING = "Nothing yet. Messages go to their inbox."
export const ffmpeg = (name, ...how) => {
  const to = path.join(tmp, name)
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", ...how, to])
  return to
}
/** A session on alice's computer that nothing is behind. */
export const fakes = (id, title, ...more) => stage("cli", "alice", "dev", "fake-session", id, "--title", title, ...more)
/** Shows the sessions that idle, too. */
export async function unfold(v) {
  const more = v.page.getByRole("button", { name: /^\d+ more( idle)?$/ })
  await v.page.locator(".ses:visible").or(more).first().waitFor()
  while (await more.count()) await more.first().click()
}
/** In the page: what it hears of a finger, all of it where the finger came down, or what holds on to it. */
const touched = ([type, at, ms]) => {
  const over = type === "touchEnd", down = type === "touchStart", its = down ? (window.finger = { el: document.elementFromPoint(...at), was: Element.prototype.setPointerCapture, since: performance.now() }) : window.finger
  if (down)
    Element.prototype.setPointerCapture = function () {
      its.by = this
    }
  const [clientX, clientY] = (its.at = at ?? its.at), how = { bubbles: true, cancelable: true, composed: true, pointerType: "touch", pointerId: 99, isPrimary: true, clientX, clientY, buttons: over ? 0 : 1 }
  const when = (e) => (ms === undefined ? e : Object.defineProperty(e, "timeStamp", { value: its.since + ms })), says = (type) => (its.by ?? its.el).dispatchEvent(when(new PointerEvent(type, how)))
  says(over ? "pointerup" : down ? "pointerdown" : "pointermove")
  const one = [{ identifier: 99, target: its.el, clientX, clientY }]
  its.el.dispatchEvent(Object.assign(when(new Event(type.toLowerCase(), how)), { touches: over ? [] : one, changedTouches: one }))
  if (!over) return
  if (its.by) says("lostpointercapture")
  Element.prototype.setPointerCapture = its.was
}
/** A finger on a page: real touches, as what a click stands for is the mouse's. `scrolls`: it is there to scroll the page. */
export async function finger(v, scrolls) {
  const cdp = (chrome || scrolls) && (await tools(v))
  let since = 0
  const touch = (type, ...on) => timed(undefined, type, ...on)
  /** `ms` after it came down, whenever the page gets to hear of it: how fast it goes is what is asked for, on a slow machine too. */
  const timed = (ms, type, ...on) => {
    if (type === "touchStart") since = Date.now()
    return cdp ? cdp.send("Input.dispatchTouchEvent", { type, touchPoints: on.map(([x, y]) => ({ x, y })), ...(ms !== undefined && { timestamp: (since + ms) / 1000 }) }) : v.page.evaluate(touched, [type, on[0], ms])
  }
  return {
    /** Stays on it until `shows` is there. */
    async holds(it, shows) {
      const b = await it.boundingBox()
      await touch("touchStart", [b.x + Math.min(60, b.width / 2), b.y + b.height / 2])
      await shows.waitFor()
      await touch("touchEnd")
    },
    /** `held`: what is done before it is let go; `stay`: how long it stays first. */
    async swipes(from, to, n = 8, held, stay = 0) {
      await timed(0, "touchStart", from)
      await rest(stay)
      for (let i = 1; i <= n; i++, await rest(16)) await timed(stay + i * 16, "touchMove", [0, 1].map((k) => from[k] + ((to[k] - from[k]) * i) / n))
      await held?.()
      await timed(held ? undefined : stay + n * 16 + 16, "touchEnd")
    },
    /** Two fingers on either side of a point, `from` and then `to` away from it. */
    async pinches([x, y], from, to) {
      await tools(v)
      const both = (d) => [[x - d, y], [x + d, y]]
      await touch("touchStart", ...both(from))
      for (let i = 1; i <= 10; i++, await rest(16)) await touch("touchMove", ...both(from + ((to - from) * i) / 10))
      await touch("touchEnd")
    },
  }
}
/** On which side of its chat a message stands. */
export const sideOf = (m) =>
  m.locator(".bubble").first().evaluate((el) => {
    const a = el.getBoundingClientRect(), b = el.closest(".thread").getBoundingClientRect()
    return a.left - b.left < b.right - a.right ? "left" : "right"
  })
/** Pastes into the box, as the browser does: files by their names, and words. */
export function pastes(v, files, words) {
  if (files.length) takes()
  return box(v).evaluate(
    (el, [files, words]) => {
      const d = new DataTransfer()
      for (const [name, type, data] of files) d.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name, { type }))
      if (words) d.setData("text/plain", words)
      el.focus()
      if (el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })) && words) document.execCommand("insertText", false, words)
    },
    [files, words],
  )
}
/** Files that are dragged; `where` is what they are over. */
export const dragged = (v, ...names) =>
  v.page.evaluateHandle((names) => {
    const d = new DataTransfer()
    for (const name of names) d.items.add(new File(["Four refunds failed."], name, { type: "text/plain" }))
    return d
  }, names)
/** Selects words of a message with the mouse: Firefox tells a selection that a script made from one that a hand did. */
export async function selects(m, words) {
  const p = m.locator("p").first(), { mouse } = m.page(), more = m.getByRole("button", { name: "Show more" })
  if (await more.count()) {
    await more.click()
    await until("it is still", () => still({ page: m.page() }))
  }
  await p.scrollIntoViewIfNeeded()
  const [from, to] = await p.evaluate((p, words) => {
    getSelection().removeAllRanges()
    const text = p.firstChild, at = text.data.indexOf(words), part = document.createRange()
    const side = (i, end) => (part.setStart(text, i), part.setEnd(text, i + 1), ((b) => [end ? b.right - 1 : b.left + 1, b.y + b.height / 2])(part.getBoundingClientRect()))
    return [side(at), side(at + words.length - 1, true)]
  }, words)
  await mouse.move(...from)
  await mouse.down()
  await mouse.move(...to, { steps: 4 })
  await mouse.up()
}
/** Leaves 56 messages of carol's in General, which takes two minutes: a chat takes 30 in one. */
export async function past() {
  const { main } = kept(), said = () => api("alice", "GET", `/v1/conversations/${main}/messages?limit=100`).messages.filter((m) => m.body.startsWith("Past ")).length
  if (said() >= 56) return
  await rest(61_000)
  for (let i = 1; i <= 28; i++) stage("say", "carol", "main", `Past ${i} (${once})${i === 3 ? " medlar" : ""}`)
  await rest(61_000)
  for (let i = 29; i <= 56; i++) stage("say", "carol", "main", `Past ${i} (${once})`)
}
/** How wide and how tall a PNG is. */
export const sizeOf = (file) => ((b) => [b.readUInt32BE(16), b.readUInt32BE(20)])(fs.readFileSync(file))
/** Refuses the next one that goes to `where`, the way the server says no. */
export const refuses = (v, where, status, body, headers = {}) => v.page.route(where, (r) => (r.request().method() === "GET" ? r.fallback() : r.fulfill({ status, headers, contentType: "application/problem+json", body: JSON.stringify({ title: "No", status, ...body }) })), { times: 1 })
export const MESSAGES = /\/v1\/(agents\/[^/]+\/)?messages$/
