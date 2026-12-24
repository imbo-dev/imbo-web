// 哪张点头卡片要去电脑上点（RULE-ASK-006）：src/lib/there.ts。情形和桌面端 crates/client/src/live/kept.rs 的一样。
//   node --test tests/there.mjs
import assert from "node:assert/strict"
import { test } from "node:test"

const { askedThere } = await import("../src/lib/there.ts")

const at = (t) => `2026-12-24T09:${t}Z`
/** Asked at 9:00:00. */
const ask = (id, how, asked = "00:00") => ({ id, agent_id: "x", asked_at: at(asked), ...how })
/** `since`: how long the session has been as it is. */
const x = (state, since, more) => ({ id: "x", online: true, state, stuck_on: state === "stuck" ? "other" : undefined, state_at: at(since), ...more })
const said = (allow, by) => ({ answered_at: at("01:00"), allow, by }), shut = { ended_at: at("01:00") }

for (const [why, how] of [["allowed here", said(true, "app")], ["nobody answered", shut]])
  test(`${why}, and it asks again at the computer`, () => {
    const is = (state, since, more) => askedThere(x(state, since, more), [ask("1", how)])?.id === "1"
    assert.ok(is("stuck", "01:00.004"), "at once")
    assert.ok(is("stuck", "01:05"), "two clocks a few seconds apart")
    assert.ok(is("stuck", "00:00"), "its window was there all along")
    assert.ok(!is("stuck", "01:05.1"), "later, it asks something else")
    assert.ok(!is("busy", "01:01"), "it goes on")
    assert.ok(!is(undefined, "01:01"), "it is done")
    assert.ok(!is("stuck", "01:00", { stuck_on: "login" }), "its tool wants a sign-in")
    assert.ok(!is("stuck", "01:00", { online: false }), "it is closed")
    assert.ok(!is("stuck", "01:00", { state_at: undefined }), "since when isn't known")
  })

test("only the last thing it asked", () => {
  const stuck = x("stuck", "01:00"), one = ask("1", shut), two = ask("2", shut, "00:30")
  for (const asks of [[one, two], [two, one]]) assert.equal(askedThere(stuck, asks)?.id, "2")
  assert.equal(askedThere(stuck, [one, ask("2", {}, "00:30")]), undefined, "the last one still waits for an answer here")
  assert.equal(askedThere(stuck, [one, { ...two, agent_id: "y" }])?.id, "1", "another session's")
  assert.equal(askedThere(stuck, []), undefined)
})

test("not one answered at the computer, refused, or still open", () => {
  for (const [why, how] of [["at the computer", said(true, "terminal")], ["refused", said(false, "app")], ["open", {}]])
    assert.equal(askedThere(x("stuck", "01:00"), [ask("1", how)]), undefined, why)
})
