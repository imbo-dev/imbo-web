// 助理的回话要不要把它在答的那句画出来（src/assistants/answers.ts）。服务端让它每次回话都带引用，一眼看得出在答哪句时不画。
//   node --test tests/answers.mjs
import assert from "node:assert/strict"
import { test } from "node:test"

const { plainlyAnswers } = await import("../src/assistants/answers.ts")

const DOT = { id: "dot", tool: "dots" }, REFUND = { id: "refund", tool: "claude-code" }, CANARY = { id: "canary", tool: "codex" }, ME = { id: "inbox-me", tool: "terminal" }, SHELL = { id: "shell", tool: "terminal" }
/** `[from, to, what it answers]`, numbered from 1; what it answers is a number or a whole quote. From SHELL: I, out of a terminal. */
const talk = (...l) => l.map(([from, to, re], i) => ({ id: i + 1, from: { account_id: 1, agent: from === ME ? undefined : from }, from_me: from === ME || from === SHELL, to, body: "", quote: typeof re === "number" ? { id: re, from_name: "阿原", preview: "…" } : re }))
const plain = (all, id) => plainlyAnswers(all.find((m) => m.id === id), all)

test("right under what it answers", () => {
  assert.ok(plain(talk([ME, DOT], [DOT, ME, 1]), 2))
})
test("only cards to a session and what that answered between", () => {
  const all = talk([ME, DOT], [DOT, REFUND], [REFUND, DOT, 2], [DOT, ME, 1])
  assert.ok(plain(all, 4))
  assert.ok(plain(all, 3), "the session, under the card")
})
test("“I'll ask”, and then what came of it, both to the same", () => {
  const all = talk([ME, DOT], [DOT, ME, 1], [DOT, REFUND, 1], [REFUND, DOT, 3], [DOT, ME, 1])
  assert.ok(plain(all, 2))
  assert.ok(plain(all, 4), "what it told me between isn't more to the session")
  assert.ok(plain(all, 5))
})
test("something it said by itself between", () => {
  assert.ok(plain(talk([ME, DOT], [DOT, ME], [DOT, ME, 1]), 3))
})
test("a session of mine wrote to it between, not I", () => {
  assert.ok(plain(talk([ME, DOT], [CANARY, DOT], [DOT, ME, 1]), 3))
})
test("the last of two I sent", () => {
  const all = talk([ME, DOT], [ME, DOT], [DOT, ME, 2])
  assert.ok(plain(all, 3))
})

test("three I sent, answered one by one", () => {
  const all = talk([ME, DOT], [ME, DOT], [ME, DOT], [DOT, ME, 1], [DOT, ME, 2], [DOT, ME, 3])
  for (const id of [4, 5, 6]) assert.ok(!plain(all, id), `answer ${id - 3}`)
})
test("one I sent on a page, one out of a terminal, either answered", () => {
  const all = talk([ME, DOT], [SHELL, DOT], [DOT, ME, 1], [DOT, ME, 2])
  assert.ok(!plain(all, 3) && !plain(all, 4))
  assert.ok(!plain(talk([SHELL, DOT], [ME, DOT], [DOT, ME, 1]), 3))
  assert.ok(plain(talk([SHELL, DOT], [DOT, ME, 1]), 2), "right under it")
})
test("two it asked the same session, the first answered", () => {
  const all = talk([DOT, REFUND], [DOT, REFUND], [REFUND, DOT, 1])
  assert.ok(!plain(all, 3))
})
test("two it asked two sessions, either answered", () => {
  const all = talk([DOT, REFUND], [DOT, CANARY], [REFUND, DOT, 1], [CANARY, DOT, 2])
  assert.ok(plain(all, 3) && plain(all, 4))
})
test("it answered something else between", () => {
  const all = talk([ME, DOT], [DOT, ME, 1], [ME, DOT], [DOT, ME, 3], [DOT, ME, 1])
  assert.ok(!plain(all, 5))
  assert.ok(!plain(talk([ME, DOT], [CANARY, DOT], [DOT, CANARY, 2], [DOT, ME, 1]), 4), "to whomever")
})
test("a part picked out of it", () => {
  assert.ok(!plain(talk([ME, DOT], [DOT, ME, { id: 1, from_name: "阿原", preview: "…", text: "三点" }]), 2))
})
test("what it answers isn't here", () => {
  assert.ok(!plain(talk([ME, DOT], [DOT, ME, 1]).slice(1), 2))
})
test("what it answers is gone", () => {
  const all = talk([ME, DOT], [DOT, ME, { id: 1 }])
  assert.ok(!plain(all, 2))
  assert.ok(!plain(all.slice(1), 2))
})
test("I am the one who answers", () => {
  assert.ok(!plain(talk([DOT, ME], [ME, DOT, 1]), 2))
})
test("nothing it answers", () => {
  assert.ok(!plain(talk([ME, DOT], [DOT, ME]), 2))
})
