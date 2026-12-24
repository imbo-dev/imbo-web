// What the browser scripts here share (main.mjs, chat.mjs, people.mjs, cases.mjs, folk.mjs, edges.mjs, prod.mjs): signed-in pages of the people on the
// server tests/stage.py brings up, and steps that say PASS or FAIL.
//
//     node tests/<script>.mjs <folder for pictures> [part…]     every part when none is named
//
// Takes the same variables as stage.py: IMBO_TEST_HOME, IMBO_TEST_PORT, WEB_ORIGIN (where `pnpm dev` is open), IMBO_SCRIPTS.
// ENGINE=webkit or firefox runs them in what Safari or Firefox is made of, once `playwright install` has fetched it. There what
// was copied is read from what the page put on the clipboard, a finger is made of events and scrolls nothing, and a step that
// takes more than that says SKIP. Only Chromium starts a video by itself, focuses a key that was clicked and has the touches of
// `phone`; Firefox takes no file pasted by a script.
// PATIENCE=3 waits three times as long for what doesn't come, on a computer that has other things to do.
// What the pages logged as errors fails a run too. A step that fails leaves a picture and ends its part. Codes are read from
// the server's log and never printed.
import { execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"

const [out, ...asked] = process.argv.slice(2)
if (!out) throw new Error("node tests/<script>.mjs <folder for pictures> [part…]")
const here = path.dirname(fileURLToPath(import.meta.url))
export const L = process.env.IMBO_TEST_HOME ?? "/tmp/imbo-t"
const base = process.env.WEB_ORIGIN ?? "http://localhost:5190"
fs.mkdirSync(out, { recursive: true })
// Playwright is installed globally, by pnpm.
const cli = execFileSync("/bin/sh", ["-c", 'grep -o "/[^ \\"]*playwright/cli.js" "$(command -v playwright)" | head -1'], { encoding: "utf8" }).trim()
const root = path.dirname(execFileSync("/bin/sh", ["-c", "command -v playwright"], { encoding: "utf8" }).trim())
const playwright = createRequire(fs.existsSync(cli) ? cli : path.join(root, fs.readFileSync(path.join(root, "playwright"), "utf8").match(/\.\.\/global\/[^" ]*playwright\/cli\.js/)[0]))("playwright")

export const stage = (...args) => execFileSync("python3", [path.join(here, "stage.py"), ...args], { encoding: "utf8" }).trim()
const kids = []
/** A stage command that goes on: `said(words)` waits until it printed them, `tell(words)` is a line for it to read. */
export function going(...args) {
  const p = spawn("python3", [path.join(here, "stage.py"), ...args], { stdio: ["pipe", "pipe", "inherit"] })
  let text = ""
  p.stdout.on("data", (d) => (text += d))
  kids.push(p)
  return {
    async said(words) {
      for (let i = 0; i < 150; i++, await rest(100)) if (text.includes(words)) return text
      throw new Error(`never said ${words}: ${text}`)
    },
    tell: (words) => p.stdin.write(`${words}\n`),
    stop: () => p.kill(),
  }
}
export const rest = (ms) => new Promise((r) => setTimeout(r, ms))
const patience = Number(process.env.PATIENCE ?? 1)
/** Waits until `look` gives something true. */
export async function until(what, look, ms = 8000) {
  for (const end = Date.now() + ms * patience; Date.now() < end; await rest(100)) if (await look()) return
  throw new Error(`never: ${what}`)
}
const mails = (to) => [...fs.readFileSync(`${L}/server.log`, "utf8").matchAll(/mail-log-only code=(\d{6}) email=(\S+)$/gm)].filter((m) => m[2] === to)
const fromLog = (email) => {
  const n = mails(email).length
  return async () => {
    for (let i = 0; i < 80 && mails(email).length === n; i++) await rest(100)
    return mails(email).at(-1)[1]
  }
}
/** What is said is said once: the parts can be run again on the same server. */
export const once = Date.now().toString(36).slice(-4)
export const kept = () => JSON.parse(fs.readFileSync(`${L}/stage.json`, "utf8"))

const engine = process.env.ENGINE || "chromium"
export const chrome = engine === "chromium"
/** Files a script pastes: the browser hands the page none of them. */
export const takes = () => {
  if (engine === "firefox") throw new Unable("Firefox takes no file pasted by a script")
}
/** What only Chromium's own tools do: the step that asks for it is left out elsewhere. */
export class Unable extends Error {}
export const tools = (v) => {
  if (!chrome) throw new Unable("only in Chromium")
  return v.page.context().newCDPSession(v.page)
}
/** In the page: what it copied can be read back, once the browser took it. */
const copies = () => {
  if (!navigator.clipboard) return
  const its = navigator.clipboard, text = its.writeText.bind(its), write = its.write?.bind(its)
  let last
  its.writeText = async (x) => (await text(x), (last = [{ types: ["text/plain"], getType: async () => new Blob([x]) }]), undefined)
  if (write) its.write = async (x) => (await write(x), (last = x), undefined)
  its.read = async () => last ?? []
  its.readText = async () => (await (await last?.find((x) => x.types.includes("text/plain"))?.getType("text/plain"))?.text()) ?? ""
}
const browser = await playwright[engine].launch(chrome ? { args: ["--use-angle=metal"] } : {})
const failed = [], logged = new Set(), open = []
let part = ""
// The server takes 600 requests a minute from one sign-in. A script is faster than a person, and the next one goes on with the
// same sign-ins, so the last minute's are kept.
const PACE = `${L}/pace.json`, paced = fs.existsSync(PACE) ? JSON.parse(fs.readFileSync(PACE, "utf8")) : {}
const lately = (who) => (paced[who] = (paced[who] ?? []).filter((at) => at > Date.now() - 60_000)).length
async function pace() {
  while (Object.keys(paced).some((who) => lately(who) > 420)) await rest(500)
}
/** A page of someone's; signed in when they were before. `calm`: they asked for less motion. */
export async function visit(who, { w = 1280, h = 800, touch = false, lang = "en-US", dark = false, calm = false } = {}) {
  const at = `${L}/${who}.state.json`
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, ...(engine !== "firefox" && { isMobile: touch }), locale: lang, colorScheme: dark ? "dark" : "light", reducedMotion: calm ? "reduce" : "no-preference", ...(chrome && { permissions: ["clipboard-read", "clipboard-write"] }), storageState: fs.existsSync(at) ? at : undefined })
  if (!chrome) await context.addInitScript(copies)
  context.on("request", (r) => r.url().includes("/v1/") && (paced[who] ??= []).push(Date.now()))
  const page = await context.newPage()
  page.setDefaultTimeout(8000 * patience)
  // Each asks for a dozen things.
  for (const how of ["goto", "reload"]) {
    const load = page[how].bind(page)
    page[how] = async (...x) => (await pace(), load(...x))
  }
  // Expected: who it is before anyone signed in, and a new account that has to give a name first.
  // Safari says as much of what a page that is left was still asking for; what the server really refuses it says in other words, too.
  const left = /due to access control checks|WebSocket connection to .* failed|ResizeObserver loop completed/
  page.on("pageerror", (e) => (chrome || !left.test(e.message)) && logged.add(`${part}: ${e.message}`))
  page.on("console", (m) => m.type() === "error" && !/\/v1\/(me|web\/session)$/.test(m.location().url) && (chrome || !left.test(m.text())) && logged.add(`${part}: ${m.text()} ${m.location().url}`))
  const v = {
    page,
    go: (to) => page.goto(base + to),
    key: (name, exact = false) => page.getByRole("button", { name, exact }).first(),
    sheet: () => page.getByRole("dialog").last(),
    text: (words, exact = false) => page.getByText(words, { exact }).last(),
    says: (name, words) => page.getByPlaceholder(name).last().fill(words),
    keep: () => context.storageState({ path: at }),
    /** A picture, once what moves has come to rest. */
    async snap(name) {
      await rest(150)
      await page.evaluate(() => Promise.race([new Promise((r) => setTimeout(r, 1500)), Promise.all(document.getAnimations().map((a) => a.timeline === document.timeline && a.effect?.getComputedTiming().iterations !== Infinity && a.finished.catch(() => {})))]).then(() => {}))
      await page.screenshot({ path: `${out}/${name}.png` })
    },
    /** `code`: asked before the mail goes out, gives what then reads the code in it. */
    async signIn(email, press = "Send the code", code = fromLog) {
      const read = code(email)
      await page.getByLabel("Email").fill(email)
      await this.key(press).click()
      const digits = await read()
      await page.getByRole("textbox").first().waitFor()
      await rest(600)
      await page.keyboard.type(digits, { delay: 30 })
    },
    /** Signs in as `who` unless they are; someone new gets their name. */
    async enter() {
      if (fs.existsSync(at)) return
      await v.go("/login")
      const phone = v.key("Sign in with email", true)
      if (touch) await phone.click()
      await v.signIn(`${who}@imbo.test`)
      const inside = page.getByRole("navigation").first(), name = page.getByLabel("Name", { exact: true }), look = v.key("Look around first")
      await inside.or(name).or(look).first().waitFor()
      if (await name.isVisible()) {
        await name.fill(who[0].toUpperCase() + who.slice(1))
        await page.keyboard.press("Enter")
        await inside.or(look).first().waitFor()
      }
      if (await look.isVisible()) await look.click()
      await inside.waitFor()
      await v.keep()
    },
  }
  open.push(context)
  return v
}
/** What went wrong and, of what was tried, only the end. */
function brief(message) {
  const all = message.replace(/\x1b\[\d+m/g, "").split("\n").map((l) => l.trim()).filter(Boolean)
  return [...all.slice(0, 3), ...all.slice(Math.max(3, all.length - 6))].join(" | ").slice(0, 900)
}
export async function step(what, v, run) {
  try {
    await pace()
    await run()
    console.log(`PASS ${part} · ${what}`)
  } catch (e) {
    if (e instanceof Unable) return console.log(`SKIP ${part} · ${what} — ${e.message}`)
    failed.push(what)
    console.log(`FAIL ${part} · ${what} — ${brief(e.message)}`)
    await v?.snap(`fail-${part}-${failed.length}`)
    throw new Error("stop")
  }
}
/** Presses a tool of the first message that says `words`. */
export async function tool(v, words, name) {
  const line = v.page.locator(".m-line", { hasText: words }).first()
  const key = v.page.locator(".m", { has: line }).first().getByRole("button", { name, exact: true }).first()
  // The messages may still be on their way to where they stay, and leave the pointer beside the line.
  for (let i = 0; i < 20; i++) {
    await line.hover()
    if (await key.click({ trial: true, timeout: 300 }).then(() => true, () => false)) break
  }
  await key.click()
}
/** What the page logs from here on about `pattern` (its words, then the address) fails nothing: the step makes it happen. */
export function expects(v, pattern) {
  for (const heard of v.page.listeners("console")) {
    v.page.on("console", (m) => pattern.test(`${m.text()} ${m.location().url}`) || heard(m))
    v.page.off("console", heard)
  }
}
export const sees = (v, words) => v.text(words).waitFor()
export const at = (v, pattern) => v.page.waitForURL(pattern)

/** Runs the parts asked for, one after another, and ends the process. */
export async function run(parts) {
  for (const name of asked.length ? asked : Object.keys(parts)) {
    part = name
    try {
      await parts[name]()
    } catch (e) {
      if (e.message !== "stop") failed.push(name), console.log(`FAIL ${name} — ${e.message.slice(0, 400)}`)
    }
    for (const c of open.splice(0)) {
      // An answer still held on its way has no page to go to. The part may have closed it itself.
      for (const x of [c, ...c.pages()]) await x.unrouteAll({ behavior: "ignoreErrors" }).catch(() => {})
      await c.close()
    }
    for (const p of kids.splice(0)) p.kill()
  }
  await browser.close()
  fs.writeFileSync(PACE, JSON.stringify(paced))
  for (const x of logged) console.log(`LOG ${x.slice(0, 300)}`)
  console.log(failed.length ? `${failed.length} failed` : "all passed")
  process.exit(failed.length || logged.size ? 1 : 0)
}
