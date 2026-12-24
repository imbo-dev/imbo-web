// The steps of docs/TEST.md on groups, contacts, settings, reports and the admin pages that main.mjs and people.mjs don't check;
// how to run it is in kit.mjs. A part goes by its case's number, `tc330`, and a step says which of the case's it is.
import fs from "node:fs"
import { agent, api, box, channel, clear, codes, does, field, file, finger, flat, friends, gone, group, groupMenu, hand, idOf, inside, LATE, list, log, msg, must, named, newCode, night, none, one, opens, person, picture, press, puts, rail, sends, share, signs, small, still, stored, top, whole, zh } from "./acts.mjs"
import { at, expects, kept, L, once, rest, run, sees, stage, step, tool, until, visit } from "./kit.mjs"

const wait = "Waiting for them to accept", off = (v, name) => v.page.getByRole("button", { name, exact: true, disabled: true }).last()
/** The requests that wait for someone. */
const asks = (who, kind) => api(who, "GET", "/v1/requests").requests.filter((r) => r.kind === kind)
/** Has the box say `why` once `words` are in it, or are sent with Enter. */
const refused = async (v, what, words, why, enter) => {
  await field(v, what).fill(words)
  if (enter) await field(v, what).press("Enter")
  await sees(v, why)
}
/** An email gets one code a minute: when the last account was made. */
const born = Date.now()
const profile = (g) => `/groups/${g.id}/settings/profile`, members = (g) => `/groups/${g.id}/settings/members`
/** What pressing three dots in a page's bar opens. */
const more = async (v, line) => {
  await v.key("More", true).click()
  const menu = v.page.getByRole("group", { name: "More" })
  await menu.waitFor()
  if (line) await menu.getByRole("button", { name: line, exact: true }).click()
  return menu
}
/** A picture to put up, `w` by `h`. */
const photo = async (v, name, w, h) =>
  file(name, Buffer.from(await v.page.evaluate(([w, h]) => {
    const el = Object.assign(document.createElement("canvas"), { width: w, height: h }), pen = el.getContext("2d")
    pen.fillStyle = "#36c"
    pen.fillRect(0, 0, w, h)
    return el.toDataURL("image/png").split(",")[1]
  }, [w, h]), "base64"))
const lines = (menu) => menu.getByRole("button").evaluateAll((l) => l.map((x) => (x.ariaLabel ?? x.innerText).trim()))
/** Where a sheet or a toast stands, once it is still. */
const place = async (v, x) => {
  await x.waitFor()
  await until("it is still", () => still(v))
  await top(x)
  return x.boundingBox()
}

await run({
  // ── Groups ─────────────────────────────────────────────────────────────────

  async tc330() {
    const a = await inside("alice"), dark = await inside("alice", { dark: true }), name = `Night shift ${once}`
    await step("1: the page for a group has a part to find one and a part to make one", a, async () => {
      await a.go("/contacts")
      await rail(a, "Add a group").click()
      await at(a, /\/groups\/new/)
      await one(a, "region", "Add a group").waitFor()
      await one(a, "radio", "Find a group", { checked: true }).waitFor()
    })
    await step("2: to make one it takes a name, and lists who can be asked", a, async () => {
      await one(a, "radio", "Make a group").click()
      for (const who of ["bob", "carol"]) await one(a, "checkbox", who).waitFor()
      await sees(a, "Comes with a General channel. No session listens until you turn it on.")
      await off(a, "Make a group").waitFor()
    })
    await step("3, 4: what can't be its name is said", a, async () => {
      for (const [words, why] of [["a/b", "A group name can't contain /."], ["#ops", "A group name can't start with #."], ["a".repeat(65), "A group name is at most 64 characters."]]) {
        await refused(a, "Name", words, why)
        await off(a, "Make a group").waitFor()
      }
    })
    await step("6: who was asked has it among their requests", a, async () => {
      await field(a, "Name").fill(name)
      await one(a, "checkbox", "bob").click()
      await press(a, "Make a group").click()
      await rail(a, name).waitFor()
      must(asks("bob", "group").some((r) => r.group.name === name), "bob was asked")
    })
    await step("7: in the dark it can all be read, and what was typed is kept", dark, async () => {
      await dark.go("/contacts")
      await rail(dark, "Add a group").click()
      await one(dark, "radio", "Make a group").click()
      await field(dark, "Name").fill("Half a name")
      await clear(dark)
      await press(dark, "Back").click()
      await rail(dark, "Add a group").click()
      await until("the name is still there", async () => (await one(dark, "radio", "Make a group").click(), (await field(dark, "Name").inputValue()) === "Half a name"))
    })
  },

  async tc331() {
    const g = group("alice", `Studio ${once}`, ["bob"], [agent("Release notes")]), a = await inside("alice"), p = await inside("alice", night)
    await step("2: about it: its name, its ID, and who of mine listens", a, async () => {
      await a.go(profile(g))
      await field(a, "Name").waitFor()
      await sees(a, String(g.id))
      await press(a, "Copy group ID").waitFor()
      await sees(a, "Your sessions in General")
      await a.sheet().getByText("Release notes", { exact: true }).first().waitFor()
      await press(a, "Change").waitFor()
    })
    await step("5: who was asked waits, and can't be asked again", a, async () => {
      await a.go(`/groups/${g.id}/invite`)
      await one(a, "checkbox", "carol").click()
      await press(a, "Invite 1 person").click()
      await sees(a, "Invitation sent to carol")
      await a.sheet().getByRole("button", { name: "Close", exact: true }).click()
      await gone(a.sheet())
      if (!(await a.page.getByPlaceholder("Search contacts").count())) {
        await groupMenu(a, g.name)
        await a.page.getByRole("group").getByRole("button", { name: "Invite people" }).click()
      }
      const line = a.page.locator(".line, button, label", { hasText: /^C?carol/ }).filter({ hasText: wait }).last()
      await line.waitFor()
      must(!(await a.page.getByRole("checkbox", { name: "carol", exact: true, disabled: false }).count()), "it can't be ticked")
    })
    await step("6: asked once more on a page that didn't know, it says so", a, async () => {
      expects(a, /\/v1\/groups\/\d+\/invites/)
      await a.go(`/groups/${g.id}/invite`)
      await one(a, "checkbox", "carol").waitFor()
      if (await one(a, "checkbox", "carol").isEnabled()) {
        await one(a, "checkbox", "carol").click()
        await press(a, "Invite 1 person").click()
        await sees(a, "carol already has an invitation to this group.")
      } else await sees(a, wait)
    })
    await step("7: on a phone in the dark it is all on the screen", p, async () => {
      await p.go(profile(g))
      for (const x of ["About", "Members", "Channels"]) await one(p, "radio", x).waitFor()
      await whole(p, field(p, "Name"))
      await whole(p, p.text(String(g.id)))
      await flat(p)
      await clear(p)
    })
  },

  async tc332() {
    const kim = await person("kim"), leo = await person("leo"), k = await inside(kim), p = await inside(kim, night), note = `T332 (${once})`
    await step("5: turned down elsewhere, a request goes from the page by itself", k, async () => {
      await k.go("/contacts")
      await sees(k, "No contacts yet.")
      const { request } = api(leo, "POST", "/v1/contacts/requests", { account_id: idOf(kim), note })
      await sees(k, note)
      stage("api", kim, "POST", `/v1/requests/${request.id}/decline`)
      await gone(k.text(note))
    })
    await step("6: on a phone in the dark, what they wrote and both keys are on the screen", p, async () => {
      api(leo, "POST", "/v1/contacts/requests", { account_id: idOf(kim), note })
      await p.go("/contacts")
      for (const x of [p.text(note), press(p, "Accept"), press(p, "Decline")]) await whole(p, x)
      await clear(p)
      await press(p, "Decline").click()
      await gone(p.text(note))
      must(!asks(kim, "contact").length, "it is answered")
    })
  },

  async tc333() {
    const g = group("alice", `Night watch ${once}`, ["bob"]), b = await inside("bob"), a = await inside("alice"), [id, code] = kept().bob, words = `T333 hello (${once})`
    api("bob", "PUT", `/v1/groups/${g.id}/sessions`, { sessions: [id] })
    await step("4: among the members, whose it is and what of mine listens", b, async () => {
      await b.go(members(g))
      await b.sheet().getByText("Owner", { exact: true }).waitFor()
      await sees(b, "Sessions: Payments API")
    })
    await step("5: and it gets what is said there", a, async () => {
      await a.go(`/groups/${g.id}`)
      await box(a).waitFor()
      await sends(a, words)
      const heard = stage("hears", "bob", `claude-code:${code}`)
      must(heard.includes(words), `it got ${heard}`)
    })
  },

  async tc346() {
    const g = group("alice", `Bell ${once}`, ["bob"]), p = await inside("alice", hand), toast = (v, words) => v.page.locator(".toast, .notice", { hasText: words }).last()
    await step("1: a word on what was done stands under the bar, and leaves Back free", p, async () => {
      await p.go(members(g))
      await press(p, "Manage bob").click()
      await press(p, "Make admin").click()
      const b = await place(p, toast(p, `bob is now an admin of ${g.name}.`))
      must(Math.abs(b.y - 64) <= 1 && b.x >= 0 && b.x + b.width <= 390, `64 from the top and on the screen: ${JSON.stringify(b)}`)
      must(await p.key("Back").evaluate((el) => {
        const r = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      }), "Back can be pressed")
    })
    await step("2: the menu opens under it", p, async () => {
      await press(p, "Manage bob").click()
      await press(p, "Remove admin").waitFor()
    })
    const a = await inside("alice")
    await step("3: on a wide window it is in the middle, 20 from the top", a, async () => {
      await a.go(members(g))
      await press(a, "Manage bob").click()
      await press(a, "Remove admin").click()
      const b = await place(a, toast(a, `bob is no longer an admin of ${g.name}.`))
      must(Math.abs(b.y - 20) <= 1 && Math.abs(b.x + b.width / 2 - 640) <= 1, `20 from the top, in the middle: ${JSON.stringify(b)}`)
    })
  },

  async tc387() {
    const g = group("alice", `Frame ${once}`, ["bob"]), a = await inside("alice"), b = await inside("bob"), sheet = a.sheet(), its = () => api("bob", "GET", "/v1/groups").groups.find((x) => x.id === g.id).avatar_url
    const rid = () => sheet.getByRole("button", { name: "Remove", exact: true })
    await step("1: without a picture a group has two letters", a, async () => {
      await a.go(profile(g))
      await press(a, "Change picture").waitFor()
      await none(rid())
      await sheet.getByText("Fr", { exact: true }).first().waitFor()
    })
    await step("2: a picture is put up, for its members too", a, async () => {
      await puts(a, await photo(a, "group.png", 300, 300))
      await rid().waitFor()
      await until("it is shown", () => sheet.locator("img").first().evaluate((x) => x.naturalWidth > 0).catch(() => false))
      must(its(), "bob gets it")
    })
    await step("4: a member sees it and its name, and changes neither", b, async () => {
      await b.go(profile(g))
      await press(b, "Leave group…").waitFor()
      await b.sheet().locator("img").first().waitFor()
      await b.sheet().getByText(g.name).first().waitFor()
      await none(b.page.getByRole("button", { name: "Change picture" }))
      await none(b.sheet().getByRole("textbox", { name: "Name" }))
    })
    await step("3: taken down, the letters are back", a, async () => {
      await rid().click()
      await gone(rid())
      await until("nobody has it any more", () => !its())
    })
    const p = await inside("alice", small)
    await step("5: on a phone", p, async () => {
      await p.go(profile(g))
      await whole(p, press(p, "Change picture"))
      await flat(p)
    })
  },

  async tc388() {
    const g = group("alice", `Signs ${once}`), a = await inside("alice")
    await step("1, 2: a name that can't be one is refused, and the old one stays", a, async () => {
      await a.go(profile(g))
      await refused(a, "Name", "#release", "A group name can't start with #.", true)
      await refused(a, "Name", "a/b", "A group name can't contain /.", true)
      must((await rail(a, g.name).count()) === 1 && api("alice", "GET", "/v1/groups").groups.some((x) => x.name === g.name), "its name is what it was")
    })
  },

  async tc391() {
    const eve = await person("eve"), v = await inside(eve), [one_, two] = ["Attic", "Cellar"].map((x) => `${x} ${once}`)
    friends(eve, "alice")
    const all = [one_, two].map((x) => group("alice", x, [eve]))
    const leaves = async (g) => {
      await v.go(profile(g))
      await press(v, "Leave group…").click()
      await press(v, "Leave").click()
      await sees(v, `You left ${g.name}`)
    }
    expects(v, /\/v1\/(groups|conversations)\//)
    await step("3: it goes to the first group that is left, and to the sessions once there is none", v, async () => {
      await leaves(all[0])
      await at(v, new RegExp(`/groups/${all[1].id}(/|$)`))
      await leaves(all[1])
      await at(v, /\/sessions$/)
    })
  },

  async tc440() {
    const g = group("alice", `t440 ${once}`, [], [agent("Release notes")]), next = `t440-team ${once}`, a = await inside("alice"), its = (words) => a.sheet().getByText(words, { exact: true }).filter({ visible: true }).last()
    await step("2: renamed from the terminal, the settings that are open say it", a, async () => {
      await a.go(profile(g))
      await its("Release notes").waitFor()
      stage("cli", "alice", "group", "rename", `#${g.id}`, next)
      await until("in the box", async () => (await field(a, "Name").inputValue()) === next, LATE)
      await a.sheet().getByText(next).first().waitFor()
    })
    await step("3: and who listens, once that was changed elsewhere", a, async () => {
      api("alice", "PUT", `/v1/groups/${g.id}/sessions`, { sessions: [] })
      await its("None").waitFor({ timeout: LATE })
    })
    await step("4: opened again it has what is so then", a, async () => {
      await press(a, "Close").click()
      api("alice", "PUT", `/v1/groups/${g.id}/sessions`, { sessions: [agent("Release notes")] })
      await groupMenu(a, next)
      await press(a, "Group settings").click()
      await its("Release notes").waitFor({ timeout: LATE })
      await press(a, "Change").click()
      await a.sheet().getByRole("checkbox", { name: /^Release notes/, checked: true }).waitFor()
    })
  },

  async tc423() {
    const g = group("alice", `Shards ${once}`, ["bob"], [agent("Release notes")]), a = await inside("alice"), p = await inside("alice", small)
    if (api("alice", "GET", "/v1/agents").agents.filter((x) => x.title.startsWith("Shard")).length < 24) stage("many", "alice", "24")
    const ticks = a.sheet().getByRole("checkbox")
    await step("3: all of mine that are open are listed at once, and nothing is saved until something changed", a, async () => {
      await a.go(profile(g))
      await press(a, "Change").click()
      await ticks.first().waitFor()
      const n = await ticks.count(), open = api("alice", "GET", "/v1/agents").agents.filter((x) => x.online).length
      must(n >= open, `all ${open}, not ${n}`)
      await off(a, "Save").waitFor()
      await sees(a, "They get what is said there and can reply.")
    })
    await step("4: one is found by its name and ticked", a, async () => {
      const find = field(a, "Search your sessions")
      await find.fill("shard 07")
      await until("only that one", async () => (await ticks.count()) === 1)
      await ticks.first().click()
      await until("the box is empty again", async () => (await find.inputValue()) === "")
      await a.sheet().getByText("Shard 07").first().waitFor()
      await press(a, "Save").click()
      await press(a, "Change").waitFor()
      await a.sheet().getByText(/Shard 07/).first().waitFor()
    })
    await step("5: on a phone those that listen come first, with their computer and tool", p, async () => {
      api("alice", "PUT", `/v1/groups/${g.id}/sessions`, { sessions: [api("alice", "GET", "/v1/agents").agents.find((x) => x.title === "Shard 07").id] })
      await p.go(profile(g))
      await p.key(/^Your sessions in General.*1 session/s).click()
      const first = p.page.getByRole("checkbox").first()
      await first.waitFor()
      must(/Shard 07/.test(await first.innerText()) && (await first.getAttribute("aria-checked")) === "true" && /seed · Claude Code/.test(await first.innerText()), `it comes first: ${await first.innerText()}`)
    })
  },

  async tc614() {
    const erin = await person("erin"), finn = await person("finn"), g = group("alice", `Book club ${once}`), p = await inside(erin, { ...night, touch: true }), a = await inside("alice", night)
    api("alice", "PATCH", `/v1/groups/${g.id}`, { discoverable: true })
    await step("614, 5: on a phone in the dark, a group is found", p, async () => {
      await p.go("/groups/new")
      await field(p, "Group name or ID").fill(String(g.id))
      await sees(p, "1 person · Owner alice")
      await whole(p, field(p, "Group name or ID"))
      await whole(p, press(p, "Ask to join"))
      await flat(p)
      await clear(p)
    })
    await step("615, 4: and who asks is let in or not there, too", a, async () => {
      api(finn, "POST", `/v1/groups/${g.id}/join-requests`, { note: `Me too (${once})` })
      await a.go(members(g))
      for (const x of [a.text(`Me too (${once})`), press(a, "Allow"), press(a, "Decline")]) await whole(a, x)
      await flat(a)
      await clear(a)
    })
  },

  async tc632() {
    const g = group("alice", `Harbor ${once}`, ["bob", "carol"]), a = await inside("alice", night), b = await inside("bob"), line = b.sheet().locator(".line", { hasText: "carol" })
    api("alice", "PUT", `/v1/groups/${g.id}/admins/${idOf("bob")}`)
    await step("4: an admin makes another one, and takes it back", b, async () => {
      await b.go(members(g))
      await b.key("Manage carol").click()
      await press(b, "Make admin").click()
      await sees(b, `carol is now an admin of ${g.name}.`)
      await line.getByText("Admin", { exact: true }).waitFor()
      await b.key("Manage carol").click()
      await press(b, "Remove admin").click()
      await sees(b, `carol is no longer an admin of ${g.name}.`)
      await gone(line.getByText("Admin", { exact: true }))
    })
    await step("5: and says whether it can be found", b, async () => {
      await b.go(profile(g))
      await one(b, "switch", "Searchable").click()
      await sees(b, "Anyone can find it by name or ID. You or an admin lets them in.")
      await one(b, "switch", "Searchable").click()
      await sees(b, "Only people you invite can join.")
    })
    await step("9: on a phone in the dark, its members are all on the screen", a, async () => {
      await a.go(members(g))
      await a.text("Admin", true).waitFor()
      await whole(a, a.text("Admin", true))
      await flat(a)
      await clear(a)
    })
  },

  // ── Contacts ───────────────────────────────────────────────────────────────

  async tc381() {
    const eve = await person("eve"), p = await inside(eve, hand)
    await step("3: who was asked already can't be asked again", p, async () => {
      api(eve, "POST", "/v1/contacts/requests", { account_id: idOf("carol") })
      await p.go("/contacts/new")
      await field(p, "Account ID or email").fill(String(idOf("carol")))
      await sees(p, wait)
      await off(p, "Send request").waitFor()
    })
    await step("384, 1: a contact nothing was said to has an empty chat", p, async () => {
      const r = asks("carol", "contact").find((r) => r.from.id === idOf(eve))
      api("carol", "POST", `/v1/requests/${r.id}/accept`, {})
      await p.go(`/contacts/${idOf("carol")}`)
      await press(p, "Message").click()
      await at(p, new RegExp(`/chats/p${idOf("carol")}$`))
      await sees(p, "Nothing said yet. What you say goes to carol.")
      await p.page.getByPlaceholder("Message carol").waitFor()
    })
    await step("384, 3: once something is, the address is the chat's", p, async () => {
      await box(p).fill(`Hello (${once})`)
      await p.key("Send", true).click()
      await stored(p, `Hello (${once})`).waitFor()
      await at(p, /\/chats\/\d+$/)
    })
  },

  async tc382() {
    const a = await inside("alice"), [ann, ben] = [await person("ann"), await person("ben")], v = await inside(ben)
    await step("7: an email with spaces round it, of who is a contact already", a, async () => {
      await a.go("/contacts/new")
      await field(a, "Account ID or email").fill(" Bob@imbo.test ")
      await sees(a, "Already a contact")
      await off(a, "Send request").waitFor()
    })
    await step("8: what is neither an ID nor an email finds nobody", a, async () => {
      await field(a, "Account ID or email").fill("dave")
      await gone(a.text("Already a contact"))
      await sees(a, "Or give them yours")
      await sees(a, String(idOf("alice")))
      await off(a, "Send request").waitFor()
    })
    await step("9: who had asked me is a contact at once", v, async () => {
      api(ann, "POST", "/v1/contacts/requests", { account_id: idOf(ben) })
      await v.go("/contacts/new")
      await field(v, "Account ID or email").fill(`${ann}@imbo.test`)
      await press(v, "Send request").click()
      await sees(v, `${named(ann)} had asked you too. You're contacts now.`)
      await at(v, new RegExp(`/contacts/${idOf(ann)}$`))
      await press(v, "Message").waitFor()
    })
  },

  async tc425() {
    const a = await inside("alice"), mine = String(idOf("alice"))
    await step("1: my ID isn't in the list of contacts, but in my settings", a, async () => {
      await a.go("/contacts")
      await one(a, "region", "Contacts").waitFor()
      await rest(500)
      must(!(await a.page.locator("body").innerText()).includes(mine), "it isn't there")
      await a.go("/settings/account")
      await a.sheet().getByText(mine).waitFor()
      await press(a, "Copy account ID").waitFor()
    })
    await step("2: and on the page to add someone", a, async () => {
      await a.go("/contacts/new")
      await sees(a, "Or give them yours")
      await sees(a, mine)
      await press(a, "Copy my account ID").waitFor()
    })
  },

  // ── My account ─────────────────────────────────────────────────────────────

  async tc342() {
    const sam = await person("t342"), s = await inside(sam), p = await inside(sam, night), next = `${sam}b`, email = field(s, "New email")
    const inIt = (v) => v.page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "New email" || document.activeElement?.labels?.[0]?.textContent.includes("New email"))
    await step("1: it says what an email is for, with the cursor in the box", s, async () => {
      await s.go("/settings/account")
      await press(s, "Change").click()
      await email.waitFor()
      await inIt(s)
      await sees(s, "You'll sign in with the new email. Contacts and groups stay.")
      await off(s, "Send the code").waitFor()
    })
    await step("4: one that is taken is refused where it is", s, async () => {
      expects(s, /\/v1\/me\//)
      await email.fill("bob@imbo.test")
      await press(s, "Send the code").click()
      await sees(s, "That email is already used by another Imbo account.")
      await email.waitFor()
    })
    await step("8: the new one stays after a reload, still signed in", s, async () => {
      await email.fill(`${next}@imbo.test`)
      await press(s, "Send the code").click()
      await sees(s, `We sent a code to ${next}@imbo.test. It's good for 10 minutes.`)
      await field(s, "6-digit code").waitFor()
      await s.page.keyboard.type(await newCode(next, 0), { delay: 30 })
      await sees(s, `Email changed to ${next}@imbo.test.`)
      await s.page.reload()
      await s.sheet().getByText(`${next}@imbo.test`).first().waitFor()
    })
    await step("9: on a phone in the dark it comes from below, and Escape closes it", p, async () => {
      await p.go("/settings/account")
      await press(p, "Change").click()
      const b = await place(p, p.sheet())
      must(Math.abs(b.y + b.height - 844) <= 1 && b.y > 24, `it stands on the lower edge: ${JSON.stringify(b)}`)
      await whole(p, field(p, "New email"))
      await clear(p)
      await p.page.keyboard.press("Escape")
      await gone(field(p, "New email"))
    })
  },

  async tc393() {
    const ruth = await person("ruth"), r = await inside(ruth), a = await inside("alice"), b = await inside("bob"), sheet = a.sheet(), rid = sheet.getByRole("button", { name: "Remove", exact: true })
    await step("393, 2: a name of 33 is too long", r, async () => {
      await r.go("/settings/account")
      await refused(r, "Name", "r".repeat(33), "Use 32 characters or fewer.", true)
      must(api(ruth, "GET", "/v1/me").account.name === named(ruth), "the old one stays")
    })
    let url = ""
    await step("221, 1; 222, 1: without a picture I have a letter, and only pictures can be picked", a, async () => {
      await a.go("/settings/account")
      await press(a, "Change picture").waitFor()
      await none(rid)
      must((await sheet.locator(".avatar").first().innerText()).trim() === "A", "A stands for it")
      const accept = await sheet.locator("input[type=file]").getAttribute("accept")
      must(accept.startsWith("image/jpeg,image/png,image/webp,image/gif"), `pictures only, not ${accept}`)
    })
    await step("221, 3, 4: it is a JPEG of 512 anyone can fetch, and contacts see it", b, async () => {
      const [up] = await Promise.all([a.page.waitForRequest((q) => q.method() === "PUT" && q.url().endsWith("/v1/me/avatar")), puts(a, await photo(a, "me.png", 3000, 1500))])
      must(up.headers()["content-type"] === "image/jpeg", "it goes up as a JPEG")
      await rid.waitFor()
      url = api("alice", "GET", "/v1/me").account.avatar_url
      const r = await fetch(new URL(url, process.env.WEB_ORIGIN ?? "http://localhost:5190"))
      must(r.status === 200 && r.headers.get("content-type") === "image/jpeg", `${r.status} ${r.headers.get("content-type")}`)
      await b.go("/contacts")
      await until("bob sees it", () => b.page.locator(".people img, .line img, [role=region] img").evaluateAll((l, url) => l.some((x) => x.src.endsWith(url) && x.naturalWidth === 512 && x.naturalHeight === 512), new URL(url, "http://x").pathname))
    })
    await step("221, 6: taken down, it is nowhere", b, async () => {
      await rid.click()
      await gone(rid)
      const r = await fetch(new URL(url, process.env.WEB_ORIGIN ?? "http://localhost:5190"))
      must(r.status === 404, `404, not ${r.status}`)
      await b.go("/contacts")
      await b.key(/alice/).waitFor()
      must(!(await b.page.locator("img").evaluateAll((l, url) => l.some((x) => x.src.endsWith(url)), new URL(url, "http://x").pathname)), "a letter again")
    })
    await step("222, 3: after 20 in a day it says so", r, async () => {
      expects(r, /\/v1\/me\/avatar/)
      await r.go("/settings/account")
      const got = await r.page.evaluate(async () => {
        const el = Object.assign(document.createElement("canvas"), { width: 40, height: 40 }), blob = await new Promise((f) => el.toBlob(f, "image/jpeg")), all = []
        for (let i = 0; i < 25; i++) {
          const x = await fetch("/v1/me/avatar", { method: "PUT", headers: { "content-type": "image/jpeg", "imbo-api": "2" }, body: blob })
          all.push(x.status)
          if (x.status === 429) break
        }
        return all
      })
      must(got.length === 21 && got.at(-1) === 429, `the 21st is refused: ${got}`)
      await r.sheet().locator("input[type=file]").setInputFiles(await photo(r, "more.png", 200, 200))
      await press(r, "Use this").click()
      await sees(r, "You've changed your photo too many times today. Try again tomorrow.")
    })
  },

  async tc394() {
    const tess = await person("tess"), v = await inside(tess)
    await signs(tess, "/v1/auth/verify", { device_name: "Old laptop", platform: "macos", client_version: "2.0.0" })
    await step("394, 5: with no computer left, it says how to connect one", v, async () => {
      await v.go("/settings/computers")
      await press(v, "Remove").click()
      await v.page.locator(".ask").getByRole("button", { name: "Remove", exact: true }).click()
      await sees(v, "Old laptop signed out")
      await sees(v, "Connect your computer")
      await sees(v, "Email it to me")
      await v.text(/curl -fsSL/).waitFor()
    })
    await step("395, 2: the word has to be all of it", v, async () => {
      await v.go("/settings/account")
      await press(v, "Delete account…").click()
      await field(v, "Type DELETE to confirm").fill("DELE")
      await off(v, "Delete account").waitFor()
    })
  },

  // ── Dialogs, sheets and pages ──────────────────────────────────────────────

  async tc420() {
    const eve = await person("eve")
    friends(eve, "bob")
    const a = await inside(eve), g = group(eve, `Own ${once}`), focused = (words) => a.page.waitForFunction((w) => document.activeElement?.textContent.trim() === w, words)
    await step("1, 2: adding a contact is a page, and keeps what was typed", a, async () => {
      await a.go("/chats")
      await list(a).getByRole("button", { name: /^Contacts/ }).click()
      await press(a, "Add a contact").click()
      await one(a, "region", "Add a contact").waitFor()
      await field(a, "Account ID or email").fill("bob")
      await off(a, "Send request").waitFor()
      await sees(a, "They can't see any of your sessions until you pick some")
      await press(a, "Back").click()
      await press(a, "Add a contact").click()
      await until("bob is still there", async () => (await field(a, "Account ID or email").inputValue()) === "bob")
    })
    await step("3: a group, too", a, async () => {
      await rail(a, "Add a group").click()
      await one(a, "region", "Add a group").waitFor()
      await press(a, "Back").waitFor()
    })
    await step("4: the dialog is in the middle, shakes rather than lose what was typed, and Escape closes one at a time", a, async () => {
      await a.go("/settings/account")
      // By the keyboard: in Safari a click gives a key no focus that could come back to it.
      await press(a, "Change").press("Enter")
      const sheet = a.page.getByRole("dialog", { name: "Change email" }), b = await place(a, sheet)
      must(Math.abs(b.x + b.width / 2 - 640) <= 1 && Math.abs(b.y + b.height / 2 - 400) <= 2, `in the middle: ${JSON.stringify(b)}`)
      await field(a, "New email").fill("some")
      await a.page.mouse.click(8, 8)
      await rest(500)
      must(await sheet.isVisible(), "it stays")
      await a.page.keyboard.press("Escape")
      await gone(sheet)
      await focused("Change")
      await a.page.keyboard.press("Escape")
      await gone(a.page.getByRole("dialog"))
    })
    await step("5: back from the code to the email, and closed, it is what it was", a, async () => {
      await a.go("/settings/account")
      await press(a, "Change").click()
      await field(a, "New email").fill(`${eve}x@imbo.test`)
      await press(a, "Send the code").click()
      await press(a, "Use another email").click()
      await field(a, "New email").waitFor()
      await press(a, "Close").click()
      must(api(eve, "GET", "/v1/me").account.email === `${eve}@imbo.test`, "the same email")
    })
    await step("6: it says what goes with an account", a, async () => {
      await press(a, "Delete account…").click()
      await sees(a, "Groups you own are dissolved too")
      await a.sheet().getByText(g.name).first().waitFor()
      await off(a, "Delete account").waitFor()
      await field(a, "Type DELETE to confirm").fill("DELETE")
      must(await press(a, "Delete account").isEnabled(), "then it can be pressed")
      await a.page.keyboard.press("Escape")
    })
    await step("8: blocking and removing are asked under the name", a, async () => {
      await a.go(`/contacts/${idOf("bob")}`)
      for (const [line, words, yes] of [["Block…", "Block bob?", "Block"], ["Remove contact…", "Remove bob?", "Remove"]]) {
        await more(a, line)
        await sees(a, words)
        await press(a, yes).waitFor()
        await press(a, "Cancel").click()
        await gone(a.text(words))
      }
      must(api(eve, "GET", "/v1/contacts").contacts.some((x) => x.name === "bob"), "bob is still one")
    })
  },

  async tc421() {
    const a = await inside("alice"), p = await inside("alice", hand), c = await inside("alice", { ...hand, calm: true })
    const report = async (v) => {
      await v.go(`/contacts/${idOf("bob")}`)
      await press(v, "Report…").click()
      return v.page.getByRole("dialog", { name: "Report bob" })
    }
    /** Pulls a sheet down by the bar at its top. */
    const pull = async (v, sheet) => {
      const b = await place(v, sheet), x = b.x + b.width / 2
      await (await finger(v)).swipes([x, b.y + 8], [x, b.y + 8 + b.height * 0.5], 12)
    }
    await step("421, 4; 424, 7: on a wide window it is in the middle, and Escape closes it", a, async () => {
      await a.go(`/contacts/${idOf("carol")}`)
      await more(a, "Report…")
      const sheet = a.page.getByRole("dialog", { name: "Report carol" }), b = await place(a, sheet)
      must(Math.abs(b.x + b.width / 2 - 640) <= 1 && Math.abs(b.y + b.height / 2 - 400) <= 2, `in the middle: ${JSON.stringify(b)}`)
      await sees(a, "Their last 20 messages go with it. We handle it within 24 hours. They aren't told.")
      await a.page.keyboard.press("Escape")
      await gone(sheet)
    })
    await step("424, 1: on a phone it comes from below, as tall as what is in it", p, async () => {
      const sheet = await report(p), b = await place(p, sheet)
      must(b.y >= 24 && Math.abs(b.y + b.height - 844) <= 1, `on the lower edge, 24 or more from the top: ${JSON.stringify(b)}`)
      await sheet.getByRole("button", { name: "Close", exact: true }).waitFor()
      await whole(p, sheet.getByRole("button", { name: "Report", exact: true }))
    })
    await step("424, 2: pulled down it closes, unless something was picked", p, async () => {
      const sheet = p.page.getByRole("dialog", { name: "Report bob" })
      await pull(p, sheet)
      await gone(sheet)
      await press(p, "Report…").click()
      await sheet.getByRole("radio", { name: "Spam" }).click()
      await pull(p, sheet)
      await rest(600)
      must(await sheet.isVisible(), "it is still there")
      const b = await place(p, sheet)
      must(Math.abs(b.y + b.height - 844) <= 1, "where it was")
    })
    await step("424, 3: so do an email and the deletion of an account", p, async () => {
      await p.go("/settings/account")
      for (const [key, name] of [["Change", "Change email"], ["Delete account…", "Delete account"]]) {
        await press(p, key).click()
        const sheet = p.page.getByRole("dialog", { name }), b = await place(p, sheet)
        must(Math.abs(b.y + b.height - 844) <= 1, `${name} stands on the lower edge`)
        await sheet.getByRole("button", { name: "Close", exact: true }).click()
        await gone(sheet)
      }
    })
    /** How far to the right a page starts when it comes in: the most of what it is off by. */
    const from = (v, does) =>
      v.page.evaluate(() => {
        window.far = 0
        const t = performance.now(), look = () => {
          for (const x of document.getAnimations()) {
            const b = x.effect?.target?.getBoundingClientRect()
            // What takes a thousandth of a second is over before it is seen.
            if (b && b.width > 380 && x.effect.getTiming().duration > 50) window.far = Math.max(window.far, b.x)
          }
          if (performance.now() - t < 2500) requestAnimationFrame(look)
        }
        look()
      }).then(does).then(() => rest(700)).then(() => v.page.evaluate(() => window.far))
    await step("424, 4: the page to add a contact comes in from the right", p, async () => {
      await p.go("/chats")
      await press(p, "Contacts").click()
      const far = await from(p, () => p.key("Add a contact").click())
      await field(p, "Account ID or email").waitFor()
      must(far > 100, `from the right, not ${far}`)
      await press(p, "Back").click()
      await gone(field(p, "Account ID or email"))
    })
    await step("424, 5: and so do the one for a group and a group's settings", p, async () => {
      await p.go(`/groups/${kept().group}`)
      // With many groups the key is at the end of a list that goes on under the tabs.
      await p.page.locator(".rail-l").evaluate((el) => el.scrollTo(0, el.scrollHeight))
      must((await from(p, () => p.key("Add a group").click())) > 100, "the first one from the right")
      await field(p, "Group name or ID").waitFor()
      await press(p, "Back").click()
      await gone(field(p, "Group name or ID"))
      const far = await from(p, () => p.page.getByRole("button", { name: /^Release team/ }).filter({ visible: true }).last().click())
      must(far > 100, `the second one from the right, not ${far}`)
      for (const x of ["About", "Members", "Channels"]) await one(p, "radio", x).waitFor()
      await press(p, "Back").waitFor()
    })
    await step("424, 6: for who asked for less motion nothing slides", c, async () => {
      await c.go("/chats")
      await press(c, "Contacts").click()
      const far = await from(c, () => c.key("Add a contact").click())
      await field(c, "Account ID or email").waitFor()
      must(far < 1, `it is there at once, not from ${far}`)
      await report(c)
      await until("and the sheet, too", async () => ((b) => b && Math.abs(b.y + b.height - 844) <= 1)(await c.sheet().boundingBox()), 1000)
    })
  },

  // ── Blocks, reports and the admin pages ────────────────────────────────────

  async tc223() {
    const ivy = await person("ivy"), jack = await person("jack"), v = await inside(ivy), j = await inside(jack)
    friends(ivy, jack)
    stage("say", jack, String(idOf(ivy)), `Hello (${once})`)
    await step("223, 1, 2: what can be done about a contact, and what a block does", v, async () => {
      await v.go(`/chats/p${idOf(jack)}`)
      await more(v, "View profile")
      await at(v, new RegExp(`/contacts/${idOf(jack)}$`))
      const all = await lines(await more(v))
      must(all.join() === "Copy their account ID,Block…,Report…,Remove contact…", `those four, not ${all}`)
      await press(v, "Block…").click()
      await sees(v, `Block ${named(jack)}? They can't message you, send requests or invite you, and you don't see what they say in groups you share. They aren't told.`)
      await press(v, "Cancel").waitFor()
    })
    await step("224, 3: unblocked in the chat itself, without being asked again", v, async () => {
      await press(v, "Block").click()
      await sees(v, "You blocked them")
      await v.go(`/chats/p${idOf(jack)}`)
      await sees(v, `You blocked ${named(jack)}`)
      await press(v, "Unblock").click()
      await v.page.getByPlaceholder(`Message ${named(jack)}`).waitFor()
      await j.go(`/chats/p${idOf(ivy)}`)
      await sends(j, `Me again (${once})`)
      await sees(v, `Me again (${once})`)
    })
  },

  async crowd() {
    const eli = await person("eli"), all = Array.from({ length: 16 }, (_, i) => group(eli, `Crowd ${String(i + 1).padStart(2, "0")}`)), p = await inside(eli, hand), v = await inside(eli)
    const column = one(p, "navigation", "Groups"), last = column.getByRole("button", { name: "Crowd 16", exact: true }), add = column.getByRole("button", { name: "Add a group", exact: true })
    await step("1: on a phone the column of groups goes down to the last of them, clear of the bar below", p, async () => {
      await p.go(`/groups/${all[0].id}`)
      await last.waitFor()
      const bar = await p.page.getByRole("navigation").filter({ has: p.page.getByRole("button", { name: "Me", exact: true }) }).last().boundingBox()
      const f = await finger(p, true)
      for (let i = 0; i < 3; i++) await f.swipes([38, 600], [38, 150])
      await until("it is still", () => still(p))
      const b = await add.boundingBox()
      must(b.y + b.height <= bar.y, `the key under them ends at ${b.y + b.height}, over the bar at ${bar.y}`)
      must((await p.page.locator(".mob").evaluate((el) => el.scrollTop)) === 0, "the page itself stays")
      await last.click()
      await at(p, new RegExp(`/groups/${all[15].id}`))
      await add.click()
      await field(p, "Group name or ID").waitFor()
    })
    await step("2: on a wide window, too", v, async () => {
      await v.go(`/groups/${all[0].id}`)
      await v.page.mouse.move(38, 500)
      await v.page.mouse.wheel(0, 2000)
      await rail(v, "Crowd 16").click()
      await at(v, new RegExp(`/groups/${all[15].id}`))
    })
  },

  async cleared() {
    const tom = await person("tom"), una = await person("una")
    for (const who of [tom, una]) friends("alice", who)
    const g = group("alice", `Wiped ${once}`, [tom, una]), a = await inside("alice"), said = (who) => `T wiped ${named(who)}`, mine = `So it was (${once})`
    const leaves = (who) => api(who, "DELETE", "/v1/account", { confirm: "DELETE" }), quote = () => msg(a, mine).locator(".quote"), theirs = (who) => a.page.locator(".m[data-msg]:not(.is-own)", { hasText: said(who) })
    for (const who of [tom, una]) stage("say", who, `c${g.main}`, said(who))
    await step("1: what someone said is there, and quoted", a, async () => {
      await a.go(`/groups/${g.id}`)
      await msg(a, said(una)).waitFor()
      await tool(a, said(tom), "Reply")
      await sends(a, mine)
      await quote().getByText(said(tom)).waitFor()
    })
    await step("2: once they delete their account it goes from the open page by itself, from the quote too", a, async () => {
      leaves(tom)
      await gone(theirs(tom), LATE)
      await until("the quote says no more of it", async () => !(await quote().innerText()).includes(said(tom)))
      await msg(a, said(una)).waitFor()
    })
    await step("3: so it does when the page couldn't be told at the time", a, async () => {
      expects(a, /ERR_INTERNET_DISCONNECTED|\/v1\//)
      await a.page.context().setOffline(true)
      leaves(una)
      await rest(1500)
      await a.page.context().setOffline(false)
      await gone(theirs(una), 40_000)
      await msg(a, mine).waitFor()
    })
  },

  async tc225() {
    // Another group the two share, which comes first by its name.
    group("alice", `Annex ${once}`, ["bob", "carol"])
    const { group: g, channel, people } = kept(), b = await inside("bob"), said = "Refunds over 500 fail with a timeout.", its = () => b.page.locator(".m[data-msg]", { hasText: said }).first()
    const channelIs = async () => {
      await b.go(`/groups/${g}/${channel}`)
      await log(b).waitFor()
    }
    const page = async () => {
      await channelIs()
      const face = b.page.getByRole("button", { name: /carol/ }).and(b.page.locator(".m-face, .m-face *, .m button")).first()
      await face.click()
      await at(b, new RegExp(`/contacts/${people.carol}$|/people/${people.carol}$`))
    }
    await step("225, 1: someone who is no contact has a page, from what they said in a group", b, async () => {
      await channelIs()
      await sends(b, `T225 mine (${once})`)
      await page()
      await sees(b, "Add a contact")
      await sees(b, "Groups you share")
      await sees(b, "Release team")
      await none(b.page.getByRole("button", { name: "Message", exact: true }))
    })
    await step("228, 1, 2: and can be reported there", b, async () => {
      const all = await lines(await more(b))
      must(all.includes("Block…") && all.includes("Report…") && !all.includes("Remove contact…"), `those two, not ${all}`)
      await press(b, "Report…").click()
      await b.sheet().getByRole("radio", { name: "Spam" }).click()
      await b.sheet().getByRole("checkbox", { name: "Block them too" }).click()
      await b.sheet().getByRole("button", { name: "Report", exact: true }).click()
      await b.text(/Report sent\. Thanks for telling us\.|You already reported carol/).waitFor()
    })
    await step("225, 2, 3: blocked, what they said is gone from the group, and the members say so", b, async () => {
      await page()
      await more(b, "Block…")
      await press(b, "Block").click()
      await sees(b, "You blocked them")
      await channelIs()
      await b.page.locator(".m[data-msg]").first().waitFor()
      await none(its())
      await b.go(members({ id: g }))
      await b.sheet().locator(".line", { hasText: "carol" }).getByText("Blocked").waitFor()
    })
    await step("225, 4: unblocked it is back", b, async () => {
      await b.go("/settings/blocked")
      await b.sheet().locator(".line", { hasText: "carol" }).getByRole("button", { name: "Unblock" }).click()
      await sees(b, "You haven't blocked anyone.")
      await channelIs()
      await its().waitFor()
    })
    const a = await inside("alice"), entry = () => a.key(/carol.*Spam, from bob in “Release team”/s), doc = one(a, "region", /^Report #\d+/)
    await step("228, 3, 4: an admin reads where it was, and what was said there", a, async () => {
      await a.go("/admin")
      await entry().click()
      await doc.getByText(new RegExp(`In the group “Release team”, ID ${g}`)).waitFor()
      await doc.getByText(said).waitFor()
    })
    await step("230, 3: its link is copied", a, async () => {
      const id = (await doc.innerText()).match(/Report #(\d+)/)[1]
      await press(a, "Copy link").click()
      await until("the link", async () => (await a.page.evaluate(() => navigator.clipboard.readText())) === `${new URL(a.page.url()).origin}/admin?report=${id}`)
    })
    const p = await inside("alice", small), id = new URL(a.page.url()).searchParams.get("report")
    await step("237, 1, 2: on a phone, the list and then all of one report", p, async () => {
      await p.go("/admin?status=all")
      const first = p.key(/carol.*Spam, from bob/s)
      await first.waitFor()
      const tabs = await one(p, "navigation", "Admin console").getByRole("button").allInnerTexts()
      must(["Reports", "Users", "Dashboard"].every((x) => tabs.some((y) => y.includes(x))), `three, not ${tabs}`)
      await flat(p)
      await first.click()
      await sees(p, `Report #${id}`)
      await flat(p)
      await press(p, "Back").click()
      await first.waitFor()
    })
    await step("237, 3–6: nor is anything wider than the screen elsewhere", p, async () => {
      for (const [to, words] of [["/admin/users", "newest first"], ["/admin/dashboard", "Counted on"], ["/settings/account", "Account ID"], ["/settings/blocked", "You haven't blocked anyone."]]) {
        await p.go(to)
        await sees(p, words)
        await flat(p)
      }
      await p.go(`/contacts/${people.bob}?ask=block`)
      await sees(p, "Block bob?")
      for (const x of ["Block", "Cancel"]) await whole(p, press(p, x))
      await press(p, "Cancel").click()
      await gone(p.text("Block bob?"))
      must(!api("alice", "GET", "/v1/blocks").blocks.length, "nobody is blocked")
    })
    const v = await visit("nobody")
    await step("229, 6: its link asks who isn't signed in to do that first", v, async () => {
      await v.go(`/admin?report=${id}`)
      await at(v, (x) => x.pathname === "/login" && x.search === `?next=%2Fadmin%3Freport%3D${id}`)
    })
    await step("229, 7: and goes on to that report", v, async () => {
      await v.signIn("alice@imbo.test")
      await sees(v, `Report #${id}`)
      await press(a, "Dismiss").click()
    })
  },

  async tc226() {
    const mia = await person("mia"), nina = await person("nina"), m = await inside(mia, hand)
    friends(mia, nina)
    stage("say", nina, String(idOf(mia)), `Cheap watches (${once})`)
    const sheet = m.sheet(), send = () => sheet.getByRole("button", { name: "Report", exact: true })
    const opens = async () => (await press(m, "Report…").click(), sheet.getByRole("radio").first().waitFor())
    await step("226, 3: of what I write 500 characters are kept", m, async () => {
      await m.go(`/contacts/${idOf(nina)}`)
      await opens()
      await sheet.getByLabel("Details").fill("d".repeat(501))
      must((await sheet.getByLabel("Details").inputValue()).length === 500, "500")
      await sheet.getByRole("radio", { name: "Spam" }).click()
      const was = fs.readFileSync(`${L}/server.log`, "utf8").length
      await send().click()
      await sees(m, "Report sent. Thanks for telling us.")
      if (!process.env.IMBO_REPORT_EMAIL) return
      let mail
      await until("the team is written to", () => (mail = fs.readFileSync(`${L}/server.log`, "utf8").slice(was).match(/mail-log-only report=.*/)?.[0]))
      must(mail.includes(`to=${process.env.IMBO_REPORT_EMAIL}`) && /link=\S+\/admin\?report=\d+/.test(mail) && !new RegExp(`${nina}|${named(nina)}|watches`).test(mail), `where to look, and nothing of what it is about: ${mail}`)
    })
    await step("227, 3: unblocked on their page", m, async () => {
      await sees(m, "You blocked them")
      await press(m, "Unblock").click()
      await gone(m.text("You blocked them"))
      await press(m, "Message").waitFor()
    })
    await step("227, 4: a second report blocks them as well", m, async () => {
      expects(m, /\/v1\/reports/)
      await opens()
      await sheet.getByRole("radio", { name: "Spam" }).click()
      await sheet.getByRole("checkbox", { name: "Block them too", checked: true }).waitFor()
      await send().click()
      await sees(m, `You already reported ${named(nina)}.`)
      await sees(m, "You blocked them")
    })
    await step("226, 6: without the tick nobody is blocked", m, async () => {
      const olga = await person("olga")
      friends(mia, olga)
      await m.go(`/contacts/${idOf(olga)}`)
      await opens()
      await sheet.getByRole("radio", { name: "Something else" }).click()
      await sheet.getByRole("checkbox", { name: "Block them too" }).click()
      await send().click()
      await sees(m, "Report sent. Thanks for telling us.")
      await press(m, "Message").waitFor()
      await none(m.page.getByText("You blocked them"))
    })
  },

  async tc231() {
    const opal = await person("opal"), pam = await person("pam"), a = await inside("alice"), v = await inside(pam), p = await visit("nobody", small)
    friends(opal, pam)
    api(pam, "POST", "/v1/reports", { account_id: idOf(opal), reason: "harassment", note: `Won't stop (${once})` })
    await step("231, 1: a report ends with what can be done about it", a, async () => {
      await a.go("/admin")
      await a.key(new RegExp(`${named(opal)}.*Harassment, from ${named(pam)}`, "s")).click()
      for (const x of ["Ban…", "Dismiss"]) await press(a, x).waitFor()
      await off(a, "Remove photo").waitFor()
      await sees(a, "They have no photo.")
    })
    await step("231, 3: asked about a ban, nothing is done yet", a, async () => {
      await press(a, "Ban…").click()
      await sees(a, `Ban ${named(opal)}? They're signed out everywhere at once. Messages not delivered yet are canceled, open requests are declined, and every open report about them is closed. They aren't told. You can unban them later under Users.`)
      await press(a, "Cancel").click()
      for (const x of ["Ban…", "Dismiss"]) await press(a, x).waitFor()
      must(api(opal, "GET", "/v1/me").account.name === named(opal), "they are still in")
    })
    await step("231, 6: banned, they are inactive to their contacts", v, async () => {
      await press(a, "Ban…").click()
      await press(a, "Ban").click()
      await sees(a, `${named(opal)} was banned`)
      await gone(a.page.getByRole("button", { name: "Dismiss", exact: true }))
      await v.go("/contacts")
      await v.key(new RegExp(`${named(opal)}.*Inactive`, "s")).waitFor()
    })
    await step("232, 2: the address to write to is a link, and no code goes out", p, async () => {
      expects(a, /\/v1\/auth/)
      expects(p, /\/v1\/auth/)
      const was = codes(opal).length, w = await visit("nobody")
      expects(w, /\/v1\/auth/)
      await w.go("/login")
      await field(w, "Email").fill(`${opal}@imbo.test`)
      await press(w, "Send the code").click()
      must((await w.page.getByRole("link", { name: "support@imbo.dev" }).getAttribute("href")) === "mailto:support@imbo.dev", "a link to write to")
      must(codes(opal).length === was, "no code")
    })
    await step("232, 3: on a phone it is a page of its own", p, async () => {
      await p.go("/login")
      await p.key("Sign in with email", true).click()
      await field(p, "Email").fill(`${opal}@imbo.test`)
      await press(p, "Send the code").click()
      await sees(p, "This account is inactive")
      for (const x of ["Write to us", "Use another email"]) await p.page.getByRole("button", { name: x }).or(p.page.getByRole("link", { name: x })).first().waitFor()
      await flat(p)
    })
  },

  async tc233() {
    const rob = await person("rob"), sue = await person("sue"), r = await inside(rob), a = await inside("alice"), b = await inside("alice"), g = group("alice", `Hall ${once}`)
    friends("alice", rob)
    friends("alice", sue)
    for (const who of [rob, sue]) {
      api("alice", "POST", `/v1/groups/${g.id}/invites`, { account_id: idOf(who) })
      api(who, "POST", `/v1/requests/${asks(who, "group").find((x) => x.group.id === g.id).id}/accept`, {})
    }
    const report = (reason) => api(sue, "POST", "/v1/reports", { account_id: idOf(rob), reason, group_id: g.id })
    const up = async () => {
      await Promise.all([r.page.waitForResponse((x) => x.url().endsWith("/v1/me/avatar")), puts(r, await photo(r, "rob.png", 300, 300))])
    }
    const entry = (v, what) => v.key(new RegExp(`${named(rob)}.*${what}, from ${named(sue)}`, "s"))
    await step("1: a picture that changed since is said to have", a, async () => {
      await r.go("/settings/account")
      await up()
      report("inappropriate_avatar")
      await up()
      await a.go("/admin")
      await entry(a, "Inappropriate picture or name").click()
      await sees(a, "The picture changed after this report")
      must(await press(a, "Remove photo").isEnabled(), "it can be taken down")
    })
    await step("2: taken down by an admin", a, async () => {
      await press(a, "Remove photo").click()
      await sees(a, `${named(rob)}'s photo was removed`)
      await gone(a.page.getByRole("button", { name: "Dismiss", exact: true }))
      await r.page.reload()
      await press(r, "Change picture").waitFor()
      await none(r.sheet().getByRole("button", { name: "Remove", exact: true }))
    })
    await step("3, 4: handled on one page, the other one says so", b, async () => {
      expects(b, /\/v1\/admin\/reports/)
      report("other")
      for (const v of [a, b]) {
        await v.go("/admin")
        await entry(v, "Something else").click()
        await press(v, "Dismiss").waitFor()
      }
      await press(a, "Dismiss").click()
      await one(a, "region", /^Report #\d+/).getByText("Dismissed").waitFor()
      if (await b.page.getByRole("button", { name: "Dismiss", exact: true }).count()) {
        await press(b, "Dismiss").click()
        await sees(b, "Someone handled this report already.")
      }
      await one(b, "region", /^Report #\d+/).getByText("Dismissed").waitFor()
      await gone(b.page.getByRole("button", { name: "Dismiss", exact: true }))
    })
    await step("5: among all of them, one was handled and one dismissed", a, async () => {
      await one(a, "radio", "All").click()
      await a.key(new RegExp(`${named(rob)}.*Inappropriate picture or name.*Handled`, "s")).waitFor()
      await a.key(new RegExp(`${named(rob)}.*Something else.*Dismissed`, "s")).waitFor()
    })
  },

  async tc234() {
    const quinn = await person("quinn"), email = `${quinn}@imbo.test`, a = await inside("alice"), p = await inside("alice", small), was = idOf(quinn)
    const box = field(a, "Find an account by its ID or email"), says = (v) => v.page.getByRole("status").filter({ hasText: /found|newest first/ })
    await step("234, 1: everyone, the newest first; I can't be managed", a, async () => {
      await a.go("/admin/users")
      const all = await a.page.evaluate(async () => (await (await fetch("/v1/admin/stats", { headers: { "imbo-api": "2" } })).json()).accounts)
      await until("how many there are", async () => new RegExp(`^1–\\d+ of ${all}, newest first$`).test((await says(a).innerText()).trim()))
      await box.fill("alice@imbo.test")
      await says(a).filter({ hasText: /^1 found$/ }).waitFor()
      await sees(a, "Admin")
      await none(a.page.getByRole("button", { name: "Manage alice" }))
    })
    await step("560, 5: on a phone, too, what was searched for stays when the whole list answers after it", p, async () => {
      await p.page.route(/\/v1\/admin\/accounts\?/, async (route) => {
        if (!new URL(route.request().url()).searchParams.has("q")) await rest(3000)
        await route.continue().catch(() => {})
      })
      await p.go("/admin/users")
      await field(p, "Find an account by its ID or email").fill(String(was))
      await says(p).filter({ hasText: /^1 found$/ }).waitFor({ timeout: 3000 })
      await rest(3500)
      must((await says(p).innerText()).trim() === "1 found", "still that one")
    })
    await step("234, 5: what goes with an account is said", a, async () => {
      await box.fill(email)
      await a.key(`Manage ${named(quinn)}`).click()
      await press(a, "Ban…").click()
      await press(a, "Ban").click()
      await sees(a, `${named(quinn)} is banned.`)
      await a.key(`Manage ${named(quinn)}`).click()
      await press(a, "Delete account…").click()
      await sees(a, `Delete ${named(quinn)}'s account for good? Contacts, messages and files go, and the groups it owns are dissolved. Reports stay. ${email} can sign up again as a new account.`)
      await field(a, "Type DELETE to confirm").fill("DELETE")
      await press(a, "Delete account").click()
      await sees(a, `${named(quinn)}'s account is deleted.`)
    })
    const v = await visit("nobody")
    await step("234, 8: the same email signs up as someone new", v, async () => {
      await rest(Math.max(0, 61_000 - (Date.now() - born)))
      await v.go("/login")
      await v.signIn(email)
      await v.page.getByLabel("Name", { exact: true }).fill("Quinn")
      await v.page.keyboard.press("Enter")
      await v.key("Look around first").click()
      await v.go("/settings/account")
      const id = (await v.sheet().innerText()).match(/Account ID\s*(\d+)/)[1]
      must(id !== String(was), `another ID than ${was}`)
    })
  },

  async tc236() {
    const a = await inside("alice")
    await step("1: three numbers, as the server has them", a, async () => {
      const [r] = await Promise.all([a.page.waitForResponse((x) => x.url().includes("/v1/admin/stats")), a.go("/admin/dashboard")]), got = await r.json()
      await sees(a, "Counted on")
      const text = (await one(a, "region", "Dashboard").or(a.page.locator("main, .is-page")).first().innerText()).replace(/\s+/g, " ")
      for (const [name, n] of [["Accounts", got.accounts], ["Active in the last 7 days", got.days.at(-1).active_7d], ["Messages today", got.messages_today]]) must(new RegExp(`${name} ${n}\\b|\\b${n} ${name}`).test(text), `${name} ${n} in ${text.slice(0, 300)}`)
    })
    const table = one(a, "table", "The server"), row = (name) => table.getByRole("row", { name: new RegExp(`^${name}`) })
    await step("5: the server's figures after them", a, async () => {
      const { server } = await (await a.page.request.get(new URL("/v1/admin/stats", a.page.url()).href)).json()
      for (const [name, reads] of [["Computers connected", server.computers_online], ["Disk space left", `${server.disk_free_pct}%`]]) must((await row(name).getByRole("cell").innerText()) === String(reads), `${name}: ${await row(name).innerText()}`)
      // A computer whose disk is nearly full is past a limit of its own.
      must((await table.getByText("Needs attention").count()) === server.over.length, `over: ${server.over}`)
      must((await table.boundingBox()).y > (await a.page.getByRole("figure").first().boundingBox()).y === !server.over.length, "after the charts only when nothing is past its limit")
    })
    await step("6: one past its limit is marked, and they come first", a, async () => {
      await a.page.route("**/v1/admin/stats", async (r) => {
        const got = await r.fetch(), b = await got.json()
        await r.fulfill({ response: got, json: { ...b, server: { ...b.server, backup_age_h: 31.2, over: ["backup_age_h"] } } })
      })
      await a.page.reload()
      await row("Latest backup").getByText("Needs attention").waitFor()
      must((await table.getByText("Needs attention").count()) === 1 && (await row("Latest backup").getByRole("cell").innerText()) === "31.2 h ago", await table.innerText())
      must((await table.boundingBox()).y < (await a.page.getByRole("figure").first().boundingBox()).y, "it comes after the charts")
      await a.snap("server")
    })
    await step("7: a server that doesn't send them", a, async () => {
      await a.page.unroute("**/v1/admin/stats")
      await a.page.route("**/v1/admin/stats", async (r) => {
        const got = await r.fetch(), { server: _, ...b } = await got.json()
        await r.fulfill({ response: got, json: b })
      })
      await a.page.reload()
      await sees(a, "Counted on")
      await none(table)
    })
  },

  // ── Language ───────────────────────────────────────────────────────────────

  async tc426() {
    const a = await inside("alice"), z = await inside("alice", zh), p = await inside("alice", { ...small, ...zh }), v = await visit("nobody", zh), { group, people } = kept()
    /** Words in English that are nobody's name for something and stand for nothing of their own. */
    const taken = () => {
      const { agents } = api("alice", "GET", "/v1/agents"), { contacts } = api("alice", "GET", "/v1/contacts"), { groups } = api("alice", "GET", "/v1/groups")
      return [...agents.flatMap((x) => [x.title, x.cwd, x.dir, x.device_name]), ...contacts.flatMap((x) => [x.name, ...(x.sessions ?? []).map((y) => y.title)]), ...groups.flatMap((g) => [g.name, g.name.slice(0, 2), ...g.members.map((m) => m.name)]), "alice@imbo.test", "Release team General payments Refund timeout shop blog"]
        .join(" ").match(/[A-Za-z]{2,}/g).map((w) => w.toLowerCase())
    }
    const english = (v) => v.page.evaluate((names) => {
      const own = "imbo claude code codex cursor opencode antigravity cli agent agents mac web app id ios android testflight macos windows linux english markdown jpeg png am pm ta dev".split(" "), mine = { test: (w) => own.includes(w.toLowerCase()) || names.includes(w.toLowerCase()) }
      const bad = new Set()
      const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      for (let n = texts.nextNode(); n; n = texts.nextNode()) {
        const el = n.parentElement
        if (!el.getClientRects().length || el.closest("code, pre, script, style, .thread, .m, .row, [data-name], .mono, .cmd, .badge, .avatar, .rail-g")) continue
        for (const w of n.data.match(/[A-Za-z]{2,}/g) ?? []) if (!mine.test(w)) bad.add(`${w} (${n.data.trim().slice(0, 40)})`)
      }
      return [...bad]
    }, taken())
    const chinese = async (v, where) => {
      await until("it is still", () => still(v))
      const bad = await english(v)
      must(!bad.length, `${where}: ${bad.join("; ")}`)
    }
    const part = (v, name, checked) => v.page.getByRole("radio", { name, checked })
    await step("1: three to pick from, and it goes with the browser until one is picked", a, async () => {
      await a.go("/settings/look")
      await one(a, "radio", "Follow system").first().waitFor()
      for (const x of ["简体中文", "English"]) await part(a, x, false).first().waitFor()
      must(await part(a, "Follow system", true).count(), "it follows")
    })
    await step("4: in Chinese no English word is left on the pages", a, async () => {
      await one(a, "radio", "简体中文").click()
      await sees(a, "外观和语言")
      for (const to of ["/sessions", `/sessions/${agent("Release notes")}`, `/chats/p${people.bob}`, "/contacts", `/contacts/${people.bob}`, `/groups/${group}`, "/settings/account", "/settings/alerts", "/settings/look", "/settings/computers", "/settings/blocked", "/settings/about"]) {
        await a.go(to)
        await rest(900)
        await chinese(a, to)
      }
    })
    await step("5: nor where something is asked for", a, async () => {
      for (const to of ["/contacts/new", "/groups/new", `/groups/${group}/settings/profile`, `/groups/${group}/settings/members`, `/groups/${group}/settings/channels`]) {
        await a.go(to)
        await rest(900)
        await chinese(a, to)
      }
      await a.go(`/contacts/${people.bob}`)
      await a.key("更多", true).click()
      await press(a, "举报…").click()
      await a.sheet().getByRole("radio").first().waitFor()
      await chinese(a, "举报")
    })
    await step("6: a refusal is in Chinese, too", a, async () => {
      expects(a, /\/v1\/me\//)
      await a.go("/settings/account")
      await a.sheet().getByRole("button", { name: /^(换邮箱|更改)$/ }).first().click()
      await a.page.getByLabel("新邮箱").fill("bob@imbo.test")
      await press(a, "发验证码").click()
      await sees(a, "这个邮箱已经有别的 Imbo 账号在用。")
      await a.page.keyboard.press("Escape")
    })
    await step("8: the arrow key goes back to the browser's", a, async () => {
      await a.go("/settings/look")
      await part(a, "简体中文", true).first().focus()
      await a.page.keyboard.press("ArrowLeft")
      await sees(a, "Display and language")
      must(await part(a, "Follow system", true).count(), "it follows again")
      await at(a, /\/settings\/look$/)
    })
    await step("9: which may be Chinese", z, async () => {
      await z.go("/settings/look")
      await part(z, "跟着系统", true).first().waitFor()
      await sees(z, "外观和语言")
    })
    await step("7: on a phone in Chinese nothing is wider than the screen", p, async () => {
      for (const to of ["/sessions", "/chats", `/chats/p${people.bob}`, "/contacts", "/me", "/settings/account"]) {
        await p.go(to)
        await rest(700)
        await flat(p)
      }
      await p.page.getByRole("button", { name: /^(换邮箱|更改)$/ }).first().click()
      await p.page.getByLabel("新邮箱").waitFor()
      await flat(p)
    })
    await step("10: and so is the page to sign in", v, async () => {
      await v.go("/login")
      await sees(v, "让你的 agent")
      await sees(v, "和别人的说上话")
      await press(v, "发验证码").waitFor()
    })
  },

  async worded() {
    stage("say", "bob", "alice", `Worded (${once})`)
    const z = await inside("alice", zh), v = await visit("nobody", zh)
    const no = (x, where, status, type, detail) => x.page.route(where, (r) => r.fulfill({ status, contentType: "application/problem+json", body: JSON.stringify({ type, title: detail, status, detail }) }))
    expects(z, /\b(429|503)\b/)
    expects(v, /\b502\b/)
    /** What can't be fetched says why, and comes once it can be. */
    const why = async (what, to, status, type, detail, words, then) => {
      await no(z, what, status, type, detail)
      await z.go(to)
      await sees(z, words)
      await none(z.text(detail))
      await z.page.unroute(what)
      await press(z, "再试一次").click()
      await then.first().waitFor()
    }
    await step("1: a list that isn't given says why in Chinese, and comes when asked for again", z, async () => {
      await why("**/v1/devices", "/settings/computers", 429, "/errors/rate-limited", "Too many requests.", "操作太频繁，稍等一下再试。", z.text("seed"))
    })
    await step("2: so does a chat", z, async () => {
      await why("**/v1/conversations/*/messages*", `/chats/p${idOf("bob")}`, 503, "/errors/unavailable", "Database unavailable.", "Imbo 现在忙，稍后再试。", z.page.locator(".m[data-msg]"))
    })
    await step("3: and a code that couldn't be emailed", v, async () => {
      await no(v, "**/v1/auth/**", 502, "/errors/email-send-failed", "The code could not be emailed. Try again in a minute.")
      await v.go("/login")
      await v.page.getByLabel("邮箱").fill("new@imbo.test")
      await press(v, "发验证码").click()
      await sees(v, "验证码没发出去，过一会儿再试。")
    })
  },
})
