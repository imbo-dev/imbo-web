// Groups, channels, contacts, settings, reports and the admin pages; how to run it is in kit.mjs. Each part goes on from what
// `stage.py up` made and from nothing else: what it changes is a group or an account it made itself, and it can run again.
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { at, expects, going, kept, L, once, rest, run, sees, stage, step, until, visit } from "./kit.mjs"

const server = process.env.WEB_ORIGIN ?? "http://localhost:5190"
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "imbo-people-"))
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }))

// ── People and groups of a part's own ────────────────────────────────────────

/** Any call, as someone's App. */
const api = (who, method, to, body) => JSON.parse(stage("api", who, method, to, ...(body ? [JSON.stringify(body)] : [])))
/** The codes sent to them so far. */
const codes = (who) => [...fs.readFileSync(`${L}/server.log`, "utf8").matchAll(/mail-log-only code=(\d{6}) email=(\S+)$/gm)].filter((m) => m[2] === `${who}@imbo.test`).map((m) => m[1])
async function newCode(who, was) {
  for (let i = 0; i < 80 && codes(who).length === was; i++) await rest(100)
  return codes(who).at(-1)
}
async function post(to, body) {
  const r = await fetch(server + to, { method: "POST", headers: { "content-type": "application/json", "imbo-api": "2" }, body: JSON.stringify(body) })
  if (!r.ok) throw new Error(`${to}: ${r.status}`)
  return r.json()
}
/** Signs them in at `to` without a page: as an App, or as a computer. */
async function signs(who, to, more) {
  const was = codes(who).length, email = `${who}@imbo.test`
  await post("/v1/auth/code", { email })
  return post(to, { email, code: await newCode(who, was), ...more })
}
const made = {}
const named = (who) => who[0].toUpperCase() + who.slice(1)
const idOf = (who) => made[who] ?? kept().people[who]
/** Someone new, by the name `visit` knows them by. */
async function person(first) {
  const who = first + once
  made[who] = (await signs(who, "/v1/app/session", { name: named(who), platform: "ios" })).account.id
  return who
}
/** The two are contacts: each asked the other. */
function friends(one, other) {
  api(one, "POST", "/v1/contacts/requests", { account_id: idOf(other) })
  api(other, "POST", "/v1/contacts/requests", { account_id: idOf(one) })
}
/** A new group of someone's, with contacts and sessions of theirs in it. */
function group(who, name, others = [], sessions = []) {
  const { group: g } = api(who, "POST", "/v1/groups", { name, sessions })
  for (const other of others) {
    api(who, "POST", `/v1/groups/${g.id}/invites`, { account_id: idOf(other) })
    const r = api(other, "GET", "/v1/requests").requests.find((r) => r.kind === "group" && r.group.id === g.id)
    api(other, "POST", `/v1/requests/${r.id}/accept`, {})
  }
  return g
}
const channel = (who, g, name, sessions = []) => api(who, "POST", `/v1/groups/${g.id}/channels`, { name, sessions }).conversation.id

// ── On a page ────────────────────────────────────────────────────────────────

/** A page of someone's, signed in. */
async function inside(who, more) {
  const v = await visit(who, more)
  await v.enter()
  return v
}
/** The key called just that; of two the last one, as a question comes after the key that asks it. */
const press = (v, name) => v.page.getByRole("button", { name, exact: true }).last()
const field = (v, name) => v.page.getByLabel(name, { exact: true }).last()
const one = (v, role, name, more) => v.page.getByRole(role, { name, ...more }).last()
const rail = (v, name) => v.page.getByRole("navigation", { name: "Go to" }).getByRole("button", { name })
const gone = (x, timeout) => x.first().waitFor({ state: "hidden", timeout })
/** An open page is told of what others do, and looks by itself every 10 s where it isn't. */
const LATE = 15_000
/** Where the top of something is once it has come to rest, in whole pixels. */
async function top(x) {
  let was, now = -1
  await until("it stands still", async () => ((was = now), (now = Math.round((await x.boundingBox()).y)), was === now))
  return now
}
/** Says why something is refused without moving what is under it. */
async function stays(x, does) {
  const was = await top(x)
  await does()
  if ((await top(x)) !== was) throw new Error(`it went from ${was} to ${await top(x)}`)
}
async function none(x) {
  if (await x.count()) throw new Error(`still there: ${x}`)
}
/** Opens the menu of a channel, by its row. */
const channelMenu = (v, name) => v.key(`Channel ${name}`).click({ button: "right" })
/** Opens the menu of the group that is open, by its name over the channels. */
const groupMenu = (v, name) => one(v, "region", name).getByRole("button", { name: new RegExp(`^${name}`) }).click()

await run({
  // ── Groups ─────────────────────────────────────────────────────────────────

  async find() {
    const erin = await person("erin"), finn = await person("finn"), name = `Book club ${once}`, g = group("alice", name)
    const a = await inside("alice"), e = await inside(erin), box = field(e, "Group name or ID")
    await step("a group that isn't searchable isn't found", e, async () => {
      await e.go("/groups/new")
      await box.fill(name)
      await sees(e, "Nothing found. A group shows up only if its owner made it searchable.")
    })
    await step("made searchable, it is found by its ID and asked to be let in", e, async () => {
      await a.go(`/groups/${g.id}`)
      await groupMenu(a, name)
      await press(a, "Group settings").click()
      await sees(a, "Only people you invite can join.")
      await one(a, "switch", "Searchable").click()
      await sees(a, "Anyone can find it by name or ID.")
      await box.fill(String(g.id))
      await sees(e, "1 person · Owner alice")
      await press(e, "Ask to join").click()
      await field(e, "Add a note").fill(`I read a lot (${once})`)
      await press(e, "Send request").click()
      await sees(e, "Requested")
      await box.fill("")
      await sees(e, "1 person · Owner alice")
      await e.snap("find-asked")
      await box.fill(String(g.id))
    })
    await step("its owner is told by itself, and lets them in", a, async () => {
      await press(a, "Close").click()
      await a.key(`${named(erin)} wants to join`).click()
      await at(a, /\/settings\/members/)
      await sees(a, `I read a lot (${once})`)
      await a.snap("find-knock")
      await press(a, "Allow").click()
      await a.key(`Manage ${named(erin)}`).waitFor()
    })
    await step("who asked gets in from where they asked", e, async () => {
      await press(e, "Open").click()
      await at(e, new RegExp(`/groups/${g.id}`))
      await one(e, "region", name).waitFor()
    })
    await step("someone else is turned down", a, async () => {
      api(finn, "POST", `/v1/groups/${g.id}/join-requests`, { note: `Me too (${once})` })
      await sees(a, `Me too (${once})`)
      await press(a, "Decline").click()
      await gone(a.text(`Me too (${once})`))
      await none(a.key(`Manage ${named(finn)}`))
    })
  },

  async members() {
    const was = `Harbor ${once}`, name = `Pier ${once}`, g = group("alice", was, ["bob", "carol"], [kept().agents["Release notes"]])
    const a = await inside("alice"), b = await inside("bob"), c = await inside("carol")
    await step("who is in it, each with their sessions", a, async () => {
      await a.go(`/groups/${g.id}/settings/members`)
      await sees(a, "Sessions: Release notes")
      await sees(a, "No sessions here")
      await b.go(`/groups/${g.id}/settings/profile`)
      await sees(b, "Leave group…")
      await none(b.page.getByRole("switch", { name: "Searchable" }))
    })
    await step("opened by their address, its settings close to the group itself", c, async () => {
      await c.go(`/groups/${g.id}/settings`)
      await press(c, "Close").click()
      await at(c, new RegExp(`/groups/${g.id}(/\\d+)?$`))
      await one(c, "region", was).waitFor()
    })
    await step("an admin can do what the owner can, but not give it away", b, async () => {
      await a.key("Manage bob").click()
      await press(a, "Make admin").click()
      await sees(a, `bob is now an admin of ${was}.`)
      await one(b, "switch", "Searchable").waitFor()
      await b.go(`/groups/${g.id}/settings/members`)
      await b.key("Manage carol").click()
      await press(b, "Remove from group…").waitFor()
      await none(b.page.getByRole("button", { name: "Make them the owner…" }))
      await none(b.page.getByRole("button", { name: "Manage alice" }))
      await b.snap("members-admin")
    })
    await step("a new name shows on the pages that are open", b, async () => {
      await c.go("/chats")
      await rail(c, was).waitFor()
      await b.go(`/groups/${g.id}/settings/profile`)
      await field(b, "Name").fill(name)
      await b.page.keyboard.press("Enter")
      await a.sheet().getByText(name).first().waitFor()
      await rail(c, name).waitFor()
    })
    expects(c, /\/v1\/(groups|conversations)\//)
    await step("someone is removed, and the group leaves their list", a, async () => {
      await a.key("Manage carol").click()
      await press(a, "Remove from group…").click()
      await sees(a, "Remove carol from the group?")
      await press(a, "Remove").click()
      await sees(a, `carol removed from ${name}`)
      await gone(a.key("Manage carol"))
      await gone(rail(c, name))
    })
    await step("the owner takes admin back, and then hands the group over", a, async () => {
      await a.key("Manage bob").click()
      await press(a, "Remove admin").click()
      await sees(a, `bob is no longer an admin of ${name}.`)
      await gone(b.page.getByRole("switch", { name: "Searchable" }))
      await a.key("Manage bob").click()
      await press(a, "Make them the owner…").click()
      await sees(a, "Make bob the owner?")
      await press(a, "Make owner").click()
      await sees(a, `bob is now the owner of ${name}`)
      await gone(a.key("Manage bob"))
      await press(b, "Dissolve group…").waitFor()
      await a.snap("members-given")
    })
  },

  async leave() {
    const name = `Attic ${once}`, g = group("alice", name, ["bob", "carol"])
    const a = await inside("alice"), b = await inside("bob"), c = await inside("carol"), p = await visit("carol", { w: 390, h: 844, touch: true })
    for (const v of [a, b, c, p]) expects(v, /\/v1\/(groups|conversations)\//)
    await step("a member leaves, and the group with them", b, async () => {
      await b.go(`/groups/${g.id}/settings/profile`)
      await press(b, "Leave group…").click()
      await sees(b, "You stop seeing its messages")
      await press(b, "Leave").click()
      await sees(b, `You left ${name}`)
      await gone(rail(b, name))
    })
    await step("the question before it has the focus of its key, and gives it back", a, async () => {
      await a.go(`/groups/${g.id}/settings/profile`)
      const focused = (name) => a.page.waitForFunction((name) => document.activeElement?.textContent === name, name)
      await press(a, "Dissolve group…").press("Enter")
      await focused("Cancel")
      await a.page.keyboard.press("Enter")
      await focused("Dissolve group…")
    })
    await step("the owner dissolves it once its name is typed", a, async () => {
      await c.go(`/groups/${g.id}`)
      await c.page.getByPlaceholder("Message # General").waitFor()
      await p.go(c.page.url().replace(/^.*?\/\/[^/]+/, ""))
      await p.page.getByPlaceholder("Message # General").waitFor()
      await a.go(`/groups/${g.id}/settings/profile`)
      await press(a, "Dissolve group…").click()
      const yes = a.page.getByRole("button", { name: "Dissolve", exact: true, disabled: true }), typed = field(a, "Type the group's name to confirm")
      await yes.waitFor()
      await typed.fill("Attic")
      await yes.waitFor()
      await a.snap("leave-dissolve")
      await typed.fill(name.toUpperCase())
      await press(a, "Dissolve").click()
      await sees(a, `${name} dissolved`)
      await gone(rail(a, name))
    })
    await step("whoever has it open is told", c, () => c.text("This group is gone, or you're no longer in it.").waitFor({ timeout: LATE }))
    await step("on a phone, too, with nothing left to write in", p, async () => {
      await p.text("This group is gone, or you're no longer in it.").waitFor({ timeout: LATE })
      await gone(p.page.getByPlaceholder("Message # General"))
    })
  },

  async revoke() {
    const name = `Open house ${once}`, g = group("alice", name)
    const a = await inside("alice"), b = await inside("bob"), v = await visit("nobody")
    let to = ""
    await step("a link into the group opens for anyone", v, async () => {
      await a.go(`/groups/${g.id}/invite`)
      await press(a, "Add a note").click()
      await field(a, "Add a note").fill(`For the neighbors (${once})`)
      await field(a, "Add a note").press("Enter")
      await sees(a, `For the neighbors (${once})`)
      await gone(a.key(/^Make an invite link/))
      to = `/i/${(await a.page.locator("text=/imbo.*\\/i\\//").first().innerText()).trim().split("/i/")[1]}`
      await v.go(to)
      await sees(v, `alice invites you to “${name}”`)
    })
    await step("pasted where groups are found, it says whose it is and what they wrote", b, async () => {
      await b.go("/groups/new")
      await field(b, "Group name or ID").fill(`https://imbo.dev${to}`)
      await sees(b, "alice invited you · 1 person")
      await sees(b, `For the neighbors (${once})`)
      await press(b, "Join").waitFor()
      await b.snap("revoke-paste")
    })
    await step("turned off, it no longer works, signed in or not", v, async () => {
      await press(a, "Turn off").click()
      await sees(a, "Turn off this link?")
      await a.page.locator(".inv-l .ask").getByRole("button", { name: "Turn off" }).click()
      await gone(a.text(`For the neighbors (${once})`))
      await a.key(/^Make an invite link/).waitFor()
      for (const x of [v, b]) {
        expects(x, /\/v1\/links\//)
        await x.go(to)
        await sees(x, "This invite no longer works")
      }
      await press(v, "Sign in with email").waitFor()
      await press(b, "Go to the App").waitFor()
      await v.snap("revoke-over")
    })
  },

  // ── Channels ───────────────────────────────────────────────────────────────

  async chans() {
    const name = `Kitchen ${once}`, g = group("alice", name, ["bob"]), a = await inside("alice"), b = await inside("bob")
    await step("a channel is made, with a session that listens", a, async () => {
      await a.go(`/groups/${g.id}`)
      await a.page.getByPlaceholder("Message # General").waitFor()
      await press(a, "Add a channel").click()
      await a.sheet().getByLabel("Channel name").fill("desk")
      await a.sheet().getByRole("checkbox", { name: /^Release notes/ }).click()
      await a.sheet().getByRole("button", { name: "Add a channel", exact: true }).click()
      await a.page.getByPlaceholder("Message # desk").waitFor()
      await one(a, "switch", "Release notes listens here", { checked: true }).waitFor()
      await b.go(new URL(a.page.url()).pathname)
      await b.page.getByPlaceholder("Message # desk").waitFor()
    })
    await step("its name and what it's for are changed", a, async () => {
      await channelMenu(a, "desk")
      await press(a, "Edit channel…").click()
      await a.sheet().getByLabel("Channel name").fill("front desk")
      await a.sheet().getByLabel("About", { exact: true }).fill(`Who opens in the morning (${once})`)
      await a.sheet().getByRole("button", { name: "Save", exact: true }).click()
      await a.key("Channel front desk").waitFor()
      await sees(a, `Who opens in the morning (${once})`)
      await b.page.getByPlaceholder("Message # front desk").waitFor()
    })
    await step("it is dragged to where it belongs, and Escape lets go of it rather than close the settings", a, async () => {
      await a.go(`/groups/${g.id}/settings/channels`)
      const grip = press(a, "Move front desk with the up and down keys"), held = a.page.locator(".set-cat .is-held"), names = () => a.page.locator(".set-cat .line b").allInnerTexts()
      const lift = async () => {
        const { x, y } = await grip.boundingBox()
        await a.page.mouse.move(x + 6, y + 8)
        await a.page.mouse.down()
        await a.page.mouse.move(x + 6, y - 60, { steps: 6 })
        await held.waitFor()
        // It is where the pointer is from the next frame on.
        await rest(100)
      }
      await grip.waitFor()
      const before = await names()
      await lift()
      await a.page.keyboard.press("Escape")
      await held.waitFor({ state: "detached" })
      await a.page.mouse.up()
      await grip.waitFor()
      if ((await names()).join() !== before.join()) throw new Error(`let go of, it went to ${await names()}`)
      await lift()
      await a.page.mouse.up()
      await until("it is first", async () => (await names())[0] === "front desk")
      await a.go(`/groups/${g.id}/settings/channels`)
      await until("it stays there", async () => (await names())[0] === "front desk")
      await a.page.keyboard.press("Escape")
      await gone(grip)
    })
    await step("archived, it leaves the list and nothing more can be said there", b, async () => {
      await channelMenu(a, "front desk")
      await press(a, "Archive channel").click()
      await sees(a, "Archive # front desk?")
      await press(a, "Archive channel").click()
      await sees(a, "# front desk is archived.")
      await a.page.getByPlaceholder("Message # General").waitFor()
      await gone(a.key("Channel front desk"))
      await sees(b, "This channel is archived")
      await gone(b.page.getByPlaceholder("Message # front desk"))
      await b.snap("chans-archived")
    })
    await step("restored, it is back for everyone", a, async () => {
      await a.go(`/groups/${g.id}/settings/channels`)
      await one(a, "heading", "Archived").waitFor()
      await press(a, "Restore").click()
      await gone(a.page.getByRole("heading", { name: "Archived" }))
      await a.key("Channel front desk").waitFor()
      await b.page.getByPlaceholder("Message # front desk").waitFor()
    })
  },

  async listen() {
    const name = `Studio ${once}`, notes = kept().agents["Release notes"], g = group("alice", name, ["bob"], [notes]), id = channel("alice", g, "news", [notes])
    const a = await inside("alice"), b = await inside("bob"), hears = (checked) => one(a, "switch", "Release notes listens here", { checked })
    const alone = "No session listens here. What you say is for people only."
    await step("a session of mine stops listening in a channel, for everyone to see", a, async () => {
      await b.go(`/groups/${g.id}/${id}`)
      await b.page.getByPlaceholder("Message # news").waitFor()
      await a.go(`/groups/${g.id}/${id}`)
      await hears(true).click()
      await sees(b, alone)
      await one(a, "heading", /^Not listening here/).waitFor()
      await a.snap("listen-off")
      await a.page.reload()
      await sees(a, alone)
    })
    await step("and listens again", a, async () => {
      await hears(false).click()
      await one(a, "heading", /^Listening/).waitFor()
      await gone(b.text(alone))
      await a.go(`/groups/${g.id}/settings/channels`)
      await a.sheet().getByRole("button", { name: /^news\s*1 session listens/ }).waitFor()
    })
    await step("which of mine are in the group is picked in its settings", a, async () => {
      await a.go(`/groups/${g.id}/settings/profile`)
      await press(a, "Change").click()
      await a.sheet().getByRole("checkbox", { name: /^Release notes/, checked: true }).click()
      await a.sheet().getByRole("button", { name: "Save", exact: true }).click()
      await press(a, "Change").waitFor()
      await a.page.reload()
      await press(a, "Change").click()
      await a.sheet().getByRole("checkbox", { name: /^Release notes/, checked: false }).waitFor()
    })
  },

  async quiet() {
    const name = `Quiet room ${once}`, g = group("alice", name, ["bob"]), id = channel("alice", g, "news"), a = await inside("alice"), p = await inside("alice", { w: 390, h: 844, touch: true })
    const row = (label) => a.page.getByRole("button", { name: label, exact: true })
    await step("a muted channel stays muted, and doesn't count what is said there", a, async () => {
      await a.go(`/groups/${g.id}`)
      await a.page.getByPlaceholder("Message # General").waitFor()
      await channelMenu(a, "news")
      await Promise.all([a.page.waitForResponse((r) => r.url().endsWith("/prefs")), press(a, "Mute").click()])
      await row("Channel news, Muted").waitFor()
      await a.page.reload()
      await row("Channel news, Muted").waitFor()
      stage("say", "bob", `c${id}`, `Fresh paint (${once})`)
      await rest(1500)
      await row("Channel news, Muted").waitFor()
    })
    await step("set to every message, it does", a, async () => {
      await channelMenu(a, "news")
      await press(a, "Every message").click()
      await row("Channel news, 1 new message").waitFor()
    })
    await step("the whole group muted, it says nothing, whatever its channels are set to", a, async () => {
      await groupMenu(a, name)
      await press(a, "Mute the whole group").click()
      await row("Channel news, Muted").waitFor()
      await a.snap("quiet-group")
    })
    await step("its switch goes over once, though a list of my groups that was asked for before comes after", p, async () => {
      await p.go(`/groups/${g.id}/settings`)
      const key = p.page.getByRole("switch", { name: "Mute the whole group" }), late = []
      await key.waitFor()
      await p.page.route(/\/v1\/groups$/, async (route) => {
        const r = await route.fetch()
        late.push(() => route.fulfill({ response: r }).catch(() => {}))
        if (late.length > 1) late.at(-1)()
      })
      await p.page.route(/\/v1\/groups\/\d+\/mute$/, async (route) => (await rest(600), route.continue()))
      stage("say", "bob", `c${id}`, `Wet paint (${once})`)
      await until("the list is on its way", () => late.length)
      await key.evaluate((el) => {
        window.said = []
        new MutationObserver(() => window.said.push(el.ariaChecked)).observe(el, { attributeFilter: ["aria-checked"] })
      })
      await key.click()
      await rest(100)
      late[0]()
      await rest(1500)
      const said = await p.page.evaluate(() => window.said)
      await p.page.unrouteAll({ behavior: "ignoreErrors" })
      if (said.join() !== "false") throw new Error(`it went over ${said}`)
      await key.click()
      await until("muted again", async () => (await key.getAttribute("aria-checked")) === "true")
    })
    await step("and rings again from the settings", a, async () => {
      await a.go("/settings/alerts")
      await one(a, "switch", `Notifications from ${name}`, { checked: false }).click()
      await one(a, "switch", `Notifications from ${name}`, { checked: true }).waitFor()
      await a.go(`/groups/${g.id}`)
      await row("Channel news, 2 new messages").waitFor()
    })
  },

  // ── Contacts ───────────────────────────────────────────────────────────────

  async decline() {
    const frank = await person("frank"), grace = await person("grace"), f = await inside(frank), v = await inside(grace)
    const wants = v.text("Wants to add you as a contact"), send = f.page.getByRole("button", { name: "Send request", exact: true, disabled: true })
    await step("I can't ask myself, nor somebody who isn't there, and what is under the box stays where it is", f, async () => {
      await f.go("/contacts/new")
      const mine = f.text("Or give them yours"), was = await top(mine)
      await field(f, "Account ID or email").fill(String(idOf(frank)))
      await sees(f, "That's your own account.")
      await send.waitFor()
      await field(f, "Account ID or email").fill("99999999")
      await sees(f, "No such account. Check it with them again.")
      await send.waitFor()
      if ((await top(mine)) !== was) throw new Error(`my own ID went from ${was} to ${await top(mine)}`)
    })
    await step("someone asked by email says no, and the request is gone on both sides", v, async () => {
      await v.go("/contacts")
      await sees(v, "No contacts yet. Add one, and your sessions can talk to each other.")
      await field(f, "Account ID or email").fill(`${grace}@imbo.test`)
      await field(f, "Add a note").fill(`Met you at the pier (${once})`)
      await press(f, "Send request").click()
      await sees(f, `Request sent to ${named(grace)}`)
      await sees(f, "Waiting for them to accept")
      await wants.waitFor()
      await sees(v, `Met you at the pier (${once})`)
      await v.snap("decline-request")
      await press(v, "Decline").click()
      await gone(wants)
      await gone(f.text("Waiting for them to accept"))
      await sees(f, "No contacts yet. Add one, and your sessions can talk to each other.")
    })
    await step("a contact turns down a group too", v, async () => {
      friends(grace, frank)
      const name = `Regatta ${once}`, g = group(frank, name)
      await f.go(`/groups/${g.id}/invite`)
      await one(f, "checkbox", named(grace)).click()
      await press(f, "Invite 1 person").click()
      await sees(f, `Invitation sent to ${named(grace)}`)
      await v.go("/groups/new")
      await sees(v, `${named(frank)} invited you · 1 person`)
      await press(v, "Decline").click()
      await gone(v.text(`${named(frank)} invited you`))
      await none(rail(v, name))
    })
  },

  async share() {
    const hugo = await person("hugo"), nothing = "Nothing yet. Messages go to their inbox."
    friends(hugo, "alice")
    const a = await inside("alice"), h = await inside(hugo)
    /** Opens what they are let see, by the sentence that says it, changes it and says Done. */
    const change = async (now, pick) => {
      await a.key(now).click()
      await a.sheet().getByRole("radiogroup", { name: "Let them see" }).waitFor()
      await pick(a.sheet())
      await a.sheet().getByRole("button", { name: "Done", exact: true }).click()
    }
    await step("a new contact sees nothing until one session is picked", h, async () => {
      await h.go(`/contacts/${idOf("alice")}`)
      await sees(h, nothing)
      await a.go(`/contacts/${idOf(hugo)}`)
      await change("None. They can only message your inbox.", async (sheet) => {
        await sheet.getByRole("radio", { name: /^Pick/, checked: true }).waitFor()
        await sheet.getByRole("button", { name: /^blog/ }).click()
        await a.snap("share-pick")
        await sheet.getByRole("checkbox", { name: /^Release notes/ }).click()
      })
      await a.key("Release notes", true).waitFor()
      await sees(h, "Release notes")
      await gone(h.text(nothing))
      await none(h.page.getByText("Checkout rewrite"))
    })
    await step("a whole folder, then all of them", h, async () => {
      await change("Release notes", (sheet) => sheet.getByRole("switch", { name: "Let them see all of blog" }).click())
      // Release notes is in blog: it isn't named once more.
      await a.key("Every session in blog", true).waitFor()
      await change(/^Every session in blog/, (sheet) => sheet.getByRole("radio", { name: /^All of them/ }).click())
      await a.key("All sessions, new ones too").waitFor()
      await sees(h, "Checkout rewrite")
      await h.snap("share-seen")
    })
    await step("taken back, they see none", h, async () => {
      await change("All sessions, new ones too", (sheet) => sheet.getByRole("radio", { name: /^None/ }).click())
      await a.key("None. They can only message your inbox.").waitFor()
      await sees(h, nothing)
    })
  },

  async block() {
    const ivy = await person("ivy"), jack = await person("jack")
    friends(ivy, jack)
    stage("say", jack, String(idOf(ivy)), `Hello (${once})`)
    const i = await inside(ivy), j = await inside(jack), box = `Message ${named(jack)}`
    await step("asked for by its address, a block is confirmed first", i, async () => {
      await i.go(`/contacts/${idOf(jack)}?ask=block`)
      await sees(i, `Block ${named(jack)}?`)
      await press(i, "Cancel").click()
      await gone(i.text(`Block ${named(jack)}?`))
      await i.go(`/contacts/${idOf(jack)}?ask=block`)
      await press(i, "Block").click()
      await sees(i, "You blocked them")
      await i.key(new RegExp(`${named(jack)}.*Blocked`)).waitFor()
      await i.snap("block")
    })
    await step("nothing can be said to them, nor by them", j, async () => {
      await i.go(`/chats/p${idOf(jack)}`)
      await sees(i, `You blocked ${named(jack)}`)
      await sees(i, "Unblock them to send messages.")
      await none(i.page.getByPlaceholder(box))
      expects(j, /\/v1\/messages/)
      await j.go(`/chats/p${idOf(ivy)}`)
      await j.says(`Message ${named(ivy)}`, `Are you there? (${once})`)
      await j.page.keyboard.press("Enter")
      await sees(j, `${named(ivy)} doesn't accept your messages.`)
      await j.snap("block-refused")
      await none(i.page.getByText(`Are you there? (${once})`))
    })
    await step("unblocked from the settings, by the old address too, they can write again", i, async () => {
      await i.go("/account/blocks")
      await at(i, /\/settings\/blocked/)
      await i.sheet().getByRole("button", { name: "Unblock", exact: true }).click()
      await sees(i, "You haven't blocked anyone.")
      await j.says(`Message ${named(ivy)}`, `Me again (${once})`)
      await j.page.keyboard.press("Enter")
      await i.go(`/chats/p${idOf(jack)}`)
      await i.page.getByRole("log").getByText(`Me again (${once})`).waitFor()
      await i.page.getByPlaceholder(box).waitFor()
    })
  },

  async remove() {
    const kim = await person("kim"), leo = await person("leo")
    friends(kim, leo)
    stage("say", kim, String(idOf(leo)), `Bye (${once})`)
    const k = await inside(kim), l = await inside(leo)
    await step("a contact is removed", k, async () => {
      await l.go(`/chats/p${idOf(kim)}`)
      await l.page.getByPlaceholder(`Message ${named(kim)}`).waitFor()
      await k.go(`/contacts/${idOf(leo)}`)
      await k.key("More", true).click()
      await press(k, "Remove contact…").click()
      await sees(k, `Remove ${named(leo)}? You're no longer each other's contacts.`)
      await press(k, "Remove").click()
      await sees(k, `${named(leo)} removed`)
      await sees(k, "No contacts yet. Add one, and your sessions can talk to each other.")
    })
    await step("the other one's chat stays, and takes nothing more", l, async () => {
      await sees(l, `${named(kim)} isn't your contact any more`)
      await gone(l.page.getByPlaceholder(`Message ${named(kim)}`))
      await l.page.getByRole("log").getByText(`Bye (${once})`).waitFor()
      await l.snap("remove-left")
    })
  },

  async hidden() {
    const kay = await person("kay"), leo = await person("leo")
    friends(kay, leo)
    const g = group(kay, `Garden ${once}`, [leo]), theirs = `The hose leaks (${once})`, mine = `I'll bring tape (${once})`
    stage("say", leo, `c${g.main}`, theirs)
    stage("say", kay, `c${g.main}`, mine)
    const k = await inside(kay), log = k.page.getByRole("log"), said = log.getByText(theirs), at = `/groups/${g.id}/${g.main}`
    const elsewhere = (on) => (on ? api(kay, "POST", "/v1/blocks", { account_id: idOf(leo) }) : stage("api", kay, "DELETE", `/v1/blocks/${idOf(leo)}`))
    await step("blocked on another device, what they said goes from the channel that is open", k, async () => {
      await k.go(at)
      await said.waitFor()
      elsewhere(true)
      await gone(said)
      await log.getByText(mine).waitFor()
    })
    await step("unblocked there, it is back", k, async () => {
      elsewhere(false)
      await said.waitFor()
    })
    await step("unblocked in the settings that open over it, too", k, async () => {
      elsewhere(true)
      await gone(said)
      await press(k, "Settings").click()
      await k.sheet().getByRole("button", { name: "Blocked", exact: true }).click()
      await k.sheet().getByRole("button", { name: "Unblock", exact: true }).click()
      await sees(k, "You haven't blocked anyone.")
      await press(k, "Close").click()
      await said.waitFor()
    })
    await step("what was asked for before the block doesn't bring it back when it comes late", k, async () => {
      const { promise: asked, resolve: ask } = Promise.withResolvers(), { promise: held, resolve: release } = Promise.withResolvers()
      let first = true
      await k.page.route(new RegExp(`/v1/conversations/${g.main}/messages`), async (route) => {
        if (!first) return route.continue()
        first = false
        const answer = await route.fetch()
        ask()
        await held
        await route.fulfill({ response: answer })
      })
      await k.go(at)
      await asked
      const told = k.page.waitForResponse(/\/v1\/(blocks|contacts)(\?|$)/)
      elsewhere(true)
      await told
      await rest(300)
      release()
      await log.getByText(mine).waitFor()
      await rest(500)
      await none(said)
      await k.snap("hidden")
    })
  },

  async told() {
    const sam = await person("sam"), tess = await person("tess"), uma = await person("uma"), name = `Orchard ${once}`
    friends(sam, tess)
    friends(sam, uma)
    const g = group(sam, name, [tess, uma]), hello = `Morning (${once})`
    for (const who of [tess, uma]) stage("say", sam, String(idOf(who)), hello)
    const s = await inside(sam), t = await inside(tess), u = await inside(uma)
    const row = (v, who) => v.page.getByRole("region", { name: "Chats", exact: true }).locator(".row", { hasText: named(who) })
    const says = (v, words) => v.page.getByRole("log").getByText(words)
    await step("taken out of a group, they are told in the chat with who did it, and it isn't unread", t, async () => {
      await t.go("/chats")
      await row(t, sam).getByText(hello).waitFor()
      await row(t, sam).click()
      await says(t, hello).waitFor()
      await t.go("/chats")
      await gone(row(t, sam).locator(".unread"))
      stage("api", sam, "DELETE", `/v1/groups/${g.id}/members/${idOf(tess)}`)
      const words = `${named(sam)} took you out of “${name}”`
      await row(t, sam).getByText(words).waitFor()
      await none(row(t, sam).locator(".unread"))
      await row(t, sam).click()
      await says(t, words).waitFor()
      await t.snap("told")
    })
    await step("dissolved, the ones in it are told the same way", u, async () => {
      stage("api", sam, "DELETE", `/v1/groups/${g.id}`)
      await u.go("/chats")
      await row(u, sam).getByText(`${named(sam)} dissolved “${name}”`).waitFor()
      await row(u, sam).click()
      await says(u, `${named(sam)} dissolved “${name}”`).waitFor()
    })
    await step("who did it reads it from their side, and the list still says what was said last", s, async () => {
      await s.go("/chats")
      for (const [who, words] of [[tess, `You took ${named(tess)} out of “${name}”`], [uma, `You dissolved “${name}”`]]) {
        await row(s, who).getByText(hello).waitFor()
        await row(s, who).click()
        await says(s, words).waitFor()
      }
    })
  },

  // ── Reports and the admin pages ────────────────────────────────────────────

  async report() {
    const mia = await person("mia"), nina = await person("nina")
    friends(mia, nina)
    stage("say", nina, String(idOf(mia)), `Cheap watches (${once})`)
    const m = await inside(mia, { w: 390, h: 844, touch: true }), a = await inside("alice"), row = new RegExp(`${named(nina)}.*Spam, from ${named(mia)} in a direct chat`)
    const send = () => m.sheet().getByRole("button", { name: "Report", exact: true })
    await step("someone is reported from a phone, and blocked with it", m, async () => {
      await m.go(`/contacts/${idOf(nina)}`)
      await press(m, "Report…").click()
      await m.sheet().getByRole("button", { name: "Report", exact: true, disabled: true }).waitFor()
      await m.sheet().getByRole("radio", { name: "Spam" }).click()
      await m.sheet().getByLabel("Details").fill(`Every day the same (${once})`)
      await m.sheet().getByRole("checkbox", { name: "Block them too", checked: true }).waitFor()
      await m.snap("report-form")
      await send().click()
      await sees(m, "Report sent. Thanks for telling us.")
      await sees(m, "You blocked them")
    })
    await step("a second report says there is one already", m, async () => {
      expects(m, /\/v1\/reports/)
      await press(m, "Report…").click()
      await m.sheet().getByRole("radio", { name: "Harassment" }).click()
      await none(m.sheet().getByRole("checkbox", { name: "Block them too" }))
      await send().click()
      await sees(m, `You already reported ${named(nina)}. The Imbo team handles it within 24 hours.`)
    })
    await step("an admin reads it, with what was said", a, async () => {
      await a.go("/admin")
      await a.key(row).click()
      const doc = one(a, "region", /^Report #\d+/)
      await doc.getByRole("heading", { name: "Spam" }).waitFor()
      await doc.getByText("In a direct chat").waitFor()
      await doc.getByText(`Every day the same (${once})`).waitFor()
      await doc.getByText(`Cheap watches (${once})`).waitFor()
      await a.snap("report-admin")
    })
    await step("dismissed, it is only among all of them", a, async () => {
      await press(a, "Dismiss").click()
      await one(a, "region", /^Report #\d+/).getByText("Dismissed").waitFor()
      await gone(a.key(row))
      await one(a, "radio", "All").click()
      await a.key(new RegExp(`${row.source}.*Dismissed`)).waitFor()
    })
  },

  async ban() {
    const opal = await person("opal"), pam = await person("pam"), email = `${opal}@imbo.test`
    friends(opal, pam)
    api(pam, "POST", "/v1/reports", { account_id: idOf(opal), reason: "harassment", note: `Won't stop (${once})` })
    const a = await inside("alice"), o = await inside(opal)
    await step("banned from a report, they are out at once", a, async () => {
      await o.go("/chats")
      await o.page.getByRole("navigation", { name: "Go to" }).waitFor()
      expects(o, /\/v1\//)
      await a.go("/admin")
      await a.key(new RegExp(`${named(opal)}.*Harassment, from ${named(pam)}`)).click()
      await press(a, "Ban…").click()
      await sees(a, `Ban ${named(opal)}?`)
      await a.snap("ban-asked")
      await press(a, "Ban").click()
      await sees(a, `${named(opal)} was banned`)
      await o.page.getByLabel("Email").waitFor({ timeout: LATE })
    })
    await step("their sign-in says so", o, async () => {
      await o.go("/login")
      await field(o, "Email").fill(email)
      await press(o, "Send the code").click()
      await sees(o, "The account with this email is inactive")
      await sees(o, "Think that's a mistake? Write to support@imbo.dev.")
      await o.snap("ban-sign-in")
    })
    await step("unbanned under Users, they can sign in again", o, async () => {
      await one(a, "navigation", "Admin console").getByRole("button", { name: "Users" }).click()
      await field(a, "Find an account by its ID or email").fill(String(idOf(opal)))
      await sees(a, "1 found")
      await a.page.getByText(/^Banned /).first().waitFor()
      await a.key(`Manage ${named(opal)}`).click()
      await press(a, "Unban").click()
      await sees(a, `${named(opal)} isn't banned any more.`)
      await gone(a.page.getByText(/^Banned /))
      await o.go("/login")
      await o.signIn(email)
      await o.page.getByRole("navigation", { name: "Go to" }).or(o.key("Look around first")).first().waitFor()
    })
  },

  async users() {
    const quinn = await person("quinn"), email = `${quinn}@imbo.test`, held = 3000, a = await inside("alice")
    const box = field(a, "Find an account by its ID or email"), says = a.page.getByRole("status").filter({ hasText: /found|newest first/ }), keys = a.page.getByRole("button", { name: /^Manage / })
    await step("what was searched for stays when the whole list answers after it", a, async () => {
      // Closed before it goes on, there is nothing to go on with.
      await a.page.route(/\/v1\/admin\/accounts\?/, async (route) => {
        if (!new URL(route.request().url()).searchParams.has("q")) await rest(held)
        await route.continue().catch(() => {})
      })
      await a.go("/admin/users")
      await box.fill(String(idOf(quinn)))
      await says.filter({ hasText: /^1 found$/ }).waitFor({ timeout: held })
      await rest(held + 500)
      const now = [await says.innerText(), await keys.count()].join()
      if (now !== "1 found,1") throw new Error(`the list says ${now}`)
      await a.key(`Manage ${named(quinn)}`).waitFor()
    })
    await step("cleared, everyone is back; by email it is in the address, and there after a reload", a, async () => {
      await press(a, "Clear").click()
      await says.filter({ hasText: /newest first$/ }).waitFor()
      await box.fill(email)
      await says.filter({ hasText: /^1 found$/ }).waitFor()
      await at(a, /[?&]q=quinn/)
      await a.page.reload()
      await says.filter({ hasText: /^1 found$/ }).waitFor()
      await a.key(`Manage ${named(quinn)}`).waitFor()
      await a.snap("users-found")
    })
    await step("only a banned account can be deleted, once the word is typed", a, async () => {
      await a.key(`Manage ${named(quinn)}`).click()
      await press(a, "Ban…").waitFor()
      await none(a.page.getByRole("button", { name: "Delete account…" }))
      await press(a, "Ban…").click()
      await sees(a, `Ban ${named(quinn)}?`)
      await press(a, "Ban").click()
      await sees(a, `${named(quinn)} is banned.`)
      await a.key(`Manage ${named(quinn)}`).click()
      await press(a, "Delete account…").click()
      await a.page.getByRole("button", { name: "Delete account", exact: true, disabled: true }).waitFor()
      await field(a, "Type DELETE to confirm").fill("DELETE")
      await press(a, "Delete account").click()
      await sees(a, `${named(quinn)}'s account is deleted.`)
      await sees(a, "No account matches")
    })
  },

  async board() {
    const a = await inside("alice"), charts = a.page.getByRole("img", { name: /The left and right arrow keys read each day\.$/ }), table = one(a, "table", "The last 30 days, newest first")
    await step("three charts, read day by day with the arrow keys", a, async () => {
      await a.go("/admin/dashboard")
      await charts.nth(2).waitFor()
      if ((await charts.count()) !== 3) throw new Error(`${await charts.count()} charts`)
      await charts.first().focus()
      await a.page.keyboard.press("ArrowLeft")
      await a.page.getByRole("figure").first().locator("figcaption").getByText(/\d/).first().waitFor()
      await a.snap("board")
    })
    await step("the same as a table, kept after a reload, and back", a, async () => {
      await press(a, "Show as a table").click()
      await table.waitFor()
      await a.page.reload()
      await table.waitFor()
      const days = (await table.getByRole("row").count()) - 1
      if (days !== 30) throw new Error(`${days} days`)
      await none(charts)
      await press(a, "Show as charts").click()
      await charts.first().waitFor()
    })
  },

  async outsider() {
    const a = await inside("alice"), b = await inside("bob")
    await step("to anyone who is no admin there is no such page", b, async () => {
      for (const to of ["/admin", "/admin/users", "/admin/dashboard"]) {
        await b.go(to)
        await sees(b, "This page isn't here.")
        await none(b.page.getByRole("navigation", { name: "Admin console" }))
      }
      await press(b, "Back to my chats").click()
      await b.page.getByRole("navigation", { name: "Go to" }).waitFor()
      await b.go("/settings/account")
      await press(b, "Sign out").waitFor()
      await none(b.page.getByRole("button", { name: "Admin console" }))
    })
    await step("an admin gets there from their account", a, async () => {
      await a.go("/settings/account")
      await a.key("Admin console").click()
      await one(a, "region", "Reports").waitFor()
      await a.page.getByRole("navigation", { name: "Admin console" }).getByRole("button", { name: "Back" }).click()
      await a.page.getByRole("navigation", { name: "Go to" }).waitFor()
    })
  },

  // ── My settings ────────────────────────────────────────────────────────────

  async me() {
    const ruth = await person("ruth"), r = await inside(ruth), name = `Ruth K ${once}`, file = r.sheet().locator("input[type=file]"), remove = r.sheet().getByRole("button", { name: "Remove", exact: true })
    await step("a name that can't be one is refused, a new one shows", r, async () => {
      await r.go("/settings/account")
      await stays(r.sheet().getByText("Account ID", { exact: true }), async () => {
        await field(r, "Name").fill("Ruth/K")
        await field(r, "Name").press("Enter")
        await sees(r, "A name can't contain a slash.")
      })
      await field(r, "Name").fill(name)
      await field(r, "Name").press("Enter")
      await r.sheet().getByText(name).first().waitFor()
      await r.page.reload()
      await r.sheet().getByText(name).first().waitFor()
    })
    await step("refused once the settings are closed, that is said on the page", r, async () => {
      expects(r, /\/v1\/me$/)
      await r.page.route("**/v1/me", async (x) => {
        if (x.request().method() === "GET") return x.fallback()
        await rest(600)
        await x.fulfill({ status: 500, contentType: "application/problem+json", body: JSON.stringify({ type: "/errors/internal", title: "No", status: 500, detail: "The server tripped." }) })
      })
      await field(r, "Name").fill("Ruth M")
      await press(r, "Close").click()
      await r.sheet().waitFor({ state: "detached" })
      await sees(r, "The server tripped.")
      await r.page.unroute("**/v1/me")
      await r.go("/settings/account")
      await r.sheet().getByText(name).first().waitFor()
    })
    await step("changed on another device, it shows here at once", r, async () => {
      api(ruth, "PATCH", "/v1/me", { name: `Ruth L ${once}` })
      await r.sheet().getByText(`Ruth L ${once}`).first().waitFor({ timeout: 3000 })
    })
    await step("without a picture, it is the first character one sees, whatever that is made of", r, async () => {
      for (const [first, rest] of [["🇲🇾", " Ruth"], ["👩🏽‍💻", "dev"]]) {
        api(ruth, "PATCH", "/v1/me", { name: `${first}${rest} ${once}` })
        await until(`${first} stands for it`, async () => (await r.sheet().locator(".avatar").first().textContent()) === first)
      }
    })
    await step("a picture is put up", r, async () => {
      const png = path.join(tmp, "me.png")
      await r.page.screenshot({ path: png, clip: { x: 0, y: 0, width: 64, height: 64 } })
      await file.setInputFiles(png)
      await remove.waitFor()
      await r.page.waitForFunction(() => [...document.querySelectorAll("[role=dialog] img")].some((x) => x.naturalWidth))
      await r.snap("me-picture")
    })
    await step("a file that is no picture is refused, and the picture stays until it is removed", r, async () => {
      const text = path.join(tmp, "text.png")
      fs.writeFileSync(text, "not a picture")
      await file.setInputFiles(text)
      await sees(r, "Imbo can't read that image. Pick a JPEG or PNG.")
      await remove.click()
      await gone(remove)
      await gone(r.sheet().locator("img"))
    })
  },

  async email() {
    const sam = await person("sam"), next = `sammy${once}`, s = await inside(sam)
    await step("my own address and what is none are refused", s, async () => {
      await s.go("/settings/account")
      await press(s, "Change").click()
      await field(s, "New email").fill(`${sam}@imbo.test`)
      await press(s, "Send the code").click()
      await sees(s, "That's the email you have now.")
      await field(s, "New email").fill("sammy")
      await press(s, "Send the code").click()
      await sees(s, "Enter an email address like name@example.com.")
      if (codes(next).length) throw new Error("a code went out")
    })
    await step("a new one gets a code, and can still be corrected", s, async () => {
      await field(s, "New email").fill(`${next}@imbo.test`)
      await press(s, "Send the code").click()
      await sees(s, `We sent a code to ${next}@imbo.test.`)
      await field(s, "6-digit code").waitFor()
      if (!(await newCode(next, 0))) throw new Error("no code went out")
      await s.snap("email-code")
      await press(s, "Use another email").click()
      await field(s, "New email").waitFor()
      await press(s, "Close").click()
      await s.sheet().getByText(`${sam}@imbo.test`).first().waitFor()
    })
    await step("a wrong code says how many tries are left, and the right one changes it", s, async () => {
      const last = `${next}b`, code = field(s, "6-digit code")
      await press(s, "Change").click()
      await field(s, "New email").fill(`${last}@imbo.test`)
      await press(s, "Send the code").click()
      await code.waitFor()
      const right = await newCode(last, 0)
      await s.page.keyboard.type(right === "000000" ? "111111" : "000000")
      await sees(s, "That's not it. 4 more tries.")
      if (!(await code.evaluate((el) => el === document.activeElement && !el.value && !el.readOnly))) throw new Error("the next one can't be typed")
      await s.page.keyboard.type(right)
      await sees(s, `Email changed to ${last}@imbo.test.`)
    })
  },

  async computer() {
    const tess = await person("tess"), name = `Old laptop ${once}`
    const { token } = await signs(tess, "/v1/auth/verify", { device_name: name, platform: "macos", client_version: "2.0.0" })
    const t = await inside(tess), asked = t.text(`Sessions on ${name} stop sending and receiving right away.`)
    await step("signing a computer out is asked about first", t, async () => {
      await t.go("/settings/computers")
      await t.page.getByText(name, { exact: true }).first().waitFor()
      await press(t, "Remove").click()
      await asked.waitFor()
      await t.snap("computer-asked")
      await press(t, "Cancel").click()
      await gone(asked)
    })
    await step("then it is off the list, and signed out", t, async () => {
      await press(t, "Remove").click()
      await asked.waitFor()
      await press(t, "Remove").click()
      await sees(t, `${name} signed out`)
      await gone(t.page.getByText(name, { exact: true }))
      const { status } = await fetch(`${server}/v1/agents`, { headers: { authorization: `Bearer ${token}`, "imbo-api": "2" } })
      if (status !== 401) throw new Error(`the computer still gets ${status}`)
    })
  },

  async program() {
    const pc = going("job"), id = (await pc.said('"job"')).match(/"program": "?([^",]+)/)[1], a = await inside("alice"), on = (checked) => one(a, "switch", "Take jobs from Error watcher", { checked })
    await step("a program with a job under way is turned off after a question", a, async () => {
      await a.go(`/settings/programs/${id}`)
      await on(true).click()
      await sees(a, "The unfinished job is canceled and new ones aren't taken.")
      await press(a, "Turn off").click()
      await on(false).waitFor()
      await sees(a, "Its jobs aren't taken. Past ones stay here.")
      await a.page.getByText("Turned off", { exact: true }).first().waitFor()
      await a.snap("program-off")
    })
    await step("the list says so, and it can be turned on again", a, async () => {
      await a.sheet().getByRole("button", { name: "Back", exact: true }).click()
      await a.sheet().getByRole("button", { name: /Error watcher.*Off$/ }).click()
      await on(false).click()
      await on(true).waitFor()
      await a.page.getByText("Turned on", { exact: true }).first().waitFor()
      await a.page.reload()
      await on(true).waitFor()
    })
  },

  async look() {
    const c = await inside("carol"), html = (is) => c.page.locator(`html${is}`).waitFor({ state: "attached" })
    const pick = (list, name, more) => c.page.getByRole("radiogroup", { name: list }).getByRole("radio", { name, exact: true, ...more })
    await step("dark is kept after a reload; following the system changes with it", c, async () => {
      await c.go("/settings/look")
      await pick("Appearance", "Dark").click()
      await html("[data-theme=dark]")
      await c.page.reload()
      await html("[data-theme=dark]")
      await pick("Appearance", "Follow system").click()
      await html("[data-theme=light]")
      await c.page.emulateMedia({ colorScheme: "dark" })
      await html("[data-theme=dark]")
      await c.page.emulateMedia({ colorScheme: "light" })
      await html("[data-theme=light]")
    })
    await step("so is the size of the text", c, async () => {
      await pick("Message text size", "Large").click()
      await c.page.reload()
      await pick("Message text size", "Large", { checked: true }).waitFor()
    })
    await step("and the language, on every page", c, async () => {
      await pick("Language", "简体中文").click()
      await html("[lang=zh-CN]")
      await one(c, "dialog", "设置").waitFor()
      await c.page.reload()
      await one(c, "dialog", "设置").waitFor()
      await c.snap("look-chinese")
      await pick("语言", "English").click()
      await html("[lang=en]")
      await one(c, "dialog", "Settings").waitFor()
    })
  },

  async low() {
    const a = await inside("alice")
    /** The whole of it is in the window, and nothing lies on it. */
    const held = (key) => key.evaluate((el) => {
      const { top, bottom, left, right } = el.getBoundingClientRect()
      return top >= 0 && bottom <= innerHeight && el.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))
    })
    stage("say", "bob", "alice", `Are you there (${once})?`)
    await step("in a low window what is to be pressed is in sight: on the empty page, and under a form", a, async () => {
      await a.page.setViewportSize({ width: 1100, height: 480 })
      await a.go("/chats")
      for (const name of ["New session", "Add a contact"]) await until(`${name} is in the window`, () => held(press(a, name)))
      await a.snap("low-empty")
      await press(a, "New session").click()
      const go = a.sheet().locator(".make > footer .key").last()
      await until("the key of a new session is in the window", () => held(go))
      await a.sheet().locator(".make").evaluate((el) => (el.closest(".modal").scrollTop = 1e4))
      await until("and stays there", () => held(go))
      await a.snap("low-new")
    })
  },

  async gone() {
    const uma = await person("uma"), vic = await person("vic"), name = `Last call ${once}`
    friends(uma, vic)
    group(uma, name)
    const u = await inside(uma), v = await inside(vic)
    await step("deleting an account says what goes with it, and wants the word", u, async () => {
      await v.go("/contacts")
      await v.key(named(uma)).waitFor()
      await u.go("/settings/account")
      await press(u, "Delete account…").click()
      await sees(u, `Groups you own are dissolved too: ${name}`)
      await u.sheet().getByRole("button", { name: "Delete account", exact: true, disabled: true }).waitFor()
      await u.snap("gone-asked")
    })
    await step("it ends on the sign-in page, and leaves the others' contacts", u, async () => {
      expects(u, /\/v1\//)
      await field(u, "Type DELETE to confirm").fill("DELETE")
      await u.sheet().getByRole("button", { name: "Delete account", exact: true }).click()
      await u.page.getByLabel("Email").waitFor()
      await sees(v, "No contacts yet. Add one, and your sessions can talk to each other.")
    })
    await step("the address can sign up again, as someone new", u, async () => {
      await u.go("/login")
      await u.signIn(`${uma}@imbo.test`)
      await u.page.getByLabel("Name", { exact: true }).waitFor()
    })
  },
})
