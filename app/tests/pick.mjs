// What each assistant says where one is picked to connect (src/assistants/pick.tsx, RULE-ASSISTANT-005), and where it goes on from;
// what my settings and the finder say of them until they are known (src/assistants/pref.tsx, src/shell/palette.tsx).
// On made-up data, so it needs no server:
//
//     pnpm dev:mock & WEB_ORIGIN=http://localhost:5191 IMBO_TEST_HOME=<a folder> node tests/pick.mjs <folder for pictures>
import assert from "node:assert/strict"
import { rest, run, step, until, visit } from "./kit.mjs"

/** The page's own module, as in hostile.mjs. */
const its = (v) => v.page.addInitScript(() => (window.its = (path) => import(performance.getEntriesByType("resource").findLast((x) => new URL(x.name).pathname === path)?.name ?? path)))
/** Asks for my sessions and assistants all over again, as when the page opens, and leaves how that ends to `end`. */
const again = (v) =>
  v.page.evaluate(async () => {
    const { mock } = await its("/src/mock/index.ts"), { retry } = await its("/src/data/store.ts"), { ApiError } = await its("/src/data/layer.ts"), all = (window.all ??= mock.agents)
    mock.agents = () => new Promise((yes, no) => (window.end = (how) => ((mock.agents = all), how === "no" ? no(new ApiError(503, "/errors/unavailable", "The server is busy.")) : yes(all()))))
    void retry("agents")
  })
const end = (v, how) => v.page.evaluate((how) => window.end(how), how)
/** A scene, then Dot as `is` in it, and where one is picked. `old`: nothing was said with it these 7 days, and the server gives no time for that. */
async function picking(scene, is, old) {
  const v = await visit("nobody")
  await its(v)
  await v.go(`/?scene=${scene}&lang=en&theme=light`)
  await v.page.locator(".tie, .picks").first().waitFor()
  if (is) {
    await v.page.evaluate(async ([is, old]) => {
      const { mock } = await its("/src/mock/index.ts"), all = mock.agents
      if (old) mock.agents = async () => (await all()).map((x) => (x.id === "dot1" ? { ...x, last_message_at: undefined } : x))
      await mock.changeAssistant("dot1", is)
    }, [is, old])
    // The page asks for it anew a while after, and until then would show it as it was.
    await until("the page has heard of it", () => v.page.evaluate(async () => !(await its("/src/data/store.ts")).getState().helpers.find((x) => x.id === "dot1").assistant.gone))
  }
  await v.page.evaluate(async () => (await its("/src/lib/router.ts")).navigate("/connect"))
  v.row = (name) => v.page.locator(".picks .line", { hasText: name })
  v.reads = async (name, words, warn) => {
    await until(`${name}: ${words}`, async () => (await v.row(name).locator("small").textContent()) === words)
    assert.equal(await v.row(name).locator("small.is-warn").count(), warn ? 1 : 0, "in orange")
  }
  return v
}
const at = (v, n) => until(`${n} steps done`, async () => (await v.page.locator(".tie ol > li.is-ok").count()) === n)

await run({
  async again() {
    const gone = { gone_at: undefined, added: true, ready: false }
    for (const [what, is, done, old] of [
      ["let in again, with the last step left", { ...gone, gone: undefined, allowed: true }, 2],
      ["the same, over a week after the last word", { ...gone, gone: undefined, allowed: true }, 2, true],
      ["set out to connect again, and not let in yet", { ...gone, gone: undefined, allowed: false }, 1],
      ["fell silent", undefined, 2],
    ]) {
      const v = await picking("dot-again", is, old)
      await step(`one that was here before is disconnected until it is back: ${what}`, v, () => v.reads("Dot", "Disconnected", true))
      await step("and it is that one that goes on, from where it was", v, async () => {
        await v.row("Dot").click()
        await v.page.waitForURL(/\/connect\/dot1$/)
        await at(v, done)
      })
    }
  },
  async half() {
    const v = await picking("dot-pick-half")
    await step("one that never was here says how much is left", v, () => v.reads("Grok Bot", "2 to go", false))
    await step("and goes on from there", v, async () => {
      await v.row("Grok Bot").click()
      await v.page.waitForURL(/\/connect\/grok1$/)
      await at(v, 2)
    })
  },
  async late() {
    for (const w of [1280, 390]) {
      const v = await visit("nobody", { w, h: 800, touch: w < 700 })
      await its(v)
      await v.go("/?scene=dot-set-on&lang=en&theme=light")
      const on = v.page.locator(".set-c"), bones = on.getByRole("status"), rows = on.locator(".line"), retry = on.getByRole("button", { name: "Retry" }), n = 3
      /** Those that were there fade away first. */
      const none = () => until("no rows", async () => (await rows.count()) === 0)
      await step(`${w} wide: what is there is drawn`, v, () => until("two and the way to one more", async () => (await rows.count()) === n))
      await step("while they are on their way there are grey bars, and nobody is asked to connect one", v, async () => {
        await again(v)
        await bones.waitFor()
        await none()
      })
      await step("when they can't be had it says so, with a key", v, async () => {
        await end(v, "no")
        await retry.waitFor()
        await none()
      })
      await step("and that key gets them", v, async () => {
        await retry.click()
        await until("all of them", async () => (await rows.count()) === n)
        assert.equal((await bones.count()) + (await retry.count()), 0)
      })
      await step("asked for again meanwhile, they stay", v, async () => {
        const seen = await v.page.evaluate(async () => {
          const { mock } = await its("/src/mock/index.ts"), seen = [], on = document.querySelector(".set-c"), watch = new MutationObserver(() => seen.push(on.querySelectorAll(".line").length, on.querySelectorAll(".bones").length))
          watch.observe(on, { childList: true, subtree: true })
          await mock.changeAssistant("dot1", { asks: "none" })
          await new Promise((r) => setTimeout(r, 900))
          return seen
        })
        assert.ok(seen.every((x, i) => (i % 2 ? x === 0 : x === n)), JSON.stringify(seen))
      })
      await v.go("/?scene=dot-set&lang=en&theme=light")
      await step("with none, what they are and the three stand on the line of the other settings", v, async () => {
        await rows.nth(2).waitFor()
        await rest(400)
        const at = await v.page.evaluate(() => {
          const words = document.createRange(), left = (e) => (words.selectNodeContents(e), words.getBoundingClientRect().left)
          return [left(document.querySelector(".set-c .lead")), ...[...document.querySelectorAll(".set-c .line > :first-child")].map((e) => e.getBoundingClientRect().left), document.querySelector(".set-c").getBoundingClientRect().left + parseFloat(getComputedStyle(document.querySelector(".set-c")).paddingLeft) + 8]
        })
        // Safari's engine is off by a millionth of a point now and then.
        assert.ok(Math.max(...at) - Math.min(...at) < 0.1, JSON.stringify(at))
      })
    }
  },
  async find() {
    const v = await visit("nobody")
    await its(v)
    await v.go("/?scene=dot-find-new&lang=en&theme=light")
    const names = () => v.page.locator(".pal b").allTextContents(), box = v.page.getByRole("combobox")
    const offers = async (words, name, yes) => {
      await box.fill(words)
      await until(`${words}: ${yes ? "" : "no "}${name}`, async () => (await names()).includes("New session") && (await names()).includes(name) === yes)
    }
    const both = async (yes) => (await offers("dot", "Connect Dot", yes), await offers("assistants", "Connect an assistant", yes))
    await step("with none, the finder offers to connect one", v, () => both(true))
    await step("not before it is known that there is none", v, async () => {
      await again(v)
      await both(false)
    })
    await step("nor when that can't be had", v, async () => {
      await end(v, "no")
      await rest(300)
      await both(false)
    })
    await step("and again once it is known", v, async () => {
      await v.page.evaluate(async () => void (await its("/src/data/store.ts")).retry("agents"))
      await both(true)
    })
  },
  async front() {
    const v = await visit("nobody", { w: 390, h: 800, touch: true })
    await its(v)
    await v.go("/?scene=me&lang=en&theme=light")
    const row = v.page.locator(".line", { hasText: "Assistants" }), says = (n) => until(`${n} words`, async () => (await row.locator("small").count()) === n)
    await step("on a phone my own page says that none is connected", v, async () => {
      await says(1)
      assert.equal(await row.locator("small").textContent(), "Not connected")
    })
    await step("not before it is known, nor when that can't be had", v, async () => {
      await again(v)
      await says(0)
      await end(v, "no")
      await rest(300)
      await says(0)
    })
    await step("and it leads to where they are shown then, not to connecting one", v, async () => {
      await row.click()
      await v.page.waitForURL(/\/settings\/assistants$/)
      await v.page.locator(".set-c").getByRole("button", { name: "Retry" }).waitFor()
    })
  },
})
