// The main ways through the web app; how to run it is in kit.mjs. Each part goes on from what `stage.py up` and the parts
// before it left.
import fs from "node:fs"
import { at, expects, going, kept, L, once, rest, run, sees, stage, step, tool, until, visit } from "./kit.mjs"

/** What it wants to do doesn't all show: it can be refused, but not allowed, and the card says so. */
async function shut(card) {
  await card.getByRole("button", { name: "Allow", exact: true, disabled: true }).waitFor()
  await card.getByRole("button", { name: "Don't allow", disabled: false }).waitFor()
  await card.getByText("There's more. Show it all before allowing it.").waitFor()
}
async function free(card) {
  await card.getByRole("button", { name: "Allow", exact: true, disabled: false }).waitFor()
  await card.getByText("There's more. Show it all before allowing it.").waitFor({ state: "hidden" })
}

await run({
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
    const long = `cd /srv/shop\n\n  pnpm smoke --env production --suite callback,refund --report /tmp/smoke.json\ncurl -fsS https://staging.example.com/health/${"checkout/".repeat(6)}ready && rm -rf /tmp/shop-build`
    const two = going("ask", long)
    await step("Don't allow, on a phone", p, async () => {
      await two.said("asked")
      await p.go("/sessions")
      await p.key(/Release checks.*Wants to run a command/).click()
      const it = await p.page.locator(".nod pre").evaluate((el) => {
        const over = [...el.querySelectorAll(".cmd-w")].filter((w) => w.getClientRects()[0].height > 30), cut = over.map((w) => w.textContent), wide = el.scrollWidth > el.clientWidth
        // Where the lines of the one that is cut end, from the end of the box.
        const line = document.createRange()
        line.selectNodeContents(over[0])
        const { right } = el.getBoundingClientRect(), left = [...line.getClientRects()].slice(0, -1).map((r) => right - parseFloat(getComputedStyle(el).paddingRight) - r.right)
        getSelection().selectAllChildren(el)
        const said = getSelection().toString()
        getSelection().removeAllRanges()
        return { cut, wide, said, left }
      })
      if (it.cut.length !== 1 || !it.cut[0].startsWith("https:") || it.wide) throw new Error(`cut within ${it.cut}, wider than its box: ${it.wide}`)
      if (Math.max(...it.left) > 12) throw new Error(`cut ${it.left} before the line ends`)
      if (it.said.trimEnd() !== long) throw new Error(`what is copied isn't the command: ${JSON.stringify(it.said)}`)
      await p.snap("ask-phone")
      await p.key("Don't allow").click()
      await two.said("'behavior': 'deny'")
    })
    // No line break in it: what counts is the lines it takes in its box, 14 of them on a phone.
    const tests = Array.from({ length: 40 }, (_, i) => `t${i + 10}.test.ts`), run = `pnpm vitest run ${tests.join(" ")}`, four = going("ask", run)
    await step("a command of more than eight lines there shows its start until all of it is asked for, and a wider window counts again", p, async () => {
      await four.said("asked")
      await p.go("/sessions")
      await p.key(/Release checks.*Wants to run a command/).click()
      const card = p.page.locator(".nod"), pre = card.locator("pre"), all = p.key("Show all", true), less = p.key("Show less", true)
      const seen = (of) => pre.getByText(of, { exact: true }).evaluate((w) => {
        const a = w.getBoundingClientRect(), b = w.closest("pre").getBoundingClientRect(), key = w.closest("pre").querySelector("button:not([hidden])")?.getBoundingClientRect()
        return a.bottom <= (key?.top ?? b.bottom) + 1
      })
      const says = (what, ok) => {
        if (!ok) throw new Error(`not so: ${what}`)
      }
      await all.waitFor()
      const lines = await pre.evaluate((el) => (el.querySelector("button:not([hidden])").getBoundingClientRect().top - el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).paddingTop)) / parseFloat(getComputedStyle(el).lineHeight))
      says(`eight lines, not ${lines}`, Math.floor(lines) === 8)
      says("its end isn't in sight", (await seen(tests[0])) && !(await seen(tests.at(-1))))
      await shut(card)
      await p.snap("ask-folded")
      await all.click()
      await less.waitFor()
      await until("all of it is there", () => seen(tests.at(-1)))
      await free(card)
      await less.click()
      await all.waitFor()
      await until("it is folded again", async () => !(await seen(tests.at(-1))))
      await shut(card)
      await p.page.setViewportSize({ width: 680, height: 844 })
      await all.waitFor({ state: "detached" })
      says("in a wider window it fits", await seen(tests.at(-1)))
      await free(card)
      await p.page.setViewportSize({ width: 390, height: 844 })
      await all.click()
      await p.key("Allow").click()
      await four.said("'behavior': 'allow'")
    })
    const deep = "packages/shop-admin/src/features/checkout/refund-summary/index.tsx", three = going("ask", "--file", deep)
    await step("so do more than six files to change, and none of it is allowed before it was all shown", p, async () => {
      await three.said("asked")
      const files = Array.from({ length: 9 }, (_, i) => ({ path: `src/checkout/step-${i + 1}.ts`, added: i + 1, removed: 1 }))
      await p.page.route(/\/v1\/asks$/, async (r) => {
        const got = await r.fetch(), body = await got.json()
        for (const x of body.asks) if (x.content.files) x.content.files = files
        await r.fulfill({ response: got, json: body })
      })
      await p.go("/sessions")
      await p.key(/Release checks.*Wants to change 9 files/).click()
      const card = p.page.locator(".nod")
      await card.getByText("step-6.ts").waitFor()
      if (await card.getByText("step-7.ts").count()) throw new Error("the seventh shows")
      await shut(card)
      await p.key("Show all 9 files").click()
      await card.getByText("step-9.ts").waitFor()
      await free(card)
      await p.page.unroute(/\/v1\/asks$/)
    })
    await step("a file to change is told by where it is, and its folder and name show on a phone too", p, async () => {
      await three.said("asked")
      await p.go("/sessions")
      await p.key(/Release checks.*Wants to change 1 file/).click()
      const it = await p.page.locator(".nod-path").evaluate((el) => {
        const start = el.firstElementChild, end = document.createRange()
        end.selectNodeContents(el.lastChild)
        getSelection().selectAllChildren(el)
        const said = getSelection().toString()
        getSelection().removeAllRanges()
        return { words: end.toString(), rows: el.offsetHeight / start.offsetHeight, cut: start.scrollWidth - start.clientWidth, room: Math.min(el.closest(".page").getBoundingClientRect().right - el.closest(".nod").getBoundingClientRect().right, el.getBoundingClientRect().right - end.getBoundingClientRect().right), said }
      })
      if (it.words !== "refund-summary/index.tsx" || it.rows > 1.1 || it.cut <= 0 || it.room < 0) throw new Error(JSON.stringify(it))
      if (it.said.trim() !== deep) throw new Error(`what is copied isn't the path: ${JSON.stringify(it.said)}`)
      await p.snap("ask-file")
      await p.key("Allow").click()
      await three.said("'behavior': 'allow'")
    })
  },

  async job() {
    const a = await visit("alice"), knock = a.key("Error watcher needs your OK")
    let pc
    const tab = a.page.getByRole("navigation", { name: "Go to" }).getByRole("button", { name: "Sessions" }), number = (words) => Number(words?.match(/\d+/)?.[0] ?? 0)
    await step("the count stays as its card gives way to the question at the computer", a, async () => {
      await a.go("/sessions")
      await a.key(/more|Release notes/).waitFor()
      // Those of `ask` are at their computer from its next look at them on, and counted.
      await until("the sessions that asked before have settled", async () => (await a.page.getByRole("button", { name: /^Release checks/ }).allInnerTexts()).every((words) => words.includes("at the computer")))
      const now = async () => number((await tab.locator(".unread").allInnerTexts())[0]), before = await now()
      pc = going("job")
      await pc.said("stopped")
      await until("it is counted", async () => (await now()) === before + 1)
      const counts = await tab.evaluateHandle((el) => {
        const all = [el.querySelector(".unread")?.textContent ?? "0"]
        new MutationObserver(() => all.push(el.querySelector(".unread")?.textContent ?? "0")).observe(el, { childList: true, subtree: true, characterData: true })
        return all
      })
      await pc.said("at the computer")
      await rest(1200)
      const seen = await counts.evaluate((all) => all)
      if (new Set(seen).size > 1) throw new Error(`it went ${seen.join(", ")}`)
    })
    await step("one that waits on a card in its session is counted there alone, and leads there", a, async () => {
      /** Whether the tab counts the sessions that wait and nothing else. */
      const alone = async () => {
        const n = number(await a.page.getByRole("radio", { name: /^Waiting/ }).innerText())
        return n > 0 && number((await tab.locator(".unread").allInnerTexts())[0]) === n
      }
      await pc.said('"card"')
      await a.go("/settings/programs")
      await sees(a, "1 waiting")
      // In the session's words, not in what the tool's state is called for the program.
      await sees(a, "To see what fails since 14:20.")
      if (await a.page.getByText("Claude Code:").count()) throw new Error("it shows what is for the program to read")
      await a.snap("job-card")
      // The page knows of the job by now, so it can't be counted late.
      await a.page.keyboard.press("Escape")
      await until("only the session is counted", alone)
      if (await knock.isVisible()) throw new Error("it is on top of the sessions too")
      await a.go("/settings/programs")
      await a.key("Answer it in the session").click()
      await at(a, /\/sessions\/[0-9a-f-]{20,}/)
      await sees(a, "fly logs --app shop")
      await a.key("Allow").click()
      await pc.said("ask_answer")
    })
    await step("a program's question is on top of the sessions, and the answer goes back", a, async () => {
      await knock.waitFor()
      await knock.click()
      await sees(a, "fly deploy --image shop:420")
      const card = a.page.locator(".pr-ask")
      await shut(card)
      await a.snap("job-folded")
      // What it says is folded by itself, and so is the command: all of both was shown, or it isn't allowed.
      const all = card.getByRole("button", { name: "Show all", exact: true })
      await all.first().click()
      await until("the command is still folded", async () => (await all.count()) === 1)
      await shut(card)
      await all.click()
      await free(card)
      await card.getByRole("button", { name: "Show less", exact: true }).first().click()
      await shut(card)
      await all.click()
      await free(card)
      await a.key("Allow").click()
      await pc.said("job_answer")
    })
    await step("its result shows", a, async () => {
      await a.key(/Checkout answers 502.*Done/).click()
      await sees(a, "Rolled back to 420.")
      await sees(a, "The result is ready for the program to pick up.")
      const asked = (await a.page.locator(".pr-q").allInnerTexts()).map((x) => x.replace(/ Checked: .*/, "").split(/\n+/)), want = ["Stuck at the computer, Answered on the computer", "Stuck at the computer, You allowed it", "The error came with release 421. Roll back to 420?, You allowed it"]
      if (asked.map((x) => `${x[0]}, ${x.at(-1)}`).join() !== want.join()) throw new Error(`what it asked reads ${asked.join(" / ")}`)
      await a.snap("job")
    })
    await step("whether it got to the program's address is said as it is", a, async () => {
      // As the server tells it of a program with an address, which may carry its secrets.
      let state, id
      await a.page.route(/\/v1\/programs$/, async (r) => {
        const got = await r.fetch(), body = await got.json()
        for (const p of body.programs) p.callback = "https://bot:pw8841@ops.example.com/imbo?key=pw8841#pw8841"
        id = body.programs[0].id
        await r.fulfill({ response: got, json: body })
      })
      await a.page.route(/\/v1\/programs\/jobs\/[0-9a-f-]+$/, async (r) => {
        const got = await r.fetch(), body = await got.json()
        body.job.calls = [{ type: "job.waiting", state: "overtaken", attempts: 1, at: body.job.created_at }, { type: "job.done", state, attempts: 1, at: body.job.finished_at }]
        await r.fulfill({ response: got, json: body })
      })
      for (const [now, words, look] of [["trying", "Sending the result to ops.example.com/imbo", "is-success"], ["given_up", "The result didn't get to ops.example.com/imbo. No answer from there.", "is-warning"], ["delivered", "Result sent to ops.example.com/imbo", "is-success"]]) {
        state = now
        await a.page.reload()
        await a.page.locator(`.halt.${look}`).getByText(words, { exact: true }).waitFor()
      }
      await a.go(`/settings/programs/${id}`)
      await a.page.locator(".pr-url").getByText("ops.example.com/imbo", { exact: true }).waitFor()
      if ((await a.page.content()).includes("pw8841")) throw new Error("its page gives away what the address carries")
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
      await a.page.getByRole("button", { name: /^All four over 500 1 message/ }).last().waitFor()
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

  async draft() {
    const a = await visit("alice"), { group, channel, agents } = kept(), said = "The bank answers after 31 seconds. We wait 40 from Monday on."
    const message = Number(stage("say", "alice", "channel", `How long do we wait for the bank (${once})?`))
    const topic = JSON.parse(stage("api", "alice", "POST", "/v1/topics", JSON.stringify({ message, title: `The bank (${once})`, body: "Thirty seconds now. It needs one more.", client_msg_id: `t-${once}`, sessions: [agents["Checkout rewrite"]] }))).conversation.id
    const box = a.page.getByLabel("What came of it"), full = () => until("the draft in the box", async () => (await box.inputValue()) === said)
    await step("one of my sessions writes what came of a topic, into the box", a, async () => {
      await a.go(`/groups/${group}/${channel}/${topic}`)
      await a.key("Wrap up").click()
      await a.key("Ask “Checkout rewrite” to draft").click()
      await sees(a, "“Checkout rewrite” is writing with Claude Code")
      await a.snap("draft-writing")
      await full()
      await sees(a, "Drafted by “Checkout rewrite” with Claude Code, from 1 message")
      await a.snap("draft-written")
    })
    await step("it says how many it didn't read, in a topic too long for it", a, async () => {
      const drafts = /\/draft$/
      await a.page.route(drafts, async (r) => {
        const got = await r.fetch(), body = await got.json()
        if (body.draft) body.draft.left_out = 12
        await r.fulfill({ response: got, json: body })
      })
      await a.page.reload()
      await a.key("Wrap up").click()
      await sees(a, "from 1 message. The earliest 12 didn't fit")
      await a.page.unroute(drafts)
    })
    await step("what I wrote stays when it writes again, and it can be told to stop", a, async () => {
      await box.fill("My own words.")
      await a.key("Rewrite", true).click()
      await a.key("Stop").click()
      await a.key("Ask “Checkout rewrite” to draft").click()
      await a.key("Use the draft").click()
      await full()
    })
    await step("sent, it is in the channel in my name", a, async () => {
      await a.key("Send to # payments").click()
      await a.page.getByRole("log", { name: "Messages with payments" }).getByText(said).last().waitFor()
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
      await a.sheet().getByRole("radio", { name: /^People/ }).click()
      await a.sheet().getByRole("checkbox", { name: "bob", exact: false }).last().click()
      await a.key("Start it").click()
      await a.page.getByRole("log").getByText(`Release night (${once})`).waitFor()
      await a.snap("huddle")
    })
    await step("and becomes a channel of a group", a, async () => {
      await a.key("Make it a channel").click()
      await a.page.getByRole("group", { name: "Make it a channel" }).getByRole("button", { name: "Release team" }).click()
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
      await b.enter()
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
      // One at a time: that of the run before may still stand.
      await a.page.locator("[data-mklink], .inv-l").first().waitFor()
      if (await a.page.locator("[data-mklink]").count()) await a.key(/^Make an invite link/).click()
      url = await a.page.locator("text=/imbo.*\\/i\\//").first().innerText()
    })
    await step("someone new signs up through it, on a phone, and is in the group", d, async () => {
      await d.go(`/i/${url.trim().split("/i/")[1]}`)
      await sees(d, "alice invites you to")
      await d.snap("link")
      await d.key("Sign in with email and join").click()
      await d.signIn(`dave${once}@imbo.test`)
      await d.page.getByLabel("Name", { exact: true }).fill("Dave")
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
      await d.enter()
      await d.go("/contacts/new")
      await d.page.getByLabel("Account ID or email").fill(String(people.carol))
      await sees(d, "carol")
      await d.page.getByLabel("Add a note").fill("Dave from the release team")
      await d.key("Send request").click()
      await sees(d, "Waiting for them to accept")
    })
    await step("they accept, and see it by themselves", c, async () => {
      await c.enter()
      await c.go("/contacts")
      await sees(c, "Dave from the release team")
      const n = async (name) => Number(((await c.key(name).innerText()).match(/\d+/) ?? [0])[0]), unread = JSON.parse(stage("api", "carol", "GET", "/v1/conversations")).conversations.filter((x) => x.kind === "direct").reduce((n, x) => n + x.unread, 0)
      if ((await n(/^Contacts/)) !== 1 || (await n(/^\d* ?Chats/)) !== 1 + unread) throw new Error(`Contacts ${await n(/^Contacts/)}, Chats ${await n(/^\d* ?Chats/)}, unread ${unread}`)
      await c.snap("request")
      await c.key("Accept").click()
    })
    await step("the two can write", d, async () => {
      await d.go(`/chats/p${people.carol}`)
      await d.says("Message carol", `Hello (${once})`)
      // The page that chat was written on goes on as the conversation's: no second one slides in over it.
      await d.page.evaluate(() => {
        window.most = 0
        new MutationObserver(() => (window.most = Math.max(window.most, document.querySelectorAll("[role=log]").length))).observe(document.body, { childList: true, subtree: true })
      })
      await d.key("Send").click()
      await at(d, /\/chats\/\d+$/)
      await d.page.getByRole("log").getByText(`Hello (${once})`).waitFor()
      const most = await d.page.evaluate(() => window.most)
      if (most !== 1) throw new Error(`${most} pages of it at once`)
      await c.go("/chats")
      await c.key(new RegExp(`Dave.*Hello \\(${once}\\)`)).click()
      await c.page.getByRole("log").getByText(`Hello (${once})`).waitFor()
      await c.snap("chat")
    })
  },

  async forward() {
    const a = await visit("alice"), { group, channel, agents } = kept()
    await a.enter()
    await step("two messages go to a session with a line", a, async () => {
      await a.go(`/groups/${group}/${channel}`)
      await tool(a, "Refunds over 500 fail", "Select several")
      await a.page.locator(".m-line", { hasText: "Which refunds failed" }).last().click()
      await a.key("Forward").click()
      await a.sheet().getByLabel("Search sessions, people, channels").fill("Release notes")
      await a.sheet().getByRole("checkbox", { name: /^Release notes/ }).first().click()
      await a.sheet().getByLabel("Add a note").fill(`For the notes (${once})`)
      await a.sheet().getByRole("button", { name: /Forward/ }).last().click()
      await a.sheet().waitFor({ state: "detached" })
    })
    await step("there it opens as a record", a, async () => {
      await a.go(`/sessions/${agents["Release notes"]}`)
      await a.page.getByRole("log").getByText(`For the notes (${once})`).waitFor()
      await a.page.getByRole("button", { name: /From.*payments/ }).last().click()
      await a.page.getByRole("log", { name: "Forwarded chat" }).getByText("Refunds over 500 fail").waitFor()
      await a.snap("record")
    })
    await step("as an image without names, the record says neither where it is from nor who said it", a, async () => {
      await a.page.keyboard.press("Escape")
      await tool(a, `For the notes (${once})`, "Select several")
      await a.key("As image").click()
      const card = a.sheet().locator(".shotcard"), names = () => ["payments", "alice", "bob", "Release notes", "API"].filter((x) => said.includes(x))
      let said = await card.innerText()
      if (!names().includes("payments")) throw new Error("it doesn't say where it is from")
      await a.sheet().getByRole("switch", { name: "Hide names and pictures" }).click()
      await card.getByText("From a conversation", { exact: true }).waitFor()
      said = await card.innerText()
      if (names().length || !said.includes("Refunds over 500 fail")) throw new Error(`not so: ${said}`)
      await a.snap("record-image")
      await a.page.keyboard.press("Escape")
    })
  },

  async closed() {
    const a = await visit("alice"), { agents } = kept(), id = stage("closed", `Old checks ${once}`), said = `Is it faster now (${once})?`
    await a.enter()
    await step("a session that is over, and that nothing opens, says so and keeps what is said to it", a, async () => {
      await a.go(`/sessions/${id}`)
      await sees(a, "Messages wait until it's open again.")
      await a.says(/^Message Old checks/, said)
      await a.page.keyboard.press("Enter")
      await a.page.getByRole("log").getByRole("img", { name: "Not yet" }).waitFor()
    })
    await step("one can be ended, after a question", a, async () => {
      await a.go(`/sessions/${agents["Faster first screen"]}`)
      await a.key("Details", true).click()
      await a.key("End session…").click()
      await a.key("End session").click()
      await sees(a, "Message it and it opens on that computer.")
    })
    await step("what is said to it then opens it again", a, async () => {
      await a.says("Message Faster first screen", said)
      await a.page.keyboard.press("Enter")
      await until("it is open", async () => JSON.parse(stage("api", "alice", "GET", "/v1/agents")).agents.find((x) => x.id === agents["Faster first screen"]).online, 20000)
      await a.page.getByText("Message it and it opens on that computer.").waitFor({ state: "detached" })
      await a.page.getByRole("log").getByRole("img", { name: "Read" }).last().waitFor()
    })
  },

  async many() {
    const b = await visit("bob")
    stage("many", "bob", "40")
    await b.enter()
    await step("dozens that were just opened are all in the list, which scrolls", b, async () => {
      await b.go("/sessions")
      const first = b.page.locator(".dir").getByRole("button", { name: /Shard 01/ })
      await first.scrollIntoViewIfNeeded()
      await first.click()
      await b.page.getByPlaceholder("Message Shard 01").waitFor()
      await b.snap("many")
    })
    await step("one of them is found by its name", b, async () => {
      await b.page.keyboard.press("Meta+k")
      await b.page.getByRole("combobox").fill("shard 37")
      await b.page.getByRole("option", { name: /Shard 37/ }).first().waitFor()
      await b.page.keyboard.press("Enter")
      await b.page.getByPlaceholder("Message Shard 37").waitFor()
      await b.page.locator(".dir").getByRole("button", { name: /Shard 37/ }).waitFor()
      await b.snap("many-found")
    })
  },

  async empty() {
    stage("say", "bob", "alice", `Hi (${once})`)
    const a = await visit("alice"), none = { agents: false, conversations: false }
    // In Chinese, where the two that say "No chats yet" differ.
    await a.page.addInitScript(() => localStorage.setItem("imbo.language", "zh"))
    // Whose sessions and chats the server says there are none of.
    await a.page.route(/\/v1\/(agents|conversations)$/, async (r) => {
      const what = new URL(r.request().url()).pathname.split("/").at(-1)
      if (!none[what] || r.request().method() !== "GET") return r.continue()
      const got = await r.fetch()
      // The sessions come last, so what is said without them would be seen.
      if (what === "agents") await rest(500)
      await r.fulfill({ response: got, json: { ...(await got.json()), [what]: [] } })
    })
    /** What stands beside an empty list, and its keys. */
    const says = (at, gone, title, keys) => async () => {
      Object.assign(none, { agents: gone.includes("agents"), conversations: gone.includes("conversations") })
      await a.go(at)
      const first = await a.page.locator(".nothing h2").first().innerText()
      if (first !== title) throw new Error(`${first} comes first`)
      const there = (await a.page.locator(".nothing .key").allInnerTexts()).join()
      if (there !== keys) throw new Error(`${there}, not ${keys}`)
      await a.snap(`empty-${at.slice(1)}-${gone.length}`)
    }
    await step("with sessions there, no chats is said of the chats alone", a, says("/chats", ["conversations"], "还没有私聊", "加联系人"))
    await step("with chats there, no sessions is said of the sessions alone", a, says("/sessions", ["agents"], "还没有会话", "新建会话"))
    await step("with neither, both can be started", a, says("/chats", ["agents", "conversations"], "还没有对话", "新建会话,加联系人"))
    await step("with some on the left, one of them can be picked", a, says("/sessions", [], "挑一个对话", "新建会话,加联系人"))
    await step("a chat with things said in it isn't called empty while the chats are on their way", a, async () => {
      await a.page.route(/\/v1\/conversations$/, async (r) => (await rest(500), r.fallback()))
      await a.page.addInitScript(() => new MutationObserver(() => (window.empty ||= document.body?.innerText.includes("还没说过话"))).observe(document, { childList: true, subtree: true }))
      await a.go(`/chats/p${kept().people.bob}`)
      await a.page.locator("[data-msg]").getByText(`Hi (${once})`).waitFor()
      if (await a.page.evaluate(() => window.empty)) throw new Error("it was, for a moment")
    })
  },

  async lost() {
    const a = await visit("alice"), file = /\/(src\/shell|assets)\/rest/, said = a.page.getByText("This page couldn't be loaded.")
    await a.enter()
    expects(a, /ERR_FAILED/)
    await a.page.route(file, (r) => r.abort())
    await step("a part of the app that can't be had is said over the page, which goes on", a, async () => {
      await a.go("/sessions")
      await a.key("New").click()
      await said.waitFor()
      await a.page.keyboard.press("Escape")
      await said.waitFor({ state: "detached" })
      await a.key(/more|Release notes/).first().waitFor()
    })
    await step("and is there once it's asked for again", a, async () => {
      await a.go("/settings/account")
      await said.waitFor()
      await a.page.unroute(file)
      await a.key("Try again").click()
      await sees(a, "Account ID")
    })
  },

  async me() {
    // Another part may have signed them in.
    fs.rmSync(`${L}/dave.state.json`, { force: true })
    const d = await visit("dave"), kept = () => d.page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("imbo.kept.")))
    await step("what somebody else left in this browser goes as I sign in", d, async () => {
      await d.go("/login")
      await d.page.evaluate(() => localStorage.setItem("imbo.kept.1", JSON.stringify({ drafts: { "c:1": "Not for dave." } })))
      await d.enter()
      const left = await kept()
      if (left.length !== 1 || left[0] === "imbo.kept.1") throw new Error(`Kept: ${left}`)
    })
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
      if ((await kept()).length || !/\/login$/.test(d.page.url())) throw new Error(`Kept: ${await kept()}, at ${d.page.url()}`)
      await d.go("/sessions")
      await d.page.getByLabel("Email").waitFor()
      fs.rmSync(`${L}/dave.state.json`, { force: true })
    })
  },
})
