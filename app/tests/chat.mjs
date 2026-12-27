// What can be done inside a chat, and with chats in the list; how to run it is in kit.mjs. Each part stands by itself: it needs
// only what `stage.py up` made, and can be run again on the same server. A chat takes 30 messages a minute, whoever says them,
// and all of alice's sessions are one chat there: a new part that says a lot goes to one that is quiet.
import fs from "node:fs"
import { api, attach, box, chat, clip, does, ffmpeg, file, finder, finds, finger, found, fromTop, inSight, leave, lines, list, log, msg, must, picture, row, seekbar, seeks, sends, still, stored } from "./acts.mjs"
import { at, chrome, expects, kept, once, rest, run, sees, stage, step, takes, tool, tools, until, visit } from "./kit.mjs"

await run({
  async words() {
    const a = await visit("alice")
    await a.enter()
    stage("say", "bob", "alice", `## Checkout ${once}\n\n**Two** things are ~~done~~ open, see \`cart.ts\`:\n\n- [x] the form\n- [ ] the bank\n\n> Wait for Friday\n\n| Step | Time |\n| --- | --- |\n| Pay | 31 s |\n\n\`\`\`ts\nconst wait = 40 // seconds\n\`\`\`\n\n<b>not bold</b>`)
    stage("say", "bob", "alice", `Links ${once}: https://imbo.example/guide_${once}. Not [press](javascript:alert(1)), but [here](https://imbo.example/here).`)
    await step("Markdown is drawn, without its marks, and HTML stays as it was typed", a, async () => {
      await chat(a, "bob")
      const m = msg(a, `Checkout ${once}`)
      await m.getByRole("heading", { name: `Checkout ${once}` }).waitFor()
      for (const [tag, words] of [["b", "Two"], ["del", "done"], ["code", "cart.ts"], ["li.is-on", "the form"], ["blockquote", "Wait for Friday"], ["td", "31 s"]]) await m.locator(tag, { hasText: words }).first().waitFor()
      const text = await m.innerText()
      must(!/\*\*|~~|##|\[x\]|---|```/.test(text), `no marks in ${text}`)
      must(text.includes("<b>not bold</b>"), "the tags are to be read")
    })
    await step("a line keeps the spaces it starts with", a, async () => {
      stage("say", "bob", "alice", `Tree ${once}\n  src\n    app  (new)`)
      const p = msg(a, `Tree ${once}`).locator("p")
      await p.waitFor()
      must((await p.innerText()).includes("\n  src\n    app  (new)"), `as it was typed, not ${JSON.stringify(await p.innerText())}`)
    })
    await step("code has its colours, and its key copies it", a, async () => {
      const m = msg(a, `Checkout ${once}`)
      await m.locator("pre .k", { hasText: "const" }).waitFor()
      await m.getByRole("button", { name: "Copy code" }).click()
      await until("the code is on the clipboard", async () => (await clip(a)) === "const wait = 40 // seconds")
    })
    await step("a link opens in a new tab that knows nothing of this one; one that runs something is only words", a, async () => {
      const m = msg(a, `Links ${once}`), context = a.page.context()
      const link = m.getByRole("link", { name: `https://imbo.example/guide_${once}`, exact: true })
      must((await link.getAttribute("href")) === `https://imbo.example/guide_${once}`, "the full stop isn't in the address")
      must((await link.getAttribute("target")) === "_blank" && /noopener/.test(await link.getAttribute("rel")), "a new tab, noopener")
      must((await m.getByRole("link").count()) === 2, "two links")
      must((await m.innerText()).includes("[press](javascript:alert(1))"), "the third as it was typed")
      await context.route("https://imbo.example/**", (r) => r.fulfill({ contentType: "text/html", body: "<p>The guide</p>" }))
      const [tab] = await Promise.all([context.waitForEvent("page"), link.click()])
      await tab.getByText("The guide").waitFor()
      must((await tab.evaluate(() => window.opener)) === null, "no way back to this page")
      await tab.close()
    })
    await step("what I say is drawn the same", a, async () => {
      await box(a).fill(`**Mine** ${once}, see https://imbo.example/mine`)
      await box(a).press("Enter")
      await stored(a, `Mine ${once}`).waitFor()
      await msg(a, `Mine ${once}`).locator(".bubble.is-own b", { hasText: "Mine" }).waitFor()
      await msg(a, `Mine ${once}`).getByRole("link", { name: "https://imbo.example/mine" }).waitFor()
      await a.snap("words")
    })
  },

  async fold() {
    const a = await visit("alice")
    await a.enter()
    stage("say", "bob", "alice", lines("Short", 14))
    stage("say", "bob", "alice", lines("Long", 24))
    const m = msg(a, `Long (${once})`), tall = async () => (await m.locator(".bubble").boundingBox()).height
    await step("24 lines show their start, open and close again", a, async () => {
      await chat(a, "bob")
      const more = m.getByRole("button", { name: "Show more" }), less = m.getByRole("button", { name: "Show less" })
      await more.waitFor()
      must((await more.getAttribute("aria-expanded")) === "false", "a screen reader hears it is folded")
      const was = await tall()
      await more.click()
      await less.waitFor()
      await until("all of it shows", async () => (await tall()) > was + 100)
      await less.click()
      await until("it is folded again", async () => Math.abs((await tall()) - was) < 2)
    })
    await step("14 lines are all there", a, async () => {
      await msg(a, `Short (${once})`).getByText(`Short 14 of ${once}`).waitFor()
      must((await msg(a, `Short (${once})`).getByRole("button", { name: "Show more" }).count()) === 0, "nothing to unfold")
    })
    await step("one found by words that are folded away opens", a, async () => {
      await seeks(a, `Long 22 of ${once}`)
      await found(a, "1 / 1")
      await m.getByRole("button", { name: "Show less" }).waitFor()
      await m.locator("mark", { hasText: `Long 22 of ${once}` }).waitFor()
    })
  },

  async files() {
    const a = await visit("alice"), notes = `notes-${once}.txt`, old = `old-${once}.csv`, shot = `shot-${once}.png`
    await a.enter()
    stage("say", "bob", "alice", `Send me the numbers (${once})`)
    await step("files stand over the box, and one can be taken back", a, async () => {
      await chat(a, "bob")
      await attach(a, file(notes, "The bank answers after 31 seconds."), file(old, "day,failed\n1,4\n"))
      const over = a.page.locator(".comp")
      await over.getByText(notes).waitFor()
      await a.key(`Remove ${old}`).click()
      await over.getByText(old).waitFor({ state: "detached" })
    })
    await step("the last one taken back, the newest message stands over the box as it did", a, async () => {
      const gap = () => a.page.evaluate(() => Math.round(document.querySelector(".comp").getBoundingClientRect().top - [...document.querySelectorAll(".thread .m")].at(-1).getBoundingClientRect().bottom))
      await a.page.setViewportSize({ width: 1280, height: 380 })
      await rest(300)
      await until("nothing moves", () => still(a))
      const was = await gap()
      await a.key(`Remove ${notes}`).click()
      await a.page.locator(".comp .atts").waitFor({ state: "detached" })
      await until("nothing moves", () => still(a))
      must(Math.abs((await gap()) - was) <= 1, `${await gap()} px between them, not ${was}`)
      await a.page.setViewportSize({ width: 1280, height: 800 })
      await attach(a, file(notes, "The bank answers after 31 seconds."))
      await a.page.locator(".comp").getByText(notes).waitFor()
    })
    await step("more than fit stay in one row that slides, with the last one in sight and the box where it can be reached", a, async () => {
      await a.page.setViewportSize({ width: 1280, height: 480 })
      const many = Array.from({ length: 19 }, (_, i) => `part-${i + 1}-${once}.${i === 5 ? "png" : "txt"}`), dot = await picture(a, "#2a6"), atts = a.page.locator(".comp .atts"), top = () => log(a).evaluate((el) => el.scrollTop)
      const look = () => atts.evaluate((el) => {
        const all = el.getBoundingClientRect(), its = [...el.children].map((x) => x.getBoundingClientRect()), box = document.querySelector(".comp textarea").getBoundingClientRect()
        return { rows: new Set(its.map((x) => x.top)).size, high: [...new Set(its.map((x) => x.height))].join(), wide: Math.max(...its.map((x) => x.width)), tall: el.offsetHeight, first: its[0].left - box.left, end: all.right - its.at(-1).right, more: el.scrollWidth > el.clientWidth, left: el.scrollLeft, box: box.bottom <= innerHeight && box.top >= all.bottom - 5 }
      })
      const one = await look()
      must(Math.abs(one.first) <= 1, `it starts where the words do: ${JSON.stringify(one)}`)
      await attach(a, ...many.map((name) => file(name, name.endsWith("png") ? dot : name)))
      await atts.getByText(many.at(-1)).waitFor()
      await until("the last one is in sight, as far from the edge as the first one is", async () => Math.abs((await look()).end - 12) < 1)
      const now = await look()
      must(now.rows === 1 && now.high === "72" && now.wide <= 200 && now.tall === one.tall && now.more && now.box, JSON.stringify([one, now]))
      const pic = await atts.getByRole("img", { name: many[5] }).evaluate((el) => (({ width, height }) => `${width} × ${height}`)(el.getBoundingClientRect()))
      must(pic === "72 × 72", `a picture fills its square, not ${pic}`)
      await a.snap("files-many")
      const said = await atts.evaluate((el) => [...el.children].map((x) => x.querySelector(".sr").textContent))
      must(said.join() === said.map((_, i) => `${i + 1} of 20`).join(), `each says which of them it is: ${said}`)
      for (const colorScheme of ["dark", "light"]) {
        await a.page.emulateMedia({ colorScheme })
        await until("the page as it was has faded", () => a.page.evaluate((x) => [...document.querySelectorAll(".ground")].map((e) => e.dataset.theme).join() === x, colorScheme))
        must((await look()).tall === now.tall, `slid along, the row is there when it is ${colorScheme}`)
      }
      const was = await top()
      await atts.hover()
      await a.page.mouse.wheel(0, -300)
      await until("the wheel slides it", async () => Math.abs(now.left - (await look()).left - 300) <= 1)
      must((await top()) === was, "the chat stays where it is")
      await a.key(`Remove ${many[14]}`, true).click()
      await atts.getByText(many[14]).waitFor({ state: "detached" })
      await until("nothing moves", () => still(a))
      must((await look()).left > 300, "it doesn't go back to its start")
      await a.key(`Remove ${many[0]}`, true).focus()
      // Safari goes past keys with Tab alone, unless the Mac is told otherwise.
      const tab = process.env.ENGINE === "webkit" ? "Alt+Tab" : "Tab"
      await a.page.keyboard.press(`Shift+${tab}`)
      await a.page.keyboard.press(tab)
      await until("what has the focus is in sight, all of it", () => atts.evaluate((el) => {
        const all = el.getBoundingClientRect(), it = document.activeElement.closest(".att").getBoundingClientRect()
        return it.left >= all.left && it.right <= all.right
      }))
      for (const name of many) if (name !== many[14]) await a.key(`Remove ${name}`, true).click()
      await a.page.setViewportSize({ width: 1280, height: 800 })
    })
    const card = msg(a, `The numbers (${once})`).getByRole("button", { name: notes }), view = a.page.getByRole("dialog", { name: notes })
    await step("sent, it is a card that opens here, and Escape closes it", a, async () => {
      await sends(a, `The numbers (${once})`)
      await card.click()
      await view.getByText("The bank answers after 31 seconds.").waitFor()
      await a.page.keyboard.press("Escape")
      await view.waitFor({ state: "detached" })
    })
    await step("it can be saved under its name", a, async () => {
      await card.click()
      const [saved] = await Promise.all([a.page.waitForEvent("download"), view.getByRole("link", { name: "Download" }).click()])
      must(saved.suggestedFilename() === notes, `saved as ${saved.suggestedFilename()}`)
      must(fs.readFileSync(await saved.path(), "utf8") === "The bank answers after 31 seconds.", "with what was in it")
      await view.getByRole("button", { name: "Close" }).click()
    })
    await step("a picture that is pasted goes too, without a word", a, async () => {
      takes()
      const data = (await picture(a, "#c33")).toString("base64")
      await box(a).evaluate(
        (el, [name, data]) => {
          const pasted = new DataTransfer()
          pasted.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name, { type: "image/png" }))
          el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: pasted, bubbles: true, cancelable: true }))
        },
        [shot, data],
      )
      await a.page.locator(".comp").getByRole("img", { name: shot }).waitFor()
      await box(a).press("Enter")
      await log(a).getByRole("button", { name: shot }).locator("img").waitFor()
      await a.page.locator(".comp").getByRole("img", { name: shot }).waitFor({ state: "detached" })
      await a.snap("files")
    })
  },

  async video() {
    const a = await visit("alice"), safari = process.env.ENGINE === "webkit", ext = safari ? "mp4" : "webm", name = `demo-${once}.${ext}`, bad = `cut-${once}.${ext}`, play = (n) => log(a).getByRole("button", { name: new RegExp(`^(Play )?${n}`) }).first()
    await a.enter()
    stage("say", "bob", "alice", `Show me (${once})`)
    // A second of a square that moves, filmed by the page; Safari doesn't play what it films itself.
    const film = safari ? fs.readFileSync(ffmpeg("film.mp4", "-i", "testsrc=duration=1:size=320x180:rate=20", "-c:v", "libx264", "-pix_fmt", "yuv420p")) : Buffer.from(
      await a.page.evaluate(async () => {
        const el = Object.assign(document.createElement("canvas"), { width: 320, height: 180 }), pen = el.getContext("2d"), parts = []
        const camera = new MediaRecorder(el.captureStream(20), { mimeType: "video/webm" })
        camera.ondataavailable = (e) => parts.push(e.data)
        const done = new Promise((r) => (camera.onstop = r))
        camera.start()
        for (let i = 0; i < 20; i++, await new Promise((r) => setTimeout(r, 50))) {
          pen.fillStyle = "#246"
          pen.fillRect(0, 0, 320, 180)
          pen.fillStyle = "#fc3"
          pen.fillRect(i * 12, 60, 60, 60)
        }
        camera.stop()
        await done
        const bytes = new Uint8Array(await new Blob(parts).arrayBuffer())
        return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""))
      }),
      "base64",
    )
    await step("a video has a picture of itself, and plays large", a, async () => {
      await chat(a, "bob")
      await attach(a, file(name, film))
      await sends(a, `Here (${once})`)
      await play(name).locator("img").waitFor()
      await play(name).click()
      const view = a.page.getByRole("dialog", { name })
      await until("it plays", () => view.locator("video").evaluate((el) => el.currentTime > 0.2))
      await a.snap("video")
      await a.page.keyboard.press("Escape")
      await view.waitFor({ state: "detached" })
    })
    await step("one that is broken goes as a file, and says so when opened", a, async () => {
      await attach(a, file(bad, film.subarray(0, 40)))
      await sends(a, `And this (${once})`)
      await play(bad).click()
      const view = a.page.getByRole("dialog", { name: bad })
      await view.getByRole("button", { name: "Save to Downloads" }).first().waitFor()
      await view.locator(".is-on video").waitFor({ state: "detached" })
    })
  },

  async drop() {
    const a = await visit("alice"), name = `dropped-${once}.txt`
    await a.enter()
    stage("say", "bob", "alice", `Drop it here (${once})`)
    const drag = (type, dataTransfer) => log(a).dispatchEvent(type, { dataTransfer }), over = a.page.getByText("Drop to attach")
    let files
    await step("files over the chat show where they go, until they leave", a, async () => {
      await chat(a, "bob")
      files = await a.page.evaluateHandle((name) => {
        const d = new DataTransfer()
        d.items.add(new File(["Four refunds failed."], name, { type: "text/plain" }))
        return d
      }, name)
      await drag("dragenter", files)
      await over.waitFor()
      await a.page.locator(".drop").getByText("To bob").waitFor()
      await drag("dragleave", files)
      await over.waitFor({ state: "detached" })
    })
    await step("dropped, they are over the box", a, async () => {
      await drag("dragenter", files)
      await drag("dragover", files)
      await drag("drop", files)
      await over.waitFor({ state: "detached" })
      await a.page.locator(".comp").getByText(name).waitFor()
      await a.key(`Remove ${name}`).waitFor()
    })
    await step("a folder isn't taken, and that is said for a short while", a, async () => {
      await a.page.evaluate(() => (DataTransferItem.prototype.webkitGetAsEntry = () => ({ isDirectory: true })))
      await drag("dragenter", files)
      await drag("drop", files)
      await sees(a, "Only files can be attached, not folders.")
      await a.text("Only files can be attached, not folders.").waitFor({ state: "hidden", timeout: 3200 })
      must((await a.page.locator(".comp").getByText(name).count()) === 1, "nothing more over the box")
    })
    await step("while the pointer is on it, it stays", a, async () => {
      const said = a.page.getByRole("status").filter({ hasText: "Only files can be attached, not folders." })
      await drag("dragenter", files)
      await drag("drop", files)
      await said.hover()
      await rest(3200)
      must(await said.isVisible(), "it is still there")
      await a.page.mouse.move(5, 5)
      await said.waitFor({ state: "hidden", timeout: 3000 })
    })
    await step("words that are dragged are the browser's", a, async () => {
      const words = await a.page.evaluateHandle(() => {
        const d = new DataTransfer()
        d.setData("text/plain", "words")
        return d
      })
      await drag("dragenter", words)
      await rest(300)
      must((await over.count()) === 0, "nothing to drop")
    })
  },

  async pictures() {
    const a = await visit("alice"), names = ["one", "two", "three"].map((x) => `${x}-${once}.png`)
    await a.enter()
    stage("say", "bob", "alice", `How does it look (${once})?`)
    const shots = msg(a, `Like this (${once})`).getByRole("button", { name: `-${once}.png` }), view = (n) => a.page.getByRole("dialog", { name: names[n] })
    await step("three pictures stand in two columns", a, async () => {
      await chat(a, "bob")
      const colours = ["#c33", "#3a3", "#33c"], all = []
      for (const [i, name] of names.entries()) all.push(file(name, await picture(a, colours[i])))
      await attach(a, ...all)
      await sends(a, `Like this (${once})`)
      for (const i of [0, 1, 2]) await shots.nth(i).locator("img").waitFor()
      await until("two beside each other, the third under the first", async () => {
        const [x, y, z] = await Promise.all([0, 1, 2].map((i) => shots.nth(i).boundingBox()))
        return Math.abs(x.y - y.y) < 1 && y.x > x.x && z.y > x.y && Math.abs(z.x - x.x) < 1
      })
      await a.snap("pictures")
    })
    await step("one opens large, and the arrows go through them", a, async () => {
      // By the keyboard: a click leaves no focus on it in Safari.
      await shots.nth(1).press("Enter")
      await view(1).waitFor()
      await a.page.keyboard.press("ArrowRight")
      await view(2).waitFor()
      must((await view(2).getByRole("button", { name: "Next" }).count()) === 0, "nothing after the last")
      await view(2).getByRole("button", { name: "Previous" }).click()
      await view(1).waitFor()
    })
    await step("a double click brings it closer and back", a, async () => {
      const img = view(1).getByRole("img", { name: names[1] }).first(), scale = (n) => until(`${n} times as large`, () => img.evaluate((el, n) => new DOMMatrix(el.style.transform).a === n, n))
      await img.dblclick()
      await scale(2.5)
      await img.dblclick()
      await scale(1)
    })
    await step("Escape closes it, and the picture has the focus again", a, async () => {
      await a.page.keyboard.press("Escape")
      await view(1).waitFor({ state: "detached" })
      await until("the focus is where it was", () => a.page.evaluate((name) => document.activeElement?.getAttribute("aria-label") === name, names[1]))
    })
    await step("a click beside it closes it too, and so does the browser's Back, which leaves the chat open", a, async () => {
      const at = a.page.url()
      await shots.nth(1).click()
      await view(1).getByRole("img", { name: names[1] }).first().waitFor()
      await a.page.mouse.click(300, 740)
      await view(1).waitFor({ state: "detached" })
      await shots.nth(1).click()
      await view(1).waitFor()
      await a.page.goBack()
      await view(1).waitFor({ state: "detached" })
      must(a.page.url() === at, "still in the chat")
    })
    await step("one that is broken goes as a file", a, async () => {
      const name = `torn-${once}.png`
      await attach(a, file(name, Buffer.alloc(4000, 7)))
      await a.page.locator(".comp .att").getByText(name).waitFor()
      await sends(a, `Is this one (${once})`)
      await msg(a, `Is this one (${once})`).locator(".filecard").getByText(name).waitFor()
    })
    await step("one over 10 MB says how big it is, and shows once it is opened", a, async () => {
      const name = `big-${once}.png`
      // What stands behind the end of a picture is nothing to who draws it.
      await attach(a, file(name, Buffer.concat([await picture(a, "#963"), Buffer.alloc(11 << 20)])))
      await sends(a, `The original (${once})`)
      await a.page.reload()
      const shot = msg(a, `The original (${once})`).getByRole("button", { name })
      await shot.getByText("11 MB").waitFor()
      await rest(600)
      must((await shot.locator("img").count()) === 0, "not fetched unasked")
      await shot.click()
      await a.page.getByRole("dialog", { name }).getByRole("img", { name }).first().waitFor()
      await a.page.keyboard.press("Escape")
    })
  },

  async reply() {
    // Low, so that what is answered is out of sight.
    const a = await visit("alice", { h: 500 }), asked = `Which bank was it (${once})?`
    await a.enter()
    stage("say", "bob", "alice", asked)
    stage("say", "bob", "alice", lines("Log", 24))
    stage("say", "bob", "alice", lines("Trace", 24))
    const first = a.page.locator(".m[data-msg]", { hasText: asked, hasNotText: "The big one" }).first(), over = a.page.locator(".comp .re")
    await step("what is answered stands over the box; Escape lets it go and leaves the words", a, async () => {
      await chat(a, "bob")
      await tool(a, asked, "Reply")
      await over.getByText(asked).waitFor()
      await box(a).fill("Half")
      await box(a).press("Escape")
      await over.waitFor({ state: "detached" })
      must((await box(a).inputValue()) === "Half", "the words are still there")
    })
    await step("the quote in an answer goes to what it answers, and lights it", a, async () => {
      await tool(a, asked, "Reply")
      await sends(a, `The big one (${once})`)
      await until("the answer is in sight, the question isn't", async () => (await inSight(msg(a, `The big one (${once})`))) && !(await inSight(first)))
      await msg(a, `The big one (${once})`).getByRole("button", { name: /Which bank was it/ }).click()
      await a.page.locator(".m.is-lit", { hasText: asked }).waitFor()
      await until("the question is in sight", () => inSight(first))
    })
    await step("and there is a key back to the newest", a, async () => {
      await a.key("Jump to latest").click()
      await until("the answer is in sight", () => inSight(msg(a, `The big one (${once})`)))
      await a.key("Jump to latest").waitFor({ state: "detached" })
    })
    await step("of what was selected, only that is quoted", a, async () => {
      await first.locator("p").first().evaluate((p) => {
        const words = p.firstChild, from = words.data.indexOf("bank was it"), part = document.createRange()
        part.setStart(words, from)
        part.setEnd(words, from + "bank was it".length)
        getSelection().removeAllRanges()
        getSelection().addRange(part)
      })
      await tool(a, asked, "Reply")
      await over.getByText("bank was it").waitFor()
      await sends(a, `Ours (${once})`)
      const quote = await msg(a, `Ours (${once})`).locator(".quote").innerText()
      must(quote.includes("bank was it") && !quote.includes("Which"), `only the part in ${quote}`)
      await a.snap("reply")
    })
  },

  async like() {
    const a = await visit("alice"), words = `It's out (${once})`, m = msg(a, words)
    await a.enter()
    const id = stage("say", "bob", "alice", words)
    await chat(a, "bob")
    await m.waitFor()
    const said = () => m.locator(".m-body").innerText(), text = await said()
    await step("a message can be answered, copied and picked, and nothing else", a, async () => {
      await m.locator(".bubble").hover()
      const keys = await m.locator(".tools button").evaluateAll((all) => all.map((x) => x.ariaLabel))
      must(keys.join() === "Reply,Copy,Select several", `those three, not ${keys}`)
    })
    await step("a like from an older app isn't shown, as it comes in and once the page is opened again", a, async () => {
      stage("api", "bob", "PUT", `/v1/messages/${id}/like`)
      stage("say", "bob", "alice", `After it (${once})`)
      await msg(a, `After it (${once})`).waitFor()
      must((await said()) === text, `"${text}" as before`)
      await a.page.reload()
      await m.waitFor()
      must((await said()) === text, `"${text}" as before`)
    })
  },

  async runs() {
    const a = await visit("alice"), { group, channel, people } = kept(), [one, two] = [msg(a, `One (${once})`), msg(a, `Two (${once})`)]
    await a.enter()
    stage("say", "bob", "channel", `Anything else (${once})?`)
    stage("say", "carol", "channel", `One (${once})`)
    stage("say", "carol", "channel", `Two (${once})`)
    await step("what someone says in a row has their name once, and their picture by the last", a, async () => {
      await a.go(`/groups/${group}/${channel}`)
      await one.locator(".who", { hasText: "carol" }).waitFor()
      await two.getByRole("button", { name: "carol's profile" }).waitFor()
      must((await two.locator(".who").count()) === 0, "no name over the second")
      must((await one.getByRole("button", { name: "carol's profile" }).count()) === 0, "no picture by the first")
    })
    await step("the picture opens their page", a, async () => {
      await two.getByRole("button", { name: "carol's profile" }).click()
      await at(a, new RegExp(`/contacts/${people.carol}$`))
    })
  },

  async mention() {
    const a = await visit("alice"), { group, channel } = kept(), names = a.page.getByRole("listbox", { name: "Mention" })
    await a.enter()
    const all = names.getByRole("option"), on = names.getByRole("option", { selected: true })
    await step("@ opens who can be named, and the arrows go through them and round", a, async () => {
      await a.go(`/groups/${group}/${channel}`)
      await box(a).click()
      await a.page.keyboard.type("@")
      await names.getByRole("option", { name: /Payments API/ }).waitFor()
      // The people come with my groups, the sessions with the channels of this one.
      await names.getByRole("option", { name: /bob$/ }).waitFor()
      const every = await all.allInnerTexts(), is = (i) => until(`number ${i + 1} is picked`, async () => (await on.innerText()) === every.at(i))
      must(every.length >= 4 && !every.some((x) => /alice/.test(x)), `sessions and people but me: ${every}`)
      await is(0)
      await a.page.keyboard.press("ArrowDown")
      await is(1)
      await a.page.keyboard.press("ArrowUp")
      await a.page.keyboard.press("ArrowUp")
      await is(-1)
    })
    await step("letters narrow it, Enter writes the name, and only that session gets it", a, async () => {
      await a.page.keyboard.type("paym")
      await until("one is left, and under it the way to bring in others", async () => (await all.allInnerTexts()).map((x) => x.split("\n")[0]).join() === "Payments API,Bring in other sessions…")
      await a.page.keyboard.press("Enter")
      await names.waitFor({ state: "detached" })
      must((await box(a).inputValue()) === "@Payments API ", "the whole name is in the box")
      await sees(a, "Only Payments API gets it")
    })
    await step("deleted into, a name goes as a whole", a, async () => {
      await a.page.keyboard.press("Backspace")
      await a.page.keyboard.press("Backspace")
      await until("the box is empty", async () => (await box(a).inputValue()) === "")
    })
    await step("Escape closes it and leaves what was typed; a person named shows in the message", a, async () => {
      await a.page.keyboard.type("@bo")
      await names.waitFor()
      await a.page.keyboard.press("Escape")
      await names.waitFor({ state: "detached" })
      must((await box(a).inputValue()) === "@bo", "@bo is still there")
      await box(a).fill("")
      await a.page.keyboard.type("@bo")
      await all.first().waitFor()
      await a.page.keyboard.press("Tab")
      await a.page.keyboard.type(`can you look (${once})?`)
      await a.page.keyboard.press("Enter")
      await stored(a, `can you look (${once})?`).locator(".at", { hasText: "@bob" }).waitFor()
      await a.snap("mention")
    })
    await step("with one person, only their sessions that are online can be named", a, async () => {
      stage("say", "bob", "alice", `Looking (${once})`)
      await chat(a, "bob")
      await box(a).click()
      await a.page.keyboard.type("@")
      await names.waitFor()
      const every = await all.allInnerTexts()
      must(every.some((x) => /Payments API/.test(x)) && every.every((x) => /bob's/.test(x)), `bob's sessions: ${every}`)
    })
  },

  // The longest names there can be, written over the short ones in what the server says.
  async names() {
    const PAIRS = { "Payments API": `Payments API that tries a refund again when the bank answers too late ${"and tells who asked for it ".repeat(4)}`.slice(0, 200), "Checkout rewrite": `Checkout rewrite with the address in one step ${"and every field checked while it is typed ".repeat(4)}`.slice(0, 200), bob: "Bartholomew Featherstonehaugh-Ch" }
    const long = async (v) => {
      await v.page.routeWebSocket(/\?token=/, () => {})
      await v.page.route(/\/v1\//, async (r) => {
        const got = await r.fetch(), type = got.headers()["content-type"] ?? ""
        if (!type.includes("json")) return r.fulfill({ response: got })
        let text = await got.text()
        for (const [short, name] of Object.entries(PAIRS)) text = text.replaceAll(`"${short}"`, JSON.stringify(name))
        await r.fulfill({ response: got, body: text })
      })
    }
    /** What of `all` reaches out of `box`. */
    const out = (v, all, box) =>
      v.page.evaluate(([all, box]) => [...document.querySelectorAll(all)].filter((x) => x.offsetWidth).flatMap((x) => {
        const a = x.getBoundingClientRect(), b = x.closest(box).getBoundingClientRect()
        return a.left < b.left - 1 || a.right > b.right + 1 ? [`${x.className || x.tagName} ${Math.round(a.left)}–${Math.round(a.right)} in ${Math.round(b.left)}–${Math.round(b.right)}`] : []
      }), [all, box])
    const inside = async (v, all, box) => {
      const x = await out(v, all, box)
      must(!x.length, `all of it inside ${box}: ${x}`)
    }
    const a = await visit("alice")
    await a.enter()
    const p = await visit("alice", { w: 390, h: 844, touch: true })
    stage("say", "bob", "alice", `As long as it gets (${once})`)
    for (const [v, menu] of [[a, true], [p, false]]) {
      await step(menu ? "with the longest names, who said it and who it goes to stay where they are, and the end of the line is read" : "on a phone, too", v, async () => {
        await long(v)
        await chat(v, "bob")
        await msg(v, `As long as it gets (${once})`).waitFor()
        const to = v.page.locator(menu ? ".to" : ".is-top .to-sub")
        await to.getByText("'s inbox", { exact: true }).waitFor()
        await inside(v, menu ? ".to, .to > *" : ".to-sub, .to-sub > *, .bar-t > *", menu ? ".comp .well" : ".bar-t")
        const { group, channel, topic } = kept()
        await v.go(`/groups/${group}/${channel}${topic ? `/${topic}` : ""}`)
        await v.page.locator(".who").first().waitFor()
        await inside(v, ".who, .who > *", ".bubble, .m-body")
        await inside(v, ".bubble, .nod", ".thread")
        await v.snap(`names-${menu ? "wide" : "phone"}`)
      })
      await step(menu ? "so do the names to mention" : "and the names to mention there", v, async () => {
        await box(v).click()
        await v.page.keyboard.type("@")
        await v.page.locator(".at-menu button").first().waitFor()
        await rest(300)
        await inside(v, ".at-menu button > *", ".at-menu")
      })
    }
  },

  async years() {
    const a = await visit("alice")
    await a.enter()
    stage("say", "bob", "alice", `Of last year (${once})`)
    await step("in another year, a day says which", a, async () => {
      const now = new Date(), next = now.getFullYear() + 1
      await a.page.clock.setFixedTime(new Date(next, 0, 20, 12))
      await chat(a, "bob")
      await msg(a, `Of last year (${once})`).waitFor()
      const day = now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
      await log(a).getByText(day, { exact: false }).last().waitFor()
      await row(a, "bob").getByText(day, { exact: true }).waitFor()
      await a.page.evaluate(() => localStorage.setItem("imbo.language", "zh"))
      await a.page.reload()
      const [y, m, d] = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      await log(a).getByText(`${y} 年 ${m} 月 ${d} 日`).last().waitFor()
      const at = a.page.locator(".row", { has: a.page.getByText("bob", { exact: true }) }).first().getByText(`${y}/${m}/${d}`, { exact: true })
      await at.waitFor()
    })
  },

  async whom() {
    const a = await visit("alice")
    await a.enter()
    stage("say", "bob", "alice", `Ask it yourself (${once})`)
    await step("a message to someone can go to a session of theirs, and says so", a, async () => {
      await chat(a, "bob")
      await a.key("To bob's inbox").click()
      await a.page.getByRole("group", { name: "To", exact: true }).getByRole("button", { name: /Payments API/ }).click()
      await a.page.locator(".comp").getByRole("button", { name: /Payments API/ }).waitFor()
      await sends(a, `Why 30 seconds (${once})?`)
      await msg(a, `Why 30 seconds (${once})?`).locator(".who", { hasText: "Payments API" }).waitFor()
    })
    await step("and to them again", a, async () => {
      await a.page.locator(".comp").getByRole("button", { name: /Payments API/ }).click()
      await a.page.getByRole("group", { name: "To", exact: true }).getByRole("button", { name: /bob's inbox/ }).click()
      await sends(a, `I asked it (${once})`)
      must((await msg(a, `I asked it (${once})`).locator(".who").count()) === 0, "no other place is named")
    })
  },

  async draft() {
    const a = await visit("alice"), words = `Half a thought (${once})`
    await a.enter()
    stage("say", "bob", "alice", `And then (${once})?`)
    await step("what wasn't sent stands in the list once the chat is left", a, async () => {
      await chat(a, "bob")
      await box(a).fill(words)
      await leave(a)
      await until("the draft on its row", async () => /Draft:\s*Half a thought/.test(await row(a, "bob").innerText()))
      await a.snap("draft")
    })
    await step("and in the box again, also after the page is opened again", a, async () => {
      await row(a, "bob").click()
      await until("the words are back", async () => (await box(a).inputValue()) === words)
      await a.page.reload()
      await until("the words are back", async () => (await box(a).inputValue()) === words)
    })
    await step("sent, it is no draft", a, async () => {
      await box(a).press("Enter")
      await stored(a, words).waitFor()
      must((await box(a).inputValue()) === "", "the box is empty")
      await leave(a)
      await until("it is what I said last", async () => /You:\s*Half a thought/.test(await row(a, "bob").innerText()))
    })
  },

  async box() {
    const a = await visit("alice"), tall = () => box(a).evaluate((el) => parseFloat(el.style.height))
    await a.enter()
    stage("say", "bob", "alice", `Write it down (${once})`)
    let low
    await step("Shift+Enter is a new line; the box grows with them up to its limit, then scrolls", a, async () => {
      await chat(a, "bob")
      must(await a.key("Send", true).isDisabled(), "nothing to send yet")
      low = await tall()
      await box(a).click()
      await a.page.keyboard.type("one")
      await a.page.keyboard.press("Shift+Enter")
      await a.page.keyboard.type("two")
      must((await box(a).inputValue()) === "one\ntwo", "two lines")
      must((await tall()) > low, "taller than one line")
      await box(a).fill(lines("Row", 30))
      must((await tall()) === 140, `140 at the most, not ${await tall()}`)
      must(await box(a).evaluate((el) => el.scrollHeight > el.clientHeight), "the rest is scrolled to")
    })
    await step("the lines go as one message, and the box is low again", a, async () => {
      await box(a).fill(`First line (${once})`)
      await a.page.keyboard.press("Shift+Enter")
      await a.page.keyboard.type("second line")
      await a.page.keyboard.press("Enter")
      await stored(a, `First line (${once})`).getByText("second line").waitFor()
      await until("as low as before", async () => (await tall()) === low)
    })
    await step("over 32,000 characters it says so and keeps them", a, async () => {
      await box(a).fill("x".repeat(32_001))
      await box(a).press("Enter")
      const said = a.text("Messages can be up to 32,000 characters. This one has 32,001.")
      await said.waitFor()
      await rest(3000)
      must(await said.isVisible(), "a long one is there for longer than a short one")
      await said.waitFor({ state: "hidden", timeout: 2500 })
      must((await box(a).inputValue()).length === 32_001, "nothing is lost")
      await box(a).fill("")
    })
  },

  async coming() {
    const a = await visit("alice"), value = () => box(a).inputValue(), clear = () => box(a).fill("")
    // Answers that keep coming in, after each of which the box is drawn anew, as it is when a list was fetched. The event it
    // is told of is made up; what it does with it, and when, is its own.
    const feed = () =>
      a.page.evaluate(() => {
        window.fed = 0
        const lane = async () => {
          while (window.fed >= 0) {
            await (await fetch("/favicon.svg")).text()
            const el = document.activeElement
            for (const type of window.fed++ % 2 ? ["focusout"] : ["focusin", "mouseup"]) el.dispatchEvent(new Event(type, { bubbles: true }))
          }
        }
        for (let i = 0; i < 3; i++) void lane()
      })
    const full = () => a.page.evaluate(() => [window.fed, (window.fed = -9)][0])
    await a.enter()
    stage("say", "bob", "alice", `Keep it (${once})`)
    await chat(a, "bob")
    await clear()
    await box(a).focus()
    await step("TC-WEB-072, 1: words put in at once stay, whatever comes in meanwhile", a, async () => {
      const lost = []
      await feed()
      for (let i = 0; i < 300; i++) {
        const had = i % 10 ? await value() : (await clear(), "")
        await a.page.keyboard.insertText(`w${i}.`)
        if ((await value()) !== `${had}w${i}.`) lost.push(i)
      }
      const n = await full()
      must(n > 300, `enough came in, not ${n}`)
      must(!lost.length, `none of 300 is lost, not ${lost.length}: ${lost.slice(0, 20)}`)
    })
    await step("TC-WEB-072, 2: nor is a word lost, doubled or ended early that an input method is still making", a, async () => {
      const cdp = chrome ? await tools(a) : undefined
      // Only Chromium lets a script be an input method; elsewhere the page gets the events of one.
      const tell = (kind, words, isComposing) =>
        a.page.evaluate(
          ([kind, words, isComposing]) => {
            const el = document.activeElement, from = (window.from ??= el.value)
            if (kind) el.dispatchEvent(new CompositionEvent(kind, { bubbles: true, data: words }))
            if (kind === "compositionstart") return
            Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, from + words)
            el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: isComposing ? "insertCompositionText" : "insertFromComposition", data: words, isComposing }))
            if (!isComposing) window.from = undefined
          },
          [kind, words, isComposing],
        )
      await a.page.evaluate(() => ((window.ends = 0), addEventListener("compositionend", () => window.ends++, true)))
      await clear()
      await feed()
      const wrong = []
      for (let i = 0; i < 30; i++) {
        const had = i % 10 ? await value() : (await clear(), "")
        if (!cdp) await tell("compositionstart", "")
        for (const words of ["n", "ni", "ni h", "ni ha", "ni hao"]) {
          await (cdp ? cdp.send("Input.imeSetComposition", { text: words, selectionStart: words.length, selectionEnd: words.length }) : tell("compositionupdate", words, true))
          await rest(10)
          if ((await value()) !== had + words) wrong.push(`${i}: “${await value()}”, not “${had + words}”`)
        }
        const early = await a.page.evaluate(() => window.ends)
        if (early !== i) wrong.push(`${i}: ended ${early} times before it was picked`)
        await (cdp ? cdp.send("Input.insertText", { text: "你好" }) : tell("compositionend", "你好", false))
        await rest(10)
        if ((await value()) !== `${had}你好`) wrong.push(`${i}: “${await value()}”, not “${had}你好”`)
      }
      const n = await full()
      must(n > 300, `enough came in, not ${n}`)
      must(!wrong.length, wrong.slice(0, 5).join("; "))
      await clear()
    })
  },

  async between() {
    const a = await visit("alice"), { group, main, channel, topic } = kept(), lists = [], groups = [], on = a.key("Channel payments, New messages")
    let hold = false, fail = 0
    await a.enter()
    // Two channels that are read, and neither of them open.
    for (const id of [main, channel, topic]) {
      await a.go(`/groups/${group}/${id}`)
      await until("it is read", () => !api("alice", "GET", `/v1/groups/${group}/channels`).channels.some((c) => c.id === id && c.unread))
    }
    for (const name of ["Channel General", "Channel payments"]) await a.key(name, true).waitFor()
    await a.page.route(/\/v1\/groups(\/\d+\/channels)?$/, async (r) => {
      const channels = r.request().url().endsWith("/channels")
      if (channels && fail && fail--) return r.abort()
      const response = await r.fetch(), give = () => r.fulfill({ response })
      // A list from before the first words may still be on its way: it is let through, and the one that follows it is held.
      const early = channels && !(await response.json()).channels.some((c) => c.id === main && c.unread)
      if (hold && !early) (channels ? lists : groups).push(give)
      else await give()
    })
    const all = (held) => Promise.all(held.splice(0).map((give) => give()))
    await step("TC-WEB-073, 1: said in one channel while the list is on its way for another, it is in the list all the same", a, async () => {
      hold = true
      stage("say", "bob", "main", `One (${once})`)
      await until("the groups are asked for", () => groups.length)
      await all(groups)
      await until("the channels are, too", () => lists.length)
      // The server has answered them already, without this one.
      stage("say", "bob", "channel", `Two (${once})`)
      await until("the page was told of it", () => groups.length)
      await all(lists)
      await rest(100)
      hold = false
      await all(groups)
      await a.key("Channel General, 1 new message").waitFor()
      await on.waitFor({ timeout: 5000 })
    })
    await step("TC-WEB-073, 2: so it is when the list couldn't be had the first time", a, async () => {
      await a.go(`/groups/${group}/${channel}`)
      await msg(a, `Two (${once})`).waitFor()
      await a.go(`/groups/${group}/${topic}`)
      await a.key("Channel payments", true).waitFor()
      await rest(1500)
      expects(a, /Failed to load resource|access control checks|NetworkError|internal error/)
      // Twice: one that is cut off is asked for once more at once.
      fail = 2
      stage("say", "bob", "channel", `Three (${once})`)
      await until("it wasn't had", () => !fail)
      // The page looks for itself every so often.
      await on.waitFor({ timeout: 25000 })
    })
  },

  async refused() {
    const a = await visit("alice")
    await a.enter()
    stage("say", "bob", "alice", `Is it on (${once})?`)
    expects(a, /\/v1\/messages$/)
    /** The server's next answer to a message is a refusal. */
    const refuses = (status, type, detail, headers = {}) => a.page.route("**/v1/messages", (r) => r.fulfill({ status, headers, contentType: "application/problem+json", body: JSON.stringify({ type, title: "No", status, detail }) }), { times: 1 })
    const tries = async (words) => (await box(a).fill(words), await box(a).press("Enter"))
    await step("a fault is told beside the message, and Send again sends it, once", a, async () => {
      await chat(a, "bob")
      const words = `It is on (${once})`
      await refuses(500, "/errors/internal", "The server tripped.")
      await tries(words)
      await msg(a, words).getByText("The server tripped.").waitFor()
      await a.snap("refused")
      await msg(a, words).getByRole("button", { name: "Send again" }).click()
      await stored(a, words).waitFor()
      await msg(a, words).getByRole("button", { name: "Send again" }).waitFor({ state: "detached" })
      must((await log(a).getByText(words).count()) === 1, "it is there once")
    })
    /** The next `n` messages come too soon for the server, which wants `secs` between them. */
    const soon = (n, secs) => {
      const tries = []
      return a.page.route("**/v1/messages", (r) => (tries.push(Date.now()), r.fulfill({ status: 429, headers: { "retry-after": String(secs), "access-control-expose-headers": "retry-after" }, contentType: "application/problem+json", body: JSON.stringify({ type: "/errors/rate-limited", title: "No", status: 429, detail: "Slow down." }) })), { times: n }).then(() => tries)
    }
    await step("too fast, it goes out by itself when it may, and what was written after it after it", a, async () => {
      const [first, then] = ["Too fast", "Right behind"].map((x) => `${x} (${once})`), tried = await soon(2, 2)
      await tries(first)
      await until("it was refused", () => tried.length === 1)
      await tries(then)
      for (const x of [first, then]) await msg(a, x).getByRole("img", { name: "Sending…" }).waitFor()
      await stored(a, first).waitFor({ timeout: 8000 })
      must(tried.length === 2 && tried[1] - tried[0] >= 2000, `it waited as long as it was told: ${tried}`)
      await stored(a, then).waitFor()
      const all = await log(a).innerText()
      must(all.indexOf(first) < all.indexOf(then) && !all.includes("Sending too fast"), "in the order they were written")
    })
    await step("while it waits it can be thrown away", a, async () => {
      const words = `Never mind (${once})`, tried = await soon(1, 10)
      await tries(words)
      await until("it was refused", () => tried.length === 1)
      await tool(a, words, "Discard")
      await msg(a, words).waitFor({ state: "detached" })
      await rest(11_000)
      must(!(await msg(a, words).count()), "it didn't go")
    })
    await step("still too fast the fifth time it went by itself, it says so and waits for Send again", a, async () => {
      const words = `Far too fast (${once})`, tried = await soon(6, 1)
      await tries(words)
      await msg(a, words).getByText("Sending too fast. Try again in 1 s.").waitFor({ timeout: 15_000 })
      must(tried.length === 6, `sent, and five times more: ${tried.length}`)
      await rest(2000)
      must(tried.length === 6, "and not once more")
      await msg(a, words).getByRole("button", { name: "Send again" }).click()
      await stored(a, words).waitFor()
    })
    await step("where trying again is no use there is only Discard", a, async () => {
      const words = `Blocked (${once})`
      await refuses(403, "/errors/blocked", "Blocked.")
      await tries(words)
      await msg(a, words).getByText("bob doesn't accept your messages.").waitFor()
      must((await msg(a, words).getByRole("button", { name: "Send again" }).count()) === 0, "no Send again")
      await a.page.reload()
      await msg(a, words).getByText("bob doesn't accept your messages.").waitFor()
      await msg(a, words).locator(".retry", { hasText: "Discard" }).click()
      await msg(a, words).waitFor({ state: "detached" })
    })
  },

  async offline() {
    const a = await visit("alice"), [stays, dropped, lost] = ["Kept", "Dropped", "Lost answer"].map((x) => `${x} (${once})`)
    await a.enter()
    // The dev server's own connection stays: when it comes back that one loads the page anew.
    await a.page.routeWebSocket(/\?token=/, () => {})
    expects(a, /ERR_INTERNET_DISCONNECTED|ERR_FAILED|WebSocket/)
    const tries = async (words) => (await box(a).fill(words), await box(a).press("Enter"))
    const banner = a.page.getByText("You're offline. What you send is kept and goes out once you're back.")
    await step("without a connection what is said waits, and can be thrown away", a, async () => {
      await a.go(`/sessions/${kept().agents["Faster first screen"]}`)
      await box(a).waitFor()
      // The settings are in a file of their own, which comes once the first page is here.
      await a.page.waitForLoadState("networkidle")
      await a.page.context().setOffline(true)
      await tries(stays)
      await banner.waitFor()
      await tries(dropped)
      for (const words of [stays, dropped]) await msg(a, words).getByRole("img", { name: "Goes out once you're back" }).waitFor()
      await a.snap("offline")
      await tool(a, dropped, "Discard")
      await msg(a, dropped).waitFor({ state: "detached" })
    })
    await step("beside a chat, too, it says that what is there may be old", a, async () => {
      const old = a.page.getByText("You're offline. This is how it stood before. It's brought up to date once you're back.")
      await a.key("Settings").click()
      await a.sheet().getByText(/^You're offline\. This is how it stood before/).waitFor()
      await a.page.keyboard.press("Escape")
      await a.sheet().waitFor({ state: "detached" })
      await a.page.getByRole("navigation", { name: "Go to" }).getByRole("button", { name: /Chats/ }).click()
      await list(a).getByRole("button", { name: /^Contacts/ }).click()
      await until("said beside a contact", async () => (await old.count()) === 1)
      await a.page.getByRole("navigation", { name: "Go to" }).getByRole("button", { name: /Sessions/ }).click()
      await until("and in a chat only that what is sent goes later", async () => (await old.count()) === 0 && (await banner.count()) === 1)
    })
    await step("back, it goes out by itself", a, async () => {
      await a.page.context().setOffline(false)
      await stored(a, stays).waitFor({ timeout: 15_000 })
      await banner.waitFor({ state: "detached", timeout: 15_000 })
      await until("the one that was kept, once", async () => (await log(a).getByText(stays).count()) === 1 && (await log(a).getByText(dropped).count()) === 0)
    })
    await step("one whose answer got lost is asked for again and stored once", a, async () => {
      let asked = 0
      await a.page.route(/\/v1\/agents\/[^/]+\/messages$/, async (r) => {
        if (r.request().method() !== "POST" || asked++) return r.continue()
        await r.fetch()
        await r.abort()
      })
      await tries(lost)
      await until("it went out again", () => asked > 1, 15_000)
      await stored(a, lost).waitFor()
      await until("it is there once", async () => (await log(a).getByText(lost).count()) === 1)
      await a.page.reload()
      await stored(a, lost).waitFor()
      must((await log(a).getByText(lost).count()) === 1, "and once on the server")
    })
    const posts = /\/v1\/agents\/[^/]+\/messages$/, pages = /\/v1\/agents\/[^/]+\/messages(\?.*)?$/
    await step("opened again before the server had it, the page sends it then, once", a, async () => {
      const early = `Early (${once})`
      await a.page.route(posts, (r) => (r.request().method() === "POST" ? undefined : r.fallback()))
      await tries(early)
      await msg(a, early).waitFor()
      await a.page.unroute(posts)
      await a.page.reload()
      await stored(a, early).waitFor()
      await until("nothing is kept of it", () => a.page.evaluate((w) => !Object.values({ ...localStorage }).some((x) => x.includes(w)), early))
      await a.page.reload()
      await stored(a, early).waitFor()
      must((await log(a).getByText(early).count()) === 1, "it is there once")
    })
    await step("said where the messages couldn't be fetched, it is seen with them once they can", a, async () => {
      const blind = `Blind (${once})`
      expects(a, /503|500/)
      await a.page.route(pages, (r) => (r.request().method() === "GET" ? r.fulfill({ status: 500, contentType: "application/problem+json", body: JSON.stringify({ type: "/errors/internal", title: "No", status: 500, detail: "The server tripped." }) }) : r.fallback()))
      await a.page.reload()
      await a.key("Try again").waitFor()
      await a.page.unroute(pages)
      await tries(blind)
      await stored(a, blind).waitFor()
      await stored(a, lost).waitFor()
    })
  },

  // The server's answer is changed on its way: what a computer says when it can't open a session.
  async why() {
    const a = await visit("alice"), id = kept().agents["Release notes"], over = log(a).locator(".halt").last()
    await a.enter()
    await a.go("/sessions")
    let detail = ""
    await a.page.route("**/v1/agents", async (r) => {
      const got = await r.fetch(), body = await got.json(), x = body.agents.find((x) => x.id === id)
      Object.assign(x, { online: false, state: undefined, wakeable: true, wake: { state: "failed", detail, at: new Date().toISOString() } })
      await r.fulfill({ response: got, json: body })
    })
    const says = async (lang, given, shown) => {
      detail = given
      await a.page.evaluate((l) => localStorage.setItem("imbo.language", l), lang)
      await a.go(`/sessions/${id}`)
      await over.getByText(shown).waitFor()
    }
    const path = "/Users/alice/Projects/a-rather-long-folder-name/docs-site"
    await step("why a session didn't open is said in Chinese", a, async () => {
      await says("zh", "The computer didn't answer.", "那台电脑没有应答。现在说的话会留着，它再打开时就会收到。")
    })
    await step("so is one that names a folder", a, async () => {
      await says("zh", `Its folder ${path} is gone.`, `它的文件夹 ${path} 不在了。现在说的话会留着`)
      await a.snap("why-zh")
    })
    await step("what a tool says itself stays as it is", a, async () => {
      await says("zh", "error: rate limit reached (429)", "error: rate limit reached (429) 现在说的话会留着")
      await says("zh", "Claude Code couldn't open it: error: unknown option '--bg'", "Claude Code 没打开它：error: unknown option '--bg' 现在说的话会留着")
    })
    await step("on a phone a long folder name stays in the card", a, async () => {
      await a.page.setViewportSize({ width: 390, height: 844 })
      await says("zh", `Its folder ${path}/${"refunds_reconciliation_".repeat(4)} is gone.`, "不在了")
      must(await over.evaluate((el) => el.scrollWidth <= el.clientWidth), "it is no wider than the card")
      await a.snap("why-phone")
      await a.page.setViewportSize({ width: 1280, height: 800 })
    })
    await step("in English all of them do", a, async () => {
      await says("en", `Its folder ${path} is gone.`, `Its folder ${path} is gone. What you say now is kept`)
    })
  },

  async unread() {
    // Low, so that it can be scrolled.
    const a = await visit("alice", { h: 500 }), line = a.page.locator(".news"), count = (r) => r.locator(".unread")
    await a.enter()
    stage("say", "bob", "alice", lines("Before", 24))
    await step("what comes while a chat is closed is counted in the list, and stands under a line in it", a, async () => {
      await chat(a, "bob")
      await msg(a, `Before (${once})`).waitFor()
      await leave(a)
      await count(row(a, "bob")).waitFor({ state: "detached" })
      stage("say", "bob", "alice", `New one (${once})`)
      stage("say", "bob", "alice", lines("New two", 24))
      await until("2 on its row", async () => (await count(row(a, "bob")).allInnerTexts())[0] === "2")
      await row(a, "bob").click()
      await line.getByText("2 new messages").waitFor()
      must(await line.evaluate((el, words) => el.nextElementSibling.textContent.includes(words), `New one (${once})`), "the line is over the first of them")
      await a.snap("unread")
    })
    await step("opened by its address it stands on the line too, though what is over it folds only once it is drawn", a, async () => {
      const to = new URL(a.page.url()).pathname
      await a.go("/contacts")
      stage("say", "bob", "alice", `Cold one (${once})`)
      stage("say", "bob", "alice", lines("Cold two", 24))
      await a.go(to)
      await line.getByText("2 new messages").waitFor()
      await still(a)
      const top = await fromTop(line)
      must(top >= 0 && top < 40, `the line is at the top: ${top}`)
    })
    await step("said where nothing is open, it is in the list at once, not only when the page next looks for itself", a, async () => {
      const { group, channel } = kept()
      await leave(a)
      for (const n of [1, 2, 3]) {
        stage("say", "bob", "alice", `At once ${n} (${once})`)
        await until(`${n} in the list`, () => row(a, "bob").getByText(`At once ${n} (${once})`).isVisible(), 2000)
        await rest(1200)
      }
      await a.go(`/groups/${group}/${channel}`)
      await msg(a, "Refunds over 500").waitFor()
      await a.key("Channel General").click()
      await a.key("Channel payments", true).waitFor()
      stage("say", "bob", "channel", `In payments (${once})`)
      await a.key("Channel payments, New messages").waitFor({ timeout: 2000 })
      await chat(a, "bob")
      await msg(a, `At once 3 (${once})`).waitFor()
    })
    await step("read, it is counted no more, and opened again it has no line", a, async () => {
      await leave(a)
      await count(row(a, "bob")).waitFor({ state: "detached" })
      await row(a, "bob").click()
      await msg(a, `New two (${once})`).waitFor()
      await rest(700)
      must((await line.count()) === 0, "no line")
    })
    await step("one that comes while I read further up is counted on the key back to the newest", a, async () => {
      await log(a).evaluate((el) => (el.scrollTop = 0))
      await a.key("Jump to latest", true).waitFor()
      stage("say", "bob", "alice", `While up (${once})`)
      await a.key("Jump to latest, 1 new message").click()
      await until("it is in sight", () => inSight(msg(a, `While up (${once})`)))
      must((await line.count()) === 0, "no line for what comes while the chat is open")
    })
    await step("a session's are counted and shown the same way", a, async () => {
      const { agents } = kept(), id = agents["Release notes"], it = a.page.getByRole("region", { name: "Sessions", exact: true }).locator(".ses", { hasText: "Release notes" }).first()
      const isRead = () => until("it is read", () => JSON.parse(stage("api", "alice", "GET", "/v1/agents")).agents.find((x) => x.id === id).unread === 0, 15_000)
      await a.go(`/sessions/${id}`)
      await box(a).waitFor()
      await isRead()
      await a.go(`/sessions/${agents["Faster first screen"]}`)
      await box(a).waitFor()
      stage("reply", "Release notes", `Draft one (${once})`)
      stage("reply", "Release notes", `Draft two (${once})`)
      await until("2 on its row", async () => (await count(it).allInnerTexts())[0] === "2")
      await it.click()
      await line.getByText("2 new messages").waitFor()
      await isRead()
    })
  },

  async late() {
    // Low, so that what is new doesn't fit.
    const a = await visit("alice", { h: 500 }), line = a.page.locator(".news"), slow = /\/v1\/conversations\/\d+\/messages/
    await a.enter()
    const says = (what) => (stage("say", "bob", "alice", `${what} one (${once})`), stage("say", "bob", "alice", lines(`${what} two`, 24)))
    /** The messages of a chat take 8 seconds to come, from `opens` on; and the line is over the new ones. */
    const comes = async (what, opens) => {
      await a.page.route(slow, async (r) => (await rest(8000), r.continue().catch(() => {})))
      await opens()
      // One that was asked for before is waited for first, and takes as long.
      await line.getByText("2 new messages").waitFor({ timeout: 25_000 })
      must(await line.evaluate((el, words) => el.nextElementSibling.textContent.includes(words), `${what} one (${once})`), "the line is over the first of them")
      await a.page.unroute(slow)
      await still(a)
      await rest(500)
    }
    const lands = async () => {
      const top = await fromTop(line)
      must(top >= 0 && top < 40, `the line is at the top: ${top}`)
    }
    const again = async (what) => {
      await leave(a)
      await row(a, "bob").locator(".unread").waitFor({ state: "detached" })
      says(what)
      await until("2 on its row", async () => (await row(a, "bob").locator(".unread").allInnerTexts())[0] === "2")
    }
    await step("opened again on a slow line, what is new still stands under a line, and it opens there", a, async () => {
      stage("say", "bob", "alice", lines("Early", 24))
      await chat(a, "bob")
      await msg(a, `Early (${once})`).waitFor()
      await again("Again")
      await comes("Again", () => row(a, "bob").click())
      await lands()
      stage("say", "bob", "alice", `Again three (${once})`)
      await msg(a, `Again three (${once})`).waitFor()
      must((await line.count()) === 1 && (await line.innerText()).trim() === "2 new messages", "what comes from then on isn't counted on it")
    })
    await step("gone up to read meanwhile, it stays there", a, async () => {
      await again("Up")
      await comes("Up", async () => {
        await row(a, "bob").click()
        await msg(a, `Again three (${once})`).waitFor()
        await rest(500)
        await log(a).evaluate((el) => (el.scrollTop -= 300))
        await until("what it was opened on is out of sight", async () => !(await inSight(msg(a, `Again three (${once})`))))
      })
      must(!(await inSight(line)), "the line is further down")
      await a.key("Jump to latest, 2 new messages").waitFor()
    })
    await step("so it does the first time a chat is opened", a, async () => {
      const to = new URL(a.page.url()).pathname
      await a.go("/contacts")
      says("First")
      await comes("First", () => a.go(to))
      await lands()
    })
  },

  async receipts() {
    const a = await visit("alice"), b = await visit("bob"), m = msg(a, `Seen it (${once})?`)
    await a.enter()
    await b.enter()
    stage("say", "bob", "alice", `Tell me (${once})`)
    const who = (m) => m.getByRole("button", { name: "Who's read it" }), menu = (m) => m.getByRole("group", { name: "Who's read it" })
    await step("until they read it, it says so and who hasn't", a, async () => {
      await chat(a, "bob")
      await sends(a, `Seen it (${once})?`)
      await m.getByTitle("0 of 1 read").waitFor()
      await who(m).click()
      await menu(m).getByText("Not yet").waitFor()
      await menu(m).getByText("bob", { exact: true }).waitFor()
      const from = await menu(m).evaluate((el) => Math.round(el.querySelector("p").getBoundingClientRect().left - el.getBoundingClientRect().left))
      must(from === 16, `the names stand 16 in from its edge, not ${from}`)
      await a.page.keyboard.press("Escape")
      await menu(m).waitFor({ state: "detached" })
    })
    await step("once they opened the chat it is read, by itself", a, async () => {
      await chat(b, "alice")
      await msg(b, `Seen it (${once})?`).waitFor()
      await m.getByTitle("Read by all").waitFor({ timeout: 15_000 })
      await who(m).click()
      await menu(m).getByRole("heading", { name: "Read", exact: true }).waitFor()
      must((await menu(m).getByText("Not yet").count()) === 0, "nobody is left")
      await a.snap("receipts")
    })
    await step("in a channel it names the sessions, and whose they are", a, async () => {
      const { group, channel } = kept(), all = msg(a, `To all (${once})`)
      await a.go(`/groups/${group}/${channel}`)
      await sends(a, `To all (${once})`)
      await who(all).click()
      await menu(all).getByText("Payments API · bob").waitFor()
    })
    await step("pressed beside it, the names go and nothing else is done", a, async () => {
      const here = a.page.url(), other = a.key("Channel General")
      await other.click()
      await menu(msg(a, `To all (${once})`)).waitFor({ state: "detached" })
      await rest(200)
      must(a.page.url() === here, "still in this channel")
      await other.click()
      await until("the next press is for what it is on", () => a.page.url() !== here)
    })
  },

  async prefs() {
    const a = await visit("alice"), first = () => list(a).locator(".row b").first().innerText()
    await a.enter()
    stage("say", "carol", "alice", `Lunch (${once})?`)
    const { id } = JSON.parse(stage("api", "alice", "GET", "/v1/conversations")).conversations.find((c) => c.peer?.id === kept().people.carol)
    stage("api", "alice", "POST", `/v1/conversations/${id}/prefs`, JSON.stringify({ pinned: false, marked_unread: false, notify: "all" }))
    stage("say", "bob", "alice", `On my way (${once})`)
    const number = row(a, "carol").locator(".unread"), dot = row(a, "carol").getByLabel("Unread", { exact: true })
    await step("a pinned chat is on top, also after the page is opened again", a, async () => {
      await a.go("/contacts")
      await until("carol is under bob", async () => (await row(a, "carol").isVisible()) && (await first()) !== "carol")
      await does(a, "carol", "Pin")
      await until("carol is on top", async () => (await first()) === "carol")
      // It shows before the server has it, and a page that is opened again drops what is still on its way there.
      await until("the server has it", () => JSON.parse(stage("api", "alice", "GET", "/v1/conversations")).conversations.find((c) => c.id === id).pinned)
      await a.page.reload()
      await row(a, "carol").waitFor()
      must((await first()) === "carol", "still on top")
      await does(a, "carol", "Unpin")
      await until("she isn't any more", async () => (await first()) !== "carol")
    })
    await step("marked read its number goes, marked unread it has a dot until it is opened", a, async () => {
      await does(a, "carol", "Mark as read")
      await number.waitFor({ state: "detached" })
      await does(a, "carol", "Mark as unread")
      await dot.waitFor()
      await row(a, "carol").click()
      await msg(a, `Lunch (${once})?`).waitFor()
      await dot.waitFor({ state: "detached" })
      await leave(a)
    })
    await step("a muted one counts, but not on the rail", a, async () => {
      const rail = () => a.page.getByRole("navigation", { name: "Go to" }).getByRole("button", { name: /Chats$/ }).innerText(), was = await rail()
      await does(a, "carol", "Mute")
      stage("say", "carol", "alice", `At one (${once})`)
      await until("1 on her row", async () => (await number.allInnerTexts())[0] === "1")
      must((await rail()) === was, "the rail counts what it did")
      await a.snap("prefs")
      await does(a, "carol", "Unmute")
      await until("the rail counts her", async () => (await rail()) !== was)
    })
    await step("removed, a chat can be brought back, or comes back with what is said next", a, async () => {
      await does(a, "carol", "Remove")
      await row(a, "carol").waitFor({ state: "detached" })
      await sees(a, "carol is off this list until its next message.")
      await a.key("Undo").click()
      await row(a, "carol").waitFor()
      await does(a, "carol", "Remove")
      await row(a, "carol").waitFor({ state: "detached" })
      stage("say", "carol", "alice", `Still there (${once})?`)
      await row(a, "carol").getByText(`Still there (${once})?`).waitFor()
    })
  },

  async remark() {
    const a = await visit("alice"), dot = row(a, "carol").getByLabel("Unread", { exact: true })
    await a.enter()
    stage("say", "carol", "alice", `Later (${once})`)
    await step("marked unread after it was read on this page, opening it takes the dot off", a, async () => {
      await a.go("/contacts")
      await row(a, "carol").click()
      await msg(a, `Later (${once})`).waitFor()
      await leave(a)
      await row(a, "carol").locator(".unread").waitFor({ state: "detached" })
      await does(a, "carol", "Mark as unread")
      await dot.waitFor()
      await row(a, "carol").click()
      await dot.waitFor({ state: "detached" })
    })
  },

  async search() {
    const a = await visit("alice"), word = `kiwi${once}`, hit = (words) => a.page.locator(".m.is-hit", { hasText: words }).locator("mark", { hasText: word }).waitFor()
    await a.enter()
    for (const words of ["First", "Second", "Third"]) stage("say", "bob", "alice", `${words} ${word}`)
    await step("typed at once, it is counted and marked, the newest first", a, async () => {
      await chat(a, "bob")
      await a.key("Search here").click()
      await seekbar(a).waitFor()
      await a.page.keyboard.type(word)
      await found(a, "3 / 3")
      await hit("Third")
    })
    await step("its keys, and Enter with Shift, go back and forth and round", a, async () => {
      const field = seekbar(a).getByRole("textbox")
      await a.key("The one before").click()
      await found(a, "2 / 3")
      await hit("Second")
      await field.press("Enter")
      await found(a, "1 / 3")
      await field.press("Enter")
      await found(a, "3 / 3")
      await field.press("Shift+Enter")
      await found(a, "1 / 3")
      await a.key("The one after").click()
      await found(a, "2 / 3")
      await a.snap("search")
    })
    await step("what isn't there is said so, and Escape ends it", a, async () => {
      await seekbar(a).getByRole("textbox").fill(`plum${once}`)
      await found(a, "Not found")
      must((await a.key("The one before").isDisabled()) && (await a.key("The one after").isDisabled()), "nowhere to go")
      await a.page.keyboard.press("Escape")
      await seekbar(a).waitFor({ state: "detached" })
      must((await a.page.locator(".thread mark").count()) === 0, "nothing is marked")
    })
  },

  async searchsession() {
    const a = await visit("alice"), { agents } = kept(), word = `quince${once}`
    await a.enter()
    await step("on a session's page only what was said there is found", a, async () => {
      for (const title of ["Checkout rewrite", "Release notes"]) {
        await a.go(`/sessions/${agents[title]}`)
        await sends(a, `Look for ${word}`)
      }
      await seeks(a, word)
      await until("something is found", async () => / \/ /.test(await seekbar(a).getByRole("status").innerText()))
      const count = await seekbar(a).getByRole("status").innerText()
      must(count === "1 / 1", `one here, not ${count}`)
    })
  },

  async finder() {
    const a = await visit("alice"), { agents, group, channel, people } = kept(), all = finder(a).getByRole("option")
    await a.enter()
    await step("a session is found by a few letters of its name, and Enter opens it", a, async () => {
      await a.go("/sessions")
      await a.key("Jump to").waitFor()
      await finds(a, "release no")
      await finder(a).getByRole("option", { name: /^Release notes/, selected: true }).waitFor()
      await a.page.keyboard.press("Enter")
      await at(a, new RegExp(`/sessions/${agents["Release notes"]}$`))
      await finder(a).waitFor({ state: "detached" })
    })
    await step("sessions are found by their tool and by their folder", a, async () => {
      await finds(a, "claude code")
      await finder(a).getByRole("option", { name: /^(Checkout rewrite|Faster first screen|Release notes)/ }).first().waitFor()
      await finder(a).getByRole("combobox").fill("blog")
      await finder(a).getByRole("option", { name: /^Release notes/ }).waitFor()
      await finder(a).getByRole("option", { name: "New session in blog" }).waitFor()
      await a.snap("finder")
      await a.page.keyboard.press("Escape")
      await finder(a).waitFor({ state: "detached" })
    })
    await step("closed while it still comes in, it goes from there, and opened again the page doesn't get lighter first", a, async () => {
      // How dim the page is: what comes in is stopped 50 ms in and closed, what goes out is stopped 90 ms in and opened again.
      const [came, most, went, least, end] = await a.page.evaluate(async () => {
        const press = (key, metaKey = false) => dispatchEvent(new KeyboardEvent("keydown", { key, metaKey, bubbles: true, cancelable: true })), frame = () => new Promise(requestAnimationFrame)
        const HERE = ".scrim:not(.is-leaving)", GOING = ".scrim.is-leaving"
        const there = async (sel) => {
          while (!document.querySelector(sel)) await frame()
          return document.querySelector(sel)
        }
        const stop = async (sel, ms) => {
          const el = await there(sel)
          for (const x of el.getAnimations()) x.pause(), (x.currentTime = ms)
          return [Number(getComputedStyle(el).opacity), () => el.getAnimations().forEach((x) => x.play())]
        }
        const dim = () => 1 - [...document.querySelectorAll(".scrim")].filter((x) => getComputedStyle(x).backgroundColor !== "rgba(0, 0, 0, 0)").reduce((n, x) => n * (1 - getComputedStyle(x).opacity), 1)
        const film = async (ms) => {
          const all = []
          for (const t = performance.now(); performance.now() - t < ms; ) all.push((await frame(), dim()))
          return all
        }
        press("k", true)
        const [came] = await stop(HERE, 50)
        press("Escape")
        await there(GOING)
        const out = await film(400)
        press("k", true)
        await there(HERE)
        await film(400)
        press("Escape")
        const [went, on] = await stop(GOING, 90)
        press("k", true)
        await there(HERE)
        const back = await film(400)
        on()
        return [came, Math.max(...out), went, Math.min(...back), back.at(-1)]
      })
      must(came > 0.1 && most <= came + 0.01, `closed at ${came}, it was at ${most} after`)
      must(went < 0.9 && least >= went - 0.01 && end === 1, `opened again at ${went}, it was at ${least} after, and ${end} at the end`)
      await a.page.keyboard.press("Escape")
      await finder(a).waitFor({ state: "detached" })
    })
    await step("so are a channel and a person, and the arrows pick another", a, async () => {
      await finds(a, "payments")
      await finder(a).getByRole("option", { name: /^payments/, selected: true }).waitFor()
      await a.page.keyboard.press("ArrowDown")
      must((await all.nth(1).getAttribute("aria-selected")) === "true", "the second is picked")
      await a.page.keyboard.press("ArrowUp")
      await a.page.keyboard.press("Enter")
      await at(a, new RegExp(`/groups/${group}/${channel}$`))
      await finds(a, "carol")
      await finder(a).getByRole("option", { name: /carol/, selected: true }).waitFor()
      await a.page.keyboard.press("Enter")
      await at(a, new RegExp(`/(chats/\\d+|contacts/${people.carol})$`))
    })
    await step("what isn't there is said so, and Escape closes it", a, async () => {
      await finds(a, `plum${once}`)
      await finder(a).getByText(`No session, person or channel named “plum${once}”.`).waitFor()
      await a.page.keyboard.press("Escape")
      await finder(a).waitFor({ state: "detached" })
    })
  },

  async finderkeys() {
    const a = await visit("alice")
    await a.enter()
    await step("the finder can be typed in as soon as it opens", a, async () => {
      await a.go("/sessions")
      await a.key("Jump to").waitFor()
      await a.page.keyboard.press("Meta+k")
      await finder(a).waitFor()
      await a.page.keyboard.type("carol")
      const typed = await finder(a).getByRole("combobox").inputValue()
      must(typed === "carol", `carol in the box, not "${typed}"`)
    })
  },

  async pick() {
    const a = await visit("alice"), [one, two, three] = ["Pick me", "Me too", "And me"].map((x) => `${x} (${once})`)
    await a.enter()
    stage("say", "bob", "alice", one)
    const line = (words) => a.page.getByRole("checkbox", { name: words }), bar = a.page.locator(".pickbar")
    await step("messages are picked with a click or the space bar", a, async () => {
      await chat(a, "bob")
      await sends(a, two)
      stage("say", "bob", "alice", three)
      await msg(a, three).waitFor()
      await tool(a, one, "Select several")
      await bar.getByText("1 picked").waitFor()
      await line(two).click()
      await line(three).press("Space")
      await bar.getByText("3 picked").waitFor()
      await line(three).press("Space")
      await bar.getByText("2 picked").waitFor()
      must((await line(three).getAttribute("aria-checked")) === "false", "the third is out again")
    })
    await step("copied as text, each has who said it, the oldest first", a, async () => {
      await a.key("Copy text").click()
      await until("both on the clipboard", async () => (await clip(a)) === `bob · App: ${one}\n\nalice · Web: ${two}`)
      await bar.waitFor({ state: "detached" })
      await box(a).waitFor()
    })
    await step("as an image they can go without names", a, async () => {
      await tool(a, one, "Select several")
      await line(two).click()
      await a.key("As image").click()
      const card = a.sheet().locator(".shotcard")
      await card.getByText(one).waitFor()
      await card.getByText(two).waitFor()
      must((await card.innerText()).includes("bob"), "it says who I talk with")
      await a.sheet().getByRole("switch", { name: "Hide names and pictures" }).click()
      await card.getByText("A conversation").waitFor()
      must(!(await card.innerText()).includes("bob"), "it doesn't any more")
      await a.snap("image")
    })
    await step("the image is saved, and the picking is over", a, async () => {
      await a.sheet().locator("button[aria-busy]").first().waitFor({ state: "detached", timeout: 15_000 })
      const [saved] = await Promise.all([a.page.waitForEvent("download"), a.key("Save to Downloads").click()])
      must(/^Imbo .*\.png$/.test(saved.suggestedFilename()), `saved as ${saved.suggestedFilename()}`)
      must(fs.readFileSync(await saved.path()).subarray(1, 4).toString() === "PNG", "a PNG")
      await a.page.getByRole("dialog", { name: "Save as image" }).waitFor({ state: "detached" })
      await bar.waitFor({ state: "detached" })
    })
  },

  async phone() {
    const p = await visit("alice", { w: 390, h: 844, touch: true }), words = `Held (${once})`, bob = p.page.locator(".rows .row", { has: p.page.getByText("bob", { exact: true }) }).first()
    await p.enter()
    stage("say", "bob", "alice", `${words} ${"wide".repeat(30)}`)
    // Real touches: what a click stands for is the mouse's. When each one came can only be told in Chromium.
    const cdp = chrome && (await tools(p)), { holds, swipes } = await finger(p)
    const touch = (type, x, y, timestamp) => (cdp ? cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ x, y }], timestamp }) : tools(p))
    await step("a message that is held has its menu, and a long word stays on the screen", p, async () => {
      // From the list: Back has somewhere to go.
      await p.go("/chats")
      await bob.click()
      await msg(p, words).waitFor()
      await until("nothing is wider than the screen", async () => {
        const b = await msg(p, words).locator(".bubble").boundingBox()
        return b.x >= 0 && b.x + b.width <= 390 && (await p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      })
      await holds(msg(p, words).locator(".bubble"), p.sheet().getByRole("button", { name: "Select text" }))
      const lines = await p.sheet().locator(".act").allInnerTexts()
      must(lines.join() === "Reply,Copy,Select text,Select several", `those four, not ${lines}`)
      await rest(300)
      must((await p.sheet().locator(".act .lucide-check").count()) === 0, "the finger that lifts presses none of them")
      must(await msg(p, words).locator(".bubble").evaluate((el) => [el, ...el.querySelectorAll("*")].every((x) => getComputedStyle(x).webkitUserSelect === "none")), "holding it selects no words")
      await p.snap("phone-held")
    })
    // Safari on an iPhone paints what is above and below the page in the colours of these two.
    await step("the bars around the page are as dark as the page under a sheet, by day and by night", p, async () => {
      const off = () =>
        p.page.evaluate(() => {
          const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), of = (q) => getComputedStyle(document.querySelector(q)).backgroundColor
          const px = (...on) => (on.forEach((x) => ((c.fillStyle = x), c.fillRect(0, 0, 1, 1))), [...c.getImageData(0, 0, 1, 1).data])
          const far = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])))
          return Math.max(far(px(of(".edge")), px(of(".root"), of(".scrim"))), far(px(of(".edge.is-low")), px(of(".sheet"))))
        })
      for (const colorScheme of ["dark", "light"]) {
        await p.page.emulateMedia({ colorScheme })
        await p.page.locator(`.phone[data-theme=${colorScheme}]`).waitFor()
        await until(`the same when it is ${colorScheme}`, async () => (await off()) <= 2)
      }
      // The page as it was in the other colours fades over this one.
      await p.page.locator(".ground.is-leaving").waitFor({ state: "detached" })
    })
    await step("a sheet pulled down and pushed up again stays; held further down, it goes", p, async () => {
      const b = await p.page.locator(".grab").boundingBox(), tall = await p.page.locator(".sheet").evaluate((el) => el.offsetHeight), x = b.x + b.width / 2, y = b.y + 8
      // How fast it goes is told by when the page hears of each move: a busy computer mustn't make it slower.
      let at = Date.now() / 1000
      const pull = async (from, to, n) => {
        for (let i = 1; i <= n; i++, await rest(16)) await touch("touchMove", x, y + (from + ((to - from) * i) / n) * tall, (at += 0.016))
      }
      await touch("touchStart", x, y, at)
      await pull(0, 0.8, 12)
      await pull(0.8, 0.55, 12)
      await touch("touchEnd", undefined, undefined, (at += 0.016))
      await rest(600)
      must((await p.page.locator(".sheet").boundingBox()).y + 8 <= y, "it is back up")
      at = Date.now() / 1000
      await touch("touchStart", x, y, at)
      await pull(0, 0.55, 12)
      await rest(200)
      await touch("touchEnd", undefined, undefined, (at += 0.2))
      await p.sheet().waitFor({ state: "detached" })
      await holds(msg(p, words).locator(".bubble"), p.sheet().getByRole("button", { name: "Select text" }))
    })
    await step("Back closes what lies over the chat, then leaves picking, and the chat stays", p, async () => {
      const at = p.page.url(), picking = p.page.getByText("1 picked"), back = () => p.page.goBack()
      await back()
      await p.sheet().waitFor({ state: "detached" })
      must(p.page.url() === at, "still in the chat")
      await holds(msg(p, words).locator(".bubble"), p.sheet().getByRole("button", { name: "Select several" }))
      await p.sheet().getByRole("button", { name: "Select several" }).click()
      await picking.waitFor()
      await back()
      await picking.waitFor({ state: "detached" })
      must(p.page.url() === at, "still in the chat")
      await back()
      await until("the list is back", () => new URL(p.page.url()).pathname !== new URL(at).pathname)
      await p.page.goForward()
      await until("and the chat again", () => p.page.url() === at)
    })
    // As in Safari, whose Back passes over what was opened without a tap and over the page under it.
    await step("Back that goes past the chat too closes only what lies over it", p, async () => {
      const at = p.page.url()
      // From the list, in the same page: what was loaded before it is out of its reach.
      await p.key("Back").click()
      await bob.click()
      await until("the chat has slid in", async () => p.page.url() === at && (await msg(p, words).locator(".bubble").boundingBox())?.x < 60 && (await still(p)))
      await holds(msg(p, words).locator(".bubble"), p.sheet().getByRole("button", { name: "Reply" }))
      await p.page.evaluate(() => {
        window.seen = []
        addEventListener("popstate", () => window.seen.push(location.pathname))
        history.go(-2)
      })
      await p.sheet().waitFor({ state: "detached" })
      await until("still in the chat", () => p.page.url() === at)
      const seen = await p.page.evaluate(() => window.seen)
      must(seen.every((path) => path === new URL(at).pathname), `nobody heard of the list: ${seen}`)
    })
    await step("pulled to the left it is answered", p, async () => {
      await p.sheet().waitFor({ state: "detached" })
      const b = await msg(p, words).boundingBox(), y = b.y + b.height / 2
      await swipes([220, y], [100, y])
      await p.page.locator(".comp .re").getByText(words).waitFor()
    })
    await step("Enter is a new line there, and the key sends", p, async () => {
      await box(p).click()
      await p.page.keyboard.type(`By touch (${once})`)
      await p.page.keyboard.press("Enter")
      await p.page.keyboard.type("second line")
      must((await box(p).inputValue()) === `By touch (${once})\nsecond line`, "both lines are in the box")
      await p.key("Send", true).click()
      await stored(p, `By touch (${once})`).getByText("second line").waitFor()
      await stored(p, `By touch (${once})`).getByRole("button", { name: /Held/ }).waitFor()
      await p.snap("phone")
    })
    await step("the box grows and shrinks with a file, and the messages go along without a jump", p, async () => {
      const film = async (run) => {
        await p.page.evaluate(() => {
          window.film = []
          const step = () => (window.film.push([...document.querySelectorAll(".thread .m")].at(-1).getBoundingClientRect().bottom), (window.filming = requestAnimationFrame(step)))
          step()
        })
        await run()
        await rest(600)
        return p.page.evaluate(() => (cancelAnimationFrame(window.filming), window.film))
      }
      await p.page.setViewportSize({ width: 390, height: 500 })
      await rest(300)
      const only = (l, way) => l.every((y, i) => !i || (y - l[i - 1]) * way >= -1.5)
      const up = await film(() => attach(p, file(`jump-${once}.txt`, "1")))
      must(up[0] - up.at(-1) > 20 && only(up, -1), `up all the way: ${up.map(Math.round)}`)
      const down = await film(() => p.key(`Remove jump-${once}.txt`).click())
      must(Math.abs(down.at(-1) - up[0]) <= 1 && only(down, 1), `down all the way to where it was: ${down.map(Math.round)}`)
      await p.page.setViewportSize({ width: 390, height: 844 })
    })
    await step("a file sent without typing doesn't bring up the keyboard", p, async () => {
      await p.page.evaluate(() => document.activeElement.blur())
      await p.page.locator("input[type=file]").setInputFiles({ name: `phone-${once}.txt`, mimeType: "text/plain", buffer: Buffer.from("one line") })
      await p.page.locator(".comp").getByText(`phone-${once}.txt`).waitFor()
      await p.key("Send", true).tap()
      await p.page.getByRole("log").getByText(`phone-${once}.txt`).waitFor()
      await rest(200)
      must(await p.page.evaluate(() => document.activeElement.tagName !== "TEXTAREA"), "the box isn't focused")
    })
    await step("a chat that is held in the list has its menu", p, async () => {
      await p.key("Back").click()
      const bob = p.page.locator(".rows .row", { has: p.page.getByText("bob", { exact: true }) }).first()
      await bob.getByText(`phone-${once}.txt`).waitFor()
      // The page before has to be out of the way.
      await p.snap("phone-chats")
      await holds(bob, p.sheet().getByRole("button", { name: "Remove", exact: true }))
      await p.sheet().getByRole("button", { name: /^(Un)?[Mm]ute$/ }).waitFor()
      await p.page.keyboard.press("Escape")
      await p.sheet().waitFor({ state: "detached" })
    })
    await step("a tab that is pressed is there at once, and alone", p, async () => {
      await rest(500)
      // What each frame shows, while they are pressed back and forth.
      const film = await p.page.evaluate(async () => {
        const [one, two] = document.querySelectorAll(".ptabs nav > button"), out = [], from = performance.now()
        const look = () => out.push([...document.querySelectorAll(".root > .swap > div")].map((x) => `${x.querySelector("h1")?.textContent ?? "Groups"} ${getComputedStyle(x).opacity}`).join(", "))
        for (let i = 0; performance.now() - from < 900; await new Promise(requestAnimationFrame), look()) if (i < 4 && performance.now() - from >= i * 90) (i++ % 2 ? one : two).click()
        return out
      })
      const seen = [...new Set(film)]
      must(seen.length === 2 && seen.every((x) => /^[^,]+ 1$/.test(x)), `one page at a time, not ${seen.join(" | ")}`)
    })
    await step("a key alone on its row is as wide as the page's column", p, async () => {
      await p.go(`/contacts/${kept().people.bob}`)
      const key = p.page.locator(".card-p > .key")
      await until("it goes from edge to edge", async () => (await key.boundingBox())?.x === 20 && (await key.boundingBox()).width === 350)
    })
  },

  // Two minutes: a page is 50 messages, and a chat takes 30 a minute: in a channel nothing else here is said in.
  async past() {
    const a = await visit("alice", { h: 500 }), { group, main } = kept(), open = () => a.go(`/groups/${group}/${main}`)
    await a.enter()
    // Every fifth one folds, which is known only once it is laid out.
    const some = (from) => Array.from({ length: 28 }, (_, i) => stage("say", "carol", "main", lines(`Past ${from + i}`, (from + i) % 5 ? 3 : 24)))
    some(1)
    await open()
    await msg(a, `Past 28 (${once})`).waitFor()
    await a.go("/contacts")
    await rest(61_000)
    some(29)
    await step("it opens on the line over what is unread, and stays on it", a, async () => {
      await open()
      const line = a.page.locator(".news")
      await line.getByText("28 new messages").waitFor()
      await rest(1000)
      const top = await fromTop(line)
      must(top >= 0 && top < 40, `the line is at the top: ${top}`)
    })
    await step("the key to the latest says how many are new", a, () => a.key("Jump to latest, 28 new messages", true).waitFor())
    await step("older ones come in over what is read, which stays where it is", a, async () => {
      // They take a while to come, so what was the first one is in sight right after.
      const old = /\/messages\?.*\bbefore=/
      await a.page.route(old, async (r) => (await new Promise((f) => setTimeout(f, 700)), r.continue().catch(() => {})))
      const moved = await log(a).evaluate(async (el) => {
        // Where one ends as it is painted: between two frames it can be elsewhere, and the first one loses the name over it.
        const drawn = (id) => new Promise((f) => {
          const o = new IntersectionObserver(([x]) => (o.disconnect(), f(x.boundingClientRect.bottom)))
          o.observe(el.querySelector(`[data-msg="${id}"]`))
        })
        const rows = () => [...el.querySelectorAll("[data-msg]")], was = rows().length, off = []
        for (let i = 0; i < 200 && (el.scrollTop > 0 || rows().length === was); i++) {
          const top = el.getBoundingClientRect().top, { msg } = rows().find((x) => x.getBoundingClientRect().bottom > top).dataset, at = await drawn(msg)
          for (let n = 0; n < 8; n++) {
            const by = Math.round((await drawn(msg)) - at)
            if (by) off.push(`${msg}: ${by}`)
          }
          el.scrollTop -= 120
        }
        return { more: rows().length - was, off }
      })
      await a.page.unroute(old)
      must(moved.more > 0, "older ones came in")
      must(!moved.off.length, `nothing moved: ${moved.off.join(", ")}`)
    })
  },
})
