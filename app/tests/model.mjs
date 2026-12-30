// 换会话的模型和思考强度：没说想多深时落到哪一档、连着点只认最后一次、中途来的消息不翻回去（src/lib/model.ts）。
//   node --test tests/model.mjs
// 点了以后上面的行不动、对着一处连点两下只算一下，这几条要在页面上看：先 `pnpm dev:mock`，再给一个目录；ENGINE=webkit 是 Safari 的内核。
//   WEB_ORIGIN=http://localhost:5191 IMBO_TEST_HOME=<目录> node tests/model.mjs <目录>
import assert from "node:assert/strict"
import { after, test } from "node:test"

const { effortOn, picking, runsOn } = await import("../src/lib/model.ts")

const offer = (efforts, effort) => ({ efforts, effort })
const FIVE = ["low", "medium", "high", "xhigh", "max"]

test("a model picked without an effort thinks as hard as the one before, as far as it can", () => {
  assert.equal(effortOn(offer(FIVE), "xhigh"), "xhigh")
  assert.equal(effortOn(offer(["low", "medium", "high"], "medium"), "max"), "high", "the highest below what it had")
  assert.equal(effortOn(offer(["low", "high", "max"]), "medium"), "low")
  assert.equal(effortOn(offer(["high", "max"]), "low"), "high", "nothing as low as that: the least it has")
})
test("where there is nothing to compare, it is the model's own", () => {
  assert.equal(effortOn(offer([]), "max"), undefined, "one way to think")
  assert.equal(effortOn(offer(["low", "high"], "high")), "high", "nobody knows how hard it thought")
  assert.equal(effortOn(offer(["low", "high"])), undefined)
  assert.equal(effortOn(offer(["fast", "deep"], "fast"), "max"), "fast", "words of the tool's own")
  assert.equal(effortOn(offer(["low", "high"], "high"), "deep"), "high")
  assert.equal(effortOn(offer(["fast", "deep"], "fast"), "deep"), "deep", "the same word")
})

const run = (id, effort) => ({ id, name: id.toUpperCase(), effort })
const turn = () => new Promise((r) => setImmediate(r))
/** A session on `a`/high whose computer answers when it is told to, and what the page shows of it. */
function session() {
  const s = { picks: {} }, x = { id: "x", online: true, model: run("a", "high") }, asked = []
  const pick = picking(
    (id, ask) => new Promise((answer) => asked.push({ ask, answer })),
    (id, pick, now) => {
      if (now) x.model = now
      s.picks[id] = pick
    },
  )
  return { asked, pick: (ask, want) => pick("x", ask, want), frame: (model) => void (x.model = model), shown: () => runsOn(s, x), x }
}
const done = (now, later = false) => ({ done: true, later, now })

test("what is picked shows at once, and what the session answers counts", async () => {
  const s = session(), way = s.pick({ model: "b" }, run("b", "high"))
  assert.deepEqual(s.shown(), run("b", "high"))
  await turn()
  assert.deepEqual(s.asked[0].ask, { model: "b" })
  s.asked[0].answer(done(run("b", "medium"), true))
  assert.equal((await way).later, true)
  assert.deepEqual(s.shown(), run("b", "medium"))
})

test("of several picks only the last is answered to, and nothing in between turns it back", async () => {
  const s = session(), last = run("d", "high")
  const first = s.pick({ model: "b" }, run("b", "high"))
  await turn()
  const second = s.pick({ model: "c" }, run("c", "high")), third = s.pick({ model: "d" }, last)
  assert.deepEqual(s.shown(), last)
  await turn()
  assert.equal(s.asked.length, 1, "one at a time")
  s.asked[0].answer(done(run("b", "high")))
  assert.equal(await first, undefined, "not for the first")
  assert.equal(await second, undefined, "nor for one that never went out")
  assert.deepEqual(s.shown(), last)
  assert.equal(s.asked.length, 2)
  assert.deepEqual(s.asked[1].ask, { model: "d", effort: "high" })
  s.asked[1].answer(done(last))
  assert.equal((await third).done, true)
  assert.deepEqual(s.shown(), last)
})

test("what is told meanwhile doesn't turn a pick back, and is there once it fails", async () => {
  const s = session(), way = s.pick({ effort: "max" }, run("a", "max"))
  await turn()
  for (const word of [run("a", "high"), run("e", "low")]) {
    s.frame(word)
    assert.deepEqual(s.shown(), run("a", "max"))
  }
  s.asked[0].answer({ done: false, later: false, reason: "silent" })
  assert.equal((await way).reason, "silent")
  assert.deepEqual(s.shown(), run("e", "low"))
  s.frame(run("f"))
  assert.deepEqual(s.shown(), run("f"), "changed elsewhere")
})

test("a pick goes back to what the session says it runs on, or else to what it was", async () => {
  for (const [now, then] of [[run("c", "low"), run("c", "low")], [undefined, run("a", "high")]]) {
    const s = session(), way = s.pick({ model: "b" }, run("b", "high"))
    await turn()
    s.asked[0].answer({ done: false, later: false, reason: "gone", now })
    await way
    assert.deepEqual(s.shown(), then)
  }
})

test("picked before the answer is in, the next one goes out with what that was about", async () => {
  const sent = async (first, then) => {
    const s = session()
    s.pick(...first)
    await turn()
    s.pick(...then)
    s.asked[0].answer({ done: false, later: false, reason: "silent" })
    await turn()
    return s.asked[1].ask
  }
  assert.deepEqual(await sent([{ model: "b" }, run("b", "high")], [{ effort: "low" }, run("b", "low")]), { model: "b", effort: "low" })
  assert.deepEqual(await sent([{ effort: "max" }, run("a", "max")], [{ model: "b" }, run("b", "high")]), { model: "b", effort: "high" })
  assert.deepEqual(await sent([{ effort: "max" }, run("a", "max")], [{ effort: "low" }, run("a", "low")]), { model: undefined, effort: "low" })
})

test("one after the other is answered, a pick is just what was picked", async () => {
  const s = session(), first = s.pick({ model: "b" }, run("b", "high"))
  await turn()
  s.asked[0].answer(done(run("b", "high")))
  await first
  s.pick({ effort: "low" }, run("b", "low"))
  await turn()
  assert.deepEqual(s.asked[1].ask, { effort: "low" })
})

test("a session that closes runs on nothing", () => {
  const s = session()
  s.pick({ model: "b" }, run("b"))
  s.x.online = false
  assert.equal(s.shown(), undefined)
})

const skip = !process.argv[2] && "in a browser", WHERE = [["on a wide window", {}], ["on a phone", { w: 390, h: 844, touch: true }]]
let browser
after(() => browser?.close())
/** A page of a scene. */
async function look(scene, size) {
  const { rest, until, visit } = await import("./kit.mjs"), v = await visit("nobody", size)
  browser = v.page.context().browser()
  await v.go(`/?scene=${scene}&lang=zh`)
  return { v, rest, until }
}
/** One with the models open, once the one of that name stands still. */
async function open(scene, size, name) {
  const { v, rest, until } = await look(scene, size), row = v.sheet().getByRole("radio", { name }), top = () => row.evaluate((e) => e.getBoundingClientRect().top)
  let was
  await until("it stands still", async () => (was = await top()) === (await rest(300), await top()))
  return { v, rest, row, top, was }
}
const picked = (row) => row.getAttribute("aria-checked").then((on) => on === "true")
for (const [where, size] of WHERE) {
  test(`${where} no model moves as one is picked, though less is said under them then`, { skip }, async () => {
    const { v, rest, row, was } = await open("model-codex", size, "GPT-6.2 Sol")
    await row.evaluate((e) => {
      window.tops = new Set()
      const look = () => (tops.add(e.getBoundingClientRect().top), requestAnimationFrame(look))
      look()
    })
    await row.click()
    await v.text("本轮完成后生效").waitFor()
    await rest(400)
    assert.deepEqual(await v.page.evaluate(() => [...tops]), [was])
  })
  for (const gap of [120, 200, 300])
    test(`${where} two presses on one spot, ${gap} ms apart, are one, though another model is there by the second`, { skip }, async () => {
      const { v, rest, row, top, was } = await open("new-model", size, "Opus 5.6"), { x, y, width, height } = await row.boundingBox()
      const press = () => v.page.mouse.click(x + width / 2, y + height / 2)
      await v.page.evaluate(() => addEventListener("click", (e) => (window.presses ??= []).push([e.timeStamp, e.defaultPrevented]), true))
      await press()
      await rest(gap)
      await press()
      await rest(600)
      const [[first, idle], [second, over]] = await v.page.evaluate(() => presses)
      assert.ok(second - first < 500, "pressed too slowly to be one")
      assert.ok(!idle && over, "the second follows no link that is there by then")
      assert.ok(await picked(row))
      assert.ok(was - (await top()) > height, "it made room for the levels")
    })
}
test("keys pick as fast as they are pressed", { skip }, async () => {
  const { v, row } = await open("new-model", {}, "Opus 5.6")
  await row.focus()
  for (const key of ["Enter", "ArrowDown", "Space"]) await v.page.keyboard.press(key)
  assert.ok(await picked(v.sheet().getByRole("radio", { name: "Fable 5.2" })))
})
test("what waits for the end of the turn is said until that is over", { skip }, async () => {
  const { v } = await open("model-later", {}, "Opus 5.6"), later = v.text("本轮完成后生效")
  await later.waitFor()
  // Told something it goes on for two seconds more.
  await v.page.evaluate(async () => (await import("/src/mock/index.ts")).mock.sendToAgent("checkout", "先停一下", "one", []))
  await later.waitFor({ state: "detached" })
})
for (const [where, size] of WHERE)
  test(`${where} what waits for the end of the turn isn't said any more as the models open again`, { skip }, async () => {
    const { v, row } = await open("model-later", size, "Sonnet 5.6"), later = v.text("本轮完成后生效"), key = v.key(/^模型和思考强度/)
    await later.waitFor()
    await row.click()
    await later.waitFor()
    await v.page.keyboard.press("Escape")
    await row.waitFor({ state: "detached" })
    assert.equal(await key.getAttribute("aria-label"), "模型和思考强度，Sonnet 5.6，高")
    await key.click()
    await v.text(/^仅影响此会话/).waitFor()
    assert.ok(await picked(row))
    assert.equal(await later.count(), 0)
  })
test("on a phone the sheet stays when its session closes, and what is picked then says why it can't be", { skip }, async () => {
  const { v, row } = await open("model", WHERE[1][1], "Haiku 5.5")
  await v.page.evaluate(async () => {
    const { mock } = await import("/src/mock/index.ts"), { refreshList } = await import("/src/data/store.ts"), agents = mock.agents
    mock.agents = async () => (await agents()).map((a) => ({ ...a, online: false }))
    mock.setModel = async () => ({ done: false, later: false, reason: "offline" })
    await refreshList("agents")
  })
  await v.page.locator(".md-s").waitFor({ state: "detached" })
  await row.click()
  await v.text("更改失败：电脑离线").waitFor()
})
test("why there is no list is said in the tool's own words, and in Chinese where they are Imbo's", { skip }, async () => {
  const { v } = await open("model", {}, "Opus 5.6")
  await v.page.evaluate(async () => {
    const { mock } = await import("/src/mock/index.ts"), { online } = await import("/src/data/online.ts")
    mock.models = online.models
  })
  for (const [reason, detail, why] of [
    ["refused", "Not signed in", "Claude Code 拒绝：Not signed in"],
    ["other", "No plan for this account", "No plan for this account"],
    ["other", "It lists no models.", "工具未提供模型列表"],
    [undefined, "Try again.", "系统繁忙，稍后重试"],
  ]) {
    await v.page.route("**/v1/agents/*/models", (r) => r.fulfill({ status: 503, json: { type: "/errors/unavailable", title: "Unavailable", status: 503, detail, reason } }))
    await v.page.keyboard.press("Escape")
    await v.key(/^模型和思考强度/).click()
    await v.text(`无法加载模型列表：${why}`, true).waitFor()
  }
})
for (const [detail, why] of [["The tool didn't answer.", "工具无响应"], ["It takes a newer version of the tool.", "工具版本过低"], ["The model can't be changed from here.", "请在电脑上更改"]])
  test(`a session that didn't open says why in Chinese: ${detail}`, { skip }, async () => {
    const { v } = await look("new", {})
    await v.says("任务说明", "看一下超时的那条")
    await v.page.evaluate(async (detail) => {
      const { mock } = await import("/src/mock/index.ts")
      mock.openSession = async () => ({ id: "none", state: "failed", reason: "other", detail })
    }, detail)
    await v.key("开始").click()
    await v.key("详情").click()
    await v.text(why, true).waitFor()
  })
for (const [where, size] of WHERE)
  for (const [off, back] of [["Antigravity CLI", "Codex"], ["build-box", "工作室 Mac mini"]])
    test(`${where} the model folds away as it was with ${off}, where none can be picked, and is the usual one with ${back}`, { skip }, async () => {
      const { v, rest } = await look("new-model-on", size), pick = (name) => v.page.getByRole("radio", { name }).click()
      await v.key("模型和思考强度，GPT-6.3 Astra，高").evaluate((e) => {
        window.line = e
        window.said = new Set()
        const look = () => (said.add(e.textContent), requestAnimationFrame(look))
        look()
      })
      await pick(off)
      await rest(600)
      assert.deepEqual(await v.page.evaluate(() => [!!line.closest("[inert]"), ...said]), [true, "GPT-6.3 Astra · 高"])
      await pick(back)
      await v.key("模型和思考强度，默认").waitFor()
    })
