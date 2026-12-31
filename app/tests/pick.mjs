// What each assistant says where one is picked to connect (src/assistants/pick.tsx, RULE-ASSISTANT-005), and where it goes on from.
// On made-up data, so it needs no server:
//
//     pnpm dev:mock & WEB_ORIGIN=http://localhost:5191 IMBO_TEST_HOME=<a folder> node tests/pick.mjs <folder for pictures>
import assert from "node:assert/strict"
import { run, step, until, visit } from "./kit.mjs"

/** A scene, then Dot as `is` in it, and where one is picked. `old`: nothing was said with it these 7 days, and the server gives no time for that. */
async function picking(scene, is, old) {
  const v = await visit("nobody")
  // The page's own module, as in hostile.mjs.
  await v.page.addInitScript(() => (window.its = (path) => import(performance.getEntriesByType("resource").findLast((x) => new URL(x.name).pathname === path)?.name ?? path)))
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
})
