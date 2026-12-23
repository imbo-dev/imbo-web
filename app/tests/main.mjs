// The main ways through the web app, in a real browser on the server and the computer tests/stage.py brings up.
//
//     node tests/main.mjs <folder for pictures> [part…]     parts in PARTS below; all of them when none is named
//
// Takes the same variables as stage.py: IMBO_TEST_HOME, IMBO_TEST_PORT, WEB_ORIGIN (where `pnpm dev` is open), IMBO_SCRIPTS.
// Prints PASS or FAIL for every step, what the pages logged as errors, and exits 1 when anything failed. A step that fails
// leaves a picture. Codes are read from the server's log and never printed.
import { execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"

const [out, ...asked] = process.argv.slice(2)
if (!out) throw new Error("node tests/main.mjs <folder for pictures> [part…]")
const here = path.dirname(fileURLToPath(import.meta.url)), L = process.env.IMBO_TEST_HOME ?? "/tmp/imbo-t", base = process.env.WEB_ORIGIN ?? "http://localhost:5190"
fs.mkdirSync(out, { recursive: true })
// Playwright is installed globally, by pnpm.
const cli = execFileSync("/bin/sh", ["-c", 'grep -o "/[^ \\"]*playwright/cli.js" "$(command -v playwright)" | head -1'], { encoding: "utf8" }).trim()
const root = path.dirname(execFileSync("/bin/sh", ["-c", "command -v playwright"], { encoding: "utf8" }).trim())
const { chromium } = createRequire(fs.existsSync(cli) ? cli : path.join(root, fs.readFileSync(path.join(root, "playwright"), "utf8").match(/\.\.\/global\/[^" ]*playwright\/cli\.js/)[0]))("playwright")

const stage = (...args) => execFileSync("python3", [path.join(here, "stage.py"), ...args], { encoding: "utf8" }).trim()
const kids = []
/** A stage command that goes on: `said(words)` waits until it printed them. */
function going(...args) {
  const p = spawn("python3", [path.join(here, "stage.py"), ...args], { stdio: ["ignore", "pipe", "inherit"] })
  let text = ""
  p.stdout.on("data", (d) => (text += d))
  kids.push(p)
  return {
    async said(words) {
      for (let i = 0; i < 150; i++, await rest(100)) if (text.includes(words)) return text
      throw new Error(`never said ${words}: ${text}`)
    },
  }
}
const rest = (ms) => new Promise((r) => setTimeout(r, ms))
const mails = (to) => [...fs.readFileSync(`${L}/server.log`, "utf8").matchAll(/mail-log-only code=(\d{6}) email=(\S+)$/gm)].filter((m) => m[2] === to)
/** What is said is said once: the parts can be run again on the same server. */
const once = Date.now().toString(36).slice(-4)
const kept = () => JSON.parse(fs.readFileSync(`${L}/stage.json`, "utf8"))

const browser = await chromium.launch({ args: ["--use-angle=metal"] })
const failed = [], logged = new Set(), open = []
let part = ""
/** A page of someone's; signed in when they were before. */
async function visit(who, { w = 1280, h = 800, touch = false } = {}) {
  const at = `${L}/${who}.state.json`
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, locale: "en-US", permissions: ["clipboard-read", "clipboard-write"], storageState: fs.existsSync(at) ? at : undefined })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  // Expected: who it is before anyone signed in, and a new account that has to give a name first.
  page.on("pageerror", (e) => logged.add(`${part}: ${e.message}`))
  page.on("console", (m) => m.type() === "error" && !/\/v1\/(me|web\/session)$/.test(m.location().url) && logged.add(`${part}: ${m.text()}`))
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
      await page.evaluate(() => Promise.race([new Promise((r) => setTimeout(r, 1500)), Promise.all(document.getAnimations().map((a) => a.effect?.getComputedTiming().iterations !== Infinity && a.finished.catch(() => {})))]).then(() => {}))
      await page.screenshot({ path: `${out}/${name}.png` })
    },
    async signIn(email, press = "Send the code") {
      const n = mails(email).length
      await page.getByLabel("Email").fill(email)
      await this.key(press).click()
      for (let i = 0; i < 80 && mails(email).length === n; i++) await rest(100)
      await page.getByRole("textbox").first().waitFor()
      await rest(600)
      await page.keyboard.type(mails(email).at(-1)[1], { delay: 30 })
    },
  }
  open.push(context)
  return v
}
async function step(what, v, run) {
  try {
    await run()
    console.log(`PASS ${part} · ${what}`)
  } catch (e) {
    failed.push(what)
    console.log(`FAIL ${part} · ${what} — ${e.message.split("\n").slice(0, 6).join(" ").replace(/\s+/g, " ").slice(0, 400)}`)
    await v?.snap(`fail-${part}-${failed.length}`)
    throw new Error("stop")
  }
}
/** Presses a tool of the first message that says `words`. */
async function tool(v, words, name) {
  const line = v.page.locator(".m-line", { hasText: words }).first()
  await line.hover()
  await v.page.locator(".m", { has: line }).first().getByRole("button", { name, exact: true }).first().click()
}
const sees = (v, words) => v.text(words).waitFor()
const at = (v, pattern) => v.page.waitForURL(pattern)

const PARTS = {
  async signin() {
    fs.rmSync(`${L}/alice.state.json`, { force: true })
    const a = await visit("alice")
    await step("a page asked for before signing in opens after it", a, async () => {
      await a.go("/settings/computers")
      await a.signIn("alice@imbo.test")
      await at(a, /\/settings\/computers/)
      await sees(a, "seed")
      await a.keep()
    })
  },

  async sessions() {
    const a = await visit("alice")
    await step("what is said to a session is delivered to it", a, async () => {
      await a.go("/sessions")
      await a.key(/more|Release notes/).waitFor()
      await a.go(`/sessions/${kept().agents["Release notes"]}`)
      await a.says("Message Release notes", `Put the breaking changes first (${once}).`)
      await a.page.keyboard.press("Enter")
      await a.page.getByRole("log").getByText(`Put the breaking changes first (${once}).`).waitFor()
      await a.page.getByRole("img", { name: "Read" }).last().waitFor()
    })
    await step("what it answers comes in by itself", a, async () => {
      stage("reply", "Release notes", `Done: three breaking changes are on top (${once}).`)
      await sees(a, `Done: three breaking changes are on top (${once}).`)
      await a.snap("sessions")
    })
  },

  async ask() {
    const a = await visit("alice"), p = await visit("alice", { w: 390, h: 844, touch: true })
    const one = going("ask", "pnpm", "test")
    await step("a session that asks is on top, and Allow reaches its tool", a, async () => {
      await one.said("asked")
      await a.go("/sessions")
      await a.key(/Release checks.*Wants to run a command/).click()
      await a.key("Allow").click()
      await one.said("'behavior': 'allow'")
      await sees(a, "pnpm test")
    })
    const two = going("ask", "rm -rf build")
    await step("Don't allow, on a phone", p, async () => {
      await two.said("asked")
      await p.go("/sessions")
      await p.key(/Release checks.*Wants to run a command/).click()
      await p.key("Don't allow").click()
      await two.said("'behavior': 'deny'")
      await p.snap("ask-phone")
    })
  },

  async job() {
    const a = await visit("alice"), pc = going("job")
    await step("a program's question is on top of the sessions, and the answer goes back", a, async () => {
      await pc.said('"job"')
      await a.go("/sessions")
      await a.key("Error watcher is waiting for your OK").click()
      await sees(a, "fly deploy --image shop:420")
      await a.key("Allow").click()
      await pc.said("job_answer")
    })
    await step("its result shows", a, async () => {
      await a.key(/Checkout answers 502.*Done/).click()
      await sees(a, "Rolled back to 420.")
      await a.snap("job")
    })
  },

  async fresh() {
    const a = await visit("alice")
    await step("a new session in a folder that was used before opens with what was said", a, async () => {
      await a.go("/sessions")
      await a.key("New").click()
      await a.says("What should it do?", "List what is missing in the checkout events.")
      await a.sheet().getByRole("radio", { name: /shop$/ }).last().click()
      await a.key("Start").click()
      await at(a, /\/sessions\/[0-9a-f-]{20,}/)
      await a.page.getByPlaceholder(/^Message /).waitFor()
    })
    await step("one in a new folder waits for its computer, stays in the list, and can be dropped", a, async () => {
      await a.key("New").click()
      await a.says("What should it do?", "See what is here.")
      await a.sheet().getByRole("radio", { name: /shop$/ }).last().click()
      await a.key("Other").click()
      await a.sheet().getByRole("button", { name: /^new/ }).first().click()
      await a.key("Start").click()
      await sees(a, "Waiting for an OK on seed")
      await a.key(/Release notes|more idle/).click()
      await a.key(/See what is here.*Waiting for an OK/).click()
      await a.key("Stop waiting").click()
      await sees(a, "Canceled")
      await a.snap("fresh")
    })
  },

  async channel() {
    const a = await visit("alice"), { group, channel } = kept()
    await step("said in a channel, with a session named", a, async () => {
      await a.go(`/groups/${group}/${channel}`)
      await a.says("Message # payments", `Which refunds failed today (${once})? @Payments`)
      await a.page.getByRole("option", { name: /Payments API/ }).first().click()
      await a.page.keyboard.press("Enter")
      await a.page.getByRole("log").getByText(`Which refunds failed today (${once})?`).waitFor()
    })
    await step("a topic opens from it once something is said there", a, async () => {
      await tool(a, `Which refunds failed today (${once})?`, "Open a topic")
      const side = a.page.getByRole("complementary")
      await side.getByRole("combobox").fill("All four over 500. The bank gives up on us.")
      await a.page.keyboard.press("Enter")
      await side.getByRole("log").getByText("All four over 500.").waitFor()
      await a.page.getByRole("button", { name: /^All four over 500 1 message/ }).waitFor()
      await a.snap("topic")
    })
    await step("wrapped up, what came of it is in the channel", a, async () => {
      await a.key("Wrap up").click()
      await a.page.getByLabel("What came of it").fill(`We wait 40 seconds from now on (${once}).`)
      await a.key("Send to # payments").click()
      await a.page.getByRole("log", { name: "Messages with payments" }).getByText(`We wait 40 seconds from now on (${once}).`).waitFor()
      await a.snap("wrapped")
    })
  },

  async huddle() {
    const a = await visit("alice"), { group } = kept()
    await step("a huddle starts with a session and a person", a, async () => {
      await a.go("/chats")
      await a.key("Jump to").waitFor()
      await a.page.keyboard.press("Meta+k")
      await a.page.getByRole("option", { name: "Start a huddle" }).click()
      await a.sheet().getByLabel("First message").fill(`Release night (${once})`)
      await a.sheet().getByRole("checkbox", { name: /^Release notes/ }).click()
      await a.sheet().getByRole("checkbox", { name: "bob", exact: false }).last().click()
      await a.key("Start it").click()
      await a.page.getByRole("log").getByText(`Release night (${once})`).waitFor()
      await a.snap("huddle")
    })
    await step("and becomes a channel of a group", a, async () => {
      await a.key("Make it a channel").click()
      await a.key("Release team").last().click()
      await at(a, new RegExp(`/groups/${group}/`))
      await a.page.getByRole("log").getByText(`Release night (${once})`).waitFor()
    })
  },

  async group() {
    const a = await visit("alice"), b = await visit("bob"), name = `Night shift ${once}`
    await step("a group is made, and a contact invited to it", a, async () => {
      await a.go("/groups/new")
      await a.page.getByRole("radio", { name: "Make a group" }).click()
      await a.page.getByLabel("Name", { exact: true }).fill(name)
      await a.page.getByRole("checkbox", { name: "bob" }).click()
      await a.page.getByRole("button", { name: /Make/ }).last().click()
      await at(a, /\/groups\/\d+/)
      await a.page.getByRole("region", { name }).first().waitFor()
    })
    await step("they join from the web, and pick who of theirs listens", b, async () => {
      await b.go("/login")
      if (!fs.existsSync(`${L}/bob.state.json`)) await b.signIn("bob@imbo.test")
      await b.page.getByRole("navigation").first().waitFor()
      await b.keep()
      await b.go("/groups/new")
      await sees(b, name)
      await b.snap("invited")
      await b.key("Join", true).click()
      await at(b, /\/groups\/\d+\/settings\/sessions/)
      await b.page.getByRole("checkbox", { name: /Payments API/ }).click()
      await b.key("Save").click()
      await b.snap("joined")
    })
  },

  async link() {
    const a = await visit("alice"), d = await visit("dave", { w: 390, h: 844, touch: true }), { group } = kept()
    let url = ""
    await step("a link into the group is made", a, async () => {
      await a.go(`/groups/${group}/invite`)
      await a.key(/^Make an(other)? invite link/).click()
      await a.key("Make link").click()
      url = await a.page.locator("text=/imbo.*\\/i\\//").first().innerText()
    })
    await step("someone new signs up through it, on a phone, and is in the group", d, async () => {
      await d.go(`/i/${url.trim().split("/i/")[1]}`)
      await sees(d, "alice invites you to")
      await d.snap("link")
      await d.key("Sign in with email and join").click()
      await d.signIn(`dave${once}@imbo.test`)
      await d.page.getByLabel("Name").fill("Dave")
      await d.key("Done").click()
      await d.key(/Join/).click()
      await at(d, new RegExp(`/groups/${group}`))
      await d.keep()
      await d.snap("link-in")
    })
  },

  async contacts() {
    const c = await visit("carol"), d = await visit("dave", { w: 390, h: 844, touch: true }), { people } = kept()
    await step("someone is found by ID and asked", d, async () => {
      await d.go("/contacts/new")
      await d.page.getByLabel("Account ID or email").fill(String(people.carol))
      await sees(d, "carol")
      await d.page.getByLabel("Add a note").fill("Dave from the release team")
      await d.key("Send request").click()
      await sees(d, "Waiting for them to accept")
    })
    await step("they accept, and see it by themselves", c, async () => {
      await c.go("/login")
      if (!fs.existsSync(`${L}/carol.state.json`)) await c.signIn("carol@imbo.test")
      await c.page.getByRole("navigation").first().waitFor()
      await c.keep()
      await c.go("/contacts")
      await sees(c, "Dave from the release team")
      await c.snap("request")
      await c.key("Accept").click()
    })
    await step("the two can write", d, async () => {
      await d.go(`/chats/p${people.carol}`)
      await d.says("Message carol", `Hello (${once})`)
      await d.key("Send").click()
      await d.page.getByRole("log").getByText(`Hello (${once})`).waitFor()
      await c.go("/chats")
      await c.key(new RegExp(`Dave.*Hello \\(${once}\\)`)).click()
      await c.page.getByRole("log").getByText(`Hello (${once})`).waitFor()
      await c.snap("chat")
    })
  },

  async forward() {
    const a = await visit("alice"), { group, channel, agents } = kept()
    await step("two messages go to a session with a line", a, async () => {
      await a.go(`/groups/${group}/${channel}`)
      await tool(a, "Refunds over 500 fail", "More")
      await a.key("Select several").click()
      await a.page.locator(".m-line", { hasText: "Which refunds failed" }).last().click()
      await a.key("Forward").click()
      await a.sheet().getByRole("checkbox", { name: /^Release notes/ }).first().click()
      await a.sheet().getByLabel("Add a note").fill(`For the notes (${once})`)
      await a.sheet().getByRole("button", { name: /Forward/ }).last().click()
      await a.sheet().waitFor({ state: "detached" })
    })
    await step("there it opens as a record", a, async () => {
      await a.go(`/sessions/${agents["Release notes"]}`)
      await a.page.getByRole("log").getByText(`For the notes (${once})`).waitFor()
      await a.page.getByRole("button", { name: /From.*payments/ }).last().click()
      await a.page.getByRole("log", { name: "Chat history" }).getByText("Refunds over 500 fail").waitFor()
      await a.snap("record")
    })
  },

  async me() {
    const d = await visit("dave")
    await step("a new name shows", d, async () => {
      await d.go("/settings/account")
      const name = d.page.getByLabel("Name")
      await name.fill("Dave K")
      await name.press("Enter")
      await d.page.getByText("Dave K").first().waitFor()
    })
    await step("signed out, the page is the sign-in page", d, async () => {
      await d.key("Sign out").click()
      await d.page.getByLabel("Email").waitFor()
      await rest(700)
      await d.snap("bye")
      await d.go("/sessions")
      await d.page.getByLabel("Email").waitFor()
      fs.rmSync(`${L}/dave.state.json`, { force: true })
    })
  },
}

for (const name of asked.length ? asked : Object.keys(PARTS)) {
  part = name
  try {
    await PARTS[name]()
  } catch (e) {
    if (e.message !== "stop") failed.push(name), console.log(`FAIL ${name} — ${e.message.slice(0, 400)}`)
  }
  for (const c of open.splice(0)) await c.close()
  for (const p of kids.splice(0)) p.kill()
}
await browser.close()
for (const x of logged) console.log(`LOG ${x.slice(0, 300)}`)
console.log(failed.length ? `${failed.length} failed` : "all passed")
process.exit(failed.length || logged.size ? 1 : 0)
