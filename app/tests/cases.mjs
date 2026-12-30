// The steps of docs/TEST.md that main.mjs, chat.mjs and people.mjs don't check; how to run it is in kit.mjs. A part goes by its
// case's number, `tc362`, and a step says which of the case's it is. Each part puts back what it changed of alice's.
import fs from "node:fs"
import path from "node:path"
import { agent, ALL, api, attach, box, channel, chat, clear, clip, codes, does, done, dragged, fakes, far, ffmpeg, field, file, finder, finds, finger, flat, found, friends, gone, group, groupMenu, hand, idOf, inside, inSight, LATE, leave, lines, list, log, looked, MESSAGES, msg, must, named, night, none, NONE, one, opens, past, pastes, person, picture, press, puts, rail, reach, refuses, row, seekbar, seeks, selects, sends, session, share, sideOf, sizeOf, small, still, stored, tmp, top, unfold, whole, zh } from "./acts.mjs"
import { at, chrome, expects, going, kept, L, once, rest, run, sees, stage, step, tool, tools, until, visit } from "./kit.mjs"

/** A video the browser can't play; Safari plays what the others can't. */
const noFilm = (name) => (chrome ? ffmpeg(name, "-i", "testsrc=duration=1:size=320x240:rate=30", "-c:v", "prores_ks", "-profile:v", "0") : file(name, "no film"))

// `chat` opens one something was said in.
if (!api("alice", "GET", "/v1/conversations").conversations.some((c) => c.peer?.id === idOf("bob"))) stage("say", "bob", "alice", "Hello")

await run({
  // ── Signing in, and what a page does without an answer ──────────────────────

  async tc102() {
    const who = `web-${once}`, w = await visit(who)
    expects(w, /\/v1\/(auth|web|me)/)
    await step("30: someone new gets a code, and a wrong one says how many tries are left", w, async () => {
      await w.go("/register")
      await at(w, /\/login/)
      await field(w, "Email").fill(`${who}@imbo.test`)
      await w.key("Send code").click()
      await one(w, "heading", "Code sent").waitFor()
      await rest(600)
      await w.page.keyboard.type("000000", { delay: 30 })
      await sees(w, "Incorrect code. 4 tries left.")
    })
    await step("31: the right one asks for a name", w, async () => {
      await rest(600)
      await w.page.keyboard.type(codes(who).at(-1), { delay: 30 })
      await one(w, "heading", "Your profile").waitFor()
      await field(w, "Name").waitFor()
    })
    await step("32: a name of digits is refused, a good one leads to the page that welcomes", w, async () => {
      await field(w, "Name").fill("12345")
      await press(w, "Use this").click()
      await sees(w, "Names can’t be all digits")
      await field(w, "Name").fill("Wren")
      await press(w, "Use this").click()
      await at(w, /\/welcome/)
      await sees(w, "Wren")
      must(/\b\d{8}\b/.test(await w.page.locator("body").innerText()), "the account ID is on the card")
    })
    await step("33: without a computer and without a chat, both pages say so", w, async () => {
      await w.key("Skip").click()
      await sees(w, "No computer connected")
      await rail(w, /^Chats/).click()
      await sees(w, "No chats")
    })
    const a = await inside("alice")
    // Its cookies are taken away while it still asks.
    expects(a, /ERR_FAILED|401 \(Unauthorized\)|\/v1\/(me|web|auth)/)
    await step("34: chats that can't be had are asked for again with a key", a, async () => {
      const all = /\/v1\/conversations(\?.*)?$/
      await a.page.route(all, (r) => r.abort())
      await a.go("/chats")
      await list(a).getByText("Check your connection").waitFor({ timeout: 30_000 })
      // The page asks again by itself too, and the key is gone once that answers.
      await Promise.all([list(a).getByRole("button", { name: "Retry" }).click({ timeout: 4000 }).catch(() => {}), a.page.unroute(all)])
      await row(a, "bob").waitFor()
    })
    await step("35: signed out under a chat, it opens again after signing in", a, async () => {
      await chat(a, "bob")
      const here = new URL(a.page.url()).pathname
      await a.page.context().clearCookies()
      await a.page.reload()
      await at(a, (u) => u.pathname === "/login" && u.search === `?next=${encodeURIComponent(here)}`)
      await a.signIn("alice@imbo.test")
      await at(a, (u) => u.pathname === here)
      await log(a).waitFor()
      await a.keep()
    })
    await step("36: on a narrow screen none of the pages goes sideways", a, async () => {
      await a.page.setViewportSize({ width: 390, height: 844 })
      for (const to of ["/sessions", "/chats", "/groups", "/settings", new URL(a.page.url()).pathname]) {
        await a.go(to)
        await a.page.waitForLoadState("networkidle")
        await flat(a)
      }
    })
  },

  // ── A session that is closed ───────────────────────────────────────────────

  async tc362() {
    const a = await inside("alice"), quiet = `${L}/h/code/shop/silent`, id = `55555555-aaaa-bbbb-cccc-${String(Date.now()).slice(-12)}`, title = `t362n ${once}`
    const [first, second] = [`T362 one (${once})`, `T362 two (${once})`]
    await step("1: one that is open says nothing", a, async () => {
      await a.go(`/sessions/${agent("Release notes")}`)
      await log(a).waitFor()
      must((await log(a).locator(".halt").count()) === 0, "nothing after the last message")
    })
    try {
      await step("4: while it is being opened, that is what it says, and what was said isn't read yet", a, async () => {
        await a.go(`/sessions/${agent("Faster first screen")}`)
        if (session(agent("Faster first screen")).online) {
          await a.key("Details", true).click()
          await a.key("End session…").click()
          await a.key("End session", true).click()
        }
        await log(a).getByText("Send to reopen").waitFor({ timeout: 20_000 })
        fs.writeFileSync(quiet, "")
        await sends(a, first)
        await log(a).getByRole("status").getByText("Opening on seed").waitFor()
        await msg(a, first).getByRole("img", { name: "Not yet" }).waitFor()
        must((await log(a).locator(".working .typing i").first().evaluate((el) => getComputedStyle(el).animationName)) !== "none", "the dots move")
      })
      await step("5: when it doesn't come, it says so and what becomes of the message", a, async () => {
        await log(a).getByText("Couldn't open it on seed").waitFor({ timeout: 70_000 })
        await log(a).getByText("It didn't come online within 30 seconds. What you say now is kept, and it gets it once it's open again.").waitFor()
        await msg(a, first).getByRole("img", { name: "Not yet" }).waitFor()
      })
    } finally {
      fs.rmSync(quiet, { force: true })
    }
    await step("6: one there is no record of can't be opened, and says that", a, async () => {
      fakes(id, title)
      await until("it is there", () => api("alice", "GET", "/v1/agents").agents.some((x) => x.title === title && x.online), 15_000)
      fakes(id, title, "--remove")
      await until("it is closed", () => api("alice", "GET", "/v1/agents").agents.some((x) => x.title === title && !x.online), 15_000)
      await a.go(`/sessions/${api("alice", "GET", "/v1/agents").agents.find((x) => x.title === title).id}`)
      await sees(a, "Send to reopen")
      await sends(a, second)
      await log(a).getByText("Couldn't open it on seed").waitFor({ timeout: 15_000 })
      await log(a).getByText("No record of this session on that computer. What you say now is kept, and it gets it once it's open again.").waitFor()
    })
    await step("and the other one opens after all", a, async () => {
      await a.go(`/sessions/${agent("Faster first screen")}`)
      await sends(a, `T362 again (${once})`)
      await until("it is open", () => session(agent("Faster first screen")).online, 30_000)
    })
  },

  async tc364() {
    const a = await inside("alice"), words = `T364 PONG (${once})`
    await step("3: what a session that was opened answers is there by itself", a, async () => {
      await a.go(`/sessions/${agent("Faster first screen")}`)
      await log(a).waitFor()
      stage("reply", "Faster first screen", words)
      await msg(a, words).waitFor()
    })
  },

  // ── What a contact is let see ───────────────────────────────────────────────

  async tc495() {
    const ida = await person("ida")
    friends(ida, "alice")
    const a = await inside("alice"), page = `/contacts/${idOf(ida)}`
    await step("2: below, that a shared group shows them more", a, async () => {
      await a.go(page)
      await (await opens(a, NONE)).getByText("Shared group sessions stay visible").waitFor()
    })
    const n = await inside("alice", night)
    await step("6: on a phone it comes from below, and all of it is on the screen", n, async () => {
      await n.go(page)
      const sheet = await opens(n, NONE)
      for (const name of [/^All of them/, /^None/, /^Pick/]) await whole(n, sheet.getByRole("radio", { name }))
      await whole(n, sheet.getByRole("button", { name: "Done", exact: true }))
      must((await sheet.boundingBox()).y + (await sheet.boundingBox()).height >= 843, "it stands on the lower edge")
      await clear(n)
    })
    const c = await inside("alice", zh)
    await step("7: in Chinese", c, async () => {
      await c.go(page)
      await sees(c, "对方可见")
      const sheet = await opens(c, "仅限收件箱")
      for (const name of [/^全部/, /^一个都不给/, /^挑着给/]) await sheet.getByRole("radio", { name }).waitFor()
      await sheet.getByRole("button", { name: "完成", exact: true }).waitFor()
    })
  },

  async tc496() {
    const a = await inside("alice"), b = await inside("bob"), blog = (s) => s.getByRole("button", { name: /^blog/ }), notes = (s) => s.getByRole("checkbox", { name: /^Release notes/ })
    const all = ["Checkout rewrite", "Faster first screen", "Release notes"], theirs = (words) => b.page.getByText(words, { exact: true }).last()
    share("alice", "bob", "all")
    const job = going("job")
    await job.said("stopped")
    try {
      await step("2: with two computers, each can be given as a whole", a, async () => {
        await b.go(`/contacts/${idOf("alice")}`)
        await a.go(`/contacts/${idOf("bob")}`)
        const sheet = await opens(a, ALL)
        await sheet.getByRole("radio", { name: /^Pick/ }).click()
        for (const name of ["seed", "Mac mini"]) {
          await sheet.locator(".line", { hasText: name }).getByText("The whole computer").waitFor()
          await sheet.getByRole("switch", { name: `Let them see all of ${name}`, checked: false }).waitFor()
        }
      })
      await step("3: the whole computer takes its folders and sessions along", a, async () => {
        const sheet = a.sheet()
        await sheet.getByRole("switch", { name: "Let them see all of seed" }).click()
        await blog(sheet).click()
        for (const name of ["seed", "shop", "blog"]) await sheet.locator(".line", { hasText: name }).first().getByText("All, including future sessions").waitFor()
        for (const name of ["shop", "blog"]) must(await sheet.getByRole("switch", { name: `Let them see all of ${name}`, checked: true }).isDisabled(), `${name} goes with it`)
        must((await notes(sheet).getAttribute("aria-checked")) === "true" && (await notes(sheet).isDisabled()), "Release notes goes with it")
      })
      await step("4: they see what is on it", b, async () => {
        await done(a)
        await a.key("Every session in seed", true).waitFor()
        for (const name of all) await theirs(name).waitFor()
      })
      await step("5: and what is opened on it later", b, async () => {
        stage("many", "alice", "1")
        await theirs("Shard 01").waitFor({ timeout: 15_000 })
      })
      await step("6: taken back, the folders are free again; one session is all they see", b, async () => {
        const sheet = await opens(a, /^Every session in seed/)
        await sheet.getByRole("switch", { name: "Let them see all of seed" }).click()
        await sheet.getByRole("switch", { name: "Let them see all of blog", checked: false }).waitFor()
        must(await sheet.getByRole("switch", { name: "Let them see all of blog" }).isEnabled(), "blog can be given by itself")
        await blog(sheet).click()
        must((await notes(sheet).getAttribute("aria-checked")) === "false", "nothing is picked")
        await notes(sheet).click()
        await done(a)
        await a.key("Release notes", true).waitFor()
        await gone(theirs("Checkout rewrite"))
        await theirs("Release notes").waitFor()
        await none(theirs("Shard 01"))
      })
    } finally {
      job.stop()
    }
    await step("7: a computer that was signed out isn't listed, and one alone isn't either", a, async () => {
      await a.go("/settings/computers")
      await a.page.locator(".line", { hasText: "Mac mini" }).getByRole("button", { name: "Remove" }).click()
      await press(a, "Remove").click()
      await gone(a.sheet().getByText("Mac mini"))
      await a.go(`/contacts/${idOf("bob")}`)
      const sheet = await opens(a, "Release notes")
      await blog(sheet).waitFor()
      await none(sheet.getByText("The whole computer"))
    })
    share("alice", "bob", "all")
  },

  async tc497() {
    const a = await inside("alice"), where = /\/v1\/contacts\/\d+\/share$/
    share("alice", "bob", "all")
    expects(a, /ERR_FAILED|ERR_CONNECTION/)
    await step("1: until it is saved nothing behind it changes", a, async () => {
      await a.go(`/contacts/${idOf("bob")}`)
      const sheet = await opens(a, ALL)
      await sheet.getByRole("radio", { name: /^Pick/ }).click()
      await sheet.getByRole("button", { name: /^blog/ }).click()
      await sheet.getByRole("checkbox", { name: /^Release notes/ }).click()
      await a.key(ALL).waitFor()
    })
    await step("2: without an answer it stays open, says so and keeps what was picked", a, async () => {
      await a.page.route(where, (r) => (r.request().method() === "PUT" ? r.abort() : r.fallback()))
      await done(a)
      await a.sheet().getByText("Check your connection").waitFor()
      await a.sheet().getByRole("radio", { name: /^Pick/, checked: true }).waitFor()
      await a.sheet().getByRole("checkbox", { name: /^Release notes/, checked: true }).waitFor()
    })
    await step("3, 4: pressed again it is saved, and there after a reload", a, async () => {
      await a.page.unroute(where)
      await done(a)
      await a.key("Release notes", true).waitFor()
      await gone(a.page.getByRole("dialog"))
      await a.page.reload()
      await a.key("Release notes", true).waitFor()
    })
    share("alice", "bob", "all")
  },

  async tc498() {
    const a = await inside("alice"), b = await inside("bob"), words = `T498 to inbox (${once})`, to = (name) => a.page.locator(".comp").getByRole("button", { name }), menu = a.page.getByRole("group", { name: "To", exact: true })
    share("bob", "alice", "all")
    await step("5: a session they no longer let me see isn't who I write to any more", a, async () => {
      await chat(a, "bob")
      await to("To bob's inbox").click()
      await menu.getByRole("button", { name: /Payments API/ }).click()
      await to("To Payments API").waitFor()
      share("bob", "alice", "none")
      await to("To bob's inbox").click()
      await menu.getByRole("button", { name: "bob's inbox" }).waitFor()
      must((await menu.getByRole("button").count()) === 1, "only the inbox is left")
      await a.page.keyboard.press("Escape")
    })
    await step("6: what is said then goes to them", a, async () => {
      await sends(a, words)
      must(!(await msg(a, words).innerText()).includes("Payments API"), "no session over it")
      await chat(b, "alice")
      await msg(b, words).waitFor()
    })
    share("bob", "alice", "all")
  },

  async tc499() {
    const a = await inside("alice"), b = await inside("alice")
    share("alice", "bob", "all")
    await step("1: set on a computer, both pages say it", a, async () => {
      for (const v of [a, b]) {
        await v.go(`/contacts/${idOf("bob")}`)
        await v.key(ALL).waitFor()
      }
      stage("cli", "alice", "contact", "share", "bob", "none")
      for (const v of [a, b]) await v.key(NONE).waitFor()
    })
    await step("2: one that is open on the other page keeps what was picked", a, async () => {
      const mine = await opens(a, NONE)
      await mine.getByRole("radio", { name: /^Pick/ }).click()
      await mine.getByRole("button", { name: /^blog/ }).click()
      await mine.getByRole("checkbox", { name: /^Release notes/ }).click()
      const other = await opens(b, NONE)
      await other.getByRole("radio", { name: /^All of them/ }).click()
      await done(b)
      await b.key(ALL).waitFor()
      await a.key(ALL).waitFor()
      await mine.getByRole("radio", { name: /^Pick/, checked: true }).waitFor()
      await mine.getByRole("checkbox", { name: /^Release notes/, checked: true }).waitFor()
    })
    await step("3: the one that is saved last is how it is, on both", b, async () => {
      await done(a)
      await a.key("Release notes", true).waitFor()
      await b.key("Release notes", true).waitFor()
    })
    share("alice", "bob", "all")
  },

  async tc500() {
    const joe = await person("joe")
    friends(joe, "alice")
    const a = await inside("alice")
    await step("2: of a new contact no folder and no session is picked", a, async () => {
      await a.go(`/contacts/${idOf(joe)}`)
      const sheet = await opens(a, NONE)
      for (const name of ["blog", "shop"]) {
        await sheet.getByRole("switch", { name: `Let them see all of ${name}`, checked: false }).waitFor()
        await sheet.getByRole("button", { name: new RegExp(`^${name}`) }).click()
        await sheet.getByRole("button", { name: new RegExp(`^${name}`), expanded: true }).waitFor()
        must((await sheet.getByRole("checkbox", { checked: true }).count()) === 0, `none in ${name}`)
      }
    })
  },

  // ── What stands in a chat ──────────────────────────────────────────────────

  async tc351() {
    // `fake-session` numbers them: the last digits are the tool's place here.
    const tools = { codex: "Codex", cursor: "Cursor", opencode: "opencode", "minimax-code": "MiniMax Code", zcode: "ZCode", "kimi-code": "Kimi Code", pi: "pi", hermes: "Hermes Agent", "deepseek-harness": "DeepSeek Harness", antigravity: "Antigravity CLI", "oh-my-pi": "Oh My Pi", "qwen-code": "Qwen Code", "copilot-cli": "GitHub Copilot CLI", "command-code": "Command Code", codewhale: "Codewhale", grok: "Grok Build", codebuddy: "CodeBuddy Code", cline: "Cline CLI" }
    const all = Object.keys(tools), a = await inside("alice"), id = (i) => `55555555-aaaa-bbbb-cccc-0000003510${String(i).padStart(2, "0")}`, line = (tool) => a.page.locator(".ses", { hasText: `t351-${tool}` }).first()
    all.forEach((tool, i) => fakes(id(i), `t351-${tool}`, "--tool", tool))
    await until("all of them are there", () => api("alice", "GET", "/v1/agents").agents.filter((x) => x.title === `t351-${x.tool}` && x.online).length === all.length, 20_000)
    await step("1: each has its own tool's picture", a, async () => {
      await a.go("/sessions")
      await sees(a, "No folder")
      await unfold(a)
      for (const tool of all) await line(tool).waitFor()
      const marks = await Promise.all(all.map((tool) => line(tool).locator(".by img").first().getAttribute("src")))
      must(new Set(marks).size === all.length && marks.every(Boolean), `${all.length} pictures, all different: ${marks}`)
      await a.snap("tools")
    })
    await step("2: held over, it says the tool's name as it is written in a terminal", a, async () => {
      for (const [tool, name] of Object.entries(tools)) must((await line(tool).locator(`[title="${name}"]`).count()) > 0, `${tool} is called ${name}`)
    })
    await step("3: open, its tool and its computer are under its name", a, async () => {
      await line("hermes").click()
      const head = a.page.locator(".bar", { hasText: "Hermes Agent · seed" }).first()
      await head.locator('[title="Hermes Agent"] img').first().waitFor()
    })
    await step("4: and so it is in the details", a, async () => {
      await a.key("Details", true).click()
      await one(a, "complementary", "Session details").locator("dd", { hasText: "Hermes Agent" }).waitFor()
    })
    await step("5: a contact's session has its tool's picture too", a, async () => {
      share("bob", "alice", "all")
      stage("cli", "bob", "dev", "fake-session", "55555555-aaaa-bbbb-cccc-000000351099", "--title", "t351-bob", "--tool", "cursor")
      await a.go(`/contacts/${idOf("bob")}`)
      await a.page.locator(".line", { hasText: "t351-bob" }).locator('[title="Cursor"] img').waitFor({ timeout: 15_000 })
      stage("cli", "bob", "dev", "fake-session", "55555555-aaaa-bbbb-cccc-000000351099", "--title", "t351-bob", "--tool", "cursor", "--remove")
    })
    all.forEach((tool, i) => fakes(id(i), `t351-${tool}`, "--tool", tool, "--remove"))
  },

  async tc385() {
    const a = await inside("alice"), n = (i) => `t385-${i}-${once}.txt`, slow = `t385-slow-${once}.txt`, keep = `t385-keep-${once}.txt`, over = a.page.locator(".comp")
    share("bob", "alice", "all")
    stage("say", "bob", "alice", `T385 (${once})`)
    await step("6: more than 20 files don't go in one message", a, async () => {
      await chat(a, "bob")
      await attach(a, ...Array.from({ length: 21 }, (_, i) => file(n(i + 1), "x")))
      await sees(a, "A message can carry at most 20 files.")
      await over.getByText(n(20)).waitFor()
      await none(over.getByText(n(21)))
    })
    await step("7: each is taken back", a, async () => {
      for (let i = 1; i <= 20; i++) await a.key(`Remove ${n(i)}`).click()
      await gone(over.locator(".att"))
    })
    await step("8: sent before a file is up, it goes once that is", a, async () => {
      const words = `T385 sent after the upload (${once})`
      await a.page.route(/\/v1\/files(\?.*)?$/, async (r) => (await rest(3000), r.continue()), { times: 1 })
      await attach(a, file(slow, "slow"))
      await box(a).fill(words)
      await box(a).press("Enter")
      await over.locator("button[aria-busy=true]").waitFor()
      must((await box(a).inputValue()) === words, "the words are still in the box")
      await stored(a, words).getByText(slow).waitFor()
      must((await box(a).inputValue()) === "", "and gone once it is sent")
    })
    await step("9: said to a session that is gone, it can go to them instead", a, async () => {
      const words = `T385 to a gone session (${once})`
      expects(a, /\/v1\/messages/)
      await over.getByRole("button", { name: "To bob's inbox" }).click()
      await a.page.getByRole("group", { name: "To", exact: true }).getByRole("button", { name: /Payments API/ }).click()
      await refuses(a, MESSAGES, 404, { type: "/errors/session-not-found", detail: "No such session." })
      await box(a).fill(words)
      await box(a).press("Enter")
      await msg(a, words).getByText("That session is gone. Send it to bob's inbox instead.").waitFor()
      await msg(a, words).getByRole("button", { name: "Send to inbox" }).waitFor()
    })
    await step("10: it does, and what is being written stays", a, async () => {
      const words = `T385 to a gone session (${once})`
      await tool(a, `T385 (${once})`, "Reply")
      await over.locator(".re").waitFor()
      await attach(a, file(keep, "keep"))
      await over.getByText(keep).waitFor()
      await until("it is up", async () => (await over.locator(".att [role=progressbar], .att .is-busy, .att[aria-busy=true]").count()) === 0)
      await msg(a, words).getByRole("button", { name: "Send to inbox" }).click()
      await gone(msg(a, words).getByText("That session is gone."))
      await stored(a, words).waitFor()
      await over.getByText(keep).waitFor()
      await over.locator(".re").waitFor()
      await a.key(`Remove ${keep}`).click()
    })
  },

  async tc428() {
    const a = await inside("alice"), [one_, two] = [`Draft one (${once})`, `Draft two (${once})`]
    await step("1: sessions stand by folder, the idle ones behind one line", a, async () => {
      await a.go("/sessions")
      const side = a.page.getByRole("region", { name: "Sessions", exact: true })
      await side.getByText("shop", { exact: true }).waitFor()
      await unfold(a)
      const text = await side.innerText(), after = (x, y) => text.indexOf(x) >= 0 && text.indexOf(y) > text.indexOf(x)
      must(after("shop", "Checkout rewrite") && after("shop", "Faster first screen") && after("blog", "Release notes"), `each under its folder: ${text}`)
    })
    await step("10: what a session said and I read isn't in the inbox of my computer", a, async () => {
      for (const words of [one_, two]) stage("reply", "Release notes", words)
      await a.go(`/sessions/${agent("Release notes")}`)
      await msg(a, two).waitFor()
      await until("it is read", () => session(agent("Release notes")).unread === 0, 15_000)
      const text = stage("cli", "alice", "inbox")
      must(!text.includes(one_) && !text.includes(two), `neither is in ${text}`)
    })
    await step("11: a file stands over the box with its size, and can be taken back", a, async () => {
      const over = a.page.locator(".comp .att", { hasText: "notes.txt" })
      await attach(a, file("notes.txt", "The bank answers after 31 seconds."))
      await over.waitFor()
      await until("its size", async () => /\d+ (B|bytes|KB)/.test(await over.innerText()))
      await a.key("Remove notes.txt").click()
      await gone(over)
    })
  },

  async tc162() {
    const a = await inside("alice"), words = `T162 to the inbox (${once})`
    await step("5: what goes to someone is in the inbox of their computer", a, async () => {
      await chat(a, "bob")
      await sends(a, words)
      const text = stage("cli", "bob", "inbox")
      must(text.includes(words) && /alice/.test(text), `it is in ${text}`)
    })
    await step("6: in a channel there is no inbox to pick", a, async () => {
      await a.go(`/groups/${kept().group}/${kept().channel}`)
      await a.page.getByPlaceholder("Message # payments").waitFor()
      await none(a.page.locator(".comp").getByRole("button", { name: /inbox/ }))
    })
  },

  async tc163() {
    const a = await inside("alice"), n = (i) => `T163 burst ${i} (${once})`, home = `/sessions/${agent("Release notes")}`
    expects(a, /\/messages$|\/v1\/(me|web)/)
    await step("8: too many in a minute go by themselves when they may, in the order they were written", a, async () => {
      await a.go(home)
      for (let i = 1; i <= 35; i++) {
        await box(a).fill(n(i))
        await box(a).press("Enter")
      }
      const waiting = a.page.locator(".m[data-msg]", { hasText: "T163 burst" }).filter({ has: a.page.getByRole("img", { name: "Sending…" }) })
      await rest(3000)
      must((await waiting.count()) > 0, "some have to wait")
      await a.snap("burst")
      // As long as the server counts, and then one after the other.
      await stored(a, n(35)).waitFor({ timeout: 90_000 })
      const order = [...(await log(a).innerText()).matchAll(/T163 burst (\d+) \(/g)].map((m) => Number(m[1]))
      must(order.join() === order.toSorted((x, y) => x - y).join() && order.at(-1) === 35, `in order: ${order}`)
      await none(log(a).getByText("Sending too fast."))
    })
    await step("9: signed out, a reload asks to sign in and knows the way back", a, async () => {
      await a.page.context().clearCookies()
      await a.page.reload()
      await at(a, (u) => u.pathname === "/login" && u.search === `?next=${encodeURIComponent(home)}`)
    })
  },

  async tc556() {
    const a = await inside("alice"), words = `T556 (${once}) 看 https://imbo.dev/docs。另见 (https://en.wikipedia.org/wiki/Foo_(bar)) www.imbo.dev`, m = msg(a, `T556 (${once})`)
    stage("say", "bob", "alice", words)
    const ink = (x) => x.evaluate((el) => getComputedStyle(el).color)
    await step("3: a link of mine has the ink of the bubble, with a line under it", a, async () => {
      await chat(a, "bob")
      const mine = `T556 mine (${once}), see https://imbo.example/mine`
      await sends(a, mine)
      const link = msg(a, mine).getByRole("link")
      must((await ink(link)) === (await ink(msg(a, mine).locator("p").first())), "as the words beside it")
      must(await link.evaluate((el) => getComputedStyle(el).textDecorationLine === "underline"), "a line under it")
    })
    await step("4: what stands around a link isn't part of it, and a bare name is no link", a, async () => {
      const all = await m.getByRole("link").evaluateAll((l) => l.map((x) => x.getAttribute("href")))
      must(all.join() === "https://imbo.dev/docs,https://en.wikipedia.org/wiki/Foo_(bar)", `two, not ${all}`)
    })
    await step("5: its blue is the brand's, by day and by night", a, async () => {
      for (const [colorScheme, blue] of [["light", "rgb(35, 87, 216)"], ["dark", "rgb(128, 170, 255)"]]) {
        await a.page.emulateMedia({ colorScheme })
        await until(`${blue} when it is ${colorScheme}`, async () => (await ink(m.getByRole("link").first())) === blue)
      }
    })
    await step("6: while messages are picked, a press on a link picks", a, async () => {
      await tool(a, `T556 mine (${once})`, "Select several")
      let tabs = 0
      a.page.context().on("page", () => tabs++)
      await m.getByText("https://imbo.dev/docs").click()
      await a.page.getByRole("checkbox", { name: `T556 (${once})`, checked: true }).first().waitFor()
      await rest(300)
      must(!tabs, "no new tab")
      await a.page.keyboard.press("Escape")
    })
  },

  async tc572() {
    const tall = (v) => box(v).evaluate((el) => parseFloat(el.style.height)), a = await inside("alice"), p = await inside("alice", { ...hand, ...zh })
    await step("5: another chat's box is empty and low", a, async () => {
      await chat(a, "bob")
      const low = await tall(a)
      await a.go(`/sessions/${agent("Release notes")}`)
      await a.page.getByPlaceholder("Message Release notes").waitFor()
      must((await box(a).inputValue()) === "" && (await tall(a)) === low, `as low: ${await tall(a)}, not ${low}`)
    })
    await step("6: on a phone Enter is a new line, 发送 sends, and it grows to 140 as well", p, async () => {
      await p.go(`/chats/p${idOf("bob")}`)
      const mine = p.page.getByPlaceholder("发给 bob").last()
      await mine.waitFor()
      await mine.fill(`By touch (${once})`)
      await mine.press("Enter")
      await p.page.keyboard.type("second line")
      must((await mine.inputValue()) === `By touch (${once})\nsecond line`, "two lines")
      await p.key("发送", true).click()
      await stored(p, `By touch (${once})`).getByText("second line").waitFor()
      await mine.fill(lines("Row", 30))
      must((await mine.evaluate((el) => parseFloat(el.style.height))) === 140, "140 at the most")
      await mine.fill("")
    })
  },

  async tc533() {
    const a = await inside("alice"), z = await inside("alice", { ...hand, ...zh }), pro = noFilm(`T533-${once}.mov`)
    const anim = ffmpeg(`T533-${once}.gif`, "-i", "testsrc=duration=2:size=200x150:rate=10"), little = ffmpeg(`T533-little-${once}.png`, "-i", "testsrc=size=320x240:rate=1", "-frames:v", "1"), big = file(`T533-big-${once}.png`, Buffer.concat([fs.readFileSync(little), Buffer.alloc(11 << 20)]))
    const open = (to) => a.page.getByRole("dialog", { name: path.basename(to) }), shot = (to) => log(a).getByRole("button", { name: path.basename(to) }).first()
    await step("7: a video this browser can't play says so when it's opened", a, async () => {
      await chat(a, "bob")
      await attach(a, pro)
      await sends(a, `T533 prores (${once})`)
      await shot(pro).click()
      await open(pro).getByText("Playback unavailable here").waitFor()
      const [saved] = await Promise.all([a.page.waitForEvent("download"), open(pro).getByRole("button", { name: "Save to Downloads" }).first().click()])
      must(saved.suggestedFilename() === path.basename(pro), `saved as ${saved.suggestedFilename()}`)
      await none(open(pro).locator("video, .look-t"))
      await a.page.keyboard.press("Escape")
    })
    await step("8: a picture that moves does so in the chat and large", a, async () => {
      await attach(a, anim)
      await sends(a, `T533 anim (${once})`)
      const frames = async (x) => {
        await x.waitFor()
        await until("it is still around it", () => still(a))
        const seen = new Set()
        for (let i = 0; i < 8; i++, await rest(150)) seen.add((await x.screenshot()).toString("base64"))
        return seen.size
      }
      must((await frames(shot(anim).locator("img"))) > 3, "it moves in the chat")
      await shot(anim).click()
      must((await frames(open(anim).getByRole("img").first())) > 3, "and large")
      await a.page.keyboard.press("Escape")
    })
    await step("9: a big one waits to be asked for, and says how far it is", a, async () => {
      await attach(a, little, big)
      await sends(a, `T533 both (${once})`)
      await a.page.reload()
      await shot(little).click()
      await a.page.keyboard.press("ArrowRight")
      await open(big).getByText("11 MB").last().waitFor()
      must((await open(big).getByRole("img", { name: path.basename(big) }).count()) === 0, "it isn't there yet")
      const slow = await tools(a)
      await slow.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: 6 << 20, uploadThroughput: -1 })
      await open(big).getByRole("button", { name: "Load picture" }).click()
      await open(big).getByRole("status").getByText(/^Downloading… \d+%$/).waitFor()
      await open(big).getByRole("img", { name: path.basename(big) }).waitFor({ timeout: 20_000 })
      await slow.detach()
      await a.page.keyboard.press("Escape")
    })
    await step("10: in Chinese, on a phone", z, async () => {
      await z.go(`/chats/p${idOf("bob")}`)
      await log(z).getByRole("button", { name: path.basename(pro) }).first().click()
      const it = z.page.getByRole("dialog", { name: path.basename(pro) })
      await it.getByText("此处无法播放").waitFor()
      await it.getByRole("button", { name: "存到「下载」" }).first().waitFor()
    })
  },

  async tc717() {
    const a = await inside("alice"), name = (x) => `T717-${x}-${once}.png`, sizes = { tall: [600, 1000, 192, 320], wide: [1200, 800, 360, 240], strip: [2000, 200, 360, 56], pole: [100, 1000, 96, 320], big: [2600, 1950, 360, 270] }
    const box$ = async (x, v = a) => {
      const pic = log(v).getByRole("button", { name: name(x) }).first().locator(".pic")
      await pic.scrollIntoViewIfNeeded()
      return pic.evaluate((el) => [el.offsetWidth, el.offsetHeight].join("×"))
    }
    const is = async (x, w, h, when, v) => must((await box$(x, v)) === `${w}×${h}`, `${x} is ${w}×${h} ${when}, not ${await box$(x, v)}`)
    const img = (x) => log(a).getByRole("button", { name: name(x) }).first().locator("img"), bytes = /\/v1\/files\/[^/]+$/
    for (const [x, [w, h]] of Object.entries(sizes)) ffmpeg(name(x), "-i", `testsrc=size=${w}x${h}:rate=1`, "-frames:v", "1")
    fs.appendFileSync(path.join(tmp, name("big")), Buffer.alloc(11 << 20))
    await step("1: the place of a picture is there before it, and stays", a, async () => {
      await chat(a, "bob")
      for (const x of Object.keys(sizes)) {
        await attach(a, path.join(tmp, name(x)))
        await sends(a, `T717 ${x} (${once})`)
      }
      let hold = true
      await a.page.route(bytes, async (r) => {
        if (r.request().method() === "GET") while (hold) await rest(50)
        await r.continue().catch(() => {})
      })
      await a.page.reload()
      for (const x of ["tall", "wide"]) {
        await is(x, sizes[x][2], sizes[x][3], "before it is here")
        await none(img(x))
      }
      hold = false
      for (const x of ["tall", "wide"]) {
        await img(x).waitFor()
        await is(x, sizes[x][2], sizes[x][3], "once it is")
      }
      await a.page.unroute(bytes)
    })
    await step("2: a sliver is cut in the middle", a, async () => {
      for (const x of ["strip", "pole"]) {
        await is(x, sizes[x][2], sizes[x][3], "at the least")
        must((await img(x).evaluate((el) => getComputedStyle(el).objectFit)) === "cover", "it fills it")
      }
    })
    await step("3: a big one has its place too, with its size and no picture", a, async () => {
      const shot = log(a).getByRole("button", { name: name("big") }).first()
      await is("big", 360, 270, "without a picture")
      must(/^\d+ MB$/.test((await shot.locator("time").innerText()).trim()), "its size is on it")
      await none(shot.locator("img"))
      await shot.click()
      await a.page.getByRole("dialog", { name: name("big") }).getByRole("img", { name: name("big") }).first().waitFor({ timeout: 20_000 })
      await a.page.keyboard.press("Escape")
      await gone(a.page.getByRole("dialog"))
      await is("big", 360, 270, "after it was open")
    })
    await step("4: from a server that doesn't know how big they are, all have the same place", a, async () => {
      const page = /\/v1\/conversations\/\d+\/messages(\?.*)?$/
      await a.page.route(page, async (r) => {
        const got = await r.fetch(), text = await got.text()
        await r.fulfill({ response: got, body: text.replace(/"(width|height)":\s*\d+,?/g, "").replace(/,\s*}/g, "}") })
      })
      await a.page.reload()
      for (const x of Object.keys(sizes)) await is(x, 240, 160, "when nobody says how big it is")
      await a.page.unroute(page)
    })
    await step("5: on a phone they are smaller", a, async () => {
      await a.page.setViewportSize({ width: 390, height: 844 })
      await a.page.reload()
      await is("tall", 180, 300, "on a phone")
      await is("wide", 252, 168, "on a phone")
    })
  },

  async tc718() {
    const a = await inside("alice"), film = ffmpeg(`T718-${once}.webm`, "-i", "testsrc=duration=1:size=320x180:rate=20", "-c:v", "libvpx"), name = path.basename(film), plays = (n) => log(a).getByRole("button", { name: `Play ${n}` }).first()
    const size = (x) => x.locator(".pic").evaluate((el) => [el.offsetWidth, el.offsetHeight].join("×")), order = []
    a.page.on("response", (r) => r.request().method() !== "GET" && /\/v1\/(files\/[^/]+\/cover|messages|conversations\/\d+\/messages)$/.test(r.url()) && order.push([/cover$/.test(r.url()) ? "cover" : "message", r.status()]))
    await step("718, 1: the cover goes first, then the message; its place is as big as the video", a, async () => {
      await chat(a, "bob")
      await attach(a, film)
      await sends(a, `T718 (${once})`)
      must(order.map((x) => x[0]).join() === "cover,message" && order[0][1] === 200, `in that order: ${JSON.stringify(order)}`)
      await plays(name).locator("img").waitFor()
      must((await size(plays(name))) === "320×180", `320×180, not ${await size(plays(name))}`)
      must(/\d+ (KB|B|MB)/.test(await plays(name).locator("time").innerText()), "its size is on it")
      await plays(name).locator(".play").waitFor()
    })
    await step("718, 3: one from a computer has none: an empty place with the key, and it plays", a, async () => {
      const bare = path.join(tmp, `T718-bare-${once}.webm`), said = `T718 no cover (${once})`
      fs.copyFileSync(film, bare)
      stage("cli", "bob", "send", String(idOf("alice")), said, "--file", bare)
      const it = plays(path.basename(bare))
      await msg(a, said).waitFor()
      must((await size(it)) === "240×160" && (await it.locator("img").count()) === 0, `240×160 and empty, not ${await size(it)}`)
      await it.click()
      await until("it plays", () => a.page.getByRole("dialog").locator("video").evaluate((el) => el.currentTime > 0.2))
      await a.page.keyboard.press("Escape")
    })
    const pro = noFilm(`T719-${once}.mov`)
    await step("719, 2: one no frame can be taken from goes without a cover", a, async () => {
      order.length = 0
      await attach(a, pro)
      await sends(a, `T719 no frame (${once})`)
      must(order.map((x) => x[0]).join() === "message", `no cover: ${JSON.stringify(order)}`)
      must((await plays(path.basename(pro)).locator("img").count()) === 0, "an empty place")
      await plays(path.basename(pro)).locator(".play").waitFor()
    })
    await step("719, 3: and so does one whose cover the server refuses", a, async () => {
      const again = path.join(tmp, `T719-again-${once}.webm`), said = `T719 no cover (${once})`
      expects(a, /\/cover$/)
      fs.copyFileSync(film, again)
      await refuses(a, /\/v1\/files\/[^/]+\/cover$/, 404, { type: "/errors/not-found", detail: "No such file." })
      await attach(a, again)
      await sends(a, said)
      must((await plays(path.basename(again)).locator("img").count()) === 0, "an empty place")
      await none(msg(a, said).getByRole("button", { name: "Send again" }))
      await none(a.page.getByText("No such file."))
    })
  },

  // ── Picked messages, and a picture of them ─────────────────────────────────

  async tc429() {
    const a = await inside("alice"), [pick, link] = [`T429 pick (${once})`, `T429 link (${once})`], bar = a.page.locator(".pickbar"), rings = a.page.getByRole("checkbox")
    const over = async () => (await gone(bar), await gone(rings), await box(a).waitFor())
    stage("say", "bob", "alice", pick)
    stage("say", "bob", "alice", `${link}: https://imbo.example/guide.`)
    stage("say", "carol", "alice", `Lunch (${once})?`)
    await step("5: a press on a link picks its message", a, async () => {
      await chat(a, "bob")
      await tool(a, pick, "Select several")
      let tabs = 0
      a.page.context().on("page", () => tabs++)
      await msg(a, link).getByText("https://imbo.example/guide").click()
      await bar.getByText("2 picked").waitFor()
      must(!tabs, "no new tab")
    })
    await step("6, 7: the key and Escape end it", a, async () => {
      await a.key("Deselect").click()
      await over()
      await tool(a, pick, "Select several")
      await bar.waitFor()
      await a.page.keyboard.press("Escape")
      await over()
    })
    await step("8: another chat ends it too, for both", a, async () => {
      await tool(a, pick, "Select several")
      await row(a, "carol").click()
      await a.page.getByPlaceholder("Message carol").waitFor()
      await over()
      await row(a, "bob").click()
      await a.page.getByPlaceholder("Message bob").waitFor()
      await over()
    })
    await step("9: from a session's menu it begins with none, and nothing to do with them", a, async () => {
      await a.go(`/sessions/${agent("Release notes")}`)
      await log(a).waitFor()
      await a.key("More", true).click()
      await a.page.getByRole("group", { name: "More" }).getByRole("button", { name: "Select several" }).click()
      await bar.getByText("0 picked").waitFor()
      must((await a.page.getByRole("checkbox", { checked: true }).count()) === 0, "none is picked")
      for (const name of ["Copy text", "As image", "Forward"]) must(await bar.getByRole("button", { name }).isDisabled(), `${name} waits for one`)
      await a.key("Deselect").click()
    })
  },

  async tc430() {
    const a = await inside("alice"), [one_, two, note] = [`T430 pick (${once})`, `T430 mine (${once})`, `T430-${once}.md`], card = a.sheet().locator(".shotcard"), side = (words) => card.locator(".m", { hasText: words })
    stage("say", "bob", "alice", one_)
    const pair = async () => {
      await tool(a, one_, "Select several")
      await a.page.getByRole("checkbox", { name: two }).click()
      await a.key("As image").click()
      await a.sheet().getByRole("button", { name: "Save to Downloads" }).waitFor()
      await a.sheet().locator("button[aria-busy=true]").first().waitFor({ state: "detached", timeout: 15_000 })
    }
    await step("2: in it mine stand right, with pictures, times and the wordmark, and without ticks or where from", a, async () => {
      await chat(a, "bob")
      await sends(a, two)
      await pair()
      const [l, r, c] = await Promise.all([side(one_).locator(".bubble"), side(two).locator(".bubble"), card].map((x) => x.boundingBox()))
      must(l.x - c.x < 80 && c.x + c.width - r.x - r.width < 80, "one left, one right")
      for (const words of [one_, two]) await side(words).locator(".avatar").waitFor()
      must((await card.locator("time").count()) >= 2 && (await card.getByRole("img", { name: /Read|Not yet/ }).count()) === 0, "times, no ticks")
      must(!/· (App|Web)/.test(await card.innerText()), "it doesn't say App or Web")
      const mark = await card.getByRole("img", { name: "IMBO" }).first().boundingBox()
      must(mark.x > c.x + c.width / 2 && mark.y > r.y + r.height, "the wordmark is at the lower right")
    })
    await step("5: it is made here: nothing goes out, and it is three pixels to one", a, async () => {
      const out = []
      a.page.on("request", (r) => r.method() !== "GET" && r.url().startsWith("http") && out.push(`${r.method()} ${r.url()} ${(r.postDataBuffer() ?? "").length}`))
      const [saved] = await Promise.all([a.page.waitForEvent("download"), a.key("Save to Downloads").click()])
      const [w] = sizeOf(await saved.path())
      must(w === 1680, `1680 wide, not ${w}`)
      must(!out.some((x) => Number(x.split(" ").at(-1)) > 5000), `nothing as big as a picture: ${out}`)
      await gone(a.page.getByRole("dialog"))
    })
    await step("6: a file is a card with its name and size in it, and does nothing", a, async () => {
      const words = `T430 file (${once})`
      await attach(a, file(note, "# Notes"))
      await sends(a, words)
      await tool(a, words, "Select several")
      await a.key("As image").click()
      const it = card.locator(".filecard")
      await it.getByText(note).waitFor()
      must(/\d+ B/.test(await it.innerText()), "its size")
      await it.click({ force: true })
      await rest(300)
      must((await a.page.getByRole("dialog").count()) === 1, "nothing opens")
      await a.page.keyboard.press("Escape")
      await a.page.keyboard.press("Escape")
    })
  },

  // Only tells anything with the server on another origin (VITE_API), where a script may not read what an <img> has fetched.
  async photos() {
    const fay = await person("fay"), one_ = `Photo one (${once})`, two = `Photo two (${once})`
    friends(fay, "alice")
    const f = await inside(fay), a = await inside("alice"), url = () => api(fay, "GET", "/v1/me").account.avatar_url
    await f.go("/settings/account")
    await press(f, "Change picture").waitFor()
    await puts(f, file("fay.png", await picture(f, "#e00000")))
    await until("fay has a picture", url)
    await step("1: her photo is on the image, not a gap", a, async () => {
      stage("say", fay, "alice", one_)
      await a.go(`/chats/p${idOf(fay)}`)
      await log(a).waitFor()
      await sends(a, two)
      await until("the page shows her photo", () => log(a).locator(".avatar img").evaluateAll((l) => l.some((x) => x.naturalWidth === 512)))
      await tool(a, one_, "Select several")
      await a.page.getByRole("checkbox", { name: two }).click()
      await a.key("As image").click()
      const save = a.key("Save to Downloads")
      await save.waitFor()
      await a.sheet().locator("button[aria-busy=true]").first().waitFor({ state: "detached", timeout: 15_000 })
      const [saved] = await Promise.all([a.page.waitForEvent("download"), save.click()]), png = fs.readFileSync(await saved.path()).toString("base64")
      const red = await a.page.evaluate(async (png) => {
        const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), pen = new OffscreenCanvas(im.width, im.height).getContext("2d")
        pen.drawImage(im, 0, 0)
        const { data } = pen.getImageData(0, 0, im.width, im.height)
        let n = 0
        for (let i = 0; i < data.length; i += 4) n += data[i] > 200 && data[i + 1] < 40 && data[i + 2] < 40
        return n
      }, png)
      must(red > 2000, `her red photo is on it: ${red} red points`)
    })
  },

  // Something the server said that can't be drawn: a time that is none, which this page throws at.
  async broken() {
    const { group, channel, topic } = kept(), a = await inside("alice"), p = await inside("alice", { ...small, ...zh }), [words, other] = [`Broken (${once})`, `Whole (${once})`], no = "Page failed to load"
    stage("say", "carol", "alice", other)
    stage("say", "bob", "alice", words)
    for (const v of [a, p]) {
      expects(v, /no such time|The above error occurred/)
      await v.page.addInitScript(() => {
        for (const how of ["toLocaleTimeString", "toLocaleDateString"]) {
          const was = Date.prototype[how]
          Date.prototype[how] = function (...x) {
            if (isNaN(this)) throw new Error("no such time")
            return was.apply(this, x)
          }
        }
      })
    }
    const spoils = (v, where, change) =>
      v.page.route(where, async (r) => {
        const response = await r.fetch(), json = await response.json()
        change(json)
        await r.fulfill({ response, json })
      })
    const all = (json) => json.messages?.forEach((m) => (m.created_at = "none")), its = (v) => v.page.getByRole("region", { name: "bob", exact: true })
    const id = (name) => api("alice", "GET", "/v1/conversations").conversations.find((c) => c.peer?.id === idOf(name)).id, of = (id) => new RegExp(`/v1/conversations/${id}/messages`)
    await step("1: a chat that can't be drawn says so under its name, and the list goes on", a, async () => {
      await spoils(a, of(id("bob")), all)
      await a.go(`/chats/${id("bob")}`)
      await its(a).getByRole("alert").getByText(no).waitFor()
      await its(a).getByText("bob", { exact: true }).first().waitFor()
      await row(a, "carol").click()
      await msg(a, other).waitFor()
      await sends(a, `Goes on (${once})`)
      await gone(a.text(no))
      await row(a, "bob").click()
      await its(a).getByText(no).last().waitFor()
    })
    await step("2: asked again it is there, once it can be drawn", a, async () => {
      await Promise.all([a.page.waitForResponse(of(id("bob"))), press(a, "Retry").click()])
      await its(a).getByText(no).last().waitFor()
      await a.page.unrouteAll({ behavior: "ignoreErrors" })
      await press(a, "Retry").click()
      await msg(a, words).waitFor()
      await sends(a, `And here (${once})`)
    })
    await step("3: a topic that can't leaves its channel as it is", a, async () => {
      await spoils(a, of(topic), all)
      await a.go(`/groups/${group}/${channel}/${topic}`)
      await a.page.getByRole("complementary", { name: "Topic" }).getByText(no).waitFor()
      await sends(a, `Beside it (${once})`)
      await a.page.unrouteAll({ behavior: "ignoreErrors" })
    })
    await step("4: on a phone, in Chinese, the way back is there", p, async () => {
      await spoils(p, of(id("bob")), all)
      await p.go(`/chats/${id("bob")}`)
      await p.text("页面加载失败").waitFor()
      await press(p, "重试").waitFor()
      await p.key("返回").click()
      await p.page.getByText("carol", { exact: true }).first().click()
      await msg(p, other).waitFor()
      await p.page.unrouteAll({ behavior: "ignoreErrors" })
    })
    await step("5: when nothing can be drawn there is a page that can be loaded again", a, async () => {
      await spoils(a, /\/v1\/conversations(\?|$)/, (json) => json.conversations.forEach((c) => c.last && (c.last.created_at = "none")))
      await a.go(`/chats/${id("carol")}`)
      await a.text(no).waitFor()
      await a.snap("broken")
      await a.page.unrouteAll({ behavior: "ignoreErrors" })
      await press(a, "Reload").click()
      await msg(a, other).waitFor()
    })
  },

  async bare() {
    const fence = "```", code = (name, ...lines) => [`${fence}ts ${name}`, ...lines, fence].join("\n")
    const long = (tag) => code(`long-${tag}.ts`, `// long ${tag}, and a line that is wider than any bubble, ${"on and on ".repeat(8)}`, ...Array.from({ length: 24 }, (_, i) => `const row${i} = await read(${i})`))
    for (const [name, how] of [["on a wide screen", {}], ["on a phone", { ...hand, dark: true }]]) {
      const v = await inside("alice", how), tag = `${how.touch ? "p" : "d"}${once}`, box_ = (x) => x.boundingBox()
      const asked = `Paste it (${tag})`, near = (x, y, what) => must(Math.abs(x - y) <= 1, `${what}: ${x} and ${y}`)
      /** The time is under the card, at its right edge, and nothing of a bubble is around them. */
      const plain = async (m, card) => {
        let c, t
        await until("the time is 4 under the card and ends where it does", async () => {
          c = await box_(card)
          t = await box_(m.locator(".m-foot"))
          return Math.abs(t.x + t.width - c.x - c.width) <= 1 && Math.abs(t.y - c.y - c.height - 4) <= 1
        })
        const blocks = await Promise.all((await m.locator(".code").all()).map(box_))
        if (blocks.length) near(Math.max(...blocks.map((x) => x.x + x.width)), c.x + c.width, "it is as wide as the widest of its blocks")
        await none(m.locator(".bubble"))
        return c
      }
      await step(`1, ${name}: only code has no bubble, its time is under it; blocks of one message are 4 apart, messages 8`, v, async () => {
        stage("say", "bob", "alice", asked)
        stage("say", "bob", "alice", code(`one-${tag}.ts`, `// one ${tag}`, "const a = 1"))
        stage("say", "bob", "alice", `${code(`two-${tag}.ts`, `// two ${tag}`, "const b = 2")}\n\n${code("sh", "pnpm test")}`)
        await chat(v, "bob")
        const one_ = msg(v, `one ${tag}`), two = msg(v, `two ${tag}`), blocks = two.locator(".code")
        await two.waitFor()
        await until("it is still", () => still(v))
        await plain(one_, one_.locator(".code"))
        await plain(two, two.locator(".code-long"))
        const [x, y] = [await box_(blocks.nth(0)), await box_(blocks.nth(1))]
        near(y.y, x.y + x.height + 4, "its blocks are 4 apart")
        near(await box_(two).then((b) => b.y), await box_(one_).then((b) => b.y + b.height + 8), "the next message is 8 under it")
      })
      await step(`2, ${name}: words and code stay in one bubble`, v, async () => {
        const m = `Try this (${tag})\n${code("mixed.ts", "const c = 3")}`
        stage("say", "bob", "alice", m)
        await msg(v, `Try this (${tag})`).locator(".bubble .code").waitFor()
        await none(msg(v, `Try this (${tag})`).locator(".m-foot"))
      })
      await step(`3, ${name}: long code is folded, "Show more" is on the line of its time`, v, async () => {
        stage("say", "bob", "alice", long(tag))
        const m = msg(v, `long ${tag}`), card = m.locator(".code-long"), more = m.getByRole("button", { name: "Show more" }), less = m.getByRole("button", { name: "Show less" })
        await more.waitFor()
        near((await box_(card)).height, 262, "how much of it shows")
        await plain(m, card)
        // Both of one moment: it may still be on its way up.
        await until("they are on one line", async () => {
          const [k, t] = [await box_(more), await box_(m.locator(".m-foot time"))]
          return k.x + k.width < t.x && Math.abs(k.y + k.height / 2 - t.y - t.height / 2) <= 2
        })
        await v.snap(`bare-long-${tag[0]}`)
        await more.click()
        await until("all of it shows", async () => (await box_(card)).height > 400)
        await plain(m, card)
        await less.click()
        await until("it is folded again", async () => Math.round((await box_(card)).height) === 262)
      })
      await step(`3, ${name}: 16 lines are not folded; what no two lines of would show starts under the fold`, v, async () => {
        const some = (n, what) => Array.from({ length: n }, (_, i) => `const ${what}${i} = ${i}`)
        stage("say", "bob", "alice", code(`all-${tag}.ts`, ...some(16, `all${tag}`)))
        stage("say", "bob", "alice", `${code(`up-${tag}.ts`, ...some(8, `up${tag}`))}\n\n${code(`down-${tag}.ts`, ...some(12, `down${tag}`))}`)
        const all = msg(v, `all${tag}0`), two = msg(v, `up${tag}0`), more = two.getByRole("button", { name: "Show more" })
        await more.waitFor()
        await none(all.locator(".more"))
        must((await box_(all.locator(".code"))).height > 330, "all of its lines show")
        await until("it ends with the block before", () => two.locator(".code-long").evaluate((el) => Math.abs(el.getBoundingClientRect().bottom - el.firstElementChild.getBoundingClientRect().bottom) <= 1))
        await plain(two, two.locator(".code-long"))
        await more.click()
        await until("both show", async () => (await box_(two.locator(".code-long"))).height > 400)
      })
      await step(`4, ${name}: an answer that is only code has what it answers over it, at its left edge`, v, async () => {
        if (how.touch) {
          const f = await finger(v)
          await msg(v, asked).scrollIntoViewIfNeeded()
          await f.holds(msg(v, asked).locator(".bubble"), v.sheet().getByRole("button", { name: "Reply", exact: true }))
          await v.sheet().getByRole("button", { name: "Reply", exact: true }).click()
        } else await tool(v, asked, "Reply")
        await v.page.locator(".comp .re").waitFor()
        await box(v).fill(code(`mine-${tag}.ts`, `// mine ${tag}`, `const order = { total: 86.5, why: "${"far ".repeat(20)}" }`))
        await press(v, "Send").click()
        const m = stored(v, `mine ${tag}`), card = m.locator(".code"), quote = m.locator(".quote")
        await m.waitFor()
        await until("it has come to rest", () => still(v))
        const c = await plain(m, card), q = await box_(quote)
        near(q.x, c.x, "they start at the same edge")
        near(c.y, q.y + q.height + 6, "it is 6 over the card")
        near((await box_(m.locator(".m-body"))).x + (await box_(m.locator(".m-body"))).width, c.x + c.width, "mine is at the right")
        await v.snap(`bare-quote-${tag[0]}`)
        await quote.click()
        await v.page.locator(".m.is-lit", { hasText: asked }).waitFor()
      })
      await step(`5, ${name}: a picture and a file have no bubble either`, v, async () => {
        await attach(v, file(`shot-${tag}.png`, await picture(v, "#4a7")))
        await press(v, "Send").click()
        const shot = v.page.locator('.m[data-msg]:not([data-msg^="-"])', { has: v.page.getByRole("button", { name: `shot-${tag}.png` }) }).last()
        await shot.locator("img").waitFor()
        await attach(v, file(`notes-${tag}.md`, "# Notes\n"))
        await press(v, "Send").click()
        const doc = stored(v, `notes-${tag}.md`)
        await doc.waitFor()
        await until("it has come to rest", () => still(v))
        await plain(shot, shot.locator(".shot"))
        await plain(doc, doc.locator(".filecard"))
        await v.snap(`bare-files-${tag[0]}`)
      })
      await step(`6, ${name}: one that is jumped to is framed at its card`, v, async () => {
        if (how.touch) return
        await tool(v, `mine ${tag}`, "Reply")
        await v.page.locator(".comp .re").waitFor()
        await sends(v, `About that (${tag})`)
        await msg(v, `About that (${tag})`).locator(".quote").click()
        const m = v.page.locator(".m.is-lit", { has: v.page.locator(".code") }).last()
        await m.waitFor()
        await until("the card is framed", () => m.locator(".code").evaluate((e) => getComputedStyle(e).outlineStyle === "solid"))
      })
      // Left open it would read what comes next, and the other would draw its line somewhere among it.
      await v.page.close()
    }
  },

  async folds() {
    // A folder of its own lists the only session in it.
    for (const n of [1, 2]) fakes(`65800000-0000-0000-0000-00000065800${n}`, `t658-${n}`)
    for (const [name, how] of [["on a wide screen", {}], ["on a phone", hand]]) {
      const a = await inside("alice", how), side = a.page.locator(".dir")
      const proj = side.locator(".proj", { has: a.page.getByText("shop", { exact: true }) }), title = proj.getByRole("button", { name: /shop/ }).first(), plus = proj.getByRole("button", { name: "New session in shop" })
      const its = proj.getByRole("button", { name: /^Checkout rewrite/ }), others = side.getByRole("button", { name: /^Release notes/ })
      const wide = (x) => x.evaluate((e) => (({ x, width }) => [x, width].map(Math.round).join())(e.getBoundingClientRect()))
      const opened = (yes) => until(yes ? "open" : "folded", async () => (await title.getAttribute("aria-expanded")) === String(yes))
      const words = `Folded ${how.touch ? "p" : "d"} (${once})`
      // Used less than five minutes ago a session isn't idle, and here all of them are new.
      await a.page.clock.setSystemTime(Date.now() + 360_000)
      await step(`1, ${name}: its name folds a folder away, with how many are in it; nothing else moves or opens`, a, async () => {
        await a.go("/sessions")
        await unfold(a)
        await its.waitFor()
        const was = [await wide(title.locator("b")), await wide(plus)].join(), url = a.page.url()
        await title.click()
        await opened(false)
        await gone(its)
        await others.waitFor()
        await proj.getByLabel(/^\d+ sessions$/).waitFor()
        must([await wide(title.locator("b")), await wide(plus)].join() === was, "the name and the + stay where they were")
        must(a.page.url() === url, "no session opens")
      })
      await step(`2, ${name}: what is said in it is counted there, and it stays folded`, a, async () => {
        const had = Number((await title.locator(".unread").count()) && (await title.locator(".unread").innerText()))
        stage("reply", "Checkout rewrite", words)
        await until("one more", async () => Number((await title.locator(".unread").count()) && (await title.locator(".unread").innerText())) === had + 1)
        await opened(false)
        await a.snap(`folds-${how.touch ? "phone" : "wide"}`)
      })
      await step(`3, ${name}: among those that wait it is listed all the same, and folded again among all`, a, async () => {
        await side.getByRole("tab", { name: /^Waiting/ }).or(side.getByRole("radio", { name: /^Waiting/ })).first().click()
        await its.waitFor()
        await side.getByRole("tab", { name: /^All/ }).or(side.getByRole("radio", { name: /^All/ })).first().click()
        await opened(false)
        await gone(its)
      })
      await step(`4, ${name}: loaded again it is as it was left, the idle ones too`, a, async () => {
        const loose = side.locator(".proj", { has: a.page.locator(".ses", { hasText: "t658-1" }) }), less = loose.getByRole("button", { name: /^(Hide idle ones|Show less)$/ })
        await a.page.reload()
        await opened(false)
        await none(its)
        await less.waitFor()
        await less.click()
        await gone(less)
        await a.page.reload()
        await opened(false)
        await loose.getByRole("button", { name: /^\d+ more( idle)?$/ }).waitFor()
        await none(less)
        // Its computer signed in again, and has another number since.
        const all = /\/v1\/agents(\?.*)?$/
        await a.page.route(all, async (r) => {
          const got = await r.fetch(), json = await got.json()
          // The page may be gone, or asked again, by then.
          await r.fulfill({ response: got, json: { ...json, agents: json.agents.map((x) => ({ ...x, device_id: x.device_id + 5000 })) } }).catch(() => {})
        })
        await a.page.reload()
        await loose.waitFor()
        await opened(false)
        await a.page.unroute(all)
      })
      await step(`5, ${name}: the keyboard opens it again, and that is kept too`, a, async () => {
        await title.focus()
        await a.page.keyboard.press("Enter")
        await opened(true)
        await its.waitFor()
        await none(title.locator(".unread"))
        await a.page.reload()
        await its.waitFor()
        await opened(true)
      })
    }
    const o = await inside("alice"), asks = going("ask", "pnpm", "test"), title = o.page.locator(".proj", { has: o.page.getByText("web", { exact: true }) }).locator(".proj-t"), counts = (n) => until(`${n} on its folder`, async () => (await title.locator(".unread").count()) === n && (!n || (await title.locator(".unread").innerText()) === String(n)))
    await step("7: the one that is open counts while it waits for my OK, and not for what it says", o, async () => {
      await asks.said("asked")
      await o.go("/sessions")
      await o.key(/Release checks.*Wants to run a command/).click()
      await o.key("Allow").waitFor()
      await title.click()
      await until("folded", async () => (await title.getAttribute("aria-expanded")) === "false")
      await counts(1)
      await o.key("Allow").click()
      await asks.said("'behavior': 'allow'")
      await counts(0)
      await title.click()
    })
    const who = `folds-${once}`, v = await visit(who), kept = () => v.page.evaluate(() => Object.keys(localStorage).filter((k) => /^imbo\.(spots|kept)\./.test(k)).sort().join())
    await step("6: a sign-out leaves it, for each account by itself, and nothing else", v, async () => {
      await v.enter()
      const id = (await kept()).replace("imbo.kept.", "")
      await v.page.evaluate((id) => localStorage.setItem(`imbo.spots.${id}`, JSON.stringify({ shut: ["1/2"] })), id)
      await v.go("/settings/account")
      await v.key("Sign out").click()
      await field(v, "Email").waitFor()
      await until("its folders alone are kept", async () => (await kept()) === `imbo.spots.${id}`)
      await v.signIn(`${who}@imbo.test`)
      await v.page.getByRole("navigation").first().waitFor()
      must((await v.page.evaluate((id) => localStorage.getItem(`imbo.spots.${id}`), id)) === '{"shut":["1/2"]}', "there when I am back")
    })
  },

  async minute() {
    for (const [name, how] of [["on a wide screen", {}], ["on a phone", hand]]) {
      const who = `min${how.touch ? "p" : "d"}-${once}`, w = await visit(who, how), other = "Resend"
      expects(w, /\/v1\/(auth|web|me)/)
      const asks = async () => {
        await field(w, "Email").fill(`${who}@imbo.test`)
        await press(w, "Send code").click()
        await field(w, "6-digit code").waitFor()
      }
      // The page's minute is hurried on, the server's isn't, and the local one doesn't refuse the second.
      const answers = (status, json) => w.page.route("**/v1/auth/code", (r) => r.fulfill({ status, json, headers: { "access-control-allow-origin": r.request().headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-allow-headers": "*", "access-control-expose-headers": "retry-after", "retry-after": "60" } }))
      await w.page.clock.install()
      await w.go("/login")
      if (how.touch) await w.key("Email sign-in", true).click()
      await step(`1, ${name}: asked for within a minute, it says one a minute, and after it that another can be sent`, w, async () => {
        await asks()
        await w.text(/Resend in \d+ s/).waitFor()
        await w.key("Back").click()
        await answers(429, { type: "/errors/rate-limited", title: "Too many requests", status: 429, detail: "One code a minute" })
        await asks()
        await sees(w, "Once per minute. Your code still works.")
        await w.page.clock.fastForward(61_000)
        await press(w, other).waitFor()
        await gone(w.text("One code a minute."))
      })
      await step(`2, ${name}: sent again it says so, and a minute later another can be sent`, w, async () => {
        await answers(202, { retry_after_s: 60 })
        await press(w, other).click()
        await sees(w, "Code resent. Check spam.")
        await w.page.clock.fastForward(61_000)
        await press(w, other).waitFor()
        await gone(w.text("Code resent. Check spam."))
      })
    }
  },

  async deadcode() {
    for (const [name, how] of [["wide", {}], ["phone", hand]]) {
      const who = await person(`dead${name[0]}`), w = await visit(who, how), code = "**/v1/auth/code"
      expects(w, /\/v1\/(auth|web|me)/)
      // As the server answers within the minute, whatever became of the last one; the local one doesn't refuse the second.
      const answers = (status, type, detail, headers) => w.page.route(code, (r) => r.fulfill({ status, json: { type: `/errors/${type}`, title: "No", status, detail }, headers: { "access-control-allow-origin": r.request().headers().origin ?? "*", "access-control-allow-credentials": "true", "access-control-expose-headers": "retry-after", ...headers } }))
      const unsent = "The code could not be emailed. Try again in a minute."
      const often = () => answers(429, "rate-limited", "A code was just sent. Wait a minute before asking again.", { "retry-after": "60" })
      const asks = async () => (await field(w, "Email").fill(`${who}@imbo.test`), await press(w, "Send code").click())
      const says = async (words) => {
        await sees(w, words)
        must(!(await w.text("Your code still works.").count()), "it isn't said to work")
      }
      const waits = async () => must(await press(w, /^Resend in \d+ s$/).isDisabled(), "the key waits for the minute")
      await w.page.clock.install()
      await w.go("/login")
      if (how.touch) await w.key("Email sign-in", true).click()
      await step(`1, ${name}: after five wrong tries, another asked for within the minute says that this one is of no use, and when there can be another`, w, async () => {
        await asks()
        await field(w, "6-digit code").waitFor()
        const wrong = codes(who).at(-1) === "000000" ? "111111" : "000000"
        for (let i = 4; i >= 0; i--) {
          await field(w, "6-digit code").pressSequentially(wrong)
          await sees(w, i ? new RegExp(`That's not it\\. (${i}|One) more`) : "5 failed attempts. Request a new code.")
        }
        await w.key("Back").click()
        // The page that fades out still says it.
        await gone(field(w, "6-digit code"))
        await often()
        await asks()
        await field(w, "6-digit code").waitFor()
        await says("5 failed attempts. Request a new code.")
        await waits()
        await w.snap(`dead-code-${name}`)
        await w.page.clock.fastForward(61_000)
        await press(w, "Resend").waitFor()
      })
      await step(`2, ${name}: one that couldn't be mailed isn't said to work`, w, async () => {
        await w.key("Back").click()
        await w.page.unroute(code)
        await answers(502, "email-send-failed", unsent)
        await asks()
        await says(unsent)
        await often()
        await field(w, "Email").fill("")
        await gone(w.text(unsent))
        await asks()
        await says(unsent)
        await field(w, "Email").waitFor()
      })
      await step(`3, ${name}: one that signed in isn't either, after signing out again`, w, async () => {
        await w.page.unroute(code)
        const n = codes(who).length
        await asks()
        await until("another one came", () => codes(who).length > n)
        await rest(600)
        await field(w, "6-digit code").fill(codes(who).at(-1))
        await at(w, (u) => !u.pathname.startsWith("/login"))
        // By the keys: the page isn't loaded again.
        await press(w, how.touch ? "Me" : "Settings").click()
        if (how.touch) await w.page.locator(".me-card").click()
        await press(w, "Sign out").click()
        const mail = w.key("Email sign-in", true)
        await field(w, "Email").or(mail).first().waitFor()
        if (await mail.isVisible()) await mail.click()
        await often()
        await asks()
        await field(w, "6-digit code").waitFor()
        await says("Used. Request another code.")
        await waits()
      })
      await w.page.context().close()
    }
  },

  async lostcode() {
    const who = await person("lost")
    for (const [name, how] of [["wide", {}], ["phone", hand]]) {
      const w = await visit(who, how), codeIs = async (code) => (await rest(600), await field(w, "6-digit code").fill(code)), session = "**/v1/web/session"
      expects(w, /\/v1\/(auth|web|me)/)
      const asks = async () => (await field(w, "Email").fill(`${who}@imbo.test`), await press(w, "Send code").click())
      const bad = (r) => r.fulfill({ status: 502, contentType: "text/html", body: "<h1>502 Bad Gateway</h1>" }), busy = w.text("Server unavailable. Retry later.")
      await w.page.clock.install()
      await w.go("/login")
      if (how.touch) await w.key("Email sign-in", true).click()
      await step(`1, ${name}: with only what stands in front of the server answering, it doesn't blame the connection, and says so until the server is back`, w, async () => {
        await w.page.route("**/v1/{auth/code,me}", bad)
        await asks()
        await busy.waitFor()
        await rest(6000)
        must(await busy.count(), "it still isn't back")
        await w.page.unroute("**/v1/{auth/code,me}")
        await gone(busy)
        await press(w, "Send code").click()
        await field(w, "6-digit code").waitFor()
      })
      await step(`2, ${name}: no answer to the code, there is a key to try it again; signed in though, it says that the code was used`, w, async () => {
        const none = w.text("Check your connection"), used = w.text("Used. Request another code.")
        await w.page.route(session, async (r) => (await r.fetch(), r.abort()), { times: 1 })
        await codeIs(codes(who).at(-1))
        await none.waitFor()
        await w.snap(`lost-code-${name}`)
        await gone(none)
        await press(w, "Retry").click()
        await used.waitFor()
        await gone(press(w, "Retry"))
        await w.snap(`used-code-${name}`)
      })
      await step(`3, ${name}: another code signs in`, w, async () => {
        const n = codes(who).length
        await w.key(/^Resend in \d+ s$/).waitFor()
        await w.page.clock.fastForward(61_000)
        await w.key("Resend", true).click()
        await until("another one came", () => codes(who).length > n)
        await codeIs(codes(who).at(-1))
        await at(w, (u) => !u.pathname.startsWith("/login"))
      })
      await w.page.context().close()
    }
  },

  async marks() {
    const it = await person("deep"), gets = await person("gets"), me = await person("reads"), a = await inside(me), w = await inside("alice"), no = "Page failed to load"
    for (const x of [it, gets]) friends(me, x)
    const says = (body) => api(it, "POST", "/v1/messages", { to: String(idOf(me)), body, client_msg_id: crypto.randomUUID() })
    /** Marks no one writes: thousands inside one another, or that never end. Each says its number at the end. */
    const deep = [">".repeat(5000), "*".repeat(8000) + "a" + "*".repeat(8000), "- ".repeat(300), "1. ".repeat(200), "> - ".repeat(150), "**a *b ".repeat(2000) + "** ".repeat(2000), "[".repeat(16_000), "- \n".repeat(8000), "a\n".repeat(15_000)].map((x, i) => `${x}\nDeep ${i + 1} (${once})`)
    await step("1: whatever stands in a message, the list and the chat are there within 5 s", a, async () => {
      await a.go("/chats")
      for (const body of deep) says(body)
      await row(a, named(it)).waitFor()
      const from = Date.now()
      await row(a, named(it)).click()
      for (const i of [1, 5, deep.length]) await msg(a, `Deep ${i} (${once})`).waitFor()
      must(Date.now() - from < 5000, `it took ${Date.now() - from} ms`)
      await none(a.text(no))
      await a.page.reload()
      await msg(a, `Deep ${deep.length} (${once})`).waitFor()
    })
    await step("2: ten deep is drawn, the rest is as it was written, and no letter is lost", a, async () => {
      says(`${"> ".repeat(14)}quoted (${once})`)
      const m = msg(a, `quoted (${once})`)
      await m.waitFor()
      const [quotes, text] = await m.evaluate((x) => [x.querySelectorAll("blockquote").length, x.querySelector("blockquote").innerText.trim()])
      must(quotes === 10 && text === `> > > > quoted (${once})`, `${quotes} quotes, and in them ${text}`)
      await tool(a, `quoted (${once})`, "Copy")
      await until("what is copied is what was written", async () => !chrome || (await clip(a)) === `${"> ".repeat(14)}quoted (${once})`)
    })
    await step("3: a list from 2 in a quote with a line after it without its > is a list", a, async () => {
      says(`1. Steps\n   > 2. the second (${once})\n   and on`)
      await msg(a, `the second (${once})`).locator("ol blockquote ol[start='2'] li").waitFor()
    })
    await step("4: they are answered, made a picture of and passed on, and what came of it opens", a, async () => {
      await tool(a, `Deep 1 (${once})`, "Reply")
      await sends(a, `About it (${once})`)
      await tool(a, `Deep 1 (${once})`, "Select several")
      for (const i of [2, 5]) await a.page.locator(".m-line", { hasText: `Deep ${i} (${once})` }).last().click()
      await press(a, "As image").click()
      await a.sheet().locator(".shotcard .m").nth(2).waitFor()
      await a.page.keyboard.press("Escape")
      await gone(a.sheet())
      await press(a, "Forward").click()
      await a.sheet().getByLabel("Sessions, people, channels").fill(named(gets))
      await a.sheet().getByRole("checkbox", { name: new RegExp(named(gets)) }).first().click()
      await a.sheet().getByLabel("Add note").fill(`Passed on (${once})`)
      await a.sheet().getByRole("button", { name: /Forward/ }).last().click()
      await a.sheet().waitFor({ state: "detached" })
      await row(a, named(gets)).click()
      await stored(a, `Passed on (${once})`).waitFor()
      await a.page.getByRole("button", { name: /^From/ }).last().click()
      await a.page.getByRole("log", { name: "Forwarded chat" }).getByText(`Deep 5 (${once})`).waitFor()
      await a.page.keyboard.press("Escape")
      await none(a.text(no))
    })
    await step("5: a session that says one is in the list and opens", w, async () => {
      stage("reply", "Release notes", `Asked (${once})\n\n${deep[0].slice(0, 4000)}`)
      await w.go(`/sessions/${agent("Release notes")}`)
      await msg(w, `Asked (${once})`).locator("blockquote").nth(9).waitFor()
      await none(w.text(no))
    })
    await step("6: a file of 1 MB in short lines is there within 5 s, as it was written; an ordinary one is drawn", a, async () => {
      for (const [name, data, whole] of [[`short-${once}.md`, "- a\n".repeat(250_000), true], [`plain-${once}.md`, `# Notes ${once}\n\n- one\n- two\n`, false]]) {
        await attach(a, file(name, data))
        await press(a, "Send").click()
        await a.page.locator('.m[data-msg]:not([data-msg^="-"])').getByRole("button", { name: new RegExp(name) }).last().waitFor()
        const from = Date.now()
        await a.page.getByRole("button", { name: new RegExp(name) }).last().click()
        const doc = a.page.locator(".v-doc").last()
        await doc.waitFor()
        must(Date.now() - from < 5000, `${name} took ${Date.now() - from} ms`)
        must((await doc.locator("li").count()) === (whole ? 0 : 2), `${name} is ${whole ? "as it was written" : "drawn"}`)
        must(!whole || (await doc.boundingBox()).height > 100_000, "all its lines are there")
        await a.page.keyboard.press("Escape")
        await gone(doc)
      }
    })
  },

  async tc431() {
    const a = await inside("alice"), { group, main, first } = kept(), theirs = `T431 today (${once})`, mine = `T431 (${once}) ${"a".repeat(2100 - 12 - once.length + 4)}`, card = a.sheet().locator(".shotcard"), of = (words) => card.locator(".m", { hasText: words }).first()
    const day = (back) => new Date(Date.now() - back * 86_400_000)
    // It may have been moved by an earlier run.
    const said = api("alice", "GET", `/v1/conversations/${main}/messages?limit=100`).messages.find((m) => m.id === first)
    if (new Date(said.created_at).toDateString() !== day(1).toDateString()) stage("ago", String(first), "24")
    stage("say", "carol", "main", theirs)
    await step("1: a very long one shows its start", a, async () => {
      await a.go(`/groups/${group}/${main}`)
      await sends(a, mine)
      await msg(a, mine).getByRole("button", { name: "Show more" }).waitFor()
    })
    await step("2: the picture of a channel says which, and from when to when", a, async () => {
      // It is the first of the channel, over the 56 of `past` when they were said before.
      await until("bob's is there", async () => (await log(a).evaluate((el) => (el.scrollTop = 0)), (await msg(a, "2.3 goes out on Friday").count()) > 0), 15_000)
      await tool(a, "2.3 goes out on Friday", "Select several")
      await a.page.getByRole("checkbox", { name: theirs }).click()
      await a.page.getByRole("checkbox", { name: mine.slice(0, 40) }).click()
      await a.key("As image").click()
      const long = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }), head = await card.locator("header").innerText()
      must(head.includes("General") && head.includes(`${long(day(1))} – ${long(day(0))}`) && (await card.locator("header .hash").count()) === 1, `General and both days, not ${head}`)
    })
    await step("3: a day stands over the first of its messages", a, async () => {
      const order = (await card.innerText()).split("\n").map((x) => x.trim()), find = (d) => order.findIndex((x) => x.startsWith(d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })))
      const [y, t_, b, c] = [find(day(1)), find(day(0)), order.findIndex((x) => x.startsWith("2.3 goes out")), order.findIndex((x) => x.startsWith(theirs))]
      must(y >= 0 && y < b && b < t_ && t_ < c, `yesterday, bob, today, carol: ${order.join(" | ").slice(0, 300)}`)
    })
    await step("4: the others stand left with their names, mine right without", a, async () => {
      for (const [words, name] of [["2.3 goes out", "bob"], [theirs, "carol"]]) {
        await of(words).locator(".who").getByText(name).waitFor()
        must((await of(words).getAttribute("class")).includes("is-in") || (await of(words).boundingBox()).x < (await card.boundingBox()).x + 80, `${name} is on the left`)
      }
      must((await of(mine.slice(0, 40)).locator(".who").count()) === 0, "no name over mine")
      for (const words of ["2.3 goes out", theirs, mine.slice(0, 40)]) await of(words).locator(".avatar").waitFor()
    })
    await step("5: of a long one the first 2,000 characters are in it", a, async () => {
      const text = await of(mine.slice(0, 40)).innerText()
      must(text.includes(`${mine.slice(0, 2000)}…`), "2,000 and an ellipsis")
      await of(mine.slice(0, 40)).getByText("100 more characters not shown").waitFor()
      await none(card.getByRole("button", { name: "Show more" }))
    })
    await step("6: without names the channel's stays", a, async () => {
      await a.sheet().getByRole("switch", { name: "Hide names and photos" }).click()
      await gone(card.getByText("carol", { exact: true }))
      const text = await card.innerText()
      must(text.includes("General") && !/\b(bob|carol)\b/.test(text), "General, and nobody")
      must(await card.locator(".avatar").evaluateAll((l) => l.length === 3 && l.every((x) => !x.innerText.trim() && !x.querySelector("img"))), "three empty circles")
      await a.snap("general")
      await a.page.keyboard.press("Escape")
    })
  },

  async tc433() {
    const a = await inside("alice"), p = await inside("alice", hand), [one_, two] = [`T433 pick (${once})`, `T433 too (${once})`]
    stage("say", "bob", "alice", one_)
    stage("say", "bob", "alice", two)
    const pick = async (v) => {
      await v.page.getByRole("checkbox", { name: two }).click()
      await v.key("As image").click()
      await v.sheet().getByRole("button", { name: "Save to Downloads" }).waitFor()
      await v.sheet().locator("button[aria-busy=true]").first().waitFor({ state: "detached", timeout: 15_000 })
    }
    /** Those are its keys, and no others. */
    const keys = async (v, ...names) => {
      for (const name of names) await v.sheet().getByRole("button", { name }).waitFor()
      const n = await v.sheet().locator("footer button").count()
      must(n === names.length, `${names.length} keys, not ${n}`)
    }
    await step("433, 1: at a computer it can be saved and copied", a, async () => {
      await chat(a, "bob")
      await tool(a, one_, "Select several")
      await pick(a)
      await keys(a, "Save to Downloads", "Copy image")
    })
    await step("433, 2: Escape closes only the sheet", a, async () => {
      await a.page.keyboard.press("Escape")
      await gone(a.page.getByRole("dialog"))
      await a.page.locator(".pickbar").getByText("2 picked").waitFor()
      must((await a.page.getByRole("checkbox", { checked: true }).count()) === 2, "both are still picked")
    })
    await step("433, 3: copied it says so, and closes", a, async () => {
      await a.key("As image").click()
      await a.sheet().locator("button[aria-busy=true]").first().waitFor({ state: "detached", timeout: 15_000 })
      await a.key("Copy image").click()
      await a.key("Copied").waitFor()
      await gone(a.page.getByRole("dialog"))
      await gone(a.page.locator(".pickbar"))
      const kinds = await a.page.evaluate(async () => (await navigator.clipboard.read()).flatMap((x) => x.types))
      must(kinds.includes("image/png"), `a PNG on the clipboard, not ${kinds}`)
    })
    await step("433, 4: on a phone it can be shared instead of copied", p, async () => {
      await p.page.addInitScript(() => {
        navigator.canShare = () => true
        navigator.share = async (x) => {
          if (window.fails) throw new DOMException("", window.fails)
          window.shared = x.files
        }
      })
      await chat(p, "bob")
      const f = await finger(p)
      await f.holds(msg(p, one_).locator(".bubble"), p.sheet().getByRole("button", { name: "Select several" }))
      await p.sheet().getByRole("button", { name: "Select several" }).click()
      await pick(p)
      await keys(p, "Save to Downloads", "Share…")
    })
    await step("433, 5, 6: called off it says nothing; refused, it says what else to do", p, async () => {
      await p.page.evaluate(() => (window.fails = "AbortError"))
      await p.key("Share…").click()
      await rest(300)
      await none(p.sheet().getByRole("alert"))
      await p.page.evaluate(() => (window.fails = "NotAllowedError"))
      await p.key("Share…").click()
      await p.sheet().getByText("Save before sharing").waitFor()
      for (const name of ["Save to Downloads", "Share…"]) must(await p.key(name).isEnabled(), `${name} can be pressed`)
    })
    await step("433, 7: shared, it is a PNG with a name, and the picking is over", p, async () => {
      await p.page.evaluate(() => (window.fails = ""))
      await p.key("Share…").click()
      await gone(p.page.getByRole("dialog"))
      const [name, type] = await p.page.evaluate(() => [window.shared[0].name, window.shared[0].type])
      must(/^Imbo \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d\.png$/.test(name) && type === "image/png", `${name}, ${type}`)
      await gone(p.page.getByText("2 picked"))
    })
    await step("434: one that can't be made can be tried again", a, async () => {
      await tool(a, one_, "Select several")
      await a.page.getByRole("checkbox", { name: two }).click()
      await a.page.evaluate(() => {
        window.was = window.createImageBitmap
        window.createImageBitmap = () => Promise.reject(new Error("no"))
      })
      await a.key("As image").click()
      await a.sheet().getByText("Select fewer messages").waitFor({ timeout: 15_000 })
      await keys(a, "Retry")
      await a.page.evaluate(() => (window.createImageBitmap = window.was))
      await a.key("Retry").click()
      await a.sheet().getByText("Generated locally · No upload").waitFor()
      await a.sheet().locator("button[aria-busy=true]").first().waitFor({ state: "detached", timeout: 15_000 })
      const [saved] = await Promise.all([a.page.waitForEvent("download"), a.key("Save to Downloads").click()])
      must(sizeOf(await saved.path())[0] > 0, "a PNG")
      await gone(a.page.locator(".pickbar"))
    })
  },

  async tc435() {
    const p = await inside("alice", { ...hand, ...zh }), [one_, two] = [`T435 pick (${once})`, `T435 too (${once})`], bar = p.page.locator(".pickbar"), said = (words) => p.page.getByText(words, { exact: true }).last()
    stage("say", "bob", "alice", one_)
    stage("say", "bob", "alice", two)
    await p.page.addInitScript(() => (navigator.canShare = () => false))
    const f = await finger(p)
    await step("1: held, a message has its menu in Chinese", p, async () => {
      await chat(p, "bob")
      await f.holds(msg(p, one_).locator(".bubble"), p.sheet().getByRole("button", { name: "多选" }))
      const all = await p.sheet().locator(".act").allInnerTexts()
      must(all.join() === "回复,复制,选一段文字,多选", `those four, not ${all}`)
    })
    await step("2: under what is picked are three keys of one width", p, async () => {
      await p.sheet().getByRole("button", { name: "多选" }).click()
      await p.page.getByRole("checkbox", { name: two }).click()
      await said("选了 2 条").waitFor()
      await p.key("取消选择").waitFor()
      const wide = []
      for (const name of ["复制文字", "保存为图片", "转发"]) wide.push((await p.key(name).boundingBox()).width)
      must(Math.max(...wide) - Math.min(...wide) < 1.5, `one width: ${wide}`)
    })
    const card = p.sheet().locator(".shotcard")
    await step("3: the sheet has the picture, the switch, and two keys under each other", p, async () => {
      await p.key("保存为图片").click()
      await p.sheet().getByRole("heading", { name: "保存为图片" }).or(p.sheet().getByText("保存为图片", { exact: true })).first().waitFor()
      const head = await card.locator("header").innerText()
      must(/bob/.test(head) && /\d+ ?月 ?\d+ ?日/.test(head), `bob and the day, not ${head}`)
      await p.sheet().getByRole("switch", { name: "隐藏名称和头像" }).waitFor()
      await p.sheet().getByText("本地生成，不上传").waitFor()
      const [x, y] = await Promise.all(["存到「下载」", "复制图片"].map((name) => p.sheet().getByRole("button", { name }).boundingBox()))
      must(y.y >= x.y + x.height && Math.abs(x.width - y.width) < 1 && x.width > 300, "each on a line of its own")
    })
    await step("4: without names", p, async () => {
      await p.sheet().getByRole("switch", { name: "隐藏名称和头像" }).click()
      await card.getByText("一段对话").waitFor()
    })
    await step("5, 6: Back closes the sheet, then ends the picking", p, async () => {
      await p.page.goBack()
      await gone(p.page.getByRole("dialog"))
      await said("选了 2 条").waitFor()
      must((await p.page.getByRole("checkbox", { checked: true }).count()) === 2, "both are still picked")
      await p.page.goBack()
      await p.page.getByPlaceholder("发给 bob").waitFor()
      await gone(p.page.getByRole("checkbox"))
    })
    await step("7: saved, it is three pixels to one here too", p, async () => {
      await f.holds(msg(p, one_).locator(".bubble"), p.sheet().getByRole("button", { name: "多选" }))
      await p.sheet().getByRole("button", { name: "多选" }).click()
      await p.page.getByRole("checkbox", { name: two }).click()
      await p.key("保存为图片").click()
      await p.sheet().locator("button[aria-busy=true]").first().waitFor({ state: "detached", timeout: 15_000 })
      const [saved] = await Promise.all([p.page.waitForEvent("download"), p.sheet().getByRole("button", { name: "存到「下载」" }).click()])
      await p.key("已保存").waitFor()
      must(sizeOf(await saved.path())[0] === 1050, `1050 wide, not ${sizeOf(await saved.path())[0]}`)
      await gone(p.page.getByRole("dialog"))
      await gone(said("选了 2 条"))
    })
  },

  // ── How messages look ──────────────────────────────────────────────────────

  async tc682() {
    const a = await inside("alice"), { group, channel } = kept(), [mine, theirs, its] = [`T682 mine (${once})`, `T682 bob (${once})`, `T682 from a session (${once})`]
    const ground = (m) => m.locator(".bubble").first().evaluate((el) => getComputedStyle(el).backgroundColor), face = (m) => m.locator(".m-face .avatar, .m-face .tile")
    await step("1, 5: in a channel others stand left; a session of mine right, in its own colour, with its name and face", a, async () => {
      stage("say", "bob", "channel", theirs)
      await a.go(`/groups/${group}/${channel}`)
      await sends(a, mine)
      stage("speaks", "Checkout rewrite", "channel", its)
      await msg(a, its).waitFor()
      const sides = await Promise.all([theirs, mine, its].map((x) => sideOf(msg(a, x))))
      must(sides.join() === "left,right,right", `left, right, right, not ${sides}`)
      must((await ground(msg(a, its))) !== (await ground(msg(a, mine))), "another colour than mine")
      must((await msg(a, its).locator(".who").innerText()).trim() === "Checkout rewrite", "only its name over it")
      await msg(a, its).locator(".m-face .tile").waitFor()
      await a.snap("sides")
    })
    await step("3, 4: with one person mine stand right, without a name unless it goes to a session", a, async () => {
      share("bob", "alice", "all")
      await chat(a, "bob")
      await sends(a, mine)
      must((await sideOf(msg(a, mine))) === "right" && (await msg(a, mine).locator(".who").count()) === 0, "right, no name")
      await face(msg(a, mine)).waitFor()
      await a.page.locator(".comp").getByRole("button", { name: /^To / }).click()
      await a.page.getByRole("group", { name: "To", exact: true }).getByRole("button", { name: /Payments API/ }).click()
      const asked = `T682 to a session (${once})`
      await sends(a, asked)
      must((await sideOf(msg(a, asked))) === "right" && /^Me\s*Payments API$/.test((await msg(a, asked).locator(".who").innerText()).trim()), `Me → Payments API, not ${await msg(a, asked).locator(".who").innerText()}`)
    })
    await step("6: on a session's own page nobody has a face", a, async () => {
      const [ask, says] = [`T682 to it (${once})`, `T682 here (${once})`]
      await a.go(`/sessions/${agent("Checkout rewrite")}`)
      await sends(a, ask)
      stage("reply", "Checkout rewrite", says)
      await msg(a, says).waitFor()
      must((await sideOf(msg(a, ask))) === "right" && (await sideOf(msg(a, says))) === "left", "I right, it left")
      must((await log(a).locator(".m-face").count()) === 0, "no faces")
    })
    await step("7: and so it is on a phone", a, async () => {
      await a.page.setViewportSize({ width: 390, height: 844 })
      stage("say", "bob", "alice", theirs)
      await chat(a, "bob")
      must((await sideOf(msg(a, mine))) === "right" && (await sideOf(msg(a, theirs))) === "left", "the same sides")
      await face(msg(a, theirs)).waitFor()
      await flat(a)
    })
  },

  async tc380() {
    const a = await inside("alice"), { group, channel, topic } = kept(), [mine, its] = [`T380 from the web (${once})`, `T380 from Checkout rewrite (${once})`]
    await step("3: a session of someone else's has its name and theirs", a, async () => {
      await a.go(`/groups/${group}/${channel}`)
      await a.page.getByRole("button", { name: /Refund timeout/ }).first().click()
      const who = a.page.locator(".m", { hasText: "The bank answers after 31 seconds; we give up at 30." }).last().locator(".who")
      await who.waitFor()
      must(/Payments API[\s\S]*bob/.test(await who.innerText()) && (await who.locator(".avatar").count()) === 1, `Payments API and bob, not ${await who.innerText()}`)
    })
    await step("4, 5: what I say has no name, what my session says only its own", a, async () => {
      await a.go(`/groups/${group}/${channel}`)
      await sends(a, mine)
      must((await msg(a, mine).locator(".who").count()) === 0, "no name")
      stage("speaks", "Checkout rewrite", "channel", its)
      await msg(a, its).waitFor()
      must((await sideOf(msg(a, its))) === "right" && (await msg(a, its).locator(".who").innerText()).trim() === "Checkout rewrite", "right, with its name")
    })
  },

  async tc668() {
    const a = await inside("alice"), words = `*slanted* ${once} ![a chart](https://imbo.example/chart.png) &amp;`, m = msg(a, `slanted ${once}`), wide = `T668 ${once} `.padEnd(160, "x")
    stage("say", "bob", "alice", words)
    await step("5: one star leaves the words as they are, a picture is a link, and an entity is to be read", a, async () => {
      await chat(a, "bob")
      const text = await m.innerText()
      must(!text.includes("*") && text.includes("&amp;"), `no stars, and &amp; as it was typed: ${text}`)
      must(await m.locator(".bubble").evaluate((el) => [el, ...el.querySelectorAll("*")].filter((x) => x.innerText?.trim()).every((x) => getComputedStyle(x).fontStyle === "normal")), "nothing slants")
      must((await m.getByRole("link", { name: "a chart" }).getAttribute("href")) === "https://imbo.example/chart.png", "a link by its name")
    })
    await step("6: over the box and in the list it stands without marks", a, async () => {
      const last = await row(a, "bob").innerText()
      await tool(a, `slanted ${once}`, "Reply")
      const re = await a.page.locator(".comp .re").innerText()
      for (const text of [last, re]) must(text.includes("slanted") && !text.includes("*") && !text.includes("!["), `no marks in ${text}`)
      await box(a).press("Escape")
    })
    await step("7: copied, it is as it was typed", a, async () => {
      await tool(a, `slanted ${once}`, "Copy")
      await until("all of it is on the clipboard", async () => (await clip(a)) === words)
    })
    await step("8: on a phone a long line of code is scrolled by itself", a, async () => {
      await a.page.setViewportSize({ width: 390, height: 844 })
      stage("say", "bob", "alice", `\`\`\`\n${wide}\n\`\`\``)
      const code = msg(a, wide.slice(0, 20)).locator("pre").first()
      await code.waitFor()
      await flat(a)
      must(await code.evaluate((el) => [el, ...el.querySelectorAll("*")].some((x) => x.scrollWidth > x.clientWidth && /auto|scroll/.test(getComputedStyle(x).overflowX))), "it goes sideways in its own place")
    })
  },

  async tc677() {
    const a = await inside("alice"), { group, channel } = kept(), w = (x) => `T677 ${x} (${once})`, m = (x) => msg(a, w(x)), face = (x) => m(x).locator(".m-face .avatar, .m-face .tile").count(), name = (x) => m(x).locator(".who").count()
    await step("2: someone else in between, each stands by itself", a, async () => {
      for (const [who, x] of [["carol", "one"], ["carol", "two"], ["bob", "three"], ["carol", "four"]]) stage("say", who, "channel", w(x))
      await a.go(`/groups/${group}/${channel}`)
      await m("four").waitFor()
      for (const x of ["three", "four"]) must((await name(x)) === 1 && (await face(x)) === 1, `${x} has a name and a face`)
    })
    await step("3: what goes to a session of mine isn't in one group with what goes to me", a, async () => {
      stage("say", "bob", reach(agent("Checkout rewrite")), w("to your session"))
      stage("say", "bob", "alice", w("a"))
      stage("say", "bob", "alice", w("b"))
      await chat(a, "bob")
      await m("b").waitFor()
      must(/^bob\s*Checkout rewrite$/.test((await m("to your session").locator(".who").innerText()).trim()) && (await face("to your session")) === 1, "bob → Checkout rewrite, with a face")
      must((await name("a")) === 0 && (await name("b")) === 0 && (await face("a")) === 0 && (await face("b")) === 1, "the other two are one group")
    })
    await step("4: and so are mine", a, async () => {
      await sends(a, w("c"))
      await sends(a, w("d"))
      must((await sideOf(m("c"))) === "right" && (await face("c")) === 0 && (await face("d")) === 1, "one face, by the last")
    })
  },

  async tc681() {
    const a = await inside("alice"), long = `T681 (${once}) The bank answers after thirty-one seconds, and we give up at thirty, so every refund over five hundred ends as a timeout although it went through on their side.`, code = `T681 code (${once}) The first line of this one is long enough to be folded somewhere before the end of the bubble, whatever the window's width is, I think:\n\n\`\`\`\nconst wait = 40\n\`\`\``
    /** How much is empty right of the widest line, and how it would be without a width of its own. */
    const look = (m) =>
      m.locator(".bubble").first().evaluate((el) => {
        const p = el.querySelector("p"), all = () => {
          const r = document.createRange()
          r.selectNodeContents(p)
          const l = [...r.getClientRects()]
          return { right: Math.max(...l.map((x) => x.right)), tall: el.offsetHeight, rows: Math.round(p.offsetHeight / parseFloat(getComputedStyle(p).lineHeight)) }
        }
        const now = { ...all(), wide: el.offsetWidth, set: el.style.width }, gap = el.getBoundingClientRect().right - parseFloat(getComputedStyle(el).paddingRight) - now.right
        el.style.width = ""
        const free = { ...all(), wide: el.offsetWidth }
        el.style.width = now.set
        return { gap, rows: now.rows, wide: now.wide, set: now.set, free: free.wide, freeTall: free.tall, tall: now.tall }
      })
    const tight = async (when) => {
      let x
      await until("it was fitted", async () => ((x = await look(msg(a, `T681 (${once})`))), !!x.set))
      must(x.gap < 12 && x.wide <= x.free && x.tall === x.freeTall && x.rows > 1, `${when}: ${JSON.stringify(x)}`)
    }
    stage("say", "bob", "alice", long)
    stage("say", "bob", "alice", code)
    await step("1: a bubble is no wider than its widest line, and has as many lines", a, async () => {
      await chat(a, "bob")
      await tight("on a wide window")
    })
    await step("2: one with code keeps its width", a, async () => {
      const x = await look(msg(a, `T681 code (${once})`))
      must(!x.set && x.rows > 1, `no width of its own: ${JSON.stringify(x)}`)
    })
    await step("3: a narrow window fits it anew", a, async () => {
      await a.page.setViewportSize({ width: 390, height: 844 })
      await rest(300)
      await tight("on a narrow one")
      await flat(a)
    })
  },

  async tc778() {
    const a = await inside("alice", { w: 1440 }), rows = (name, n) => Array.from({ length: n }, (_, i) => `${name} ${i + 1} of ${once}`).join("\n"), more = (m) => m.getByRole("button", { name: "Show more" })
    await step("1: sixteen lines all show, seventeen fold", a, async () => {
      stage("say", "bob", "alice", rows("T778 sixteen", 16))
      stage("say", "bob", "alice", rows("T778 seventeen", 17))
      await chat(a, "bob")
      await more(msg(a, "T778 seventeen 1 of")).waitFor()
      await none(more(msg(a, "T778 sixteen 1 of")))
    })
    await step("2, 3: one whose time comes on a line of its own is laid out once and stays, at any width", a, async () => {
      // Its 16th line nearly fills the bubble, so the time goes on a 17th. How many letters that takes is measured on another.
      const probe = msg(a, `T778 probe 1 of ${once}`), brim = msg(a, `T778 brim 1 of ${once}`), wide = "wide ".repeat(60)
      stage("say", "bob", "alice", `${rows("T778 probe", 15)}\n${wide}`)
      await probe.waitFor()
      const fits = await probe.locator("p").first().evaluate((p) => {
        const text = [...p.childNodes].filter((x) => x.nodeType === 3).at(-1), from = text.data.indexOf("wide"), r = document.createRange()
        const at = (i) => (r.setStart(text, i), r.setEnd(text, i + 1), r.getBoundingClientRect().top)
        let n = from
        while (at(n) === at(from)) n++
        return n - from
      })
      stage("say", "bob", "alice", `${rows("T778 brim", 15)}\n${wide.slice(0, fits - 1).trim()}`)
      await brim.waitFor()
      for (const width of [1440, 1200, 1024]) {
        await a.page.setViewportSize({ width, height: 800 })
        await rest(500)
        await log(a).evaluate((el) => (el.scrollTop = el.scrollHeight))
        await none(more(brim))
        const n = await brim.locator(".bubble").first().evaluate(async (el) => {
          let n = 0
          const watch = new MutationObserver((l) => (n += l.length))
          watch.observe(el, { attributes: true, attributeFilter: ["style", "class"], subtree: true })
          await new Promise((r) => setTimeout(r, 2000))
          watch.disconnect()
          return n
        })
        must(n === 0, `at ${width} nothing changed, not ${n} times`)
      }
    })
  },

  async tc704() {
    const a = await inside("alice"), hues = { pdf: "#ff8a84", xlsx: "#60e385", pptx: "#ffab6d", docx: "#6eb0ff", zip: "#ffd335", heic: "#3adfd7", mp3: "#fa8ac2", ts: "#3adfd7", txt: "#6eb0ff", bin: "" }, name = (x) => `t-${once}.${x}`, words = `T704 (${once})`
    const card = (x) => msg(a, words).locator(".filecard", { hasText: name(x) }), view = (x) => a.page.getByRole("dialog", { name: name(x) })
    const look = async (when) => {
      for (const [x, hue] of Object.entries(hues)) {
        const at = await card(x).locator("svg.file").evaluate((el) => ({ w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height), page: getComputedStyle(el).getPropertyValue("--file-icon-page").trim().toLowerCase(), hue: el.dataset.hue ?? "" }))
        must(at.w === 28 && at.h === 32 && (hue ? at.page === hue : !at.hue), `${x} is 28×32 and ${hue || "plain"} ${when}, not ${JSON.stringify(at)}`)
      }
    }
    await step("1: each kind of file has its page and colour, with its name and size", a, async () => {
      await chat(a, "bob")
      // A picture whose words can't be read as one goes with the files.
      await attach(a, ...Object.keys(hues).map((x) => file(name(x), `Some words of a ${x}.`)))
      await sends(a, words)
      await card("heic").waitFor()
      await look("by day")
      for (const x of Object.keys(hues)) must(new RegExp(`^${name(x)}\\s+\\d+ B$`).test((await card(x).innerText()).trim()), `its name and size, not ${await card(x).innerText()}`)
    })
    await step("2: a video is a place with the key instead", a, async () => {
      const said = `T704 film (${once})`
      await attach(a, file(name("mp4"), "no film"))
      await sends(a, said)
      await msg(a, said).getByRole("button", { name: `Play ${name("mp4")}` }).waitFor()
      await none(msg(a, said).locator(".filecard"))
    })
    await step("3: words open here, what can't be shown says so and can be saved", a, async () => {
      await card("txt").click()
      await view("txt").getByText("Some words of a txt.").waitFor()
      await a.page.keyboard.press("Escape")
      await card("docx").click()
      await view("docx").getByText("Preview unavailable").waitFor()
      await view("docx").getByRole("link", { name: "Download" }).waitFor()
      await a.page.keyboard.press("Escape")
    })
    await step("4: at night they are the same", a, async () => {
      await a.page.emulateMedia({ colorScheme: "dark" })
      await a.page.locator(".wide[data-theme=dark], [data-theme=dark]").first().waitFor()
      // The day lies over it until it has faded.
      await until("it is still", () => still(a))
      await look("at night")
    })
  },

  async tc714() {
    const a = await inside("alice", { w: 1440, h: 900 }), { group, channel, people } = kept(), side = a.page.getByRole("complementary").last(), who = a.page.locator(".bar").getByRole("button", { name: "Listening sessions" })
    const tab = (name) => side.getByRole("tab", { name }).or(side.getByRole("radio", { name })).or(side.getByRole("button", { name, exact: true })).first(), home = `/groups/${group}/${channel}`
    await step("1: beside a channel stand its details, against the right edge", a, async () => {
      await a.go(home)
      await one(a, "complementary", "Channel details").waitFor()
      await until("it is at the right edge", async () => {
        const b = await side.boundingBox()
        return Math.abs(b.x + b.width - 1440) < 1
      })
      for (const name of ["Listening sessions", "Topics", "Files"]) await tab(name).waitFor()
      must((await who.first().getAttribute("aria-pressed")) === "true", "its key is pressed in")
    })
    await step("2: who listens, which of mine don't, and the people; only mine have a switch", a, async () => {
      await side.getByText("Release notes").waitFor()
      const text = await side.innerText(), after = (x, y) => text.indexOf(y) > text.indexOf(x) && text.indexOf(x) >= 0
      must(after("Listening", "Checkout rewrite") && after("Listening", "Payments API") && after("Not listening here", "Release notes") && ["alice", "bob", "carol"].every((x) => after("People", x)), `in three parts: ${text}`)
      const names = await side.getByRole("switch").evaluateAll((l) => l.map((x) => x.ariaLabel ?? x.textContent))
      must(names.some((x) => x.includes("Checkout rewrite")) && !names.some((x) => x.includes("Payments API")), `switches: ${names}`)
    })
    await step("3: its topics, and its files by day, the newest first", a, async () => {
      const [first, second] = [1, 2].map((n) => `T714-${n}-${once}.txt`)
      await tab("Topics").click()
      await side.getByText("Refund timeout").waitFor()
      for (const name of [first, second]) {
        await attach(a, file(name, `In ${name}`))
        await sends(a, `With ${name}`)
      }
      await tab("Files").click()
      await side.getByText(second).waitFor()
      const text = await side.innerText()
      must(/Today/.test(text) && text.indexOf(second) < text.indexOf(first), `under Today, the newest first: ${text}`)
      await side.getByRole("button", { name: second }).click()
      await a.page.getByRole("dialog", { name: second }).getByText(`In ${second}`).waitFor()
      await a.page.keyboard.press("Escape")
    })
    await step("4: folded away it stays so after a reload", a, async () => {
      await who.first().click()
      await gone(a.page.getByRole("complementary", { name: "Channel details" }))
      await a.page.reload()
      await box(a).waitFor()
      await rest(500)
      await none(a.page.getByRole("complementary", { name: "Channel details" }))
      must((await who.first().getAttribute("aria-pressed")) === "false", "its key isn't pressed in")
      await who.first().click()
      await one(a, "complementary", "Channel details").waitFor()
    })
    await step("5: beside a session stands what it is and where it listens", a, async () => {
      await a.go(`/sessions/${agent("Release notes")}`)
      await a.key("Details", true).waitFor()
      if (!(await a.page.getByRole("complementary", { name: "Session details" }).count())) await a.key("Details", true).click()
      const info = one(a, "complementary", "Session details"), text = async () => (await info.innerText()).replace(/\s+/g, " ")
      await info.getByRole("button", { name: "End session…" }).waitFor()
      for (const words of ["Status", "Tool Claude Code", "Computer seed", "Folder blog", "ID", "Listening in"]) must((await text()).includes(words), `${words} in ${await text()}`)
    })
    await step("6: with a person there is none; the menu leads to their page", a, async () => {
      share("bob", "alice", "all")
      await chat(a, "bob")
      await none(a.page.getByRole("complementary"))
      const keys = () => a.page.locator(".bar").last().getByRole("button").evaluateAll((l) => l.map((x) => x.ariaLabel ?? x.textContent).filter((x) => !/bob/.test(x)).join())
      await until("only those two", async () => (await keys()) === "Search here,More")
      await a.key("More", true).click()
      await a.page.getByRole("group", { name: "More" }).getByRole("button", { name: "View profile" }).click()
      await at(a, new RegExp(`/contacts/${people.bob}$`))
      for (const words of [String(people.bob), "Message", "Shared with them", "Shared with me", "Shared groups"]) await sees(a, words)
    })
    await step("7: a group's menu", a, async () => {
      await rail(a, /^Release team/).click()
      await groupMenu(a, "Release team")
      const all = async () => (await a.page.locator(".menu, [role=group]").last().getByRole("button").allInnerTexts()).map((x) => x.trim().split("\n")[0]).join()
      await until("those five", async () => (await all()) === "Invite people,Add a channel,Add a section,Mute the whole group,Group settings")
      await a.page.keyboard.press("Escape")
    })
    await step("8: on a narrower window it isn't there until asked for, and lies over the chat", a, async () => {
      await a.page.setViewportSize({ width: 1024, height: 768 })
      await a.go(home)
      await box(a).waitFor()
      await rest(500)
      await none(a.page.getByRole("complementary", { name: "Channel details" }))
      const wide = (await box(a).boundingBox()).width
      await who.first().click()
      const over = one(a, "complementary", "Channel details")
      await over.waitFor()
      await until("it is still", () => still(a))
      const b = await over.boundingBox()
      must((await box(a).boundingBox()).width === wide && Math.abs(b.x + b.width - 1024) < 1, "over the right of the chat, which stays as wide")
      await over.getByRole("button", { name: "Close", exact: true }).click()
      await gone(over)
      await who.first().click()
      await over.waitFor()
      await a.page.keyboard.press("Escape")
      await gone(over)
      await a.go(`/sessions/${agent("Release notes")}`)
      await a.key("Details", true).click()
      const info = one(a, "complementary", "Session details")
      await info.getByRole("button", { name: "Close", exact: true }).click()
      await gone(info)
    })
  },

  async order() {
    const who = await person("sort"), other = await person("kin")
    friends(who, other)
    const [b, c, d] = ["Beta", "Gamma", "Delta"].map((x) => group(who, `${x} ${once}`, [other]))
    const a = await inside(who), nav = one(a, "navigation", "Destination"), keys = (v) => v.page.locator(".rail-l .rail-g"), key = (v, g) => v.page.locator(`.rail-l .rail-g[aria-label^="${g.name}"]`)
    const names = (v) => keys(v).evaluateAll((l) => l.map((e) => e.ariaLabel.split(" ")[0]).join()), kept = (x) => api(x, "GET", "/v1/groups").groups.map((g) => g.name.split(" ")[0]).join()
    const shown = (v, l) => until(`${l} down the side`, async () => (await names(v)) === l), stays = (l) => until(`${l} on the server`, () => kept(who) === l)
    const mid = async (v, g) => ((r) => [r.x + r.width / 2, r.y + r.height / 2])(await key(v, g).boundingBox())
    /** Takes one along to where another is, and `held` before it is let go. */
    const drag = async (from, to, held) => {
      await until("they are in their places", () => still(a))
      const [x, y] = await mid(a, from), [, low] = await mid(a, to)
      await a.page.mouse.move(x, y)
      await a.page.mouse.down()
      await a.page.mouse.move(x + 30, low + Math.sign(low - y) * 6, { steps: 6 })
      await held?.()
      await a.page.mouse.up()
    }
    const p = await inside(who, hand), f = await finger(p), z = await inside(other)
    await step("1: they are there by name; dragged, one is at once where it was let go, and nothing else opens", a, async () => {
      await a.go(`/groups/${d.id}`)
      await shown(a, "Beta,Delta,Gamma")
      await p.go(`/groups/${d.id}`)
      await z.go(`/groups/${d.id}`)
      await shown(p, "Beta,Delta,Gamma")
      const was = await mid(a, b)
      await drag(c, b, async () => {
        must((await names(a)) === "Beta,Delta,Gamma" && (await key(a, c).getAttribute("data-lift")) === "up", "it is held")
        await until("the others made way", async () => (await mid(a, b))[1] > was[1] + 40)
        must((await mid(a, c))[0] === was[0], "it goes up and down only")
        await a.snap("order-held")
      })
      await shown(a, "Gamma,Beta,Delta")
      await until("it has come to rest", () => still(a))
      must(Math.abs((await mid(a, c))[1] - was[1]) <= 1, "in the place that was free")
      must(a.page.url().includes(`/groups/${d.id}`), "still in the group that was open")
      await stays("Gamma,Beta,Delta")
    })
    await step("2: wherever I am signed in it is so, and for nobody else", p, async () => {
      await shown(p, "Gamma,Beta,Delta")
      must(kept(other) === "Beta,Delta,Gamma" && (await names(z)) === "Beta,Delta,Gamma", `theirs is as it was: ${kept(other)}`)
    })
    await step("3: Escape puts it back; three pixels are a press", a, async () => {
      await drag(c, d, async () => {
        await a.page.keyboard.press("Escape")
        await until("it is back", async () => !(await a.page.locator(".rail-l > [data-lift]").count()))
      })
      await shown(a, "Gamma,Beta,Delta")
      await until("they are back in their places", () => still(a))
      const [x, y] = await mid(a, b)
      await a.page.mouse.move(x, y)
      await a.page.mouse.down()
      await a.page.mouse.move(x, y + 3)
      await a.page.mouse.up()
      await at(a, new RegExp(`/groups/${b.id}`))
      must(kept(who) === "Gamma,Beta,Delta", "nothing was saved")
    })
    await step("4: what isn't saved is back where it was, and it says so", a, async () => {
      expects(a, /groups\/order/)
      await a.page.route("**/v1/groups/order", (r) => rest(900).then(() => r.abort()))
      await drag(c, d)
      await shown(a, "Beta,Delta,Gamma")
      await sees(a, "Check your connection")
      await shown(a, "Gamma,Beta,Delta")
      await a.page.unroute("**/v1/groups/order")
    })
    await step("5: moved again before the first was saved: one goes out after the other, and the last holds", a, async () => {
      const sent = []
      let going = 0
      await a.page.route("**/v1/groups/order", async (r) => {
        sent.push(`${going++}:${r.request().postDataJSON().groups.map((id) => [b, c, d].find((g) => g.id === id).name[0]).join("")}`)
        await rest(2500)
        await r.continue()
        going--
      })
      for (const [g, to] of [[c, d], [b, d], [b, c]]) await drag(g, to)
      await shown(a, "Delta,Gamma,Beta")
      // Asking the server holds this script up, and what it holds back with it.
      await until("they went out", () => sent.length > 1 && !going)
      await stays("Delta,Gamma,Beta")
      await rest(2700)
      must(sent.join() === "0:BDG,0:DGB", `two, and one at a time: ${sent}`)
      must((await names(a)) === "Delta,Gamma,Beta", "it stays so")
      await a.page.unroute("**/v1/groups/order")
    })
    await step("6: with the keyboard they are one stop; the arrows go along them, and with Alt take one along", a, async () => {
      const on = () => a.page.evaluate(() => document.activeElement.ariaLabel.split(" ")[0]), said = nav.locator(".rail-l [role=status]")
      must((await a.page.locator('.rail-l [tabindex="0"]').count()) === 1, "one stop")
      await key(a, d).focus()
      await a.page.keyboard.press("ArrowDown")
      must((await on()) === "Gamma", `the next one, not ${await on()}`)
      await a.page.keyboard.press("Alt+ArrowUp")
      await shown(a, "Gamma,Delta,Beta")
      must((await on()) === "Gamma" && (await said.innerText()) === `Gamma ${once}, 1 of 3`, `it is told where it is: ${await said.innerText()}`)
      await a.page.keyboard.press("Alt+ArrowUp")
      must((await names(a)) === "Gamma,Delta,Beta", "there is nothing over the first")
      await a.page.keyboard.press("Alt+ArrowDown")
      await shown(a, "Delta,Gamma,Beta")
      must((await on()) === "Gamma", `it is still on the one that went down, not ${await on()}`)
      await a.page.keyboard.press("Alt+ArrowUp")
      await shown(a, "Gamma,Delta,Beta")
      await stays("Gamma,Delta,Beta")
      // Safari goes past keys with Tab alone, unless the Mac is told otherwise.
      await a.page.keyboard.press(process.env.ENGINE === "webkit" ? "Alt+Tab" : "Tab")
      must((await a.page.evaluate(() => document.activeElement.ariaLabel)) === "Add group", "the next stop is after them")
    })
    await step("7: a new one comes last, though its name is the first", a, async () => {
      const e = group(who, `Alpha ${once}`)
      await shown(a, "Gamma,Delta,Beta,Alpha")
      await shown(p, "Gamma,Delta,Beta,Alpha")
      api(who, "DELETE", `/v1/groups/${e.id}`)
      await shown(a, "Gamma,Delta,Beta")
    })
    await step("8: on a phone a finger that stays takes one along; one that goes at once doesn't, and a press opens it", p, async () => {
      const [x, y] = await mid(p, c), [, low] = await mid(p, b), at_ = p.page.url()
      await f.swipes([x, y], [x, low], 6)
      await rest(300)
      must((await names(p)) === "Gamma,Delta,Beta", "it scrolls, or does nothing")
      await f.swipes([x, y], [x, low + 6], 12, () => p.snap("order-phone"), 420)
      await shown(p, "Delta,Beta,Gamma")
      must(p.page.url() === at_, "nothing was opened")
      await stays("Delta,Beta,Gamma")
      await shown(a, "Delta,Beta,Gamma")
      await key(p, b).tap()
      await at(p, new RegExp(`/groups/${b.id}`))
      const on = await mid(p, d)
      await f.swipes(on, on, 1, async () => must((await key(p, d).getAttribute("data-lift")) === "up", "it is held"), 420)
      await at(p, new RegExp(`/groups/${d.id}`))
      must((await names(p)) === "Delta,Beta,Gamma", "held and let go, it is only pressed")
    })
    await step("9: the only one can't be moved", z, async () => {
      expects(z, /403/)
      for (const g of [b, c]) api(other, "DELETE", `/v1/groups/${g.id}/members/me`)
      await shown(z, "Delta")
      const [x, y] = await mid(z, d)
      await z.page.mouse.move(x, y)
      await z.page.mouse.down()
      await z.page.mouse.move(x, y + 60, { steps: 5 })
      must((await z.page.locator("[data-lift]").count()) === 0 && (await mid(z, d))[1] === y, "it stays")
      await z.page.mouse.up()
    })
    await step("10: let go of between two frames, it goes where the pointer is", a, async () => {
      await shown(a, "Delta,Beta,Gamma")
      const slow = (on) => a.page.evaluate((on) => ([window.requestAnimationFrame, window.cancelAnimationFrame] = on ? ((window.quick = [requestAnimationFrame, cancelAnimationFrame]), [(f) => setTimeout(f, 3000), clearTimeout]) : window.quick), on)
      await slow(true)
      await drag(d, c)
      await slow(false)
      await shown(a, "Beta,Gamma,Delta")
      await stays("Beta,Gamma,Delta")
    })
    await step("11: the group a phone shows without one being opened stays, whichever comes first", p, async () => {
      const shows = (g) => one(p, "region", g.name).waitFor()
      // As it is for someone who hasn't opened one yet.
      await shown(p, "Beta,Gamma,Delta")
      await p.page.evaluate(() => localStorage.removeItem("imbo.page"))
      await p.go("/groups")
      await shown(p, "Beta,Gamma,Delta")
      await shows(b)
      const [x, y] = await mid(p, d), [, top] = await mid(p, b)
      await f.swipes([x, y], [x, top - 6], 12, undefined, 420)
      await shown(p, "Delta,Beta,Gamma")
      await rest(500)
      await shows(b)
      must((await p.page.locator('.rail-l [aria-current="page"]').getAttribute("aria-label")).startsWith("Beta"), "it is the one that is on")
      api(who, "PUT", "/v1/groups/order", { groups: [c.id, d.id, b.id] })
      await shown(p, "Gamma,Delta,Beta")
      await rest(500)
      await shows(b)
    })
  },

  // ── Pictures and videos, looked at (RULE-LOOK-001 to 003, RULE-025) ─────────

  async look5() {
    const a = await inside("alice"), who = await person("look"), names = ["white", "red"].map((x) => `L5-${x}-${once}.png`), open = looked(a, names[0]), bar = open.locator(".look-r"), shot = (v) => msg(v, `L5 (${once})`).getByRole("button", { name: names[0] })
    friends("alice", who)
    stage("say", who, "alice", `L5 hello (${once})`)
    const here = `/chats/p${idOf(who)}`
    await step("1: the whole window is black, by day and by night, and nothing is written on it", a, async () => {
      await a.go(here)
      await attach(a, file(names[0], await picture(a, "#fff")))
      await sends(a, `L5 (${once})`)
      for (const colorScheme of ["dark", "light"]) {
        await a.page.emulateMedia({ colorScheme })
        await shot(a).click()
        await open.locator(".look-z img").waitFor()
        await until("it is still", () => still(a))
        const b = await open.locator(".look-b").evaluate((el) => ((c, b) => [c.backgroundColor, c.opacity, b.x, b.y, b.width, b.height].join())(getComputedStyle(el), el.getBoundingClientRect()))
        must(b === "rgb(0, 0, 0),0.92,0,0,1280,800", `black over all of it, not ${b}`)
        must((await open.evaluate((el) => [...el.querySelectorAll("*")].filter((x) => !x.matches(".sr") && [...x.childNodes].some((n) => n.nodeType === 3 && n.data.trim())).length)) === 0, "no words")
        if (colorScheme === "dark") await a.page.keyboard.press("Escape").then(() => gone(open))
      }
    })
    await step("2: the keys are in the middle below, in their order", a, async () => {
      const keys = await bar.getByRole("button").evaluateAll((l) => l.map((x) => ((b, c) => ({ name: x.ariaLabel, w: b.width, h: b.height, x: b.x, low: innerHeight - b.bottom, bg: c.backgroundColor }))(x.getBoundingClientRect(), getComputedStyle(x))))
      must(keys.map((k) => k.name).filter((n) => n !== "Share").join() === "Forward,Save to Downloads,Close", `in that order: ${keys.map((k) => k.name)}`)
      must(keys.every((k) => k.w === 36 && k.h === 36 && k.low === 24 && k.bg === "rgb(54, 54, 54)"), `36, 24 from the edge: ${JSON.stringify(keys)}`)
      must(keys.every((k, i) => !i || k.x - keys[i - 1].x === 48) && Math.abs(keys[0].x + keys.at(-1).x + 36 - 1280) <= 1, `12 between them, in the middle: ${keys.map((k) => k.x)}`)
      await a.snap("look-wide")
    })
    await step("3: who can't see it hears its name, who sent it, when, and which it is", a, async () => {
      must(new RegExp(`^${names[0]}, You, .*\\d\\d:\\d\\d, item 1$`).test(await open.getAttribute("aria-label")), `all four, not ${await open.getAttribute("aria-label")}`)
      must((await open.locator(".look-z").getAttribute("title")) === names[0], "and under the pointer its name")
    })
    await step("4: saved, the key is a tick for a while, and says where it went", a, async () => {
      const [saved] = await Promise.all([a.page.waitForEvent("download"), bar.getByRole("button", { name: "Save to Downloads" }).click()])
      must(saved.suggestedFilename() === names[0], `saved as ${saved.suggestedFilename()}`)
      const said = open.getByText("Saved to Downloads", { exact: true })
      await said.waitFor()
      await gone(said, 2600)
      must(await open.isVisible(), "it is still open")
    })
    await step("5: forwarded from here, the sheet comes over it, and Escape closes only that", a, async () => {
      await bar.getByRole("button", { name: "Forward" }).click()
      const sheet = a.page.locator(".scrim").getByRole("dialog")
      await sheet.waitFor()
      await until("the sheet can be reached", () => sheet.evaluate((el) => ((b) => el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + 20)))(el.getBoundingClientRect())))
      await a.page.keyboard.press("Escape")
      await gone(sheet)
      must(await open.isVisible(), "the picture is still open")
      await a.page.keyboard.press("Escape")
      await gone(open)
    })
    /** Opens it and holds what moves at its start: where the large one begins, and how. */
    const starts = (v) =>
      shot(v).evaluate(async (el) => {
        const small = el.querySelector(".pic").getBoundingClientRect()
        el.click()
        while (!document.querySelector(".is-on .look-z")?.getAnimations().length) await new Promise(requestAnimationFrame)
        const z = document.querySelector(".is-on .look-z"), a = z.getAnimations().find((x) => !(x instanceof CSSAnimation || x instanceof CSSTransition))
        a.pause()
        a.currentTime = 0
        const b = z.getBoundingClientRect(), off = [b.x + b.width / 2 - small.x - small.width / 2, b.y + b.height / 2 - small.y - small.height / 2].map(Math.abs), wide = Math.abs(b.width - small.width)
        const now = { ms: a.effect.getComputedTiming().duration, fades: "opacity" in a.effect.getKeyframes()[0], off: Math.max(...off, wide), empty: getComputedStyle(el.querySelector(".pic img")).visibility }
        a.play()
        return now
      })
    await step("6: it grows out of the small one, which is away until it is back", a, async () => {
      const s = await starts(a)
      must(s.ms === 340 && !s.fades && s.off < 2 && s.empty === "hidden", `from there: ${JSON.stringify(s)}`)
      await a.page.keyboard.press("Escape")
      await gone(open)
      must(await shot(a).locator("img").evaluate((el) => getComputedStyle(el).visibility === "visible"), "it is there again")
    })
    const c = await inside("alice", { calm: true })
    await step("7: with less motion it only fades", c, async () => {
      await c.go(here)
      await shot(c).locator("img").waitFor()
      const s = await starts(c)
      must(s.fades && s.empty === "visible", `it fades: ${JSON.stringify(s)}`)
      await c.page.keyboard.press("Escape")
      await gone(looked(c, names[0]))
    })
    const p = await inside("alice", hand)
    await step("8: on a phone it is all black, Close is on the left and the others on the right", p, async () => {
      await p.go(here)
      await shot(p).click()
      const on = looked(p, names[0])
      await on.locator(".look-z img").waitFor()
      await until("it is still", () => still(p))
      must((await on.locator(".look-b").evaluate((el) => getComputedStyle(el).opacity)) === "1", "nothing shows through")
      const keys = await on.locator(".look-r").getByRole("button").evaluateAll((l) => l.map((x) => ((b) => ({ name: x.ariaLabel, w: b.width, x: b.x, right: innerWidth - b.right, low: innerHeight - b.bottom, reach: getComputedStyle(x, "::after").width }))(x.getBoundingClientRect())))
      must(keys.map((k) => k.name).filter((n) => n !== "Share").join() === "Close,Forward,Save to Downloads", `in that order: ${keys.map((k) => k.name)}`)
      must(keys.every((k) => k.w === 32 && k.low === 16 && k.reach === "44px") && keys[0].x === 16 && keys.at(-1).right === 16, `32, 16 from the edges, pressed on 44: ${JSON.stringify(keys)}`)
      await p.snap("look-phone")
      await on.getByRole("button", { name: "Close" }).click()
      await gone(on)
    })
    await step("9: one that can't be fetched says why, and is there once it can", a, async () => {
      expects(a, /\/v1\/files\//)
      await a.page.route(/\/v1\/files\/[^/]+$/, (r) => r.abort())
      await attach(a, file(names[1], Buffer.concat([await picture(a, "#c33"), Buffer.alloc(11 << 20)])))
      await sends(a, `L5 big (${once})`)
      await a.page.reload()
      const on = looked(a, names[1])
      await msg(a, `L5 big (${once})`).getByRole("button", { name: names[1] }).click()
      await on.getByRole("alert").getByRole("button", { name: "Retry" }).waitFor()
      must((await on.locator(".look-r").getByRole("button").evaluateAll((l) => l.map((x) => x.ariaLabel).join())) === "Forward,Close", "only those two")
      await a.page.unroute(/\/v1\/files\/[^/]+$/)
      await on.getByRole("button", { name: "Retry" }).click()
      await on.getByRole("img", { name: names[1] }).waitFor({ timeout: 20_000 })
      await on.getByRole("button", { name: "Save to Downloads" }).waitFor()
      await a.page.keyboard.press("Escape")
    })
  },

  async look6() {
    const a = await inside("alice"), who = await person("shut"), name = `L6-${once}.png`, open = looked(a, name), img = open.getByRole("img", { name }), shot = (v) => msg(v, `L6 (${once})`).getByRole("button", { name }), here = `/chats/p${idOf(who)}`
    friends("alice", who)
    stage("say", who, "alice", `L6 hello (${once})`)
    const opened = async (v = a) => {
      await shot(v).click()
      await looked(v, name).locator(".look-z img").waitFor()
      await until("it is still", () => still(v))
    }
    const shape = (x) => x.evaluate((el) => ((m) => ({ k: Math.round(m.a * 100) / 100, x: m.e, y: m.f }))(new DOMMatrix(getComputedStyle(el).transform)))
    await step("1: a press on the picture closes it", a, async () => {
      await a.go(here)
      await attach(a, ffmpeg(name, "-i", "testsrc=size=1600x1000:rate=1", "-frames:v", "1"))
      await sends(a, `L6 (${once})`)
      await opened()
      await img.click()
      await gone(open, 1000)
    })
    await step("2: so does one beside it", a, async () => {
      await opened()
      await a.page.mouse.click(85, 400)
      await gone(open, 1000)
    })
    await step("3: pressed on it and let go beside it, it stays", a, async () => {
      await opened()
      const b = await img.boundingBox()
      await a.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
      await a.page.mouse.down()
      await a.page.mouse.move(b.x - 15, b.y + b.height / 2, { steps: 6 })
      await a.page.mouse.up()
      await rest(500)
      must(await open.isVisible(), "it is still open")
    })
    await step("4: twice brings it closer, about where it was pressed; then one press leaves it open and a drag moves it", a, async () => {
      const b = await img.boundingBox(), [px, py] = [b.x + b.width / 4, b.y + b.height / 4]
      await a.page.mouse.dblclick(px, py)
      await until("2.5 times as large", async () => (await shape(img)).k === 2.5)
      await until("it is still", () => still(a))
      const c = await img.boundingBox()
      must(Math.abs((px - c.x) / c.width - 0.25) < 0.02 && Math.abs((py - c.y) / c.height - 0.25) < 0.02, "what was pressed is still under the pointer")
      await a.page.mouse.click(px, py)
      await rest(500)
      must(await open.isVisible(), "it is still open")
      const was = await shape(img)
      await a.page.mouse.move(640, 400)
      await a.page.mouse.down()
      await a.page.mouse.move(610, 380, { steps: 6 })
      await a.page.mouse.up()
      must((await shape(img)).y !== was.y, `it went along: ${JSON.stringify(await shape(img))}`)
      await a.page.mouse.dblclick(640, 400)
      await until("as large as before", async () => (await shape(img)).k === 1)
      must(await open.isVisible(), "and still open")
    })
    await step("5: Escape and the browser's Back close it, and the chat stays", a, async () => {
      const at = a.page.url()
      await a.page.keyboard.press("Escape")
      await gone(open)
      await opened()
      await a.page.goBack()
      await gone(open)
      must(a.page.url() === at, "still in the chat")
    })
    const p = await inside("alice", hand), on = looked(p, name), z = on.locator(".is-on > .look-z"), f = await finger(p)
    await step("6: on a phone, pulled down a little it goes back to where it was", p, async () => {
      await p.go(here)
      await opened(p)
      await f.swipes([195, 380], [197, 440], 30)
      await until("it is back", async () => ((s) => s.k === 1 && !s.x && !s.y)(await shape(z)))
      must((await on.locator(".look-b").evaluate((el) => getComputedStyle(el).opacity)) === "1" && (await on.locator(".look-f").evaluate((el) => getComputedStyle(el).opacity)) === "1", "black again, with its keys")
    })
    await step("7: pulled down far it gets smaller, the chat shows through, and it closes", p, async () => {
      let seen
      await f.swipes([195, 380], [205, 580], 12, async () => (seen = { k: (await shape(z)).k, b: Number(await on.locator(".look-b").evaluate((el) => getComputedStyle(el).opacity)), keys: Number(await on.locator(".look-f").evaluate((el) => getComputedStyle(el).opacity)) }))
      must(seen.k < 0.85 && seen.b < 0.7 && seen.keys === 0, `while it is held: ${JSON.stringify(seen)}`)
      await gone(on)
    })
    await step("8: a flick down closes it too", p, async () => {
      await opened(p)
      await f.swipes([195, 380], [196, 450], 4)
      await gone(on)
    })
    await step("9: two fingers bring it four times as close at the most, and a little leaves it as it was", p, async () => {
      const large = on.getByRole("img", { name })
      await tools(p)
      await opened(p)
      await f.pinches([195, 422], 60, 63)
      await until("as it was", async () => (await shape(large)).k === 1)
      await f.pinches([195, 422], 30, 170)
      await until("four times", async () => (await shape(large)).k === 4)
      await until("it is still", () => still(p))
      await f.swipes([200, 400], [320, 402], 30)
      await rest(500)
      const b = await large.boundingBox()
      must(await on.isVisible(), "dragged, it is still open")
      must(b.x <= 0.5 && b.x + b.width >= 389.5, `its edges are at the window's or beyond: ${b.x}, ${b.x + b.width}`)
      await on.getByRole("button", { name: "Close" }).click()
      await gone(on)
    })
    await step("10: beside the keys and under them nothing closes it; a key is pressed a little under it, too", p, async () => {
      await opened(p)
      const b = await on.getByRole("button", { name: "Close" }).boundingBox()
      for (const [x, y] of [[195, b.y + b.height / 2], [90, b.y + b.height + 14]]) await p.page.touchscreen.tap(x, y)
      await rest(500)
      must(await on.isVisible(), "it is still open")
      await p.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height + 14)
      await gone(on)
    })
    const c = await inside("alice", { ...hand, calm: true }), g = await finger(c)
    await step("11: with less motion it goes along with the finger all the same", c, async () => {
      await c.go(here)
      await opened(c)
      let y
      await g.swipes([195, 380], [196, 460], 20, async () => (y = (await shape(looked(c, name).locator(".is-on > .look-z"))).y))
      must(y > 50, `it went down with it: ${y}`)
    })
  },

  async look7() {
    const a = await inside("alice"), who = await person("film"), ext = process.env.ENGINE === "webkit" ? "mp4" : "webm", name = `L7-${once}.${ext}`, open = looked(a, name), film = open.locator("video"), here = `/chats/p${idOf(who)}`
    const clip = ffmpeg(name, "-i", "testsrc=duration=9:size=640x360:rate=20", ...(ext === "mp4" ? ["-c:v", "libx264", "-pix_fmt", "yuv420p"] : ["-c:v", "libvpx", "-b:v", "400k"])), shot = msg(a, `L7 (${once})`).getByRole("button", { name })
    friends("alice", who)
    stage("say", who, "alice", `L7 hello (${once})`)
    const now = () => film.evaluate((el) => el.currentTime), runs = () => film.evaluate((el) => !el.paused), bare = () => open.locator(".look-f").evaluate((el) => getComputedStyle(el).opacity === "0"), middle = open.locator(".look-play")
    const plays = async () => {
      await open.locator(".look-t").waitFor()
      // Only Chromium starts it by itself in here.
      if (!chrome && !(await runs())) await middle.click()
      await until("it plays", async () => (await runs()) && (await now()) > 0.1)
    }
    await step("1: it plays as it is opened, with how far it is over the keys", a, async () => {
      await a.go(here)
      await attach(a, clip)
      await sends(a, `L7 (${once})`)
      await shot.click()
      await plays()
      must((await film.getAttribute("controls")) === null, "none of the browser's own")
      await open.getByRole("button", { name: "Pause" }).waitFor()
      must((await open.locator("time").last().innerText()) === "0:09", `how long it is, not ${await open.locator("time").last().innerText()}`)
      const [t, r, v] = await Promise.all([open.locator(".look-t"), open.locator(".look-r"), film].map((x) => x.boundingBox()))
      must(t.y + t.height <= r.y && v.y + v.height <= t.y, `over the keys and under the picture: ${[v.y + v.height, t.y, r.y]}`)
      await a.snap("look-film")
    })
    await step("2: three seconds later all that goes; a press on the picture brings it back and closes nothing", a, async () => {
      await until("they are gone", bare, 5000)
      const b = await film.boundingBox()
      await a.page.mouse.move(b.x + 200, b.y + 200)
      await until("they are back", async () => !(await bare()))
      await a.page.mouse.click(b.x + 200, b.y + 200)
      await until("they are gone", bare)
      await rest(400)
      must((await open.isVisible()) && (await runs()), "it is open, and plays on")
    })
    await step("3: stopped, it has a key in the middle, and nothing goes", a, async () => {
      await a.page.mouse.move(400, 300)
      await open.getByRole("button", { name: "Pause" }).click()
      await until("it stands", async () => !(await runs()))
      await a.page.mouse.move(420, 320)
      await rest(3600)
      must(!(await bare()) && (await middle.evaluate((el) => getComputedStyle(el).opacity === "1")), "all of it is there")
    })
    await step("4: how far it is can be dragged, and with the arrows", a, async () => {
      const line = open.getByRole("slider", { name: "Progress" }), b = await line.boundingBox(), y = b.y + b.height / 2
      await a.page.mouse.move(b.x + 10, y)
      await a.page.mouse.down()
      await a.page.mouse.move(b.x + b.width * 0.7, y, { steps: 5 })
      must((await open.locator("time").first().innerText()) === "0:06", `the time goes along, not ${await open.locator("time").first().innerText()}`)
      await a.page.mouse.up()
      must(Math.abs((await now()) - 6.3) < 0.3, `where it was let go, not ${await now()}`)
      await line.press("ArrowLeft")
      await until("five seconds back", async () => Math.abs((await now()) - 1.3) < 0.3)
      await line.press("Space")
      await until("the space bar starts it", runs)
      await line.press("Space")
      await until("and stops it", async () => !(await runs()))
      must(await open.isVisible(), "still the same one")
    })
    await step("5: at its end it stands there with its keys, and starts again from there", a, async () => {
      await film.evaluate((el) => (el.currentTime = 8.2))
      await middle.click()
      await until("it is over", () => film.evaluate((el) => el.ended), 6000)
      must(!(await bare()) && (await open.locator("time").first().innerText()) === "0:09", "the keys, and all of its time")
      await middle.click()
      await until("from the start", async () => (await runs()) && (await now()) < 3)
    })
    await step("6: forwarding it, or leaving for another tab, stops it", a, async () => {
      await open.getByRole("button", { name: "Forward" }).click()
      await until("it stands", async () => !(await runs()))
      await a.page.keyboard.press("Escape")
      await gone(a.page.locator(".scrim"))
      await middle.click()
      await until("it plays", runs)
      await a.page.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, value: true })
        document.dispatchEvent(new Event("visibilitychange"))
        delete document.hidden
      })
      await until("it stands", async () => !(await runs()))
      await a.page.keyboard.press("Escape")
      await gone(open)
    })
  },

  async look8() {
    const a = await inside("alice"), who = await person("walk"), ext = process.env.ENGINE === "webkit" ? "mp4" : "webm", names = [...["one", "two"].map((x) => `L8-${x}-${once}.png`), `L8-${once}.${ext}`, `L8-three-${once}.png`], here = `/chats/p${idOf(who)}`
    const clip = ffmpeg(names[2], "-i", "testsrc=duration=4:size=320x180:rate=20", ...(ext === "mp4" ? ["-c:v", "libx264", "-pix_fmt", "yuv420p"] : ["-c:v", "libvpx"]))
    friends("alice", who)
    stage("say", who, "alice", `L8 hello (${once})`)
    const shot = (v, i) => log(v).getByRole("button", { name: names[i] }).first(), is = (v, i) => looked(v, names[i]).and(v.page.getByRole("dialog", { name: `item ${i + 1}` })).waitFor()
    const stands = (v) => v.page.locator(".is-on video").evaluate((el) => el.paused && el.currentTime === 0)
    await step("1: the arrows and the round keys go through all of the chat's, what isn't one left out", a, async () => {
      await a.go(here)
      await attach(a, ...(await Promise.all(["#c33", "#3a3"].map(async (c, i) => file(names[i], await picture(a, c))))))
      await sends(a, `L8 a (${once})`)
      await attach(a, clip)
      await sends(a, `L8 b (${once})`)
      await attach(a, file(`L8-${once}.txt`, "Four refunds failed."))
      await sends(a, `L8 text (${once})`)
      await attach(a, file(names[3], await picture(a, "#33c")))
      await sends(a, `L8 c (${once})`)
      await shot(a, 1).click()
      await is(a, 1)
      await a.page.keyboard.press("ArrowRight")
      await is(a, 2)
      await a.page.locator(".is-on video").waitFor()
      must(await stands(a), "the video stands at its start")
      await a.page.getByRole("dialog").getByRole("button", { name: "Next" }).click()
      await is(a, 3)
      await none(a.page.getByRole("dialog").getByRole("button", { name: "Next" }))
      await a.page.keyboard.press("ArrowRight")
      await rest(200)
      await is(a, 3)
      for (const i of [2, 1, 0]) await a.page.keyboard.press("ArrowLeft").then(() => is(a, i))
      await none(a.page.getByRole("dialog").getByRole("button", { name: "Previous" }))
    })
    await step("2: what is forwarded is the message of the one that is looked at", a, async () => {
      await a.page.getByRole("dialog").getByRole("button", { name: "Forward" }).click()
      await a.page.locator(".scrim").getByText(`L8 a (${once})`).waitFor()
      await a.page.keyboard.press("Escape")
      await gone(a.page.locator(".scrim"))
      await is(a, 0)
    })
    await step("3: another that comes in meanwhile moves nothing, and is there to go to", a, async () => {
      const late = `L8-late-${once}.png`
      const w = await inside(who)
      await w.go(`/chats/p${idOf("alice")}`)
      await attach(w, file(late, await picture(a, "#999")))
      await sends(w, `L8 late (${once})`)
      await msg(a, `L8 late (${once})`).waitFor({ state: "attached" })
      await is(a, 0)
      for (const i of [1, 2, 3]) await a.page.keyboard.press("ArrowRight").then(() => is(a, i))
      await a.page.keyboard.press("ArrowRight")
      await looked(a, late).waitFor()
      await a.page.keyboard.press("Escape")
    })
    const p = await inside("alice", hand), f = await finger(p)
    const left = (y = 400) => f.swipes([230, y], [185, y + 4], 3), right = (y = 400) => f.swipes([170, y], [215, y + 4], 3)
    await step("4: on a phone a short flick goes on, and three quick ones go on three times", p, async () => {
      await p.go(here)
      await shot(p, 0).scrollIntoViewIfNeeded()
      await shot(p, 0).click()
      await is(p, 0)
      await until("it is still", () => still(p))
      await none(p.page.getByRole("dialog").getByRole("button", { name: /^(Next|Previous)$/ }))
      await left()
      await is(p, 1)
      await until("it is still", () => still(p))
      await right()
      await is(p, 0)
      await until("it is still", () => still(p))
      for (const _ of [1, 2, 3]) await left()
      await is(p, 3)
    })
    await step("5: a slow one goes back unless it went past the middle; one that went more to the side than down goes on", p, async () => {
      await until("it is still", () => still(p))
      await f.swipes([100, 400], [180, 403], 40)
      await until("it is back", () => still(p))
      await is(p, 3)
      await f.swipes([60, 400], [280, 403], 40)
      await is(p, 2)
      await until("it is still", () => still(p))
      await f.swipes([230, 400], [180, 455], 4)
      await is(p, 3)
    })
    await step("6: before the first it goes a third of the way with the finger, and the keys are half as bright", p, async () => {
      for (const i of [2, 1, 0]) {
        await until("it is still", () => still(p))
        await right()
        await is(p, i)
      }
      await until("it is still", () => still(p))
      let seen
      await f.swipes([100, 400], [208, 403], 20, async () => {
        await rest(260)
        seen = await p.page.evaluate(() => ({ x: new DOMMatrix(getComputedStyle(document.querySelector(".look-p.is-on")).transform).m41, keys: getComputedStyle(document.querySelector(".look-f")).opacity }))
      })
      must(seen.x > 20 && seen.x < 36 && seen.keys === "0.5", `three tenths of it: ${JSON.stringify(seen)}`)
      await until("it is back", async () => (await still(p)) && (await p.page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector(".look-p.is-on")).transform).m41 === 0)))
      await is(p, 0)
      await p.page.getByRole("button", { name: "Close" }).click()
    })
    await step("7: older ones come in on the way there", a, async () => {
      // As if a page of the chat had two messages.
      await a.page.route(/\/v1\/conversations\/\d+\/messages(\?.*)?$/, (r) => (r.request().method() === "GET" ? r.continue({ url: ((u) => (u.searchParams.set("limit", "2"), u.href))(new URL(r.request().url())) }) : r.fallback()))
      await a.page.reload()
      await shot(a, 3).click()
      await looked(a, names[3]).waitFor()
      for (const i of [2, 1, 0]) {
        await a.page.getByRole("dialog").getByRole("button", { name: "Previous" }).waitFor()
        await a.page.keyboard.press("ArrowLeft")
        await looked(a, names[i]).waitFor()
      }
      await none(a.page.getByRole("dialog").getByRole("button", { name: "Previous" }))
    })
  },

  async tc716() {
    const a = await inside("alice", { w: 1440, h: 900 }), rail$ = a.page.getByRole("navigation", { name: "Destination" }), now = (v) => v.page.getByRole("navigation").first().locator("[aria-current=page]").innerText()
    await step("1: the rail", a, async () => {
      await a.go("/sessions")
      await rail$.getByRole("button", { name: /^Release team/ }).waitFor()
      const b = await rail$.boundingBox(), keys = await rail$.getByRole("button").evaluateAll((l) => l.map((x) => (x.ariaLabel ?? x.innerText).replace(/^\d+\s*/, "").trim()))
      must(b.x === 0 && b.width === 76, `76 wide at the left edge, not ${b.width}`)
      must(keys[0] === "Sessions" && keys[1] === "Chats" && keys.some((x) => x.startsWith("Release team")) && keys.at(-1) === "Add group" && (await rail$.locator("hr").count()) === 1, `in that order: ${keys}`)
      must((await now(a)).includes("Sessions"), "Sessions is the one that's open")
    })
    await step("2: the list beside it", a, async () => {
      const list$ = one(a, "region", "Sessions"), b = await list$.boundingBox()
      must(b.x === 76 && b.width === 264, `264 wide beside it, not ${b.width} at ${b.x}`)
      await list$.getByRole("button", { name: "New", exact: true }).waitFor()
      await list$.getByText("Sessions, people, channels").waitFor()
      await list$.getByText("blog", { exact: true }).waitFor()
      const text = await list$.innerText(), order = ["Sessions", "New", "All", "Awaiting reply", "Busy", "shop"].map((x) => text.indexOf(x))
      must(order.every((x, i) => x >= 0 && (!i || x > order[i - 1])) && text.indexOf("blog") > order[4], `from top to bottom: ${text}`)
      must(/alice\s+\d+ sessions? online/.test(text), "me, and how many of mine are online")
      await list$.getByRole("button", { name: "Settings" }).waitFor()
    })
    await step("3: chats, and what New has there", a, async () => {
      await rail$.getByRole("button", { name: /Chats/ }).click()
      await until("Chats is the one that's open", async () => (await now(a)).includes("Chats"))
      await list(a).getByRole("button", { name: /^Contacts/ }).waitFor()
      await list(a).getByRole("button", { name: "New", exact: true }).click()
      const all = (await a.page.locator(".menu, [role=group]").last().getByRole("button").allInnerTexts()).map((x) => x.trim())
      must(all.join() === "Start a huddle,Add a contact", `those two, not ${all}`)
      await a.page.keyboard.press("Escape")
    })
    await step("4: theirs without a name, mine with You:, what isn't sent with Draft:", a, async () => {
      const [theirs, mine] = [`T716 theirs (${once})`, `T716 mine (${once})`], line = async () => (await row(a, "bob").innerText()).split("\n").at(-1).trim()
      stage("say", "bob", "alice", theirs)
      await until("what they said", async () => (await row(a, "bob").innerText()).includes(theirs))
      must(!/bob: |You: /.test(await line()), `only the words, not ${await line()}`)
      await row(a, "bob").click()
      await sends(a, mine)
      await until("what I said", async () => (await row(a, "bob").innerText()).includes(`You: ${mine}`))
      await box(a).fill("not sent yet")
      await list(a).getByRole("button", { name: /^Contacts/ }).click()
      await until("what isn't sent", async () => /Draft:\s*not sent yet/.test(await row(a, "bob").innerText()))
      await row(a, "bob").click()
      await box(a).fill("")
    })
    await step("5: a group has its channels, and under them their topics", a, async () => {
      await rail$.getByRole("button", { name: /^Release team/ }).click()
      const g = one(a, "region", "Release team"), text = async () => await g.innerText()
      await g.getByRole("button", { name: "Add a channel" }).first().waitFor()
      await g.getByText("Refund timeout").first().waitFor()
      must((await text()).indexOf("payments") < (await text()).indexOf("Refund timeout"), "the topic under its channel")
    })
    await step("6: an address of before goes to the settings", a, async () => {
      await a.go("/account")
      await at(a, /\/settings(\/account)?$/)
      await a.page.getByRole("dialog", { name: "Settings" }).waitFor()
    })
    await step("7: on a narrow window the list and the chat take turns", a, async () => {
      await a.page.setViewportSize({ width: 760, height: 768 })
      await a.go("/chats")
      await box(a).waitFor()
      await none(list(a))
      await rail(a, /Chats$/).click()
      await row(a, "bob").click()
      await box(a).waitFor()
      await gone(list(a))
      await a.key("Back to the list").click()
      await list(a).waitFor()
      await rail(a, /Sessions$/).click()
      await rail(a, /Chats$/).click()
      await list(a).waitFor()
      await rail(a, /Chats$/).click()
      await rest(300)
      must(await list(a).isVisible(), "pressed again it's still there")
    })
    const p = await inside("alice", hand), bar = p.page.getByRole("navigation").last()
    await step("8: on a phone there is a bar below instead of the rail", p, async () => {
      await p.go("/chats")
      await bar.getByRole("button", { name: /\bMe\b/ }).waitFor()
      const keys = await bar.getByRole("button").evaluateAll((l) => l.map((x) => (x.ariaLabel ?? x.innerText).replace(/^\d+\s*/, "").split(/[\n,]/)[0].trim())), b = await bar.boundingBox()
      must(keys.join() === "Sessions,Channels,New,Chats,Me", `those five, not ${keys}`)
      must(b.y > 700 && (await p.page.getByRole("navigation").count()) === 1, `at the lower edge, and no other: ${b.y}`)
      must((await now(p)).includes("Chats"), "Chats is the one that's open")
    })
    await step("9: a chat covers it, and Back uncovers it", p, async () => {
      const seen = () => bar.getByRole("button", { name: /Chats/ }).evaluate((el) => {
        const b = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
      }).catch(() => false)
      await p.page.locator(".row", { hasText: "bob" }).first().click()
      await box(p).waitFor()
      await until("it is covered", async () => !(await seen()))
      await p.key("Back").click()
      await until("it is back", seen)
    })
  },

  // ── A picture for someone (RULE-AVATAR-001) ────────────────────────────────

  async avatar() {
    const ann = await person("ann")
    friends(ann, "alice")
    const g = group(ann, `Faces ${once}`, ["alice"])
    const v = await inside(ann), a = await inside("alice"), p = await inside(ann, hand), mine = "/settings/account", ours = `/groups/${g.id}/settings`
    expects(v, /\/v1\/me\/avatar|ERR_INTERNET|ERR_FAILED|NetworkError|Load failed/)
    // Pictures drawn by the page: the left half red and the right half blue, or whatever `draw` says.
    const drawn = async (name, w, h, type = "image/png", draw = "pen.fillStyle = '#e00000'; pen.fillRect(0, 0, w / 2, h); pen.fillStyle = '#0040e0'; pen.fillRect(w / 2, 0, w, h)") =>
      file(name, Buffer.from(await v.page.evaluate(([w, h, type, draw]) => {
        const el = Object.assign(document.createElement("canvas"), { width: w, height: h })
        new Function("pen", "w", "h", draw)(el.getContext("2d"), w, h)
        return el.toDataURL(type, 0.95).split(",")[1]
      }, [w, h, type, draw]), "base64"))
    // What a camera writes into a photo: here, only who made it.
    const maker = "ImboCam1", tag = (n, size) => (size === 2 ? [n >> 8, n & 255] : [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255])
    const camera = Buffer.concat([Buffer.from("Exif\0\0MM\0*"), Buffer.from([...tag(8, 4), ...tag(1, 2), ...tag(0x010f, 2), ...tag(2, 2), ...tag(9, 4), ...tag(26, 4), ...tag(0, 4)]), Buffer.from(`${maker}\0`)])
    const plain = fs.readFileSync(await drawn("plain.jpg", 900, 600, "image/jpeg"))
    const wide = file("wide.jpg", Buffer.concat([plain.subarray(0, 2), Buffer.from([0xff, 0xe1, ...tag(camera.length + 2, 2)]), camera, plain.subarray(2)])), text = file("a.png", "only words"), heic = path.join(import.meta.dirname, "upright.heic"), safari = v.page.context().browser().browserType().name() === "webkit"
    const kinds = `JPEG, PNG, WebP${safari ? ", GIF or HEIC" : " or GIF"} image.`, no = `This file can't be used as a picture. Choose a ${kinds}`
    const win = (v) => v.page.getByRole("dialog", { name: "Adjust picture" }), key = (v, name) => win(v).getByRole("button", { name, exact: true }), near = (v) => win(v).getByRole("slider").getAttribute("aria-valuetext")
    const input = (v) => v.page.locator(".g-top input[type=file]")
    const pick = async (v, picture) => (await input(v).setInputFiles(picture), await win(v).waitFor(), await rest(350))
    // Where the frame is, and how far the picture goes past each of its sides.
    const stand = (v) => win(v).evaluate((el) => {
      const f = el.querySelector(".crop-f").getBoundingClientRect(), i = el.querySelector("img").getBoundingClientRect(), round = getComputedStyle(el.querySelector(".crop-f")).borderRadius
      return { x: f.x + f.width / 2, y: f.y + f.height / 2, side: f.width, round, past: [f.left - i.left, f.top - i.top, i.right - f.right, i.bottom - f.bottom].map((x) => Math.round(x * 10) / 10) }
    })
    const drag = async (v, dx, dy) => {
      const { x, y } = await stand(v), { mouse } = v.page
      await mouse.move(x, y)
      await mouse.down()
      await mouse.move(x + dx, y + dy, { steps: 8 })
    }
    /** What stands at the left, the top, the right and the bottom of it: r, b, w for red, blue and white. */
    const colours = (v, url) => v.page.evaluate(async (url) => {
      const im = await createImageBitmap(await (await fetch(url)).blob()), pen = new OffscreenCanvas(im.width, im.height).getContext("2d"), n = im.width
      pen.drawImage(im, 0, 0)
      const at = (x, y) => (([r, , b]) => (r > 200 && b > 200 ? "w" : r > b ? "r" : "b"))(pen.getImageData(x * n, y * n, 1, 1).data)
      return `${im.width}x${im.height} ${at(0.1, 0.5)}${at(0.5, 0.1)}${at(0.9, 0.5)}${at(0.5, 0.9)}`
    }, url)
    const url = () => api(ann, "GET", "/v1/me").account.avatar_url
    /** Uses it; the page says what it sent. */
    const use = async (v) => {
      await v.page.evaluate(() => {
        const was = (window.wasFetch ??= window.fetch)
        window.fetch = (to, init) => {
          const body = init?.body ?? (to instanceof Request && to.method === "PUT" ? to.clone().blob() : undefined)
          if (body && /avatar/.test(to.url ?? to)) window.sent = Promise.resolve(body).then(async (b) => ({ type: b.type, camera: (await b.text()).includes("ImboCam1"), ...(({ width, height }) => ({ width, height }))(await createImageBitmap(b)) }))
          return was(to, init)
        }
      })
      await key(v, "Use this").click()
      await gone(win(v))
      return v.page.evaluate(() => window.sent)
    }

    for (const [whose, home, round] of [["mine", mine, "50%"], ["a group's", ours, ""]]) {
      await step(`TC-AVATAR-001, ${whose}: only pictures open it, whatever their names say`, v, async () => {
        await v.go(home)
        await press(v, "Change picture").waitFor()
        await until("those that can be read are listed", async () => (await input(v).getAttribute("accept")) === `image/jpeg,image/png,image/webp,image/gif${safari ? ",image/heic,image/heif" : ""}`)
        const film = ffmpeg("moves.gif", "-i", "testsrc=duration=1:size=320x240:rate=5")
        for (const x of [wide, await drawn("wide.png", 900, 600), await drawn("wide.webp", 900, 600, "image/webp"), film, ...(safari ? [heic] : [])]) {
          await pick(v, x)
          await key(v, "Cancel").click()
          await gone(win(v))
        }
        await input(v).setInputFiles(text)
        await sees(v, no)
        must((await win(v).count()) === 0, "it didn't open")
        await pick(v, wide)
        must((await v.page.getByText(no).count()) === 0, "a good one takes the words away")
      })
      await step(`TC-AVATAR-002, ${whose}: it opens filling the frame, and the frame stays full`, v, async () => {
        let now = await stand(v)
        must(now.past[1] === 0 && now.past[3] === 0 && now.past[0] > 0 && now.past[0] === now.past[2], `in the middle: ${now.past}`)
        must(round ? now.round === round : Math.abs(parseFloat(now.round) - now.side * 0.28) < 0.1, `the shape of the face: ${now.round}`)
        await drag(v, now.past[0] + 100, 0)
        must(Math.abs((await stand(v)).past[0] + 30) < 1.5, `held past the end it follows with three tenths: ${(await stand(v)).past}`)
        await v.page.mouse.up()
        await until("back to the edge", async () => (await stand(v)).past[0] === 0)
        await v.page.mouse.dblclick(now.x, now.y)
        await until("twice puts it back", async () => (await stand(v)).past.join() === now.past.join())
        const [x, y] = [now.x + now.side * 0.3, now.y - now.side * 0.2], under = async () => (({ x: cx, y: cy, side, past: [l, t, r, b] }) => [(x - cx + side / 2 + l) / (side + l + r), (y - cy + side / 2 + t) / (side + t + b)])(await stand(v)), was = await under()
        await v.page.mouse.move(x, y)
        await v.page.mouse.wheel(0, -200)
        await until("it is nearer", async () => (await near(v)) !== "1.0×")
        must((await under()).every((n, i) => Math.abs(n - was[i]) < 0.005), "the point under the pointer stays")
        for (let i = 0; i < 6; i++) await v.page.mouse.wheel(0, -300)
        await until("four times at the most", async () => (await near(v)) === "4.0×" && (await key(v, "Zoom in").getAttribute("aria-disabled")) === "true")
        for (let i = 0; i < 8; i++) await v.page.mouse.wheel(0, 300)
        await until("once at the least", async () => (await near(v)) === "1.0×" && (await key(v, "Zoom out").getAttribute("aria-disabled")) === "true")
        const line = await win(v).getByRole("slider").boundingBox()
        await v.page.mouse.click(line.x + line.width / 2, line.y + line.height / 2)
        await until("half of the way is twice", async () => (await near(v)) === "2.0×")
        await key(v, "Zoom in").click()
        await until("a key goes nearer", async () => (await near(v)) === "2.5×")
        await v.page.mouse.dblclick(now.x, now.y)
        for (let i = 1; i < 5; i++) {
          await key(v, "Rotate left").click()
          await until(`turned ${i} times it is full`, async () => (({ past: [l, t] }) => (i % 2 ? l === 0 && t > 0 : t === 0 && l > 0))(await stand(v)))
        }
        // Safari gives a key that was clicked no focus.
        await v.page.mouse.click(now.x, now.y)
        await rest(500)
        await v.page.keyboard.press("ArrowRight")
        await until("an arrow moves it that way", async () => Math.abs((await stand(v)).past[0] - now.past[0] + now.side * 0.03) < 1)
        await v.page.keyboard.press("+")
        await until("+ goes nearer, and it is said", async () => (await near(v)) === "1.3×" && (await win(v).getByRole("status").innerText()) === "1.3×")
        await v.page.keyboard.press("-")
        await until("- goes back", async () => (await near(v)) === "1.0×")
      })
      await step(`TC-AVATAR-004, 1, ${whose}: Escape, Cancel and a press beside it change nothing`, v, async () => {
        const sent = []
        v.page.on("request", (q) => q.method() === "PUT" && sent.push(q.url()))
        await v.page.keyboard.press("Escape")
        await gone(win(v))
        await pick(v, wide)
        await v.page.mouse.click(8, 8)
        await gone(win(v))
        must(!sent.length && (await press(v, "Change picture").isVisible()), `nothing went up, and the settings are still open: ${sent}`)
      })
    }
    await step("TC-AVATAR-003, 1, 4, 5: as it opens, the middle goes up as a square JPEG", v, async () => {
      await v.go(mine)
      await pick(v, wide)
      const sent = await use(v)
      must(sent.type === "image/jpeg" && !sent.camera && sent.width === 600 && sent.height === 600, `600 across, nothing of the camera: ${JSON.stringify(sent)}`)
      must((await colours(v, url())).startsWith("512x512 r") && (await colours(v, url())).at(-2) === "b", `red on the left, blue on the right: ${await colours(v, url())}`)
      await a.go("/contacts")
      await until("alice sees the same", () => a.page.locator("img").evaluateAll((l, to) => l.some((x) => x.src.endsWith(to) && x.naturalWidth), new URL(url(), "http://x").pathname))
    })
    await step("TC-AVATAR-003, 2: nearer and to one side, only that is on it", v, async () => {
      await pick(v, wide)
      const line = await win(v).getByRole("slider").boundingBox()
      await v.page.mouse.click(line.x + line.width / 2, line.y + line.height / 2)
      await drag(v, 500, 0)
      await v.page.mouse.up()
      await until("at the edge", async () => (await stand(v)).past[0] === 0)
      must((await use(v)).width === 300, "300 of the picture's own are in the frame")
      must((await colours(v, url())) === "512x512 rrrr", `all of it red: ${await colours(v, url())}`)
    })
    await step("TC-AVATAR-003, 3: turned to the left, the right is on top", v, async () => {
      await pick(v, wide)
      await key(v, "Rotate left").click()
      await use(v)
      const got = await colours(v, url())
      must(got.at(-3) === "b" && got.at(-1) === "r", `blue over red: ${got}`)
    })
    await step("TC-AVATAR-003, 6: a group's too, and everyone in it sees it", v, async () => {
      await v.go(ours)
      await pick(v, wide)
      const line = await win(v).getByRole("slider").boundingBox()
      await v.page.mouse.click(line.x + line.width / 2, line.y + line.height / 2)
      await drag(v, 500, 0)
      await v.page.mouse.up()
      await until("at the edge", async () => (await stand(v)).past[0] === 0)
      await use(v)
      const to = api("alice", "GET", "/v1/groups").groups.find((x) => x.id === g.id).avatar_url
      must((await colours(v, to)) === "512x512 rrrr", `all of it red: ${await colours(v, to)}`)
      await a.go(`/groups/${g.id}`)
      await until("alice sees it", () => a.page.locator("img").evaluateAll((l, to) => l.some((x) => x.src.endsWith(to) && x.naturalWidth), new URL(to, "http://x").pathname))
    })
    await step("TC-AVATAR-004, 2, 3: without a network it stays as it was laid and says why, and goes up after", v, async () => {
      await v.go(mine)
      const before = url()
      await pick(v, wide)
      await drag(v, 60, 0)
      await v.page.mouse.up()
      await rest(400)
      const laid = await stand(v), none = "Check your connection"
      await v.page.context().setOffline(true)
      await key(v, "Use this").click()
      await win(v).getByText(none).waitFor()
      await rest(400)
      must((await stand(v)).past.join() === laid.past.join() && url() === before, "nothing moved, nothing changed")
      await v.snap("avatar-missed")
      await v.page.context().setOffline(false)
      await use(v)
      must(url() !== before, "it is up now")
    })
    await step("TC-AVATAR-004, 4: on its way up it can't be closed", v, async () => {
      let go
      const held = new Promise((ok) => (go = ok))
      await v.page.route("**/v1/me/avatar", async (r) => (await held, r.continue()))
      await pick(v, wide)
      await key(v, "Use this").click()
      await win(v).locator("[aria-busy=true]").waitFor()
      must(await key(v, "Cancel").isDisabled(), "Cancel can't be pressed")
      await v.page.keyboard.press("Escape")
      await v.page.mouse.click(8, 8)
      await win(v).getByRole("button", { name: "Close" }).click()
      await v.page.goBack()
      await rest(400)
      must(await win(v).isVisible(), "still open")
      go()
      await gone(win(v))
      await v.page.unroute("**/v1/me/avatar")
      await at(v, new RegExp(mine))
    })
    await step("TC-AVATAR-005: odd ones are taken or refused, and nothing hangs", v, async () => {
      const huge = ffmpeg("huge.jpg", "-i", "color=c=red:size=12000x8400:duration=1:rate=1", "-frames:v", "1")
      await v.page.evaluate(() => { window.slow = 0; let was = performance.now(); const f = (now) => ((window.slow = Math.max(window.slow, now - was)), (was = now), requestAnimationFrame(f)); requestAnimationFrame(f) })
      await input(v).setInputFiles(huge)
      await win(v).waitFor({ timeout: 30_000 })
      for (let i = 0; i < 8; i++) await v.page.keyboard.press("+")
      await until("as near as it goes", async () => (await near(v)) === "4.0×")
      const sent = await use(v)
      must(sent.width === 1024 && sent.height === 1024, `1024 at the most: ${JSON.stringify(sent)}`)
      console.log(`     the longest it stood still: ${Math.round(await v.page.evaluate(() => window.slow))} ms`)
      await pick(v, await drawn("clear.png", 700, 500, "image/png", ""))
      await use(v)
      must((await colours(v, url())) === "512x512 wwww", `white where nothing was: ${await colours(v, url())}`)
      for (const [w, h] of [[5000, 1], [1, 1]]) {
        await pick(v, await drawn(`line-${w}.png`, w, h))
        const was = url(), sent = await use(v)
        must(sent.width === 1 && url() !== was, `${w} by ${h} goes up`)
      }
      if (safari) {
        await pick(v, heic)
        await use(v)
        const got = await colours(v, url())
        must(got.at(-3) === "r" && got.at(-1) === "b", `the photo of a phone held upright stands: ${got}`)
      }
      const whole = fs.readFileSync(await drawn("noise.png", 600, 400, "image/png", "for (let i = 0; i < 9000; i++) { pen.fillStyle = `hsl(${Math.random() * 360} 80% 50%)`; pen.fillRect(Math.random() * w, Math.random() * h, 9, 9) }"))
      const half = file("half.png", whole.subarray(0, whole.length / 2)), liar = Buffer.from(whole.subarray(0, 33))
      liar.writeUInt32BE(60000, 16)
      liar.writeUInt32BE(60000, 20)
      for (const x of [half, file("liar.png", Buffer.concat([liar, whole.subarray(-12)])), ...(safari ? [] : [heic])]) {
        await v.go(mine)
        await press(v, "Change picture").waitFor()
        await input(v).setInputFiles(x)
        await sees(v, no)
        must((await win(v).count()) === 0, `${path.basename(x)} doesn't open it`)
      }
    })
    await step("On a phone it is the whole screen, and the browser's Back closes it alone", p, async () => {
      await p.go(mine)
      await pick(p, wide)
      const b = await win(p).boundingBox(), { side, past } = await stand(p)
      must(b.x === 0 && b.y === 0 && b.width === hand.w && b.height === hand.h && side === hand.w - 32 && past[1] === 0, `all of it, 16 left at each side: ${JSON.stringify(b)} ${side}`)
      await p.page.goBack()
      await gone(win(p))
      await at(p, new RegExp(mine))
      await pick(p, wide)
      await use(p)
    })
    await step("As someone signs up, theirs is adjusted too", null, async () => {
      for (const how of [undefined, hand]) {
        const who = `new-${how ? "p" : "w"}-${once}`, w = await visit(who, how)
        expects(w, /\/v1\/(auth|web|me)/)
        await w.go("/login")
        if (how) await w.key("Email sign-in").click()
        await field(w, "Email").fill(`${who}@imbo.test`)
        await w.key(/^(Send the code|Next)$/).click()
        await until("the code came", () => codes(who).length)
        await rest(900)
        await w.page.keyboard.type(codes(who).at(-1), { delay: 30 })
        await field(w, "Name").waitFor()
        const files = w.page.locator("input[type=file]")
        await files.setInputFiles(text)
        await sees(w, no)
        await files.setInputFiles(wide)
        await win(w).waitFor()
        await rest(300)
        await drag(w, 300, 0)
        await w.page.mouse.up()
        await rest(400)
        await key(w, "Use this").click()
        await gone(win(w))
        await until("it is shown", () => w.page.locator(".avatar img").first().evaluate((x) => x.naturalWidth === 600))
        await field(w, "Name").fill("Newt")
        await field(w, "Name").press("Enter")
        await until("it went up with the name", () => w.page.evaluate(async () => (await (await fetch("/v1/me", { headers: { "imbo-api": "2" } })).json()).account?.avatar_url))
      }
    })
  },

  // ── Writing ────────────────────────────────────────────────────────────────

  async brings() {
    const { agents } = kept(), mine = ["Checkout rewrite", "Faster first screen", "Release notes"], g = group("alice", `Brings ${once}`, ["bob"], mine.map((x) => agents[x])), id = channel("alice", g, "canary")
    const a = await inside("alice"), b = await inside("bob"), p = await inside("alice", hand), home = `/groups/${g.id}/${id}`
    const win = (v) => v.page.getByRole("dialog").last(), row = (v, name) => win(v).getByRole("checkbox", { name: new RegExp(`^${name}`) }), go = (v) => win(v).getByRole("button", { name: /^Bring in/ })
    const cells = (v) => win(v).getByRole("radio").evaluateAll((l) => l.map((x) => `${x.ariaLabel}${x.ariaChecked === "true" ? "*" : ""}`).join("|")), side = (v) => v.page.getByRole("complementary").last()
    const listens = (v, name) => until(`${name} is under Listening`, async () => new RegExp(`Listening[\\s\\S]*${name}[\\s\\S]*People`).test((await side(v).innerText()).split("Not listening here")[0] + "People"))
    await step("TC-WEB-053, 1: nobody listens, and saying so is a key that opens the window", a, async () => {
      await b.go(home)
      await box(b).waitFor()
      await a.go(home)
      await a.page.getByRole("button", { name: /^No session listening/ }).click()
      await one(a, "heading", "Bring sessions into canary").waitFor()
      for (const x of mine) await row(a, x).waitFor()
      await none(row(a, "Payments API"))
      must((await cells(a)) === "" && (await go(a).isDisabled()), "only sessions of mine, and nothing to press yet")
    })
    await step("TC-WEB-053, 2: two at once; everyone sees them listen", a, async () => {
      await row(a, mine[0]).click()
      await row(a, mine[2]).click()
      must((await go(a).innerText()) === "Bring in 2", "how many is on the key")
      await go(a).click()
      await gone(a.page.getByRole("dialog"))
      await sees(a, "2 sessions now listening")
      for (const v of [a, b]) for (const x of [mine[0], mine[2]]) await listens(v, x)
    })
    await step("TC-WEB-053, 3: from the top row of who listens; those in it are grey", a, async () => {
      await press(a, "Add sessions").click()
      await row(a, mine[0]).waitFor()
      must((await row(a, mine[0]).isDisabled()) && (await row(a, mine[2]).isDisabled()) && !(await row(a, mine[1]).isDisabled()), "two are in already")
      await a.page.keyboard.press("Escape")
      await gone(a.page.getByRole("dialog"))
      // Only Chromium gives a clicked key the focus everywhere.
      if (chrome) must(await press(a, "Add sessions").evaluate((x) => x === document.activeElement), "the focus is back on the row")
    })
    await step("TC-WEB-053, 4: one that isn't let in stays, with whose computer it is and why", a, async () => {
      const to = `**/v1/conversations/${id}/sessions/${agents[mine[1]]}`
      expects(a, /409/)
      await a.page.route(to, (r) => r.fulfill({ status: 409, contentType: "application/problem+json", body: JSON.stringify({ type: "/errors/session-outdated", title: "Old", status: 409, detail: "Old", sessions: [agents[mine[1]]] }) }))
      await press(a, "Add sessions").click()
      await row(a, mine[1]).click()
      await go(a).click()
      await until("it says which and why", async () => new RegExp(`${mine[1]}[^]*Imbo on .+ is too old for channels`).test(await win(a).getByRole("alert").innerText()))
      must((await row(a, mine[1]).getAttribute("aria-checked")) === "true" && (await go(a).innerText()) === "Bring in 1", "it can be tried again")
      await a.page.unroute(to)
      await go(a).click()
      await gone(a.page.getByRole("dialog"))
      await listens(b, mine[1])
    })
    await step("TC-WEB-053, 5: naming one that isn't here leads to the window, searched for", p, async () => {
      api("alice", "DELETE", `/v1/conversations/${id}/sessions/${agents[mine[1]]}`)
      await p.go(home)
      await box(p).fill("Look @fast")
      await box(p).click()
      await p.page.keyboard.press("End")
      await p.page.keyboard.type("e")
      const all = p.page.getByRole("listbox", { name: "Mention" }).getByRole("option")
      await until("only that row", async () => (await all.allInnerTexts()).join() === "Add more sessions…")
      await all.click()
      await row(p, mine[1]).waitFor()
      must((await win(p).getByRole("checkbox").count()) === 1 && (await win(p).getByRole("textbox").inputValue()) === "faste" && (await box(p).inputValue()).trim() === "Look", "the word went along")
      await row(p, mine[1]).click()
      await go(p).click()
      await gone(p.page.getByRole("dialog"))
      await listens(b, mine[1])
    })
    await step("TC-WEB-054, 1: into a topic, sessions and people each in a cell; a word goes to the one that has it", a, async () => {
      const message = Number(stage("say", "bob", `c${id}`, `About the canary (${once})`))
      const topic = api("alice", "POST", "/v1/topics", { message, title: `Canary ${once}`, body: "A word on it.", client_msg_id: `brings-${once}`, sessions: [agents[mine[0]]] }).conversation.id
      await a.go(`${home}/${topic}`)
      await one(a, "complementary", "Topic").waitFor()
      await press(a, "Bring in people or sessions").click()
      await row(a, mine[2]).waitFor()
      const first = await cells(a)
      must(/^Sessions, \d+\*\|People, \d+$/.test(first), `sessions first: ${first}`)
      await row(a, mine[2]).click()
      await win(a).getByRole("textbox").fill("bob")
      await until("people are shown", async () => /Sessions, \d+\|People, 1\*/.test(await cells(a)))
      await win(a).getByRole("textbox").press("Enter")
      await until("back to sessions", async () => /Sessions, \d+\*/.test(await cells(a)))
      must((await win(a).locator(".got").allInnerTexts()).join() === `${mine[2]},bob`, "both stand in the box")
      if (chrome) {
        await win(a).getByRole("textbox").press("Alt+ArrowRight")
        await until("the arrow goes to people", async () => /People, \d+\*/.test(await cells(a)))
      }
      await go(a).click()
      await gone(a.page.getByRole("dialog"))
      await a.text(new RegExp(`${mine[2]}, bob`)).last().waitFor()
    })
  },

  async tc451() {
    const a = await inside("alice"), text = (name) => [name, "text/plain", Buffer.from(`In ${name}`).toString("base64")], over = a.page.locator(".comp .att"), [one_, two] = [`t451-a-${once}.txt`, `t451-b-${once}.pdf`], shot = [`t451-${once}.png`, "image/png", (await picture(a, "#c33")).toString("base64")]
    await step("3: files that are pasted stand over the box", a, async () => {
      await chat(a, "bob")
      await pastes(a, [text(one_), text(two)])
      for (const name of [one_, two]) await over.filter({ hasText: name }).waitFor()
      must((await box(a).inputValue()) === "", "no words")
    })
    await step("4, 5: with words beside a picture, only the words are pasted; both files go with them", a, async () => {
      const words = `T451 text (${once})`
      await pastes(a, [shot], words)
      await until("the words are in the box", async () => (await box(a).inputValue()) === words)
      must((await over.count()) === 2, "still two files")
      await box(a).press("Enter")
      for (const name of [one_, two]) await stored(a, words).getByText(name).waitFor()
    })
    await step("6: a picture goes to a session, too", a, async () => {
      await a.go(`/sessions/${agent("Release notes")}`)
      await box(a).waitFor()
      await pastes(a, [shot])
      await a.page.locator(".comp").getByRole("img", { name: shot[0] }).waitFor()
      await box(a).press("Enter")
      await log(a).getByRole("button", { name: shot[0] }).locator("img").waitFor()
    })
    await step("7: of 21 the last isn't taken", a, async () => {
      await chat(a, "bob")
      await pastes(a, Array.from({ length: 21 }, (_, i) => text(`t451-${i + 1}-${once}.txt`)))
      await sees(a, "A message can carry at most 20 files.")
      await until("20 are there", async () => (await over.count()) === 20)
      await none(over.filter({ hasText: `t451-21-${once}` }))
      await until("they can be sent", () => a.key("Send", true).isEnabled())
      while (await a.key(/^Remove t451/).count()) await a.key(/^Remove t451/).first().click()
    })
  },

  async tc638() {
    const a = await inside("alice"), [one_, two] = [`t638-a-${once}.txt`, `t638-b-${once}.txt`], over = a.page.getByText("Drop to attach"), drop = async (where, what) => {
      for (const type of ["dragenter", "dragover"]) await where.dispatchEvent(type, { dataTransfer: what })
    }
    await step("5: sent without a word, the file is a message", a, async () => {
      await chat(a, "bob")
      const what = await dragged(a, one_)
      await drop(log(a), what)
      await log(a).dispatchEvent("drop", { dataTransfer: what })
      await a.page.locator(".comp").getByText(one_).waitFor()
      await box(a).press("Enter")
      await log(a).locator(".filecard", { hasText: one_ }).waitFor()
    })
    await step("6: over the list nothing takes it, and the browser doesn't open it", a, async () => {
      const what = await dragged(a, two), here = a.page.url()
      await drop(list(a), what)
      await rest(200)
      await none(over)
      const stopped = await list(a).evaluate((el, d) => !el.dispatchEvent(new DragEvent("drop", { dataTransfer: d, bubbles: true, cancelable: true })), what)
      must(stopped, "the page keeps the browser from opening it")
      await rest(200)
      must((await a.page.locator(".comp .att").count()) === 0 && a.page.url() === here, "nothing over the box")
    })
    await step("7: over a session it says which, and goes there", a, async () => {
      await a.go(`/sessions/${agent("Release notes")}`)
      await box(a).waitFor()
      const what = await dragged(a, two)
      await drop(log(a), what)
      await a.page.locator(".drop").getByText("To Release notes").waitFor()
      await log(a).dispatchEvent("drop", { dataTransfer: what })
      await a.page.locator(".comp").getByText(two).waitFor()
      await box(a).press("Enter")
      await log(a).locator(".filecard", { hasText: two }).waitFor()
    })
  },

  async tc645() {
    const a = await inside("alice"), b = await inside("bob"), { group, channel, main } = kept()
    await step("5: what comes while a chat is open isn't counted", a, async () => {
      await chat(a, "bob")
      stage("say", "bob", "alice", `T645 while open (${once})`)
      await msg(a, `T645 while open (${once})`).waitFor()
      await rest(1500)
      await none(row(a, "bob").locator(".unread"))
    })
    const said = (words) => a.key(`Channel payments, ${words}`, true)
    await step("6: what is new in a channel is counted at the end of its row, in grey", a, async () => {
      await a.go(`/groups/${group}/${channel}`)
      await until("it is read", () => !api("alice", "GET", `/v1/groups/${group}/channels`).channels.find((c) => c.id === channel).unread, 15_000)
      await a.go(`/groups/${group}/${main}`)
      await a.key("Channel payments", true).waitFor()
      for (const n of [1, 2]) stage("say", "bob", "channel", `T645 ${n} (${once})`)
      await said("2 new messages").waitFor()
      must((await said("2 new messages").locator(".unread.is-muted").innerText()) === "2", "a grey 2")
    })
    await step("7: in blue once I am named, and it says how often", a, async () => {
      await b.go(`/groups/${group}/${channel}`)
      await box(b).click()
      await b.page.keyboard.type("@al")
      await b.page.getByRole("listbox", { name: "Mention" }).waitFor()
      await b.page.keyboard.press("Tab")
      await b.page.keyboard.type(`T645 (${once})`)
      await b.page.keyboard.press("Enter")
      const it = said("3 new messages, 1 mention")
      await it.waitFor()
      must((await it.locator(".unread:not(.is-muted)").innerText()) === "3", "a blue 3")
    })
    await step("8: past 99 it says 99+", a, async () => {
      let n = 0
      await a.page.route(/\/v1\/groups\/\d+\/channels$/, async (r) => {
        const response = await r.fetch(), json = await response.json()
        for (const c of json.channels) if (c.id === channel) c.unread = n
        await r.fulfill({ response, json })
      })
      for (const [many, shown] of [[99, "99"], [100, "99+"]]) {
        n = many
        stage("say", "bob", "channel", `T645 more, ${n} (${once})`)
        const it = said(`${n} new messages, 1 mention`)
        await it.waitFor()
        must((await it.locator(".unread").innerText()) === shown, `${shown} for ${n}`)
      }
    })
  },

  async tc729() {
    const a = await inside("alice"), z = await inside("alice", zh), title = `T729 ${once}`, id = stage("closed", title), [its, mine] = [`T729 for your session (${once})`, `T729 for you (${once})`]
    stage("say", "bob", reach(id), its)
    stage("say", "bob", "alice", mine)
    const mark = (v, name) => msg(v, its).getByRole("button", { name }), menu = (v, name) => msg(v, its).getByRole("group", { name })
    await step("1, 2: what my session hasn't read has a mark, what is for me has none", a, async () => {
      await chat(a, "bob")
      must((await sideOf(msg(a, its))) === "left" && new RegExp(`^bob\\s*${title}$`).test((await msg(a, its).locator(".who").innerText()).trim()), `bob → ${title}`)
      await msg(a, its).getByTitle("0 of 1 read").waitFor()
      await none(msg(a, mine).getByRole("button", { name: "Read by" }))
    })
    await step("3: it names only that session", a, async () => {
      await mark(a, "Read by").click()
      await menu(a, "Read by").getByText(title).waitFor()
      const words = (await menu(a, "Read by").innerText()).split("\n").map((x) => x.trim()).filter(Boolean)
      must(words.join() === `Not yet,${title}`, `not yet, and only that one: ${words}`)
      await a.page.keyboard.press("Escape")
      await gone(menu(a, "Read by"))
    })
    await step("4: in Chinese", z, async () => {
      await chat(z, "bob")
      await msg(z, its).getByTitle("0/1 已读").click()
      await msg(z, its).getByRole("group").getByText("未读").waitFor()
      await msg(z, its).getByRole("group").getByText(title).waitFor()
    })
    await step("5: once the session took it, the mark is a tick by itself", a, async () => {
      const heard = stage("hears", "alice", `cursor:${session(id).session_id}`)
      must(heard.includes(its), `it got ${heard}`)
      await msg(a, its).getByTitle("Read by all").waitFor({ timeout: 15_000 })
    })
    await step("6: opened again there is none", a, async () => {
      await a.go(`/sessions/${agent("Release notes")}`)
      await box(a).waitFor()
      await chat(a, "bob")
      await msg(a, its).waitFor()
      await rest(500)
      await none(msg(a, its).getByRole("button", { name: "Read by" }))
    })
  },

  async tc454() {
    const a = await inside("alice"), z = await inside("alice", zh), [app, term, web] = [`T454 app (${once})`, `T454 from the terminal (${once})`, `T454 web (${once})`], ring = (v, words) => v.page.getByRole("checkbox", { name: words })
    stage("say", "bob", "alice", app)
    stage("cli", "bob", "send", String(idOf("alice")), term)
    await step("454, 4: where it was sent from isn't in the chat, but in the text that is copied", a, async () => {
      await chat(a, "bob")
      must(new RegExp(`^${term.replace(/[()]/g, "\\$&")}\\s*\\d\\d:\\d\\d$`).test((await msg(a, term).locator(".bubble").innerText()).trim()), `the words and the time, not ${await msg(a, term).locator(".bubble").innerText()}`)
      await sends(a, web)
      await tool(a, term, "Select several")
      await a.key("Copy text").click()
      await until("with where from", async () => (await clip(a)) === `bob · terminal: ${term}`)
      await gone(a.page.locator(".pickbar"))
    })
    await step("454, 5: nor is it in a picture", a, async () => {
      await tool(a, app, "Select several")
      await ring(a, term).click()
      await a.key("As image").click()
      const text = await a.sheet().locator(".shotcard").innerText()
      must(text.includes(term) && !/· (App|terminal|Web)/.test(text), `neither is in ${text}`)
      await a.page.keyboard.press("Escape")
      await a.page.keyboard.press("Escape")
    })
    await step("455, 1: bob's inbox is the first and is ticked", a, async () => {
      share("bob", "alice", "all")
      await a.page.locator(".comp").getByRole("button", { name: "To bob's inbox" }).click()
      const all = a.page.getByRole("group", { name: "To", exact: true }).getByRole("button")
      must(/^bob's inbox/.test((await all.first().innerText()).replace(/^B\s*/, "")) && (await all.first().locator("svg").count()) > 0 && /Payments API/.test((await all.allInnerTexts()).join()), `the inbox, then the session: ${await all.allInnerTexts()}`)
      await a.page.keyboard.press("Escape")
    })
    await step("455, 2: nothing was said yet, and it says who gets what I say", a, async () => {
      const kay = await person("kay")
      friends(kay, "alice")
      await a.go(`/contacts/${idOf(kay)}`)
      await a.key("Message", true).click()
      await sees(a, `Nothing said yet. What you say goes to ${named(kay)}.`)
    })
    await step("455, 3, 4: in Chinese", z, async () => {
      await chat(z, "bob")
      await z.page.locator(".comp").getByRole("button", { name: "发给 bob 的收件箱" }).waitFor()
      await tool(z, app, "多选")
      await ring(z, term).click()
      await ring(z, web).click()
      await z.key("复制文字").click()
      await until("each with where from", async () => (await clip(z)) === `bob · App: ${app}\n\nbob · 终端: ${term}\n\nalice · 网页: ${web}`)
    })
  },

  async tc460() {
    const a = await inside("alice"), { group, channel } = kept(), names = a.page.getByRole("listbox", { name: "Mention" }), all = names.getByRole("option"), is = (words) => until(`"${words}" in the box`, async () => (await box(a).inputValue()) === words)
    const types = async (words) => {
      await box(a).fill("")
      await box(a).click()
      await a.page.keyboard.type(words)
    }
    await step("460, 1: sessions and people, each under what naming them does", a, async () => {
      await a.go(`/groups/${group}/${channel}`)
      await types("@")
      await names.getByRole("option", { name: /Payments API/ }).waitFor()
      const text = await names.innerText(), after = (x, y) => text.indexOf(x) >= 0 && text.lastIndexOf(y) > text.indexOf(x)
      must(after("Mention a session to reach it alone", "Payments API") && after("Mention to notify", "bob") && after("Payments API", "Mention to notify") && !text.includes("alice"), `two parts: ${text}`)
      must((await all.first().getAttribute("aria-selected")) === "true", "the first is on")
    })
    await step("460, 7, 8: capitals don't matter, and what nobody is called opens nothing", a, async () => {
      await types("@BO")
      await all.filter({ hasText: "bob" }).waitFor()
      await types("@zz")
      await rest(300)
      await none(names)
      await is("@zz")
    })
    await step("471, 4: deleted in the middle, a name goes as a whole and the cursor stays", a, async () => {
      await box(a).fill("")
      await pastes(a, [], "看 @carol 和 @bob 吧")
      await is("看 @carol 和 @bob 吧")
      // What was typed since may open the list; the arrows are the box's.
      if (await names.count()) await a.page.keyboard.press("Escape")
      for (let i = 0; i < 2; i++) await a.page.keyboard.press("ArrowLeft")
      await a.page.keyboard.press("Backspace")
      await is("看 @carol 和  吧")
      await a.page.keyboard.type("x")
      await is("看 @carol 和 x 吧")
    })
    await step("471, 5, 6: typed in capitals it goes as well; what is no name goes by the letter", a, async () => {
      await types("@CAROL")
      await a.page.keyboard.press("Backspace")
      await is("")
      await types("@car")
      await a.page.keyboard.press("Backspace")
      await is("@ca")
    })
    await step("471, 7: a selection that touches a name takes all of it", a, async () => {
      await box(a).fill("")
      await pastes(a, [], "@carol 好")
      await is("@carol 好")
      for (let i = 0; i < 4; i++) await a.page.keyboard.press("Shift+ArrowLeft")
      await a.page.keyboard.press("Backspace")
      await is("")
    })
  },

  async tc596() {
    const a = await inside("alice"), p = await inside("alice", hand), [asked, other, long] = [`T596 which bank (${once})?`, `T596 another (${once})`, `${"字".repeat(600)}${once}`], over = a.page.locator(".comp .re")
    for (const words of [asked, other, long]) stage("say", "bob", "alice", words)
    const re = async (v, words) => {
      await until(`"${words.slice(0, 30)}" over the box`, async () => (await v.page.locator(".comp .re").innerText()).trim().replace(/^bob\s*/, "") === words)
      await box(v).press("Escape")
      await gone(v.page.locator(".comp .re"))
    }
    await step("3: all of it selected, all of it is quoted", a, async () => {
      await chat(a, "bob")
      await selects(msg(a, asked), asked)
      await tool(a, asked, "Reply")
      await re(a, asked)
    })
    await step("4, 5: a selection that goes over two, or was taken back, isn't a part", a, async () => {
      await a.page.evaluate(([x, y]) => {
        const p = (words) => [...document.querySelectorAll(".m[data-msg] p")].find((el) => el.textContent.includes(words)).firstChild
        getSelection().setBaseAndExtent(p(y), 5, p(x), 5)
      }, [asked, other])
      await tool(a, other, "Reply")
      await re(a, other)
      await selects(msg(a, other), "another")
      await a.page.evaluate(() => getSelection().removeAllRanges())
      await tool(a, other, "Reply")
      await re(a, other)
    })
    await step("6: of a long part 500 characters are kept", a, async () => {
      const said = `T596 long (${once})`
      await selects(msg(a, long), "字".repeat(520))
      await tool(a, long, "Reply")
      await over.waitFor()
      await sends(a, said)
      const m = api("alice", "GET", `/v1/conversations/${a.page.url().split("/").at(-1)}/messages`).messages.find((x) => x.body === said)
      must(m.quote.text === "字".repeat(500), `500 of them, not ${m.quote.text?.length}`)
    })
    await step("7: on a phone a part is selected on a page of its own", p, async () => {
      await chat(p, "bob")
      const f = await finger(p)
      await msg(p, other).scrollIntoViewIfNeeded()
      await f.holds(msg(p, other).locator(".bubble"), p.sheet().getByRole("button", { name: "Select text" }))
      await p.sheet().getByRole("button", { name: "Select text" }).click()
      const key = p.sheet().getByRole("button", { name: "Reply to selection" })
      await key.waitFor()
      must(await key.isDisabled(), "nothing is selected yet")
      await selects(p.sheet().locator(".part-t"), "another")
      await until("it can be pressed", () => key.isEnabled())
      await key.click()
      await until("the part over the box", async () => /^bob\s*another$/.test((await p.page.locator(".comp .re").innerText()).trim()))
    })
  },

  async tc565() {
    const a = await inside("alice"), names = ["one", "two", "three", "four"].map((x) => `T565-${x}-${once}.png`), over = a.page.locator(".comp"), all = [], note = file(`T565-${once}.txt`, "Beside them.")
    for (const [i, colour] of ["#c33", "#3a3", "#33c", "#963"].entries()) all.push(file(names[i], await picture(a, colour)))
    const little = (v, name) => v.page.locator(".comp").getByRole("img", { name }), x$ = (v, name) => v.key(`Remove ${name}`)
    /** Its size, 6 out over the picture's upper right corner, and nothing over it. */
    const corner = async (v, name, size = 18) => {
      await until("it is still", () => still(v))
      const [p, x] = await Promise.all([little(v, name).boundingBox(), x$(v, name).boundingBox()])
      must(Math.round(p.width) === 72 && Math.round(p.height) === 72, `72×72, not ${p.width}×${p.height}`)
      must(Math.round(x.width) === size && Math.round(x.height) === size && Math.abs(x.x + size - (p.x + 72) - 6) < 1 && Math.abs(p.y - x.y - 6) < 1, `6 out at the corner: ${JSON.stringify([p, x])}`)
      await until("it is on top", () => x$(v, name).evaluate((el) => ((b) => el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)))(el.getBoundingClientRect())))
    }
    await step("565, 1; 624, 1: pictures over the box are small, without a name, each with an × at its corner", a, async () => {
      await chat(a, "bob")
      await attach(a, ...all.slice(0, 3))
      for (const name of names.slice(0, 3)) {
        await little(a, name).waitFor()
        await corner(a, name)
      }
      must(!(await over.innerText()).includes("T565"), "no names")
    })
    await step("565, 2; 624, 2: the × takes one away, and it can be put back", a, async () => {
      await x$(a, names[1]).click()
      await gone(little(a, names[1]))
      must((await over.locator(".att, .atts img").count()) >= 2, "the other two are there")
      await attach(a, all[1])
      await little(a, names[1]).waitFor()
      for (const name of names.slice(0, 3)) await x$(a, name).click()
      await gone(over.locator(".atts"))
    })
    await step("565, 5: four stand two by two, 4 apart, and the file below them", a, async () => {
      const words = `T565 four (${once})`
      await attach(a, ...all, note)
      await sends(a, words)
      await until("it is still", () => still(a))
      const b = await Promise.all(names.map((name) => msg(a, words).getByRole("button", { name }).boundingBox())), f = await msg(a, words).locator(".filecard").boundingBox()
      const near = (x, y) => Math.abs(x - y) < 1
      must(near(b[0].y, b[1].y) && near(b[2].y, b[3].y) && near(b[0].x, b[2].x) && near(b[1].x, b[3].x), `two by two: ${JSON.stringify(b)}`)
      must(near(b[1].x - b[0].x - b[0].width, 4) && near(b[2].y - b[0].y - b[0].height, 4) && f.y >= b[2].y + b[2].height, `4 apart, the file below: ${JSON.stringify([b, f])}`)
    })
    const p = await inside("alice", { ...hand, dark: true })
    await step("565, 6; 624, 3: on a phone at night", p, async () => {
      await chat(p, "bob")
      await msg(p, `T565 four (${once})`).waitFor()
      await flat(p)
      await attach(p, all[0])
      await little(p, names[0]).waitFor()
      await corner(p, names[0], 22)
      await x$(p, names[0]).click()
      await gone(little(p, names[0]))
    })
  },

  async tc464() {
    const a = await inside("alice"), b = await inside("alice")
    await step("464, 1: a session that is new is in the list by itself", a, async () => {
      await a.go("/sessions")
      await a.page.locator(".ses").first().waitFor({ state: "attached" })
      const title = `T464 ${once}`
      fakes(`55555555-aaaa-bbbb-cccc-${String(Date.now()).slice(-12)}`, title)
      await a.page.locator(".ses", { hasText: title }).waitFor({ timeout: 10_000 })
    })
    // Timed by the page: what this script does meanwhile holds up its own ears.
    const asked = (messages) => a.page.evaluate((messages) => performance.getEntriesByType("resource").filter((x) => new RegExp(messages ? "/v1/conversations/\\d+/messages" : "/v1/conversations$").test(x.name)).map((x) => Math.round(x.startTime)), messages)
    await step("464, 4: five at once come in without asking for the list each time", a, async () => {
      await chat(a, "bob")
      await rest(1000)
      await a.page.evaluate(() => performance.clearResourceTimings())
      for (let i = 1; i <= 5; i++) stage("say", "bob", "alice", `T464 quick ${i} (${once})`)
      for (let i = 1; i <= 5; i++) await msg(a, `T464 quick ${i} (${once})`).waitFor()
      await rest(1000)
      const lists = await asked(), most = Math.max(0, ...lists.map((t) => lists.filter((y) => y >= t && y < t + 2000).length))
      must(most <= 3, `3 in 2 s at the most, not ${most}: ${lists.map((t) => t - lists[0])}`)
    })
    await step("464, 8: out of sight the page asks for nothing, and has it all once it is back", a, async () => {
      const turn = (away) => a.page.evaluate((away) => {
        Object.defineProperty(document, "hidden", { get: () => away, configurable: true })
        Object.defineProperty(document, "visibilityState", { get: () => (away ? "hidden" : "visible"), configurable: true })
        document.dispatchEvent(new Event("visibilitychange"))
      }, away), words = `T464 while away (${once})`
      await turn(true)
      // What was on its way comes in, and what followed it.
      await rest(2000)
      const from = await a.page.evaluate(() => (performance.clearResourceTimings(), Math.round(performance.now())))
      stage("say", "bob", "alice", words)
      await rest(10_000)
      const at = [...(await asked()), ...(await asked(true))].map((t) => t - from)
      must(!at.length, `it asked ${at.length} times, ms after: ${at}`)
      await turn(false)
      await msg(a, words).waitFor()
    })
    await step("567, 1: what a chat in the list can have done", a, async () => {
      if (!(await row(a, "carol").count())) stage("say", "carol", "alice", `Lunch (${once})?`)
      await a.go("/contacts")
      stage("say", "carol", "alice", `Lunch again (${once})?`)
      await until("it is counted", async () => (await row(a, "carol").locator(".unread").count()) === 1)
      await row(a, "carol").click({ button: "right" })
      const all = (await a.page.getByRole("group", { name: "More" }).getByRole("button").allInnerTexts()).map((x) => x.trim())
      must(all.join() === "Pin,Mark as read,Mute,Remove", `those four, not ${all}`)
      await a.page.keyboard.press("Escape")
    })
    await step("567, 11: pinned in one window it is on top in the other, by itself", a, async () => {
      const first = async () => (await list(a).locator(".row").first().innerText()).includes("carol")
      stage("say", "bob", "alice", `T567 (${once})`)
      await until("bob is on top", async () => (await list(a).locator(".row").first().innerText()).includes("bob"))
      await b.go("/contacts")
      await does(b, "carol", "Pin")
      await until("carol is", first, 10_000)
      await does(b, "carol", "Unpin")
      await until("bob is again", async () => !(await first()), 10_000)
    })
  },

  // ── A long channel, the finder, drafts and who read it ─────────────────────

  async burst() {
    const jay = await person("jay"), a = await inside("alice"), news = a.page.locator(".news")
    friends("alice", jay)
    stage("say", jay, "alice", `Before all (${once})`)
    const meets = async (round) => {
      // All eleven are there; the list heard of the first, and asks for the rest a second later.
      stage("burst", jay, "alice", 11, `Burst ${round} (${once})`)
      await row(a, named(jay)).click()
      await news.getByText("11 new messages").waitFor()
      await rest(1500)
      const after = await news.evaluate((el) => [...el.closest(".thread").querySelectorAll("[data-msg]")].filter((x) => el.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING).map((x) => x.innerText))
      must(after.length === 11 && after.every((x) => x.includes(`Burst ${round} (`)) && (await news.innerText()).trim() === "11 new messages", `all of them are under the line: ${after.length}`)
    }
    await step("1: opened again while eleven are coming in, the line stands over the first of them", a, async () => {
      await a.go("/chats")
      await row(a, named(jay)).click()
      await msg(a, `Before all (${once})`).waitFor()
      await rest(1500)
      await row(a, "bob").click()
      await a.page.locator(".chat .bar", { hasText: "bob" }).waitFor()
      await meets(1)
    })
    await step("2: so it does when the chat is opened for the first time", a, async () => {
      // `/chats` alone opens the chat that was open last.
      await a.go(`/chats/p${idOf("bob")}`)
      await a.page.locator(".chat .bar", { hasText: "bob" }).waitFor()
      await row(a, named(jay)).waitFor()
      await meets(2)
    })
    await step("3: what comes in while it is open has no line over it", a, async () => {
      await a.go("/chats")
      await row(a, named(jay)).click()
      await msg(a, `Before all (${once})`).waitFor()
      await rest(1500)
      stage("say", jay, "alice", `After all (${once})`)
      await msg(a, `After all (${once})`).waitFor()
      await rest(700)
      must(!(await news.count()), "no line")
    })
  },

  async tc432() {
    await past()
    const { group, main } = kept(), a = await inside("alice", { calm: true }), bar = a.page.locator(".pickbar"), full = "50 is the most you can pick at once", ticks = a.page.getByRole("checkbox", { name: /Past \d+ \(/ })
    const open = async () => {
      await a.go(`/groups/${group}/${main}`)
      await msg(a, "Past 56 (").waitFor()
      // All 56 of them are on the page once it was scrolled up.
      await until("the first one is there", async () => (await log(a).evaluate((el) => (el.scrollTop = 0)), (await a.page.locator(".m[data-msg]", { hasText: "Past 1 (" }).count()) > 0), 15_000)
    }
    const on = (x) => x.getAttribute("aria-checked"), one$ = (n) => a.page.getByRole("checkbox", { name: new RegExp(`Past ${n} \\(`) }).first()
    await step("1: 49 are picked, and with the 50th it says that is all", a, async () => {
      await open()
      await tool(a, "Past 56 (", "Select several")
      for (let n = 55; n >= 8; n--) await one$(n).press("Space")
      await bar.getByText("49 picked").waitFor()
      await one$(7).press("Space")
      await bar.getByText(full).waitFor()
    })
    await step("2, 3: one more isn't; once one is out, it is", a, async () => {
      await one$(6).press("Space")
      must((await on(one$(6))) === "false", "it isn't ticked")
      await bar.getByText(full).waitFor()
      await one$(30).press("Space")
      await bar.getByText("49 picked").waitFor()
      await one$(6).press("Space")
      await bar.getByText(full).waitFor()
      must((await on(one$(6))) === "true", "now it is")
    })
    await step("4: they are drawn in order, on a picture that isn't too big to be one", a, async () => {
      await a.key("As image").click()
      const card = a.page.locator(".shotcard").first()
      await card.waitFor()
      const all = [...(await card.innerText()).matchAll(/Past (\d+) \(/g)].map((m) => Number(m[1]))
      must(all.length === 50 && all.every((n, i) => !i || n > all[i - 1]), `50 of them, the oldest first: ${all}`)
      const key = a.sheet().getByRole("button", { name: "Save to Downloads" })
      await a.sheet().locator("button[aria-busy=true]").first().waitFor({ state: "detached", timeout: 30_000 })
      const [file] = await Promise.all([a.page.waitForEvent("download"), key.click()]), [w, h] = sizeOf(await file.path())
      must(w * h <= 16_777_216 && h <= 16_384, `${w}×${h}`)
    })
  },

  async tc564() {
    await past()
    const { group, main } = kept(), a = await inside("alice", { h: 500 }), far = `T564 far (${once})`, open = () => a.go(`/groups/${group}/${main}`)
    const lit = (x) => x.evaluate((el) => new Promise((f) => {
      const t = performance.now(), look = () => (/is-lit|is-flash|is-hit|is-at/.test(el.className + el.firstElementChild?.className) || el.getAnimations({ subtree: true }).length ? f(true) : performance.now() - t > 3000 ? f(false) : requestAnimationFrame(look))
      look()
    }))
    await step("564, 6: what it answers is fetched, gone to and lit, however far up it is", a, async () => {
      await open()
      await msg(a, "Past 56 (").waitFor()
      const first = a.page.locator(".m[data-msg]:not(.is-own)", { hasText: "Past 1 (" }).first()
      await until("the first one is there", async () => (await log(a).evaluate((el) => (el.scrollTop = 0)), (await first.count()) > 0), 15_000)
      await tool(a, "Past 1 (", "Reply")
      await sends(a, far)
      await open()
      await msg(a, far).waitFor()
      await rest(500)
      await none(first)
      await msg(a, far).getByRole("button", { name: /Past 1 \(/ }).click()
      await first.waitFor({ timeout: 15_000 })
      must(await lit(first), "it is lit")
      await until("it is in sight", () => inSight(first))
    })
    await step("564, 7: while some are picked no message has its keys", a, async () => {
      await chat(a, "bob")
      const m = a.page.locator(".m[data-msg]").first()
      await m.waitFor()
      stage("say", "bob", "alice", `T564 other (${once})`)
      await msg(a, `T564 other (${once})`).waitFor()
      await tool(a, `T564 other (${once})`, "Select several")
      await msg(a, `T564 other (${once})`).hover()
      await rest(300)
      await none(a.page.locator(".m .tools").getByRole("button", { name: /^(Reply|Copy)$/ }))
      await a.page.keyboard.press("Escape")
    })
    await step("569, 9–11: 50 at most are counted; one far up is fetched; more than 100 characters are too many", a, async () => {
      await open()
      await box(a).waitFor()
      await seeks(a, "Past")
      await found(a, "50 / 50+")
      const field = seekbar(a).getByRole("textbox")
      await field.fill("Past medlar")
      await found(a, "1 / 1")
      await until("it is in sight", () => inSight(msg(a, "Past 3 (")))
      await field.fill("a".repeat(101))
      await found(a, "Too long")
      await a.page.keyboard.press("Escape")
    })
    const p = await inside("alice", hand), word = `pear${once}`
    await step("569, 12: on a phone it is looked for from their page", p, async () => {
      for (const x of ["First", "Second", "Third"]) stage("say", "bob", "alice", `${x} ${word}`)
      await chat(p, "bob")
      await p.key("View profile").click()
      await p.key("Search conversation").click()
      await seekbar(p).getByRole("textbox").fill(word)
      await found(p, "3 / 3")
      for (const x of ["The one before", "The one after"]) await whole(p, p.key(x))
      await flat(p)
    })
  },

  async tc570() {
    const a = await inside("alice"), p = await inside("alice", hand)
    stage("say", "bob", "alice", `T570 last (${once})`)
    const says = (words) => until(`"${words}" on bob's row`, async () => (await row(a, "bob").innerText()).replace(/\s+/g, " ").includes(words))
    await step("4: two lines of a draft stand on one", a, async () => {
      await chat(a, "bob")
      await box(a).click()
      await a.page.keyboard.type("T570 one")
      await a.page.keyboard.press("Shift+Enter")
      await a.page.keyboard.type("two")
      await leave(a)
      await says("Draft: T570 one two")
    })
    await step("5: nothing but spaces is no draft", a, async () => {
      await row(a, "bob").click()
      await box(a).fill("   ")
      await leave(a)
      await says(`T570 last (${once})`)
      must(!/Draft/.test(await row(a, "bob").innerText()), "no draft")
      await row(a, "bob").click()
      await box(a).fill("")
    })
    await step("6: on a phone its start is there, and the rest is cut", p, async () => {
      await chat(p, "bob")
      await box(p).fill("A long one that goes on for quite a while, longer than a line of the list is")
      await p.key("Back").click()
      await p.key(/bob.*Draft:\s*A long one/s).waitFor()
      await flat(p)
      await p.key(/bob.*Draft/s).click()
      await box(p).fill("")
    })
  },

  async tc571() {
    const a = await inside("alice"), p = await inside("alice", hand), z = await inside("alice", { ...night, ...zh, touch: true }), asked = [], all = finder(a).getByRole("option"), names = () => all.evaluateAll((l) => l.map((x) => x.innerText))
    for (const v of [a, p, z]) v.page.on("request", (r) => asked.push(decodeURIComponent(r.url()) + (r.postData() ?? "")))
    fakes("64800000-0000-0000-0000-000000648001", "t648-agy", "--tool", "antigravity")
    fakes("64800000-0000-0000-0000-000000648002", "t648-codex", "--tool", "codex")
    await until("both are there", () => api("alice", "GET", "/v1/agents").agents.filter((x) => x.title.startsWith("t648-") && x.online).length === 2, 20_000)
    await step("648, 1, 2: sessions stand under their folders, with the mark of their tool", a, async () => {
      await a.go("/sessions")
      await sees(a, "No folder")
      await unfold(a)
      const text = (await one(a, "region", "Sessions").innerText()).replace(/\s+/g, " "), under = (dir, ...titles) => titles.every((x) => {
        const i = text.lastIndexOf(x), dirs = ["No folder", "shop", "blog"].map((d) => [text.lastIndexOf(`${d} seed`, i), d]).sort((x, y) => y[0] - x[0])
        return i >= 0 && dirs[0][1] === dir
      })
      must(under("shop", "Checkout rewrite", "Faster first screen") && under("blog", "Release notes") && under("No folder", "t648-agy", "t648-codex"), text)
      for (const [title, tool] of [["t648-agy", "Antigravity CLI"], ["t648-codex", "Codex"]]) await a.page.locator(".ses", { hasText: title }).locator(`[title="${tool}"] img`).first().waitFor()
    })
    await step("648, 3: with something new, a folder comes first", a, async () => {
      const words = `T648 ready (${once})`, waiting = one(a, "radio", /^Waiting/), n = async () => Number((await waiting.innerText()).match(/\d+/)?.[0] ?? 0), was = await n()
      stage("reply", "Checkout rewrite", words)
      const line = a.page.locator(".ses", { hasText: "Checkout rewrite" }).first()
      await until("what it said, and that it is new", async () => (await line.innerText()).includes(words) && (await line.locator(".unread").innerText()) === "1", LATE)
      await until("shop is first", async () => (await one(a, "region", "Sessions").innerText()).match(/(No folder|shop|blog)\s+seed/)?.[1] === "shop")
      must((await n()) === was + 1, "one more waits")
      await line.click()
      await gone(line.locator(".unread"))
    })
    await step("648, 9: found by the tool in capitals, and by the computer", a, async () => {
      await finds(a, "CODEX")
      await until("only that one", async () => ((l) => l.some((x) => x.includes("t648-codex")) && !l.some((x) => x.includes("t648-agy")))(await names()))
      await finder(a).getByRole("combobox").fill("seed")
      await until("those on it", async () => (await names()).length >= 4)
      await finder(a).getByRole("combobox").fill(`plum${once}`)
      await sees(a, `No session, person or channel named “plum${once}”.`)
      await a.page.keyboard.press("Escape")
    })
    await step("571, 8: on a phone it is a page of its own", p, async () => {
      await p.go("/chats")
      await p.key("Search", true).click()
      const field = p.page.getByRole("combobox")
      await whole(p, field)
      await field.fill("bo")
      await p.page.getByRole("option").filter({ hasText: "bob" }).first().click()
      await at(p, new RegExp(`/chats/(\\d+|p${idOf("bob")})$`))
      await flat(p)
    })
    await step("648, 10: in Chinese and in the dark, too", z, async () => {
      await z.go("/sessions")
      await z.key("查找", true).click()
      const field = z.page.getByRole("combobox")
      must((await field.getAttribute("placeholder")) === "会话、成员、频道、项目", `it says what for: ${await field.getAttribute("placeholder")}`)
      await field.fill("agy")
      await z.page.getByRole("option", { name: /t648-agy/ }).first().waitFor()
      await flat(z)
      await clear(z)
    })
    await step("571, 7; 648, 11: nothing of what was typed goes out", a, () => must(asked.length && !asked.some((x) => /plum|CODEX|agy|[?&]q=/.test(x)), "no request has it"))
  },

  async tc730() {
    const { group, channel } = kept(), [id, code] = kept().bob, a = await inside("alice"), z = await inside("alice", zh), b = await inside("bob"), words = `T730 to all (${once})`
    const mark = (v, words, title) => msg(v, words).getByTitle(title), menu = (v) => v.page.getByRole("group", { name: /^(Who's read it|谁看过|.*看过.*)$/ }).last()
    const read = (words) => msg(a, words).getByRole("button", { name: "Read by" }), theirs = () => stage("hears", "bob", `claude-code:${code}`), said = async () => (await menu(a).innerText()).split("\n").map((x) => x.trim()).filter(Boolean)
    theirs()
    await step("730, 1: in a channel it goes from nobody to some of those who listen", a, async () => {
      await a.go(`/groups/${group}/${channel}`)
      await sends(a, words)
      await mark(a, words, /^[01] of 2 read$/).waitFor()
      await mark(a, words, "1 of 2 read").waitFor({ timeout: 30_000 })
    })
    await step("730, 3, 4: and to all of them, by itself", a, async () => {
      theirs()
      await mark(a, words, "Read by all").waitFor({ timeout: 15_000 })
      await read(words).click()
      await menu(a).getByText("Checkout rewrite").waitFor()
      const [head, ...who] = await said()
      must(head === "Read" && who.sort().join() === "Checkout rewrite,Payments API · bob", `the two, and nobody who hasn't: ${head}, ${who}`)
      await a.page.keyboard.press("Escape")
    })
    await step("730, 5: in Chinese", z, async () => {
      await z.go(`/groups/${group}/${channel}`)
      await mark(z, words, "全部已读").click()
      await msg(z, words).getByRole("group").getByText("已读").waitFor()
    })
    const one_ = `T731 to the session (${once})`
    await step("731, 4: what goes to someone's session is read by it alone", a, async () => {
      share("bob", "alice", "all")
      await chat(a, "bob")
      await a.key("To bob's inbox").click()
      await a.page.getByRole("group", { name: "To", exact: true }).getByRole("button", { name: /Payments API/ }).click()
      await sends(a, one_)
      await mark(a, one_, "0 of 1 read").waitFor()
      await read(one_).click()
      await until("only that one", async () => (await said()).join() === "Not yet,Payments API · bob")
      await a.page.keyboard.press("Escape")
    })
    await step("731, 5: once it took it, the mark says so by itself", a, async () => {
      theirs()
      await mark(a, one_, "Read by all").waitFor({ timeout: 15_000 })
    })
    await step("731, 6, 7: who read it can't be had, and then can", a, async () => {
      expects(a, /receipts/)
      await a.page.route(/\/v1\/messages\/\d+\/receipts/, (r) => r.abort())
      await read(one_).click()
      await menu(a).getByText("Check your connection").waitFor()
      await a.page.unrouteAll()
      await a.page.keyboard.press("Escape")
      await gone(menu(a))
      await read(one_).click()
      await menu(a).getByText("Payments API · bob").waitFor()
      must((await said())[0] === "Read", "under Read")
      await a.page.keyboard.press("Escape")
      await a.page.locator(".comp").getByRole("button", { name: /Payments API/ }).click()
      await a.page.getByRole("group", { name: "To", exact: true }).getByRole("button", { name: /bob's inbox/ }).click()
    })
  },

  async tc386() {
    const id = agent("Release notes"), a = await inside("alice"), p = await inside("alice", small), own = `Rel ${once}`, name = field(a, "Name"), save = a.sheet().getByRole("button", { name: "Save", exact: true })
    const opens$ = async () => {
      await one(a, "complementary", "Session details").getByRole("button", { name: "Rename", exact: true }).click()
      await name.waitFor()
    }
    await step("1: it says who sees the name, and has it in the box", a, async () => {
      await a.go(`/sessions/${id}`)
      await box(a).waitFor()
      if (!(await a.page.getByRole("complementary", { name: "Session details" }).count())) await a.key("Details", true).click()
      await opens$()
      must((await name.inputValue()) === "Release notes", "Release notes in the box")
      await sees(a, "Visible to all viewers")
      must(await save.isDisabled(), "nothing to save yet")
    })
    await step("2: 200 characters at most", a, async () => {
      await name.fill("n".repeat(201))
      must((await name.inputValue()).length === 200, "200 are kept")
    })
    await step("3: the new name is everywhere", a, async () => {
      share("alice", "bob", "all")
      await name.fill(own)
      await save.click()
      await a.page.locator(".bar").getByText(own, { exact: true }).first().waitFor()
      await a.page.locator(".ses", { hasText: own }).first().waitFor({ state: "attached" })
      must(api("bob", "GET", "/v1/contacts").contacts.find((x) => x.name === "alice").sessions.some((x) => x.title === own), "bob sees it")
    })
    await step("4, 5: emptied it has the tool's own title; and then its name again", a, async () => {
      await opens$()
      await name.fill("")
      await save.click()
      await until("another name", async () => !(await a.page.locator(".bar").first().innerText()).includes(own))
      await opens$()
      await name.fill("Release notes")
      await save.click()
      await a.page.locator(".bar").getByText("Release notes", { exact: true }).first().waitFor()
      must(session(id).title === "Release notes", "as it was")
    })
    await step("6: on a phone", p, async () => {
      await p.go(`/sessions/${id}`)
      await box(p).waitFor()
      await press(p, "More").click()
      await press(p, "Rename").click()
      await field(p, "Name").waitFor()
      await whole(p, field(p, "Name"))
      await whole(p, p.sheet().getByRole("button", { name: "Save", exact: true }))
      await flat(p)
    })
  },

  // ── What a page would miss, or lose ────────────────────────────────────────

  async missed() {
    const who = await person("miss"), it = await far(), v = await inside(who)
    await step("changed elsewhere before the page could be told, it shows once it can", v, async () => {
      it.live = 4000 * (process.env.PATIENCE ?? 1)
      await v.page.goto(`${it.url}/settings/account`)
      await v.sheet().getByText(named(who)).first().waitFor()
      await v.page.waitForLoadState("networkidle")
      must(!it.up, "it can't be told yet")
      api(who, "PATCH", "/v1/me", { name: `Renamed ${once}` })
      await until("it can be told", () => it.up, it.live)
      await v.sheet().getByText(`Renamed ${once}`).first().waitFor()
    })
  },
  // About three minutes: what is waited for takes that long.
  async slow() {
    const a = await inside("alice"), { agents } = kept(), id = agents["Release notes"], other = "Faster first screen", lists = /\/v1\/(conversations|agents|groups)(\?|$)/
    const ses = (name) => a.page.getByRole("region", { name: "Sessions", exact: true }).locator(".ses", { hasText: name }).first()
    /** How long an answer is on its way, as it was when it was asked for; and how many of one list were at a time, at most. */
    let ms = 0, most = 0, out = {}, held = false
    const holds = async (r) => {
      const its = out, at = new URL(r.request().url()).pathname
      most = Math.max(most, (its[at] = (its[at] ?? 0) + 1))
      const was = await r.fetch().catch(() => {})
      const end = Date.now() + ms
      while ((Date.now() < end || held) && its === out) await rest(50)
      its[at]--
      await (was ? r.fulfill({ response: was }) : r.abort()).catch(() => {})
    }
    await a.page.route(lists, holds)
    /** The page before is gone first, and what it asked for as it went is here: that isn't this one's. */
    const goes = async (to, wait) => (await a.page.goto("about:blank"), await rest(300), (ms = wait), (most = 0), (out = {}), await a.go(to))
    // With something unread it isn't folded away with the idle ones.
    stage("reply", other, `At first (${once})`)
    await step("1: lists that take 25 seconds are there once they came", a, async () => {
      await goes(`/sessions/${id}`, 25_000)
      await ses(other).waitFor({ timeout: 35_000 })
      await a.page.locator(".rail-l .rail-g").first().waitFor({ timeout: 5000 })
      must(most === 1, `one of each is on its way at a time: ${most}`)
    })
    await step("2: with a session open its own list goes on, though an answer takes longer than the 3 seconds between two", a, async () => {
      await goes(`/sessions/${id}`, 4000)
      await ses(other).waitFor({ timeout: 15_000 })
      stage("reply", other, `Slowly (${once})`)
      await until("it is there", async () => (await ses(other).innerText()).includes(`Slowly (${once})`), 15_000)
      must(most === 1, `one of each is on its way at a time: ${most}`)
    })
    await step("3: what I change isn't put back by a list that was asked for before the server had it", a, async () => {
      for (const who of ["carol", "bob"]) stage("say", who, "alice", `Slowly (${once})`)
      await goes("/chats", 1000)
      await row(a, "carol").waitFor()
      const first = async () => (await list(a).locator(".row").first().innerText()).includes("carol")
      must(!(await first()), "another one is on top")
      const pins = () => api("alice", "GET", "/v1/conversations").conversations.some((c) => c.pinned && c.peer?.id === idOf("carol"))
      const prefs = /\/v1\/conversations\/\d+\/prefs$/, late = async (r) => (await rest(5000), await r.continue())
      await a.page.route(prefs, late)
      await does(a, "carol", "Pin")
      await until("carol is on top", first)
      stage("say", "bob", "alice", `Meanwhile (${once})`)
      for (const end = Date.now() + 9000; Date.now() < end; await rest(50)) must(await first(), "and stays there")
      must(pins(), "the server has it")
      await a.page.unroute(prefs, late)
      await until("what was said meanwhile is there", async () => (await row(a, "bob").innerText()).includes(`Meanwhile (${once})`))
      await does(a, "carol", "Unpin")
      await until("no more", async () => !(await first()) && !pins())
    })
    await step("4: with no answer for 30 seconds it says so, until it is tried again", a, async () => {
      await goes("/sessions", 90_000)
      const says = a.page.getByRole("region", { name: "Sessions", exact: true }).getByText("Check your connection")
      await says.waitFor({ timeout: 35_000 })
      for (const end = Date.now() + 12_000; Date.now() < end; await rest(100)) must(await says.isVisible(), "it goes on saying so")
      ms = 0
      await a.key("Retry", true).click()
      await ses(other).waitFor({ timeout: 5000 })
    })
    await step("5: while a chat goes on and is read, what is said in others still shows", a, async () => {
      ms = 0
      await chat(a, "bob")
      ms = 3000
      stage("say", "carol", "alice", `In between (${once})`)
      const there = async () => (await row(a, "carol").count()) > 0 && (await row(a, "carol").innerText()).includes(`In between (${once})`)
      for (let i = 0; !(await there()); i++) {
        must(i < 14, "it shows before the other one is quiet")
        stage("say", "bob", "alice", `On and on ${i} (${once})`)
        await rest(700)
      }
    })
    await step("6: what a session is doing isn't put back by a list that was asked for before", a, async () => {
      const it = going("there"), first = `ls ${once}`, on = a.page.locator(".ses.is-on"), waits = async () => (await on.innerText()).includes("Action needed on computer")
      ms = 0
      it.tell(`ask ${first}`)
      let its
      await until("it is heard of", () => (its = api("alice", "GET", "/v1/asks").asks.find((x) => x.content.command === first)?.agent_id))
      it.tell("let go")
      it.tell("on")
      await goes(`/sessions/${its}`, 1000)
      await on.waitFor({ timeout: 15_000 })
      await until("no list is on its way", () => !out["/v1/agents"], 15_000)
      held = true
      await until("one is asked for", () => out["/v1/agents"] > 0, 15_000)
      must(!(await waits()), "it is busy")
      it.tell("stop")
      await until("it says that it waits", waits, 15_000)
      held = false
      for (const end = Date.now() + 4000; Date.now() < end; await rest(50)) must(await waits(), "and goes on saying so")
      it.stop()
    })
    await step("7: a page that can't even learn who I am says so as soon, too", a, async () => {
      const me = /\/v1\/me$/, never = () => {}
      await a.page.route(me, never)
      await goes("/sessions", 0)
      await a.page.getByText("Check your connection").waitFor({ timeout: 35_000 })
      await a.page.unroute(me, never)
      await a.key("Retry", true).click()
      await ses(other).waitFor({ timeout: 5000 })
    })
    await step("8: one lost at once as the page opens is asked for again before it says so", a, async () => {
      const me = /\/v1\/me$/, says = a.page.getByText("Server unavailable. Retry later.")
      let n = 0
      await a.page.route(me, (r) => (n++ ? r.continue() : r.fulfill({ status: 502, contentType: "text/html", body: "<h1>502 Bad Gateway</h1>" })))
      await goes("/sessions", 0)
      await ses(other).or(says).first().waitFor({ timeout: 10_000 })
      must(!(await says.count()) && n > 1, `asked ${n} times`)
      await a.page.unroute(me)
    })
    await step("9: shown again, the page doesn't wait for what it asked for before it was hidden", a, async () => {
      const shown = (on) => a.page.evaluate((on) => (Object.defineProperty(document, "hidden", { configurable: true, get: () => !on }), Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (on ? "visible" : "hidden") }), document.dispatchEvent(new Event("visibilitychange"))), on)
      await goes("/sessions", 0)
      await ses(other).waitFor()
      await until("no list is on its way", () => !out["/v1/agents"], 15_000)
      held = true
      await until("one is asked for", () => out["/v1/agents"] === 1, 15_000)
      await shown(false)
      await rest(500)
      await shown(true)
      await until("it is asked for again", () => out["/v1/agents"] === 2, 2000)
      held = false
    })
    await step("10: a contact who changes again and again leaves the other lists room: one of each is on its way at a time", a, async () => {
      const others = /\/v1\/(me|blocks|contacts|requests|asks|programs)(\?|$)/, one = a.page.getByText(`bob ${once}`, { exact: true }).first()
      await a.page.route(others, holds)
      await goes("/contacts", 0)
      await a.page.getByText("bob", { exact: true }).first().waitFor()
      await rest(2000)
      most = 0
      ms = 4000
      for (let i = 0; i < 4; i++) api("bob", "PATCH", "/v1/me", { name: i % 2 ? "bob" : `bob ${i}` }), await rest(800)
      api("bob", "PATCH", "/v1/me", { name: `bob ${once}` })
      await one.waitFor({ timeout: 15_000 })
      api("bob", "PATCH", "/v1/me", { name: "bob" })
      await gone(one, 15_000)
      must(most === 1, `one of each is on its way at a time: ${most}`)
      await a.page.unroute(others, holds)
    })
    await step("11: what is asked for and cut off on its way, or answered by what stands in front of the server, is asked for once more; no better then, it says so", a, async () => {
      const pages = /\/v1\/conversations\/\d+\/messages(\?|$)/, older = a.page.getByText("Tap to reload history")
      const up = () => log(a).evaluate((el) => (el.scrollTop = 0))
      let n = 0, bad = 1, how
      // There is a page before the first, whatever has been said.
      await a.page.route(pages, async (r) => {
        if (r.request().url().includes("before=")) return ++n > bad ? r.continue() : how(r)
        const was = await r.fetch()
        await r.fulfill({ response: was, json: { ...(await was.json()), has_more: true } })
      })
      for (how of [(r) => r.abort("connectionreset"), (r) => r.fulfill({ status: 502, contentType: "text/html", body: "<h1>502 Bad Gateway</h1>" })]) {
        for (bad of [1, 9]) {
          n = 0
          await goes("/chats", 0)
          await chat(a, "bob")
          await until("it is asked for", async () => n || (await up()))
          await until("and once more", () => n > 1)
          if (bad === 9) await older.waitFor()
          await rest(1500)
          must(n === 2 && !!(await older.count()) === (bad === 9), `asked ${n} times`)
        }
      }
      await a.page.unroute(pages)
    })
    await step("12: with every third thing answered by what stands in front of the server, it doesn't ask without end", a, async () => {
      await goes("/chats", 0)
      await until("they are there", () => row(a, "bob").isVisible())
      const all = /\/v1\//
      let n = 0
      await a.page.route(all, (r) => (++n % 3 ? r.fallback() : r.fulfill({ status: 502, contentType: "text/html", body: "<h1>502 Bad Gateway</h1>" })))
      await rest(20_000)
      must(n < 150, `asked ${n} times in 20 seconds`)
      await a.page.unroute(all)
      stage("say", "bob", "alice", `Well again (${once})`)
      await row(a, "bob").getByText(`Well again (${once})`).waitFor({ timeout: 15_000 })
    })
  },
  async plugged() {
    const a = await inside("alice"), says = (words) => a.sheet().getByRole("status").getByText(words).waitFor({ timeout: 10_000 })
    try {
      await step("a computer with no tool connected says that, not that opening sessions is off there", a, async () => {
        stage("plugged", "off")
        await a.go("/sessions")
        await a.page.getByRole("button", { name: "New session", exact: true }).first().click()
        await a.sheet().getByRole("radio", { name: "seed", exact: true }).click()
        await says("No compatible tools installed")
        await a.snap("no-tool")
      })
      await step("with one connected it says that it is off, and once it is on a session can be opened", a, async () => {
        stage("plugged", "off", "claude-code")
        await says("Enable mobile session creation on desktop")
        stage("plugged", "on", "claude-code")
        await a.sheet().getByRole("radio", { name: "Claude Code", exact: true }).waitFor()
        await says("Asks before it changes")
      })
    } finally {
      stage("plugged", "on", "claude-code")
    }
  },
  async alone() {
    const a = await inside("alice"), { agents } = kept(), old = "2026-01-02T03:04:05Z"
    /** Sessions that idle, by the folder they are in; they come with my own. */
    let folders = { one: ["Lonely"], shut: ["Closed"], two: ["First", "Second"] }
    const ids = {}, name = (x) => `${x} ${once}`
    await a.page.route(/\/v1\/agents(\?|$)/, async (r) => {
      const was = await r.fetch(), body = await was.json()
      for (const [folder, titles] of Object.entries(folders))
        for (const title of titles) body.agents.push({ ...body.agents[0], id: (ids[title] ??= crypto.randomUUID()), session_id: ids[title], title: name(title), project: { key: `alone/${folder}`, name: folder }, state: title === "Closed" ? null : "idle", online: title !== "Closed", unread: 0, last_message_at: old, state_at: old, last_online_at: old, last_message: null })
      await r.fulfill({ response: was, json: body })
    })
    const folder = (x) => a.page.locator(".proj", { has: a.page.locator(".proj-t b").getByText(x, { exact: true }) }), idle = (x) => folder(x).getByRole("button", { name: /more( idle)?$/ })
    const listed = (x, title) => folder(x).locator(".ses:visible", { hasText: name(title) }), folded = (x, n) => idle(x).getByText(`${n} more idle`).waitFor({ timeout: 15_000 })
    await step("the only session of a folder is listed, though it idles or is closed; two are one line", a, async () => {
      await a.go(`/sessions/${agents["Release notes"]}`)
      await listed("one", "Lonely").waitFor()
      await listed("shut", "Closed").waitFor()
      await folded("two", 2)
      await none(idle("one")), await none(idle("shut"))
      await none(listed("two", "First"))
    })
    await step("another one comes: the first stays, also when something is said elsewhere", a, async () => {
      folders = { ...folders, one: ["Lonely", "Later"] }
      await folded("one", 1)
      must(await listed("one", "Lonely").count(), "it stays")
      stage("reply", "Faster first screen", `Elsewhere (${once})`)
      await a.page.locator(".ses", { hasText: `Elsewhere (${once})` }).first().waitFor({ timeout: 15_000 })
      must((await listed("one", "Lonely").count()) && !(await listed("one", "Later").count()), "and still does")
    })
    await step("the other one goes: the one that was folded shows", a, async () => {
      folders = { ...folders, two: ["Second"] }
      await listed("two", "Second").waitFor({ timeout: 15_000 })
      await gone(idle("two"))
    })
    await step("looked at again, they are counted anew", a, async () => {
      folders = { ...folders, two: ["First", "Second"] }
      await folded("two", 1)
      await one(a, "radio", /^Busy/).click()
      await one(a, "radio", /^All/).click()
      await folded("two", 2)
      await folded("one", 2)
    })
  },
  async hid() {
    const who = await person("hid"), pal = await person("pal")
    friends(who, pal)
    stage("say", pal, String(idOf(who)), "Hello")
    const chats = () => api(who, "GET", "/v1/conversations").conversations.find((c) => c.peer?.id === idOf(pal)), id = chats().id
    const says = (words) => stage("say", pal, String(idOf(who)), `${words} (${once})`), text = (v, words) => v.page.getByRole("log").getByText(`${words} (${once})`)
    /** It stays so for longer than the time in which an opened chat counts what is unread in it. */
    const unread = async (n) => {
      for (const end = Date.now() + 6000; Date.now() < end; await rest(500)) must(chats().unread === n, `${n} unread: ${chats().unread}`)
    }
    const read = () => until("it is read", () => chats().unread === 0), line = (v) => v.page.locator(".news").getByText("2 new messages")
    const p = await inside(who, hand)
    await step("on a phone, what comes while another page is over the chat isn't read until that is gone", p, async () => {
      await p.go(`/chats/${id}`)
      await read()
      await p.key("View profile").click()
      await at(p, /\/who$/)
      says("Behind the page")
      await unread(1)
      await p.page.goBack()
      await text(p, "Behind the page").waitFor()
      await read()
    })
    await step("opened with a page over it from the start, the chat still says from where on it is new", p, async () => {
      await p.go("/contacts")
      says("First"), says("Second")
      await p.go(`/chats/${id}/who`)
      await unread(2)
      await p.page.locator(".layer.is-top").getByRole("button", { name: "Back" }).click()
      await line(p).waitFor()
      await read()
    })
    await step("nor is it while the whole screen is for finding something", p, async () => {
      await p.go("/chats")
      await p.go(`/chats/${id}`)
      await read()
      await p.page.keyboard.press("Meta+k")
      await p.page.getByRole("combobox").waitFor()
      says("Behind the finding")
      await unread(1)
      await p.page.keyboard.press("Escape")
      await text(p, "Behind the finding").waitFor()
      await read()
    })
    // It would read what comes now.
    await p.go("/contacts")
    const v = await inside(who)
    await step("nor while a picture is over all of the window, and the line over what was new stays", v, async () => {
      await v.go(`/chats/${id}`)
      await attach(v, file(`hid-${once}.png`, await picture(v, "#4a7")))
      await v.key("Send").click()
      const look = v.page.getByRole("log").getByRole("button", { name: `hid-${once}.png` }).last()
      await look.waitFor()
      await v.go("/contacts")
      says("Before the picture"), says("And another")
      await v.go(`/chats/${id}`)
      await line(v).waitFor()
      await read()
      await look.click()
      await v.page.locator(".look").waitFor()
      says("Behind the picture")
      await unread(1)
      await v.page.keyboard.press("Escape")
      await text(v, "Behind the picture").waitFor()
      await read()
      await line(v).waitFor()
    })
    await step("a chat opened in another tab says from where on it is new once that tab is looked at", v, async () => {
      await v.go("/contacts")
      says("Third"), says("Fourth")
      await v.page.addInitScript(() => Object.defineProperty(document, "hidden", { configurable: true, get: () => !window.seen }))
      await v.go(`/chats/${id}`)
      await unread(2)
      await v.page.evaluate(() => ((window.seen = true), document.dispatchEvent(new Event("visibilitychange"))))
      await line(v).waitFor()
      await read()
    })
  },
  async lost() {
    const who = await person("lost"), [c, d] = ["Cello", "Drum"].map((x) => group(who, `${x} ${once}`)), it = await far()
    const v = await inside(who), p = await inside(who, hand), mine = () => api(who, "GET", "/v1/groups").groups
    const down = () => v.page.locator(".rail-l .rail-g").evaluateAll((l) => l.map((e) => e.ariaLabel.split(" ")[0]).join())
    await step("a switch turned stays so, though the page is closed at once", p, async () => {
      await p.page.goto(`${it.url}/groups/${c.id}/settings`)
      const muted = (checked) => p.page.getByRole("switch", { name: "Mute group", checked })
      await muted(false).waitFor()
      it.writes = 1500
      await muted(false).click()
      await muted(true).waitFor()
      must(!mine().find((g) => g.id === c.id).muted, "the server doesn't have it yet")
      await p.page.close()
      await until("the server has it", () => mine().find((g) => g.id === c.id).muted)
    })
    await step("the order I put my groups in is kept, though the page is opened again at once", v, async () => {
      it.writes = 0
      await v.page.goto(`${it.url}/groups/${c.id}`)
      await until("both are there", async () => (await down()) === "Cello,Drum")
      await v.page.waitForLoadState("networkidle")
      it.writes = 1500
      await v.page.locator(`.rail-l .rail-g[aria-label^="${c.name}"]`).focus()
      await v.page.keyboard.press("Alt+ArrowDown")
      await until("it went down", async () => (await down()) === "Drum,Cello")
      must(mine()[0].name === c.name, "the server doesn't have it yet")
      await v.page.reload()
      await until("the server has it", () => mine()[0].name === d.name)
      await until("so has the page", async () => (await down()) === "Drum,Cello")
    })
  },
  async over() {
    const who = await person("over"), g = group(who, `Drum ${once}`), v = await inside(who)
    await step("a chat drawn late takes no focus from the settings that are open over it", v, async () => {
      let come
      const held = new Promise((done) => (come = done))
      await v.page.route("**/groups/*/channels", async (r) => (await held, r.continue()))
      await v.go(`/groups/${g.id}/settings/profile`)
      const key = press(v, "Dissolve group…"), box = v.page.getByPlaceholder("Message # General")
      await key.focus()
      must(!(await box.count()), "the chat isn't there yet")
      come()
      await box.waitFor()
      await rest(300)
      must((await v.page.evaluate(() => document.activeElement.textContent)) === "Dissolve group…", "it stays where it was")
    })
  },

  // ── What a topic is called, and what a session is doing ────────────────────

  async named() {
    const { group, channel } = kept(), a = await inside("alice"), said = "Fix the login page, then ship it", name = "Fix the login page"
    await step("TC-CHANNEL-028, 1–7: a name is the first short sentence, and never half a word", a, async () => {
      await a.go("/sessions")
      await a.key("Jump to").waitFor()
      const url = "https://example.com/orders/2026/12/24/refunds/list?page=2&n=10", want = [
        ["登录页改一下,按钮太小".replace(",", "，"), "登录页改一下"], ["把版本升到 2.0.1 再发", "把版本升到 2.0.1 再发"], [said, name], ["Look into why the build keeps failing", "Look into why the build keeps"],
        ["把首页最上面那张图换成新的并且检查一下手机上的样子", "把首页最上面那张图换成新的并且检"], ["看一下这个报错\nError: timeout after 30000 ms", "看一下这个报错"], [url, url.slice(0, 32)], ["迁移 migration_0042_add_index_on_orders", "迁移"], ["修复：支付回调重试", "修复：支付回调重试"],
      ]
      const got = await a.page.evaluate(async (all) => ((m) => all.map((x) => m.titleFrom(x)))(await import("/src/data/store.ts")), want.map((x) => x[0]))
      want.forEach(([x, y], i) => must(got[i] === y, `${x} is called ${y}, not ${got[i]}`))
    })
    await step("TC-CHANNEL-028, 3: a topic is", a, async () => {
      await a.go(`/groups/${group}/${channel}`)
      await sends(a, `T028 (${once})`)
      await tool(a, `T028 (${once})`, "Open topic")
      const side = a.page.getByRole("complementary").last()
      await side.getByRole("combobox").fill(said)
      await a.page.keyboard.press("Enter")
      await side.getByRole("log").getByText(said).waitFor()
      await a.page.getByRole("complementary", { name: "Topic" }).locator(".bar b", { hasText: new RegExp(`^${name}$`) }).waitFor()
    })
    await step("TC-CHANNEL-028, 8: and so are a huddle and a session that is started here", a, async () => {
      await a.go("/chats")
      await a.key("Jump to").waitFor()
      await a.page.keyboard.press("Meta+k")
      await a.page.getByRole("option", { name: "New huddle" }).click()
      await a.sheet().getByLabel("First message").fill(said)
      await a.sheet().getByRole("radio", { name: /^People/ }).click()
      await a.sheet().getByRole("checkbox", { name: "bob", exact: false }).last().click()
      await a.key("Start huddle").click()
      await a.page.getByRole("log").getByText(said).waitFor()
      must((await a.page.locator(".chat .bar b").first().innerText()) === name, "the huddle's name")
      await a.go("/sessions")
      await a.key("New").click()
      await a.says("Task description", said)
      await a.sheet().getByRole("radio", { name: /shop$/ }).last().click()
      await a.key("Other").click()
      await a.sheet().getByRole("button", { name: /^new/ }).first().click()
      await a.key("Start").click()
      await sees(a, "Waiting for an OK on seed")
      must((await a.page.locator(".chat .bar b").first().innerText()) === name, "the session's name")
      await a.key("Stop waiting").click()
      await sees(a, "Canceled")
    })
  },

  async links() {
    const g = group("alice", `Links ${once}`, ["bob"]), a = await inside("alice"), b = await inside("bob"), v = await visit("nobody"), page = `/groups/${g.id}/invite`
    const makes = (x) => x.page.locator("[data-mklink]"), all = (x) => x.page.locator(".inv-l"), url = async (x, note) => (await all(x).filter({ hasText: note }).getByText(/\/i\//).first().innerText()).trim()
    const make = async (x, note) => {
      if (note) {
        await press(x, "Add note").click()
        await field(x, "Add note").fill(note)
      }
      await x.key(/^Make an invite link/).click()
      await gone(makes(x))
    }
    let was = ""
    await step("TC-CHANNEL-029, 1, 2: who made a link can make no second one, others can", a, async () => {
      await b.go(page)
      await make(b)
      await until("one link", async () => (await all(b).count()) === 1)
      await a.go(page)
      await makes(a).waitFor()
      must((await all(a).count()) === 1, "that of bob")
    })
    await step("TC-CHANNEL-029, 3, 4: the owner sees both, a member only their own", a, async () => {
      await make(a, "周五前进来就行")
      await until("two links", async () => (await all(a).count()) === 2)
      was = await url(a, "周五前进来就行")
      await b.go(page)
      await all(b).first().waitFor()
      await rest(500)
      must((await all(b).count()) === 1 && !(await all(b).first().innerText()).includes("周五"), "only that of bob")
    })
    await step("TC-CHANNEL-029, 5, 6: turned off, another one can be made, and the one before no longer works", a, async () => {
      await all(a).filter({ hasText: "周五前进来就行" }).getByRole("button", { name: "Turn off", exact: true }).click()
      await a.page.locator(".inv-l .ask").getByRole("button", { name: "Turn off", exact: true }).click()
      await makes(a).waitFor()
      await until("that of bob is left", async () => (await all(a).count()) === 1)
      await make(a, "下周一再来")
      const now = await url(a, "下周一再来")
      must(now !== was && !(await a.page.getByText("周五前进来就行").count()), `another address: ${now}`)
      expects(v, /\/v1\/links\//)
      await v.go(`/i/${was.split("/i/")[1]}`)
      await sees(v, "Invalid invite")
    })
    await step("TC-CHANNEL-029, 7: who asks the server itself gets as many as they ask for", a, async () => {
      for (let i = 0; i < 2; i++) must(api("alice", "POST", `/v1/groups/${g.id}/links`, {}).link.url, "a link")
      must(api("alice", "GET", `/v1/groups/${g.id}/links`).links.length === 4, "all of them are there")
    })
  },

  async doing() {
    const a = await inside("alice"), z = await inside("alice", zh), p = await inside("alice", { ...hand, dark: true }), id = agent("Release notes"), at_ = new Date().toISOString(), line = (v) => v.page.locator(".ses", { hasText: "Release notes" }).filter({ visible: true }).first()
    let its = {}
    // What each state looks like: the server's own part of it is in TC-ACTIVITY-001 to 006.
    for (const v of [a, z, p]) {
      await v.page.route(/\/v1\/agents$/, async (route) => {
        const r = await route.fetch(), body = await r.json()
        const { computer, ...x } = its
        await route.fulfill({ response: r, json: { agents: body.agents.map((y) => (y.id === id ? { ...y, state: undefined, doing: undefined, stuck_on: undefined, state_at: at_, wake: null, ...x } : y)) } })
      })
      await v.page.route(/\/v1\/devices$/, async (route) => {
        const r = await route.fetch(), body = await r.json()
        await route.fulfill({ response: r, json: { devices: body.devices.map((y) => (its.computer === undefined ? y : { ...y, online: its.computer })) } })
      })
    }
    const shows = async (v, now, ...words) => {
      its = now
      await v.go(`/sessions/${id}`)
      for (const x of words) await v.page.locator(".chat, .phone").last().getByText(x).last().waitFor()
    }
    const details = async (words) => {
      const info = one(a, "complementary", "Session details")
      if (!(await info.count())) await a.key("Details", true).click()
      await info.getByText(words).first().waitFor()
    }
    await step("1: what it works on stands under the last message and in its details", a, async () => {
      await a.go(`/sessions/${id}`)
      await box(a).waitFor()
      await sends(a, `T doing (${once})`)
      for (const [about, text, words] of [["command", "pnpm test", "Running pnpm test"], ["edit", "app/src/App.tsx", "Changing app/src/App.tsx"], ["read", "README.md", "Reading README.md"], ["search", "refund", "Looking for refund"], ["other", "WebFetch", "Using WebFetch"], ["command", undefined, "Running a command"]]) {
        await shows(a, { state: "busy", doing: { about, text } }, words)
        await details(words)
      }
      await shows(a, { state: "busy" }, "Busy now")
      await a.snap("doing-busy")
    })
    await step("2: busy, it is among those that are, with its dots", a, async () => {
      await a.key(/^Busy/).or(one(a, "radio", /^Busy/)).first().click()
      await line(a).waitFor()
      must((await a.page.locator(".chat .bar .tile, .chat .bar [class*=busy]").count()) > 0, "its picture says so")
    })
    await step("3: it is opening", a, () => shows(a, { state: "opening" }, "Opening on seed"))
    await step("4: stuck, it says where to go for it", a, async () => {
      await shows(a, { state: "stuck", stuck_on: "other" }, "Action needed on computer", "Go to seed and answer it, then it goes on.")
      await shows(a, { state: "stuck", stuck_on: "login" }, "Action needed on computer", "Go to seed and sign in to Claude Code again, then it goes on.")
      await until("in the list, too", async () => (await line(a).innerText()).includes("Sign in again on your computer"))
      await a.snap("doing-stuck")
    })
    await step("5: closed, it says whether a message opens it", a, async () => {
      await shows(a, { online: false, wakeable: true, computer: true }, "Closed", "Send to reopen")
      await details("Closed")
      await shows(a, { online: false, wakeable: false, computer: true }, "Closed", "Queued until reopened")
    })
    await step("6: it couldn't be opened, and why", a, () => shows(a, { online: false, wake: { state: "failed", detail: "The folder isn't there any more.", at: at_ } }, "Couldn't open it on seed", /What you say now is kept, and it gets it once it's open again\./))
    await step("7: its computer can't be reached", a, async () => {
      await shows(a, { online: false, wakeable: false, computer: false, last_online_at: new Date(Date.now() - 3_600_000).toISOString() }, "seed can't be reached", /Last online .*as soon as it's back/)
      await details(/^Seen /)
      await a.snap("doing-lost")
    })
    await step("8: idle, there is nothing under the last message", a, async () => {
      await shows(a, {})
      await box(a).waitFor()
      await rest(500)
      must(!(await a.page.locator(".chat").last().getByText(/Busy now|It's closed|can't be reached|Waiting for you/).count()), "nothing")
    })
    await step("9: in Chinese", z, async () => {
      await shows(z, { state: "busy", doing: { about: "command", text: "pnpm test" } }, "正在跑 pnpm test")
      await shows(z, { state: "stuck", stuck_on: "other" }, "请在电脑上处理")
      await clear(z)
    })
    await step("10: on a phone in the dark it can all be read", p, async () => {
      await shows(p, { state: "stuck", stuck_on: "login" }, "Action needed on computer")
      await flat(p)
      await clear(p)
      await shows(p, { state: "busy", doing: { about: "command", text: "cargo test --workspace --all-features -- --nocapture some::very::long::path" } }, /^Running cargo test/)
      await flat(p)
    })
  },

  async there() {
    const a = await inside("alice"), p = await inside("alice", { ...hand, ...zh, dark: true }), it = going("there"), both = [a, p]
    const card = (v) => v.page.locator(".nod.is-warning").filter({ visible: true }), done = (v, words) => v.page.locator(".nod.is-done", { hasText: words }).filter({ visible: true }).last().waitFor()
    const waits = (v) => v.page.locator(".thread").filter({ visible: true }).getByText(/^(Waiting for you at the computer|在电脑上等你)$/), row = a.page.locator(".ses.is-on")
    const asks = async (command) => {
      it.tell(`ask ${command}`)
      await a.key("Allow", true).or(a.key("Show all", true)).first().waitFor()
      if (await a.key("Show all", true).count()) await a.key("Show all", true).click()
    }
    const allows = async (command) => {
      await asks(command)
      await a.key("Allow", true).click()
      await it.said(`${command} {'behavior': 'allow'`)
      await done(a, `You allowed: ${command.slice(0, 20)}`)
      await done(p, `你同意了：${command.slice(0, 20)}`)
      for (const v of both) await none(card(v))
    }
    const stops = async () => {
      it.tell("stop")
      for (const v of both) await card(v).waitFor({ timeout: LATE })
    }
    const on = async () => {
      it.tell("on")
      for (const v of both) await gone(card(v), LATE)
    }
    // Its session is there once it asked something; one of another run may be, too.
    const first = `echo ${once}`
    let id
    it.tell(`ask ${first}`)
    await until("it is heard of", () => (id = api("alice", "GET", "/v1/asks").asks.find((x) => x.content.command === first)?.agent_id))
    for (const v of both) await v.go(`/sessions/${id}`)
    await a.key("Deny").click()
    await it.said(`${first} {'behavior': 'deny'`)
    it.tell("on")
    await sends(a, `T there (${once})`)
    await step("TC-ASK-020, 1: allowed here, and it asks again in its own window: both pages say to go there", a, async () => {
      await allows("date > a.txt")
      await stops()
      for (const [v, ...words] of [[a, "Approve on computer", "Original window only"], [p, "请在电脑上审批", "仅限原窗口"]]) {
        for (const x of [...words, "date > a.txt"]) await card(v).getByText(x, { exact: true }).waitFor()
        await none(card(v).getByRole("button"))
        must((await card(v).count()) === 1, "one of it")
        // In place of the line, which fades out.
        await gone(v.page.locator(".nod.is-done", { hasText: "date > a.txt" }).filter({ visible: true }))
      }
      await a.snap("there")
      await p.snap("there-phone")
      await flat(p)
    })
    await step("TC-ASK-020, 2: that it waits is said once in the chat, and in the list as before", a, async () => {
      for (const v of both) await none(waits(v))
      must((await row.innerText()).includes("Action needed on computer"), "the list says it")
    })
    await step("TC-ASK-020, 3: answered at the computer, it is a line again", a, async () => {
      await on()
      await done(a, "You allowed: date > a.txt")
      await done(p, "你同意了：date > a.txt")
    })
    await step("TC-ASK-020, 2: a long one still opens; as it comes nothing jumps, and I go on typing", a, async () => {
      const last = "t49.test.ts"
      await allows(`pnpm vitest run ${Array.from({ length: 40 }, (_, i) => `t${i + 10}.test.ts`).join(" ")} ${"--reporter=verbose ".repeat(30)}`.trim())
      await box(a).fill("Half a")
      await box(a).press("End")
      await a.page.evaluate(() => {
        window.film = []
        window.slid = false
        const line = [...document.querySelectorAll(".thread .m[data-msg]")].at(-1), look = () => (window.film.push(line.getBoundingClientRect().top), (window.slid ||= line.getAnimations().length > 0), (window.filming = requestAnimationFrame(look)))
        look()
      })
      await stops()
      await still(a)
      await rest(500)
      const [film, slid] = await a.page.evaluate(() => (cancelAnimationFrame(window.filming), [window.film, window.slid]))
      must(slid && film.at(-1) - film[0] < -60 && film.every((y, i) => !i || y - film[i - 1] <= 1.5), `what is over it goes up all the way: ${[...new Set(film.map(Math.round))]}`)
      await a.page.keyboard.type(" word")
      must((await box(a).inputValue()) === "Half a word", "the words go on where they were")
      await box(a).fill("")
      for (const [v, all, less] of [[a, "Show all", "Show less"], [p, "展开全部", "收起"]]) {
        await card(v).getByRole("button", { name: all }).click()
        await card(v).getByRole("button", { name: less }).waitFor()
        must((await card(v).getByRole("button").count()) === 1 && (await card(v).locator("pre").innerText()).includes(last), "all of it, and no other key")
      }
      await on()
    })
    await step("TC-ASK-020, 4: nobody answered and its tool asks there: the same card, then the line again", a, async () => {
      await asks("date > b.txt")
      it.tell("let go")
      await done(a, "Nobody answered in time: date > b.txt")
      await done(p, "没等到回答：date > b.txt")
      await stops()
      for (const v of both) await card(v).getByText("date > b.txt").waitFor(), await none(waits(v))
      await on()
      await done(a, "Nobody answered in time: date > b.txt")
    })
    await step("TC-ASK-020, 5: this one was taken; stopped later for something else, it says so below", a, async () => {
      await allows("make")
      it.tell("on")
      await rest(5500)
      it.tell("stop")
      for (const v of both) await waits(v).waitFor({ timeout: LATE }), await none(card(v))
      it.tell("on")
      for (const v of both) await gone(waits(v), LATE)
    })
    await step("TC-ASK-020, 6: not allowed, it waits for something else", a, async () => {
      await asks("rm -rf dist")
      await a.key("Deny").click()
      await it.said("rm -rf dist {'behavior': 'deny'")
      it.tell("stop")
      for (const v of both) await waits(v).waitFor({ timeout: LATE }), await none(card(v))
      it.tell("on")
      await gone(waits(a), LATE)
    })
  },

  // ── Walked through, with a picture of each step ────────────────────────────

  async walks() {
    const a = await inside("alice", { w: 1440, h: 900 })
    const snap = (v, key) => v.snap(key.replace("/", "-"))
    await step("TC-164: a message to one of my sessions, and its answer", a, async () => {
      await a.go("/sessions")
      await sees(a, "shop")
      await unfold(a)
      const line = a.page.locator(".ses", { hasText: "Checkout rewrite" }).filter({ visible: true }).first(), asked = `Status of the customer_id switch? (${once})`, told = `412 tests pass. Open the PR? (${once})`
      await line.waitFor()
      await snap(a, "FLOW-WEB-SEND/S1")
      await line.click()
      await box(a).waitFor()
      await snap(a, "FLOW-WEB-SEND/S2")
      await box(a).fill(asked)
      await snap(a, "FLOW-WEB-SEND/S3")
      await box(a).press("Enter")
      await stored(a, asked).waitFor()
      await snap(a, "FLOW-WEB-SEND/S4")
      let heard = ""
      await until("the session gets it", () => (heard = fs.readFileSync(`${L}/h/heard`, "utf8").trim().split("\n").at(-1)).includes(asked), 20_000)
      must(JSON.parse(heard).text.includes('from-name="alice · Web"'), `whose it is: ${heard}`)
      stage("reply", "Checkout rewrite", told)
      await msg(a, told).waitFor({ timeout: LATE })
      await snap(a, "FLOW-WEB-SEND/S9")
    })
    await step("TC-165: a message to a contact", a, async () => {
      share("bob", "alice", "all")
      stage("say", "bob", "alice", `Lunch at 12:30? Then we ship v2.3. (${once})`)
      await rail(a, /Chats$/).click()
      await row(a, "bob").click()
      await a.key("To bob's inbox").waitFor()
      await snap(a, "FLOW-WEB-CHAT/S1")
      await a.key("To bob's inbox").click()
      const to = a.page.getByRole("group", { name: "To", exact: true })
      await to.getByRole("button", { name: /Payments API/ }).waitFor()
      await snap(a, "FLOW-WEB-CHAT/S2")
      await to.getByRole("button", { name: /bob's inbox/ }).click()
      const words = `Lunch is fine. Ship v2.3 after 13:00. (${once})`
      await box(a).fill(words)
      await snap(a, "FLOW-WEB-CHAT/S3")
      await box(a).press("Enter")
      await stored(a, words).waitFor()
      must((await msg(a, words).locator(".who").count()) === 0, "no other place is named")
      await snap(a, "FLOW-WEB-CHAT/S7")
    })
    await step("TC-238: a report, and a ban", a, async () => {
      const max = await person("max")
      friends("alice", max)
      stage("say", max, "alice", "Cheap watches")
      api("alice", "POST", "/v1/reports", { account_id: idOf(max), reason: "harassment", note: "Keeps sending me ads at night" })
      await a.go("/admin")
      await a.key(new RegExp(`${named(max)}.*Harassment, from alice`, "s")).click()
      await sees(a, "Keeps sending me ads at night")
      await snap(a, "FLOW-BAN/S1")
      await sees(a, "Cheap watches")
      await a.text("Cheap watches").scrollIntoViewIfNeeded()
      await snap(a, "FLOW-BAN/S2")
      await press(a, "Ban…").click()
      await sees(a, `Ban ${named(max)}?`)
      await snap(a, "FLOW-BAN/S3")
      await press(a, "Ban").click()
      await sees(a, `${named(max)} was banned`)
      await snap(a, "FLOW-BAN/S7")
    })
    const own = group("alice", `Launch crew ${once}`, ["bob", "carol"])
    await step("TC-123: a group is handed over", a, async () => {
      await a.go(`/groups/${own.id}/settings/members`)
      await a.key("Manage bob").click()
      await press(a, "Transfer ownership…").waitFor()
      await snap(a, "FLOW-GROUP-TRANSFER/S1")
      await press(a, "Transfer ownership…").click()
      await sees(a, "Make bob the owner?")
      await snap(a, "FLOW-GROUP-TRANSFER/S2")
      await press(a, "Make owner").click()
      await sees(a, `bob is now the owner of ${own.name}`)
      await a.sheet().locator(".line", { hasText: "bob" }).getByText("Owner", { exact: true }).first().waitFor()
      await snap(a, "FLOW-GROUP-TRANSFER/S5")
    })
    await step("TC-124: a group is dissolved", a, async () => {
      const its = group("alice", `Old crew ${once}`, ["bob", "carol"])
      expects(a, /\/v1\/(groups|conversations)\//)
      await a.go(`/groups/${its.id}/settings/profile`)
      await press(a, "Dissolve group…").scrollIntoViewIfNeeded()
      await snap(a, "FLOW-GROUP-DISSOLVE/S1")
      await press(a, "Dissolve group…").click()
      await sees(a, /All 3 people lose this group/)
      await snap(a, "FLOW-GROUP-DISSOLVE/S2")
      await field(a, "Type the group's name to confirm").fill(its.name)
      await press(a, "Dissolve").click()
      await sees(a, `${its.name} dissolved`)
      await gone(rail(a, its.name))
      await snap(a, "FLOW-GROUP-DISSOLVE/S7")
    })
  },

  // Bob has 200 sessions from here on: it comes last.
  async tc513() {
    const b = await inside("bob"), z = await inside("bob", { ...night, ...zh }), shards = () => api("bob", "GET", "/v1/agents").agents.filter((x) => x.title.startsWith("Shard")).length
    if (shards() < 40) stage("many", "bob", "40")
    const more = b.page.locator(".proj", { has: b.page.locator(".ses", { hasText: "Shard" }) }).getByRole("button", { name: /^\d+ more( idle)?$/ }), shows = b.page.locator(".ses", { hasText: "Shard" }).filter({ visible: true })
    await step("3, 4: four minutes later they are all listed, six minutes later those with nothing to do are one line, which opens and closes", b, async () => {
      const at = api("bob", "GET", "/v1/agents").agents.filter((x) => x.title.startsWith("Shard")).map((x) => Date.parse(x.state_at ?? x.last_message_at ?? x.last_online_at))
      await b.page.clock.setSystemTime(Math.min(...at) + 240_000)
      await b.go("/sessions")
      await until("all of them show", async () => (await shows.count()) >= 40)
      await b.page.clock.setSystemTime(Math.max(...at) + 360_000)
      await b.page.reload()
      await more.waitFor()
      must(Number((await more.innerText()).match(/\d+/)[0]) >= 40, `how many there are: ${await more.innerText()}`)
      must(!(await shows.count()), "none of them shows")
      await more.click()
      await shows.first().waitFor()
      await b.key(/^(Show less|Hide idle ones)$/).click()
      await until("none of them shows", async () => !(await shows.count()))
    })
    await step("5: of more than 200 the last 200 are listed, and it says so", b, async () => {
      if (shards() < 199) stage("many", "bob", "199")
      stage("cli", "bob", "dev", "fake-session", "51300000-0000-0000-0000-000000000513", "--title", "One too many")
      await b.page.reload()
      await one(b, "radio", /^All\s*200$/).waitFor()
      await unfold(b)
      await sees(b, "Only your 200 most recent sessions are listed.")
    })
    await step("6: on a phone in Chinese, on one line", z, async () => {
      await z.go("/sessions")
      const line = z.text("只列出最近的 200 个会话。")
      await line.waitFor({ state: "attached" })
      await line.scrollIntoViewIfNeeded()
      await whole(z, line)
    })
  },
})
