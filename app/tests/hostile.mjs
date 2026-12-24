// What someone else writes at its worst (src/mock/hostile.ts), and what the page makes of it. Characters nobody can see are written
// out where a name, a path or a file is drawn, and are as they came where it is compared, filled in to change, or sent back. On
// made-up data, so it needs no server:
//
//     pnpm dev:mock --port 5191 & WEB_ORIGIN=http://localhost:5191 IMBO_TEST_HOME=<a folder> node tests/hostile.mjs <folder for pictures>
//
// What the page asks its data layer for is written down by the made-up one (src/mock).
import assert from "node:assert/strict"
import { readable, visible } from "../src/lib/visible.ts"
import { run, step, until, visit } from "./kit.mjs"

const RTL = "\u202E", NIL = "\u200B", MARK = /⟨U\+/
/** Every `type` of imbo-proto/src/problem.rs. */
const CODES = `
invalid-request invalid-email code-invalid unauthorized key-invalid not-logged-in forbidden owner-unconfirmed
signup-closed not-contact not-member not-owner removed-from-group not-found account-not-found recipient-not-found
session-not-found already-contacts request-pending request-closed email-taken already-member owner-cannot-leave
ambiguous-recipient code-expired name-required invalid-name cannot-add-self unknown-session body-invalid rate-limited
code-locked email-send-failed unavailable server-unreachable daemon-unavailable inject-failed file-expired
file-too-large file-hash-mismatch upload-quota-exceeded storage-full file-unreadable subscription-required
recipient-inactive already-subscribed payment-provider-failed client-outdated blocked unblock-first account-banned
already-reported report-closed image-invalid other-account app-store-renewing reply-not-found file-already-sent
qr-used qr-expired qr-wrong-side unseen mention-not-here session-outdated topic-closed channel-archived main-channel
channels-changed not-in-group link-closed forward-too-long
`.trim().split(/\s+/)
/** What the server says about a name that turns itself around, by the type it comes under. */
const TURNED = [
  ["invalid-name", "Name cannot contain control characters or ones that change the direction of text."],
  ["invalid-name", "Group name cannot contain a slash, start with #, or contain control characters or ones that change the direction of text."],
  ["invalid-request", "The channel's name cannot contain characters that change the direction of text."],
  ["invalid-request", "The section's name cannot contain characters that change the direction of text."],
  ["invalid-request", "The title cannot contain characters that change the direction of text."],
  ["invalid-request", "What a channel is about cannot contain characters that change the direction of text."],
].map(([type, words]) => [`/errors/${type}`, words])

/** One grey dot, and the same file saying it is 30,000 each way. */
const DOT = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg==", "base64"), WIDE = Buffer.from(DOT)
WIDE.writeUInt32BE(30_000, 16)
WIDE.writeUInt32BE(30_000, 20)
const PICTURES = [
  { name: "wide.png", mimeType: "image/png", buffer: WIDE },
  { name: "small.png", mimeType: "image/png", buffer: DOT },
  { name: "wide.gif", mimeType: "image/gif", buffer: Buffer.concat([Buffer.from("GIF89a"), Buffer.from(new Uint16Array([30_000, 30_000]).buffer), Buffer.alloc(16)]) },
]

/** A scene fed its worst (src/mock/hostile.ts), with `asked` told every call that `names` get. */
async function hostile(scene, ...names) {
  const v = await visit("nobody", { w: 1280, h: 800 })
  // The page's own module: after an edit `pnpm dev:mock` serves it under another address, and asking for the plain one makes a second.
  await v.page.addInitScript(() => {
    performance.setResourceTimingBufferSize(5000)
    window.its = (path) => import(performance.getEntriesByType("resource").findLast((x) => new URL(x.name).pathname === path)?.name ?? path)
  })
  await v.go(`/?scene=${scene}&hostile&lang=en&theme=light`)
  await v.page.locator(".app, main, nav").first().waitFor()
  await v.page.evaluate(async (names) => {
    const { mock } = await its("/src/mock/index.ts")
    window.asked = []
    for (const n of names) {
      const was = mock[n]
      mock[n] = (...x) => (window.asked.push([n, ...x]), was(...x))
    }
  }, names)
  v.asked = (n) => v.page.evaluate((n) => window.asked.filter((x) => x[0] === n).map((x) => x.slice(1)), n)
  return v
}
const store = (v, read) => v.page.evaluate(`its("/src/data/store.ts").then(({ getState, dataOf }) => (${read})(getState(), dataOf))`)

await run({
  async mention() {
    const plain = await visit("nobody"), count = (v) => v.page.locator(".m .at").count()
    await plain.go("/?scene=main&lang=en&theme=light")
    await plain.page.locator(".m .at").first().waitFor()
    const n = await count(plain)
    const v = await hostile("main")
    await step("whoever a message names stands out in it, with a name nobody can see all of", v, async () => {
      await until(`${n} of them`, async () => (await count(v)) === n)
      const names = await store(v, "(s) => Object.values(s.threads).flatMap((x) => x.data?.messages ?? []).flatMap((m) => m.mentions).map((x) => `@${x.name}`)")
      const said = await v.page.locator(".m .at").allTextContents()
      assert.ok(said.length && said.every((x) => names.some((y) => x === readable(y))), JSON.stringify([said, names]))
    })
  },
  async rename() {
    const v = await hostile("sessions", "renameAgent")
    await step("the box to rename a session in has its name as it is, and saves what was typed after it", v, async () => {
      await v.page.evaluate(async (title) => {
        const { mock } = await its("/src/mock/index.ts"), { refreshList } = await its("/src/data/store.ts"), { openSheet } = await its("/src/ui/state.ts")
        const was = mock.agents
        mock.agents = async () => (await was()).map((x) => (x.id === "lcp" ? { ...x, title, tool_title: undefined } : x))
        const { getState, dataOf } = await its("/src/data/store.ts")
        // One asked for before that may still be on its way.
        for (let i = 0; i < 20 && dataOf(getState().agents)?.find((x) => x.id === "lcp")?.title !== title; i++) await refreshList("agents")
        openSheet({ name: "rename", agent: "lcp" })
      }, `api${NIL}${RTL}x`)
      const box = v.sheet().getByRole("textbox")
      await box.waitFor()
      assert.equal(await box.inputValue(), `api${NIL}${RTL}x`)
      assert.ok(await v.key("Save").isDisabled())
      await box.press("End")
      await box.pressSequentially("2")
      await v.key("Save").click()
      await until("it was asked for", async () => (await v.asked("renameAgent")).length)
      const [[id, name]] = await v.asked("renameAgent")
      assert.equal(id, "lcp")
      assert.equal([...name].sort().join(""), [...`api${NIL}${RTL}x2`].sort().join(""))
    })
  },
  async folder() {
    const v = await hostile("sessions", "folders", "openSession"), name = `pay${NIL}gate${RTL}way`, path = `~/work/${name}`
    await step("a folder is asked for, and a session opened in it, by its path as it is", v, async () => {
      await v.page.evaluate(async ([name, path]) => {
        const { mock } = await its("/src/mock/index.ts"), { openSheet } = await its("/src/ui/state.ts"), was = mock.folders
        const odd = { path, name, key: `k:${path}`, has_more: true, used: false }
        mock.folders = async (d, q) => ((await was(d, q)), q.path === path ? { at: path, more: false, folders: [{ ...odd, path: `${path}/src`, name: "src", has_more: false }] } : { more: false, at: q.find === undefined ? "~/work" : undefined, folders: [odd] })
        openSheet({ name: "new-session", device: "mini" })
      }, [name, path])
      await v.sheet().getByRole("textbox").first().fill("Look around")
      await v.sheet().getByText("pay⟨U+200B⟩gate⟨U+202E⟩way").first().click()
      await v.sheet().getByRole("button", { name: /Open|Start/ }).last().click()
      await until("it was asked for", async () => (await v.asked("openSession")).length)
      const [[, asked]] = await v.asked("openSession")
      assert.equal(asked.folder, path)
    })
  },
  async file() {
    const v = await hostile("image")
    await step("a picture says its name written out, to a pointer over it and to who can't see it", v, async () => {
      await v.page.locator(".look .is-on .look-z").waitFor()
      assert.match(await v.page.locator(".look .is-on .look-z").getAttribute("title"), MARK)
      assert.match(await v.page.locator(".look").getAttribute("aria-label"), MARK)
      await v.page.keyboard.press("Escape")
      await v.page.locator(".look").waitFor({ state: "detached" })
    })
    await step("a file downloads under its name as it is, which is written out above it", v, async () => {
      await v.page.locator(".filecard", { hasText: "exe.gpj" }).first().click()
      const link = v.page.locator(".viewer a[download]")
      await link.waitFor()
      const names = await store(v, "(s) => Object.values(s.threads).flatMap((x) => x.data?.messages ?? []).flatMap((m) => m.files).map((f) => f.name)")
      assert.ok(names.includes(await link.getAttribute("download")))
      assert.match(await link.getAttribute("download"), /\u202E/)
      assert.match(await v.page.locator(".viewer header b").textContent(), MARK)
    })
  },
  async said() {
    const v = await hostile("chats"), name = `lin${NIL}wan`, body = `a${NIL}b ${RTL}c`
    await step("a row's name is written out in full, what was said last only where it turns around", v, async () => {
      await v.page.evaluate(async ([name, body]) => {
        const { mock } = await its("/src/mock/index.ts"), { refreshList } = await its("/src/data/store.ts"), was = mock.conversations
        mock.conversations = async () => (await was()).map((c, i) => (i ? c : { ...c, kind: "temp", title: name, last: { ...c.last, body, mentions: [], files: [] } }))
        await refreshList("conversations")
      }, [name, body])
      const row = v.page.locator(".row", { hasText: visible(name) }).first()
      await row.waitFor()
      assert.ok((await row.locator(".prev").textContent()).endsWith(readable(body)))
    })
  },
  async piles() {
    const v = await hostile("main"), box = v.page.locator(".bubble", { hasText: /两\p{M}/u }).first()
    await box.waitFor()
    await step("marks piled on what is said leave who says it in sight", v, async () => {
      const name = box.locator(".who")
      await name.scrollIntoViewIfNeeded()
      const clip = await name.boundingBox()
      const seen = () => v.page.screenshot({ clip, animations: "disabled" })
      const was = await seen()
      await box.locator("p").first().evaluate((p) => (p.style.visibility = "hidden"))
      assert.ok(was.equals(await seen()))
    })
  },
  async links() {
    const v = await hostile("main"), box = v.page.locator(".bubble", { hasText: "看文档" }).first()
    await box.waitFor()
    await step("only web pages, mail and a group's invite can be pressed", v, async () => {
      assert.deepEqual(await box.locator("a").evaluateAll((all) => all.map((a) => [a.textContent, a.getAttribute("href"), a.target])), [
        ["https://app.imbo.dev/login", "https://app.imbo.dev.evil.example/login", "_blank"],
        ["ops@imbo.dev", "mailto:ops@evil.example", ""],
        ["https://\u0430pp.imbo.dev/i/7Qk2mX4p", "https://xn--pp-6kc.imbo.dev/i/7Qk2mX4p", "_blank"],
        ["https://imbo.dev@evil.example/a", "https://imbo.dev@evil.example/a", "_blank"],
        ["看文档", "https://imbo.dev/docs", "_blank"],
        ["进群", "/i/7Qk2mX4p", "_blank"],
        ["写信", "mailto:ops@imbo.dev", ""],
      ])
      assert.ok((await box.textContent()).includes("[打开](javascript:alert(document.domain))"))
    })
    await step("one whose words are another address says where it goes beside it, and the rest over them", v, async () => {
      assert.deepEqual(await box.locator(".t-goes").allTextContents(), [" → app.imbo.dev.evil.example/login", " → ops@evil.example", " → xn--pp-6kc.imbo.dev/i/7Qk2mX4p", " → evil.example/a"])
      assert.deepEqual(await box.locator("a").evaluateAll((all) => all.slice(4).map((a) => a.title)), ["https://imbo.dev/docs", "imbo://i/7Qk2mX4p", "ops@imbo.dev"])
    })
  },
  async fold() {
    const v = await hostile("ask"), key = v.page.locator(".nod .nod-more").last(), thread = v.page.locator(".thread")
    const top = () => thread.evaluate((x) => x.scrollTop), of = async (x) => (await x.boundingBox()).y
    await step("15,000 characters of why leave the command and both keys in sight", v, async () => {
      await key.waitFor()
      for (const x of [v.page.locator(".nod pre"), v.key("Allow", true), v.key("Don't allow")]) assert.ok((await of(x)) > 0 && (await of(x)) < 800)
      assert.ok(await v.key("Allow", true).isEnabled())
    })
    await step("shown in full it is read from its start: it grows down and nothing scrolls", v, async () => {
      // So low that there is something to scroll before it is opened.
      await v.page.setViewportSize({ width: 1280, height: 480 })
      await until("at the end", () => thread.evaluate((x) => x.scrollTop > 0 && x.scrollHeight - x.scrollTop - x.clientHeight < 2))
      const was = await top()
      await key.click()
      for (let i = 0; i < 10; i++, await v.page.waitForTimeout(50)) assert.equal(await top(), was)
      assert.equal(await key.textContent(), "Show less")
    })
    await step("folded again it is as it was, the keys where the pointer is", v, async () => {
      await key.scrollIntoViewIfNeeded()
      const y = await of(key)
      await key.click()
      await v.page.waitForTimeout(400)
      assert.ok(Math.abs((await of(key)) - y) < 2)
      const no = await of(v.key("Don't allow"))
      assert.ok(no > y && no < 480)
    })
  },
  async pics() {
    const v = await hostile("main")
    await v.page.locator(".shot, .filecard").first().waitFor()
    await step("a picture that says it is 30,000 across is a card, not drawn", v, async () => {
      const said = await store(v, "(s) => Object.values(s.threads).flatMap((x) => x.data?.messages ?? []).flatMap((m) => m.files).filter((f) => f.width)")
      assert.ok(said.length > 0 && said.every((f) => f.width === 30_000))
      assert.equal(await v.page.locator(".shot").count(), 0)
      assert.ok((await v.page.locator(".filecard").count()) >= said.length)
    })
    await step("opened it says the picture couldn't be read, and can be saved", v, async () => {
      await v.page.locator(".filecard", { hasText: "exe.png" }).first().click()
      await v.page.locator(".v-none").waitFor()
      assert.match(await v.page.locator(".v-none").innerText(), /Couldn't read the picture/)
    })
    await step("one that can be opened goes on to none of those that can't", v, async () => {
      const [mine, all] = await v.page.evaluate(async () => {
        const { getState } = await its("/src/data/store.ts"), { setUi } = await its("/src/ui/state.ts")
        const [key, l] = Object.entries(getState().threads).find(([, x]) => x.data?.messages.some((m) => m.files.some((f) => f.width))), all = l.data.messages.flatMap((m) => m.files.map((f) => ({ m, f })))
        const { m, f } = all.find((x) => x.f.width)
        Object.assign(f, { width: 300, height: 200 })
        setUi({ view: { files: m.files, i: m.files.indexOf(f), at: { key, id: m.id } } })
        return [f.name, all.length]
      })
      assert.ok(all > 1)
      await v.page.locator(".look-p.is-on").waitFor()
      assert.equal(await v.page.locator(".look-p").count(), 1, `only ${mine}`)
      await v.page.keyboard.press("Escape")
      await v.page.locator(".look-p").first().waitFor({ state: "detached" })
    })
    await step("how large a picture is, is read from its head, whichever kind it is", v, async () => {
      const read = await v.page.evaluate(async () => {
        const { sizeOfPicture } = await its("/src/lib/picture.ts"), c = document.createElement("canvas")
        Object.assign(c, { width: 321, height: 123 }).getContext("2d").fillRect(0, 0, 200, 99)
        const kinds = [["image/png"], ["image/jpeg", 0.8], ["image/webp", 0.5], ["image/webp", 1]]
        return Promise.all(kinds.map(async ([type, q]) => sizeOfPicture(await new Promise((ok) => c.toBlob(ok, type, q)))))
      })
      assert.deepEqual(read, Array(4).fill({ width: 321, height: 123 }))
    })
    await step("one of mine that says it is 30,000 across is a card before it goes, too, one of an ordinary size is seen", v, async () => {
      for (const [scene, box] of [["main", ".comp"], ["new", ".make"]]) {
        await v.go(`/?scene=${scene}&hostile&lang=en&theme=light`)
        await v.page.locator(`${box} input[type=file]`).first().setInputFiles(PICTURES)
        const at = v.page.locator(`${box} .att`)
        await until(`${box}: two cards and one picture`, async () => (await at.count()) === 3 && (await v.page.locator(`${box} .att:not(.is-pic)`).count()) === 2)
        assert.deepEqual(await v.page.locator(`${box} .att:not(.is-pic) .fname`).allInnerTexts(), ["wide.png", "wide.gif"])
        await v.page.locator(`${box} .att`).getByRole("img", { name: "small.png" }).waitFor()
      }
    })
  },
  async words() {
    const v = await hostile("main")
    const worded = (lang, all) =>
      v.page.evaluate(async ([lang, all]) => {
        const { setLanguage } = await its("/src/i18n/index.ts"), { ApiError, messageOf, worded } = await its("/src/data/layer.ts")
        setLanguage(lang)
        // As online.ts makes it, then as a page shows it.
        return all.map(([type, words]) => messageOf(new ApiError(422, type, worded(type, words))))
      }, [lang, all])
    const HAN = /\p{Script=Han}/u, own = "The server's own words."
    await step(`each of the ${CODES.length} ways the server says no is told in Chinese, and in English in its own words`, v, async () => {
      const all = CODES.map((x) => [`/errors/${x}`, own]), zh = await worded("zh", all)
      for (const [i, x] of zh.entries()) assert.ok(HAN.test(x) && !x.includes(own), `${CODES[i]}: ${x}`)
      for (const x of await worded("en", all)) assert.equal(x, own)
    })
    await step("a name that turns itself around is refused with what is wrong with it", v, async () => {
      for (const x of await worded("zh", TURNED)) assert.match(x, /会改变文字方向的字符/)
      assert.deepEqual(await worded("en", TURNED), TURNED.map((x) => x[1]))
    })
    await step("what this page says itself stays as it is", v, async () => {
      assert.deepEqual(await worded("zh", [["said", "这条不动"], ["", "也不动"]]), ["这条不动", "也不动"])
    })
  },
})
