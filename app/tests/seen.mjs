// Channels that only those picked can see: TC-SEEN-011 to TC-SEEN-019 of docs/TEST.md, a part each, `seen011`; a step says which
// of the case's it is. How to run it is in kit.mjs. The server has to be of 2.1 or later, but for `seen019`: that one is for a
// server of 2.0, which knows nothing of it. Each part makes its own group: alice owns it, bob is an admin, carol and someone
// new are only in it.
import { agent, api, box, channel, channelMenu, field, finds, finder, friends, gone, group, groupMenu, hand, idOf, inside, LATE, log, msg, must, named, one, person, press, rail, sends } from "./acts.mjs"
import { at, expects, kept, once, rest, run, sees, stage, step, until, visit } from "./kit.mjs"

const LOCK = "Only people who were picked can see it", GONE = "This chat isn't here, or you're no longer in it."
let eve
/** A group of a part's own, with someone in it nobody picks. */
async function crew(name) {
  if (!eve) friends("alice", (eve = await person("eve")))
  const g = group("alice", `${name} ${once}`, ["bob", "carol", eve])
  api("alice", "PUT", `/v1/groups/${g.id}/admins/${idOf("bob")}`)
  return g
}
const deal = (g, name, viewers, sessions = []) => api("alice", "POST", `/v1/groups/${g.id}/channels`, { name, sessions, ...(viewers && { viewers: viewers.map(idOf) }) }).conversation.id
/** Has it be for these alone, or for everyone. */
const only = (id, viewers) => api("alice", "PATCH", `/v1/channels/${id}`, { viewers: viewers && viewers.map(idOf) })
const says = (who, id, words) => Number(stage("say", who, `c${id}`, words))
const has = (who, g, id) => api(who, "GET", `/v1/groups/${g.id}/channels`).channels.find((c) => c.id === id)
/** Who it is for, as the server has it: "all", or their names. */
const seers = (g, id) => has("alice", g, id).viewers?.map((x) => ["bob", "carol", eve].find((who) => idOf(who) === x)).sort().join() ?? "all"
const row = (v, name) => v.page.getByRole("button", { name: new RegExp(`^Channel ${name}(,|$)`) }).last()
const locked = (v, name) => v.page.getByRole("button", { name: new RegExp(`^Channel ${name}, .*${LOCK}`) }).last()
/** The way to who it is for, in the form of a channel. */
const chip = (v) => v.sheet().getByRole("button", { name: /^Visible to / })
const chosen = (v, name) => v.sheet().getByRole("radio", { name: new RegExp(`^${name}`), checked: true }).waitFor()
const choose = async (v, name) => (await v.sheet().getByRole("radio", { name: new RegExp(`^${name}`) }).click(), await chosen(v, name))
const pick = (v, name) => v.sheet().getByRole("checkbox", { name }).click()
const save = (v, words = "Save") => v.sheet().getByRole("button", { name: words, exact: true }).click()
const shut = (v) => v.page.getByRole("dialog").first().waitFor({ state: "hidden" })
/** What this browser keeps for later has none of these words. */
const forgot = (v, words) => until(`"${words}" is out of what the browser keeps`, () => v.page.evaluate((w) => !Object.keys(localStorage).some((k) => localStorage.getItem(k).includes(w)), words))
const holds = (v, words) => until(`"${words}" is in what the browser keeps`, () => v.page.evaluate((w) => Object.keys(localStorage).some((k) => localStorage.getItem(k).includes(w)), words))
const path = (v) => new URL(v.page.url()).pathname
/** The server refuses them what they can't see any more, and one part takes the connection away: that is what is looked at. */
const refusals = (v) => expects(v, /status of 404 |ERR_INTERNET_DISCONNECTED|WebKit encountered an internal error/)
const mentions = (v) => v.page.getByRole("listbox", { name: "Mention" })

await run({
  // ── Making and changing one ────────────────────────────────────────────────

  async seen011() {
    const g = await crew("Prices"), a = await inside("alice"), c = await inside("carol"), e = await inside(eve), p = await inside("alice", hand)
    let id
    await step("1: the form of a new channel says it is for everyone, and leads to where that is chosen", a, async () => {
      await a.go(`/groups/${g.id}`)
      await a.page.getByPlaceholder("Message # General").waitFor()
      await press(a, "Add a channel").click()
      await field(a, "Channel name").fill("prices")
      await a.sheet().getByRole("button", { name: "Visible to Everyone in the group" }).click()
      await a.page.getByRole("dialog", { name: "Visible to" }).waitFor()
      await chosen(a, "Everyone in the group")
      await until("nobody to pick from while it is for everyone", async () => !(await a.sheet().getByRole("checkbox").count()))
    })
    await step("2: for some, it says who always sees it and lists the others alone", a, async () => {
      await choose(a, "Only people you pick")
      await a.sheet().getByText("Always included: you, bob").waitFor()
      await a.sheet().getByText("Pick nobody, and only the owner and admins can see it.").waitFor()
      await until("carol and eve", async () => (await a.sheet().getByRole("checkbox").allInnerTexts()).map((x) => x.split("\n").at(-1).trim()).sort().join() === [named(eve), "carol"].sort().join())
    })
    await step("3: those picked stand in the form, which has kept what was written", a, async () => {
      await pick(a, "carol")
      await save(a, "Done")
      await a.sheet().getByRole("button", { name: "Visible to carol" }).waitFor()
      must((await field(a, "Channel name").inputValue()) === "prices", "the name is still there")
    })
    await step("4: put back to everyone and then to some, they are still picked; Back leads to the form", a, async () => {
      await chip(a).click()
      await choose(a, "Everyone in the group")
      await choose(a, "Only people you pick")
      await a.sheet().getByRole("checkbox", { name: "carol", checked: true }).waitFor()
      await press(a, "Back").click()
      await a.sheet().getByRole("button", { name: "Visible to carol" }).waitFor()
    })
    await step("5: made, it has a lock, carol has it and eve doesn't", a, async () => {
      await c.go(`/groups/${g.id}`)
      await e.go(`/groups/${g.id}`)
      await row(e, "General").waitFor()
      await save(a, "Add a channel")
      await a.page.getByPlaceholder("Message # prices").waitFor()
      await locked(a, "prices").waitFor()
      id = Number(path(a).split("/").at(-1))
      must(seers(g, id) === "carol", `for carol alone: ${seers(g, id)}`)
      await locked(c, "prices").waitFor({ timeout: LATE })
      must((await row(e, "prices").count()) === 0, "eve has no such row")
    })
    await step("6: on a phone it is a page of the same sheet; picking nobody leaves the owner and the admins", p, async () => {
      await p.go(`/groups/${g.id}`)
      await press(p, "Add a channel").click()
      await field(p, "Channel name").fill("costs")
      await chip(p).click()
      await choose(p, "Only people you pick")
      await save(p, "Done")
      await p.sheet().getByRole("button", { name: "Visible to Only the owner and admins" }).waitFor()
      await save(p, "Add a channel")
      await until("it is there, for nobody else", () => {
        const c = api("alice", "GET", `/v1/groups/${g.id}/channels`).channels.find((c) => c.name === "costs")
        return c && c.viewers?.length === 0
      })
      must(!!api("bob", "GET", `/v1/groups/${g.id}/channels`).channels.find((c) => c.name === "costs"), "bob, an admin, has it")
      must(!api("carol", "GET", `/v1/groups/${g.id}/channels`).channels.find((c) => c.name === "costs"), "carol hasn't")
    })
  },

  async seen012() {
    const g = await crew("Terms"), id = deal(g, "terms"), title = `Notes ${once}`
    stage("cli", "carol", "dev", "fake-session", `5ee00012-0000-4000-8000-0000${once.padStart(8, "0").replace(/[^0-9a-f]/g, "0")}`, "--title", title)
    let hers
    await until("carol's session is there", () => (hers = api("carol", "GET", "/v1/agents").agents.find((x) => x.title === title)?.id), 15_000)
    api("carol", "PUT", `/v1/conversations/${id}/sessions/${hers}`)
    says("bob", id, `The first price (${once})`)
    const a = await inside("alice"), c = await inside("carol")
    refusals(c)
    await step("1: its menu leads to who can see it; General's has no such line, and neither has a member's", a, async () => {
      await a.go(`/groups/${g.id}/${id}`)
      await sees(a, `The first price (${once})`)
      await channelMenu(a, "General")
      await press(a, "Edit channel…").waitFor()
      must((await press(a, "Visible to…").count()) === 0, "General is for everyone")
      await a.page.keyboard.press("Escape")
      await c.go(`/groups/${g.id}/${id}`)
      await channelMenu(c, "terms")
      await press(c, "Copy ID").waitFor()
      must((await press(c, "Visible to…").count()) === 0, "carol only sees it")
      await channelMenu(a, "terms")
      await press(a, "Visible to…").click()
      await a.page.getByRole("dialog", { name: "Who can see “terms”" }).waitFor()
    })
    await step("2: before it is saved it says who won't see it any more, and that their session stops listening", a, async () => {
      await until("carol's session listens", () => has("alice", g, id).listening?.includes(hers))
      await choose(a, "Only people you pick")
      await pick(a, named(eve))
      await a.sheet().getByText("carol won't see this channel any more. Messages saved on their devices are cleared, and their session stops listening.").waitFor()
      must(seers(g, id) === "all", "nothing has changed yet")
      await save(a)
      await shut(a)
    })
    await step("3: saved, it is said in the channel, and her session doesn't listen", a, async () => {
      await log(a).getByText("Now only people who were picked can see this channel").waitFor({ timeout: LATE })
      must(seers(g, id) === eve, `for eve alone: ${seers(g, id)}`)
      must(!has("alice", g, id).listening?.includes(hers), "carol's session stopped")
    })
    await step("4: letting someone in, the form says they can read what was said and that none of it is unread", a, async () => {
      await channelMenu(a, "terms")
      await press(a, "Edit channel…").click()
      await a.sheet().getByRole("button", { name: `Visible to ${named(eve)}` }).click()
      await pick(a, "carol")
      await a.sheet().getByText("carol can read everything said so far. None of it counts as unread.").waitFor()
      await save(a, "Done")
      await a.sheet().getByRole("button", { name: `Visible to carol, ${named(eve)}` }).or(a.sheet().getByRole("button", { name: `Visible to ${named(eve)}, carol` })).waitFor()
      await a.sheet().getByText("carol can read everything said so far. None of it counts as unread.").last().waitFor()
      await save(a)
      await shut(a)
      await log(a).getByText("carol came in and can read what's above").waitFor({ timeout: LATE })
      must(seers(g, id) === ["carol", eve].sort().join(), `both: ${seers(g, id)}`)
    })
    await step("5: a change of name sends no list, so one another admin saved meanwhile stays", a, async () => {
      await channelMenu(a, "terms")
      await press(a, "Edit channel…").click()
      await field(a, "Channel name").fill("last terms")
      api("bob", "PATCH", `/v1/channels/${id}`, { viewers: [idOf("carol")] })
      const sent = a.page.waitForRequest((r) => r.method() === "PATCH")
      await save(a)
      must(!("viewers" in (await sent).postDataJSON()), "no list in what is sent")
      await shut(a)
      await row(a, "last terms").waitFor()
      must(seers(g, id) === "carol", `as bob left it: ${seers(g, id)}`)
    })
    await step("6: back for everyone, it says the whole group can read it all", a, async () => {
      await channelMenu(a, "last terms")
      await press(a, "Visible to…").click()
      await choose(a, "Everyone in the group")
      await a.sheet().getByText("Once you save, the whole group can see it, including everything said so far.").waitFor()
      await save(a)
      await shut(a)
      await log(a).getByText("Now the whole group can see this channel, including what was said before").waitFor({ timeout: LATE })
      must(seers(g, id) === "all", "for everyone")
      await gone(locked(a, "last terms"))
    })
    await step("7: bob isn't picked: it asks before he is no admin any more, even with the channels still on their way, and then he doesn't see it", a, async () => {
      only(id, ["carol"])
      let go
      const held = new Promise((r) => (go = r))
      await a.page.route(new RegExp(`/v1/groups/${g.id}/channels$`), async (r) => (await held, r.continue()))
      await a.go(`/groups/${g.id}/settings/members`)
      await a.key("Manage bob").click()
      await press(a, "Remove admin").click()
      await rest(600)
      must(api("alice", "GET", "/v1/groups").groups.find((x) => x.id === g.id).members.find((m) => m.id === idOf("bob")).role === "admin", "nothing was changed before it asked")
      go()
      await sees(a, "Remove bob as admin? 1 channel is only for people who were picked. They weren't, so they won't see it any more.")
      must(!!has("bob", g, id), "he still sees it")
      await press(a, "Remove").click()
      await sees(a, `bob is no longer an admin of Terms ${once}.`)
      must(!has("bob", g, id), "he doesn't see it")
    })
  },

  // ── Those who can see it ───────────────────────────────────────────────────

  async seen013() {
    const g = await crew("Budget"), id = deal(g, "budget", ["carol"], [agent("Release notes")]), a = await inside("alice"), c = await inside("carol"), p = await inside("alice", hand)
    says("carol", id, `What it costs (${once})`)
    const panel = (v) => v.page.getByRole("complementary").last()
    await step("1: a lock after its name in the list and over the chat", c, async () => {
      await c.go(`/groups/${g.id}/${id}`)
      await sees(c, `What it costs (${once})`)
      await locked(c, "budget").waitFor()
      must((await c.page.getByRole("img", { name: LOCK }).count()) >= 2, "in the list and over the chat")
    })
    await step("2: beside it, who can see it: the owner, the admin, and who was picked; eve isn't named", c, async () => {
      await panel(c).getByRole("heading", { name: /^Who can see it/ }).waitFor()
      const text = await panel(c).innerText()
      for (const x of ["alice", "Owner", "bob", "Admin", "carol", "Nobody else in the group can see this channel."]) must(text.includes(x), `${x}: ${text}`)
      must(!text.includes(named(eve)), "eve isn't there")
      must((await c.key("Change who can see it").count()) === 0, "carol can't change it")
    })
    await step("3: alice can from there, and what she saves shows at once; with everyone in it, it no longer says that others can't", a, async () => {
      await a.go(`/groups/${g.id}/${id}`)
      await a.key("Change who can see it").click()
      await pick(a, named(eve))
      await save(a)
      await shut(a)
      await panel(a).getByText(named(eve)).waitFor()
      await panel(c).getByText(named(eve)).waitFor({ timeout: LATE })
      for (const v of [a, c]) await gone(panel(v).getByText("Nobody else in the group can see this channel."))
    })
    await step("4: a topic goes by its channel: the same people", a, async () => {
      const message = says("bob", id, `One question (${once})`)
      const t = api("alice", "POST", "/v1/topics", { message, title: `Question ${once}`, body: "Let's see.", client_msg_id: `seen13-${once}` }).conversation.id
      await a.go(`/groups/${g.id}/${id}/${t}`)
      await one(a, "complementary", "Topic").getByPlaceholder(/./).last().click()
      await a.page.keyboard.type("@")
      await mentions(a).getByRole("option", { name: /carol$/ }).waitFor()
      await a.page.keyboard.press("Escape")
    })
    await step("5: the group's settings say how many can see it", a, async () => {
      await a.go(`/groups/${g.id}/settings/channels`)
      await sees(a, "4 people can see it")
    })
    await step("6: on a phone the lock is over the chat and in what its name opens; the pencil there leads back to it", p, async () => {
      await p.go(`/groups/${g.id}/${id}`)
      await p.page.getByRole("img", { name: LOCK }).last().waitFor()
      await p.page.getByRole("button", { name: /1 session gets it/ }).click()
      await p.sheet().getByRole("img", { name: LOCK }).waitFor()
      await press(p, "Change who can see it").click()
      await p.page.getByRole("dialog", { name: "Who can see “budget”" }).waitFor()
      await press(p, "Close").click()
      await p.sheet().getByRole("heading", { name: /^Who can see it/ }).waitFor()
    })
  },

  // ── Taken out, and let in ──────────────────────────────────────────────────

  async seen014() {
    const g = await crew("Contract"), id = deal(g, "contract", ["carol", eve]), next = deal(g, "contract two", ["carol"]), a = await inside("alice"), c = await inside("carol"), p = await inside("carol", hand)
    const words = `What we sign (${once})`, m = says("alice", id, words)
    const t = api("alice", "POST", "/v1/topics", { message: m, title: `Clause ${once}`, body: "Which one?", client_msg_id: `seen14-${once}` }).conversation.id
    for (const v of [c, p]) refusals(v)
    await step("1: open on a wide window, it gives way to General, and it is said which one is gone", c, async () => {
      await c.go(`/groups/${g.id}`)
      await row(c, "contract").click()
      await sees(c, words)
      await box(c).fill(`Half a thought ${once}`)
      await holds(c, `Half a thought ${once}`)
      only(id, [eve])
      await c.page.getByPlaceholder("Message # General").waitFor({ timeout: LATE })
      await sees(c, "You can't see “contract” any more")
      must(path(c) === `/groups/${g.id}/${g.main}`, `in General: ${path(c)}`)
      await gone(row(c, "contract"))
      must((await row(c, "contract two").count()) === 1, "the other one is still there")
    })
    await step("2: nothing of it is left in the browser, and Back doesn't lead there", c, async () => {
      await forgot(c, `Half a thought ${once}`)
      must((await c.page.getByText(words).count()) === 0, "nothing of what was said")
      await c.page.goBack()
      await rest(500)
      must(!path(c).endsWith(`/${id}`), `not there: ${path(c)}`)
    })
    await step("3: alice reads in it who can't see it any more; carol isn't told so there", a, async () => {
      await a.go(`/groups/${g.id}/${id}`)
      await log(a).getByText("carol can't see this channel any more").waitFor({ timeout: LATE })
    })
    await step("4: a topic of it that is open goes the same way", c, async () => {
      only(id, ["carol", eve])
      await locked(c, "contract").waitFor({ timeout: LATE })
      await c.go(`/groups/${g.id}/${id}/${t}`)
      await sees(c, "Which one?")
      only(id, [eve])
      await c.page.getByPlaceholder("Message # General").waitFor({ timeout: LATE })
      await sees(c, "You can't see “contract” any more")
      must(path(c) === `/groups/${g.id}/${g.main}`, `out of the topic: ${path(c)}`)
      await gone(c.page.getByText("Which one?"))
    })
    await step("5: on a phone it is back to the list of channels, where that is said over the bar at the bottom", p, async () => {
      await p.go(`/groups/${g.id}`)
      await row(p, "contract two").click()
      await p.page.getByPlaceholder("Message # contract two").waitFor()
      only(next, [])
      await p.page.waitForURL((u) => u.pathname === `/groups/${g.id}`, { timeout: LATE })
      await sees(p, "You can't see “contract two” any more")
      await gone(row(p, "contract two"))
      const said = await p.page.locator(".toast").last().boundingBox(), first = await row(p, "General").boundingBox()
      must(said.y > first.y + first.height, `it covers no channel: ${said.y}`)
    })
    await step("6: for everyone and then for some: those not picked lose it, whoever has something else open stays there", c, async () => {
      only(id, null)
      await row(c, "contract").waitFor({ timeout: LATE })
      await c.go("/contacts")
      await c.go(`/groups/${g.id}/${g.main}`)
      await row(c, "contract").waitFor()
      only(id, [eve])
      await gone(row(c, "contract"), LATE)
      must(path(c) === `/groups/${g.id}/${g.main}`, "she stays in General")
      await rest(300)
      must((await c.page.getByText("You can't see “contract” any more").count()) === 0, "nothing is said where she wasn't in it")
    })
  },

  async seen015() {
    const g = await crew("Away"), id = deal(g, "away", ["carol"]), c = await inside("carol"), a = await inside("alice"), words = `Before she left ${once}`
    says("alice", id, words)
    refusals(c)
    await step("1: with the page closed she is taken out; opened again, the channel and her draft are gone", c, async () => {
      await c.go(`/groups/${g.id}/${id}`)
      await sees(c, words)
      await box(c).fill(`Not sent yet ${once}`)
      await holds(c, `Not sent yet ${once}`)
      await c.page.goto("about:blank")
      only(id, [])
      await c.go(`/groups/${g.id}`)
      await row(c, "General").waitFor()
      await forgot(c, `Not sent yet ${once}`)
      must((await row(c, "away").count()) === 0, "no such row")
    })
    await step("2: taken out while the connection is away, the page notices once it is back", c, async () => {
      only(id, ["carol"])
      await c.go(`/groups/${g.id}/${id}`)
      await sees(c, words)
      await c.page.context().setOffline(true)
      only(id, [])
      await rest(500)
      await c.page.context().setOffline(false)
      await c.page.getByPlaceholder("Message # General").waitFor({ timeout: 40_000 })
      await gone(row(c, "away"))
      await sees(c, "You can't see “away” any more")
    })
    await step("3: out and in again while she is away: she reads all of it, and goes on with what she was writing", c, async () => {
      only(id, ["carol"])
      await c.go(`/groups/${g.id}/${id}`)
      await box(c).fill(`Once more ${once}`)
      await holds(c, `Once more ${once}`)
      await c.page.goto("about:blank")
      only(id, [])
      says("bob", id, `Without her ${once}`)
      only(id, ["carol"])
      await c.go(`/groups/${g.id}/${id}`)
      await sees(c, `Without her ${once}`)
      must((await box(c).inputValue()) === `Once more ${once}`, "it is still in the box")
    })
    await step("4: what alice wrote there is still hers", a, async () => {
      await a.go(`/groups/${g.id}/${id}`)
      await sees(a, `Without her ${once}`)
      await sees(a, words)
    })
  },

  async seen016() {
    const g = await crew("Later"), id = deal(g, "later", [])
    for (const x of ["one", "two", "three"]) says("bob", id, `Said earlier, ${x} (${once})`)
    const c = await inside("carol")
    refusals(c)
    await step("1: let in, she has it in the list at once, marked as new and without a number", c, async () => {
      await c.go(`/groups/${g.id}`)
      await row(c, "General").waitFor()
      must((await row(c, "later").count()) === 0, "not there yet")
      only(id, ["carol"])
      await locked(c, "later").waitFor({ timeout: LATE })
      const says = await row(c, "later").getAttribute("aria-label")
      must(/New messages/.test(says) && !/\d/.test(says), `new, with no number: ${says}`)
    })
    await step("2: all that was said is there, with no line where the new begins, and it is said that she came in", c, async () => {
      await row(c, "later").click()
      for (const x of ["one", "two", "three"]) await sees(c, `Said earlier, ${x} (${once})`)
      await log(c).getByText("You came in and can read what's above").or(log(c).getByText("carol came in and can read what's above")).first().waitFor()
      must((await log(c).getByText(/^\d+ new messages?$/).count()) === 0, "nothing counts as new")
    })
    await step("3: what is said from now on comes by itself, and she can answer", c, async () => {
      says("bob", id, `And now ${once}`)
      await sees(c, `And now ${once}`)
      await sends(c, `I see it ${once}`)
    })
    await step("4: out and in again with the page open: it is whole again", c, async () => {
      await row(c, "General").click()
      only(id, [])
      await gone(row(c, "later"), LATE)
      says("bob", id, `While she was out ${once}`)
      only(id, ["carol"])
      await row(c, "later").waitFor({ timeout: LATE })
      await row(c, "later").click()
      await sees(c, `Said earlier, one (${once})`)
      await sees(c, `While she was out ${once}`)
    })
    await step("5: made an admin, eve has it without being picked", c, async () => {
      only(id, [])
      const e = await inside(eve)
      await e.go(`/groups/${g.id}`)
      await row(e, "General").waitFor()
      must((await row(e, "later").count()) === 0, "not there yet")
      api("alice", "PUT", `/v1/groups/${g.id}/admins/${idOf(eve)}`)
      await locked(e, "later").waitFor({ timeout: LATE })
      await row(e, "later").click()
      await sees(e, `While she was out ${once}`)
    })
  },

  async seen017() {
    const g = await crew("Link"), id = deal(g, "quiet deal", ["carol"]), word = `zebra${once}`, m = says("carol", id, `The ${word} costs 40`), e = await inside(eve), a = await inside("alice"), p = await inside(eve, hand)
    for (const v of [e, p]) refusals(v)
    await step("1: an address someone gave eve leads to a page that says it isn't here, not what it is", e, async () => {
      for (const to of [`/groups/${g.id}/${id}`, `/groups/${g.id}/${id}?m=${m}`]) {
        await e.go(to)
        await sees(e, GONE)
        const text = await e.page.locator("body").innerText()
        must(!text.includes("quiet deal") && !text.includes(word), "neither its name nor what was said")
      }
    })
    await step("2: the same on a phone", p, async () => {
      await p.go(`/groups/${g.id}/${id}`)
      await sees(p, GONE)
      must(!(await p.page.locator("body").innerText()).includes("quiet deal"), "not its name")
    })
    await step("3: she doesn't find it, by its name or by what was said there; alice does", e, async () => {
      await a.go(`/groups/${g.id}`)
      await row(a, "quiet deal").waitFor()
      await finds(a, word)
      await finder(a).getByText(word).first().waitFor({ timeout: LATE })
      await e.go(`/groups/${g.id}`)
      await row(e, "General").waitFor()
      await finds(e, "quiet deal")
      await rest(1500)
      must((await finder(e).getByText("quiet deal").count()) === 0 || !(await finder(e).getByRole("option").allInnerTexts()).some((x) => x.includes("quiet deal")), "not by its name")
      await finder(e).getByRole("combobox").fill(word)
      await rest(1500)
      must(!(await finder(e).getByRole("option").allInnerTexts()).some((x) => x.includes(`The ${word}`)), "not by what was said")
    })
    await step("4: the same address once she is let in opens it", e, async () => {
      only(id, ["carol", eve])
      await e.go(`/groups/${g.id}/${id}?m=${m}`)
      await sees(e, `The ${word} costs 40`)
      await e.page.getByPlaceholder("Message # quiet deal").waitFor()
    })
    await step("5: taken out while she looks at something else, the group doesn't open where she left it, and Back finds nothing", e, async () => {
      await rail(e, "Chats").click()
      await e.page.waitForURL(/\/chats/)
      only(id, ["carol"])
      await until("the server has it", () => !has(eve, g, id))
      await rest(1500)
      await rail(e, new RegExp(`^Link ${once}`)).click()
      await e.page.getByPlaceholder("Message # General").waitFor()
      must(path(e) === `/groups/${g.id}/${g.main}`, `in General: ${path(e)}`)
      await e.go(`/groups/${g.id}/${id}?m=${m}`)
      await sees(e, GONE)
      must(!(await e.page.locator("body").innerText()).includes(word), "nothing of what was said")
    })
  },

  // ── Naming, bringing in, and a chat that becomes one ───────────────────────

  async seen018() {
    const g = await crew("Names"), id = deal(g, "names", ["carol"]), a = await inside("alice"), m = says("carol", id, `Who takes it? (${once})`)
    const t = api("alice", "POST", "/v1/topics", { message: m, title: `Takers ${once}`, body: "Let's see.", client_msg_id: `seen18-${once}` }).conversation.id
    const all = async () => (await mentions(a).getByRole("option").allInnerTexts()).map((x) => x.split("\n").at(-1).trim())
    await step("1: @ in the channel names those who can see it, and nobody else; in General it names eve too", a, async () => {
      await a.go(`/groups/${g.id}/${g.main}`)
      await box(a).click()
      await a.page.keyboard.type("@")
      await mentions(a).getByRole("option", { name: new RegExp(`${named(eve)}$`) }).waitFor()
      await box(a).fill("")
      await row(a, "names").click()
      await a.page.getByPlaceholder("Message # names").click()
      await a.page.keyboard.type("@")
      await mentions(a).getByRole("option", { name: /carol$/ }).waitFor()
      const now = await all()
      must(now.includes("bob") && !now.some((x) => x.includes(named(eve))), `bob and carol: ${now}`)
      await box(a).fill("")
    })
    await step("2: into a topic of it only they can be brought, and it says why eve isn't there", a, async () => {
      await a.go(`/groups/${g.id}/${id}/${t}`)
      await one(a, "complementary", "Topic").waitFor()
      await press(a, "Bring in people or sessions").click()
      const w = a.sheet()
      await w.getByRole("textbox").fill("bob")
      await w.getByRole("checkbox", { name: "bob" }).waitFor()
      await w.getByRole("textbox").fill(named(eve))
      await w.getByText("Only people who can see “names” and their sessions can come in here.").waitFor()
      must((await w.getByRole("checkbox", { name: named(eve) }).count()) === 0, "eve can't be picked")
    })
    const temp = api("alice", "POST", "/v1/temps", { body: `Let's settle it (${once})`, title: "Settle it", sessions: [], accounts: [idOf("carol")], client_msg_id: `seen18t-${once}` }).conversation.id
    await step("3: a huddle becomes a channel for those in it alone, when that is ticked", a, async () => {
      await a.go(`/chats/${temp}`)
      await sees(a, `Let's settle it (${once})`)
      await a.key("Make it a channel").click()
      const menu = one(a, "group", "Make it a channel")
      await menu.getByRole("checkbox", { name: "Only for the people here" }).click()
      await menu.getByRole("checkbox", { name: "Only for the people here", checked: true }).waitFor()
      await menu.getByRole("button", { name: `Names ${once}` }).click()
      await a.page.waitForURL(new RegExp(`/groups/${g.id}/\\d+`))
      must(seers(g, temp) === "carol", `carol alone: ${seers(g, temp)}`)
      must(!has(eve, g, temp), "eve doesn't have it")
      await a.page.getByRole("img", { name: LOCK }).last().waitFor()
    })
  },

  // ── A server that doesn't know of it ───────────────────────────────────────

  async seen019() {
    const g = await crew("Old"), id = channel("alice", g, "old one"), a = await inside("alice"), sent = []
    a.page.on("request", (r) => /POST|PATCH/.test(r.method()) && /channel/.test(r.url()) && sent.push(r.postData() ?? ""))
    await step("1: neither the form of a channel nor its menu says a word about it", a, async () => {
      await a.go(`/groups/${g.id}/${id}`)
      await a.page.getByPlaceholder("Message # old one").waitFor()
      await press(a, "Add a channel").click()
      await field(a, "Channel name").fill("old two")
      must((await chip(a).count()) === 0, "nothing in the form")
      await save(a, "Add a channel")
      await a.page.getByPlaceholder("Message # old two").waitFor()
      await channelMenu(a, "old one")
      await press(a, "Edit channel…").waitFor()
      must((await press(a, "Visible to…").count()) === 0, "nothing in the menu")
      await press(a, "Edit channel…").click()
      await field(a, "Channel name").fill("old three")
      must((await chip(a).count()) === 0, "nothing in the form of one that is there")
      await save(a)
      await row(a, "old three").waitFor()
    })
    await step("2: a huddle becomes a channel without the box to tick", a, async () => {
      const temp = api("alice", "POST", "/v1/temps", { body: `Settle it (${once})`, title: "Settle it", sessions: [], accounts: [idOf("carol")], client_msg_id: `seen19t-${once}` }).conversation.id
      await a.go(`/chats/${temp}`)
      await a.key("Make it a channel").click()
      const menu = one(a, "group", "Make it a channel"), to = menu.getByRole("button", { name: `Old ${once}` })
      await to.waitFor()
      must((await menu.getByRole("checkbox").count()) === 0, "no box to tick")
      await to.click()
      await a.page.waitForURL(new RegExp(`/groups/${g.id}/\\d+`))
    })
    await step("3: no list of people went out, and beside the chat it still says People", a, async () => {
      must(sent.length === 3 && !sent.some((x) => x.includes("viewers")), `three changes without one: ${sent}`)
      await a.page.getByRole("heading", { name: /^People/ }).waitFor()
      must((await a.page.getByRole("img", { name: LOCK }).count()) === 0, "no lock anywhere")
    })
  },
})
