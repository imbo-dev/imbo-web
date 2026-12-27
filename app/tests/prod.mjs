// TC-104 (docs/TEST.md), after a release: signs in to https://app.imbo.dev as the smoke account and walks the pages. Nothing is
// sent. The code is read from the smoke mailbox with mail-read (subject "Imbo code: NNNNNN") and never printed.
//
//     node tests/prod.mjs <folder for pictures>
//
// Once the smoke accounts have said a page more than that, SMOKE_SAID names something newer to look for in their chat.
// On the server stage.py brought up: WEB_ORIGIN, SMOKE_AS=alice@imbo.test (its codes are read from the server's log), SMOKE_WITH=bob
// and SMOKE_SAID, something said in the chat with them.
import { execFileSync } from "node:child_process"

const local = !!process.env.WEB_ORIGIN
process.env.WEB_ORIGIN ??= "https://app.imbo.dev"
const { at, rest, run, step, visit } = await import("./kit.mjs")
const email = process.env.SMOKE_AS ?? "imbo-smoke-a@laizhenglin.com", friend = process.env.SMOKE_WITH ?? "smoke-b", said = process.env.SMOKE_SAID ?? "ping-42"

/** Now and then it fails on a fetch that comes back empty: three tries. */
function mailRead(...args) {
  for (let i = 1; ; i++)
    try {
      return execFileSync("mail-read", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
    } catch (e) {
      if (i === 3) throw e
    }
}
function fromMail(email) {
  const today = new Date().toISOString().slice(0, 10), inbox = () => JSON.parse(mailRead("list", "--to", `${email.split("@")[0]}@`, "--since", today, "--json"))
  const last = Math.max(0, ...inbox().map((m) => Number(m.uid)))
  return async () => {
    // Every 5 s, so the mailbox isn't hammered with logins.
    for (let i = 0; i < 18; i++, await rest(5000)) {
      const m = inbox().find((m) => Number(m.uid) > last && m.from.includes("login@imbo.dev") && /Imbo code: \d{6}/.test(m.subject))
      if (m) return m.subject.match(/\d{6}/)[0]
    }
    throw new Error("no code in the smoke mailbox within 90 s")
  }
}

await run({
  async walk() {
    const v = await visit("nobody"), { page } = v, narrow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    const chats = page.getByRole("region", { name: "Chats", exact: true })
    await step("signed out, a chat's address leads to the sign-in", v, async () => {
      await v.go("/chats")
      await at(v, /\/login\?next=/)
      await page.getByLabel("Email").waitFor()
    })
    await step("a code comes by mail and signs in, to where it was headed", v, async () => {
      await (local ? v.signIn(email) : v.signIn(email, undefined, fromMail))
      await at(v, /\/chats/)
      await chats.getByRole("button", { name: friend }).first().waitFor()
      await v.snap("prod-chats")
    })
    await step("a chat shows what was said in it, and has a box to answer in", v, async () => {
      await chats.getByRole("button", { name: friend }).first().click()
      await at(v, /\/chats\/\d+$/)
      await page.getByRole("log").getByText(said).first().waitFor()
      await page.getByPlaceholder(`Message ${friend}`).waitFor()
      await v.snap("prod-chat")
    })
    await step("so do the contacts, the sessions and the settings", v, async () => {
      await v.go("/contacts")
      await page.getByRole("region", { name: "Contacts", exact: true }).getByRole("button", { name: friend }).first().waitFor()
      await v.go("/sessions")
      await page.getByRole("region", { name: "Sessions", exact: true }).waitFor()
      await v.go("/settings/account")
      await v.sheet().getByText(email).waitFor()
      await v.snap("prod-settings")
    })
    await step("on a phone's width nothing is wider than the screen", v, async () => {
      await page.setViewportSize({ width: 390, height: 844 })
      for (const to of ["/sessions", "/chats", "/groups", "/settings"]) {
        await v.go(to)
        await page.getByRole("navigation").first().waitFor()
        if (!(await narrow())) throw new Error(`${to} can be scrolled sideways`)
      }
      await v.snap("prod-phone")
      await page.setViewportSize({ width: 1280, height: 800 })
    })
    await step("signed out again, the chats are closed", v, async () => {
      await v.go("/settings/account")
      // What the page asks for as it opens would come back refused, and be logged as errors.
      await rest(3000)
      await v.key("Sign out", true).click()
      await at(v, /\/login/)
      await v.go("/chats")
      await page.getByLabel("Email").waitFor()
    })
  },
})
