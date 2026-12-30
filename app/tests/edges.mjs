// What is drawn at the edges of things, at every scene of the made-up data (src/mock/scenes.ts): a rounded thing in the corner of
// another follows its corner (RULE-UI-012), and nothing cuts off or covers what marks where the focus is (RULE-UI-013). And
// `words`: a bubble as narrow as its lines cuts no word that fits on one (RULE-036). On made-up data, so it needs no server:
//
//     pnpm dev:mock --port 5191 & WEB_ORIGIN=http://localhost:5191 IMBO_TEST_HOME=<a folder> node tests/edges.mjs <folder> [part…]
//
// A build does as well as `pnpm dev:mock`, and is faster: VITE_USE_MOCK=1 pnpm exec vite build --outDir <a folder>. Both looks are
// measured in the page: prototype/check/round.mjs and cut.mjs of the prototype's repo, beside this one's or where IMBO_PROTOTYPE
// says. SCENES=<regular expression> leaves out the others. All of what was found is in <folder>/edges-<part>.tsv.
import fs from "node:fs"
import path from "node:path"
import { run, step, visit } from "./kit.mjs"

const here = import.meta.dirname, out = process.argv[2]
const beside = [process.env.IMBO_PROTOTYPE, ...["../../..", "../../../.."].map((x) => path.join(here, x, "prototype"))].find((x) => x && fs.existsSync(path.join(x, "check/cut.mjs")))
if (!beside) throw new Error("say where the prototype's repo is: IMBO_PROTOTYPE")
const [{ round }, { cut }] = await Promise.all(["round", "cut"].map((x) => import(path.join(beside, "check", `${x}.mjs`))))
const source = fs.readFileSync(path.join(here, "../src/mock/scenes.ts"), "utf8"), only = new RegExp(process.env.SCENES ?? ".")
const SCENES = [...new Set([...source.slice(source.indexOf("const SCENES")).matchAll(/^  "?([a-z][a-z0-9-]*)"?: /gm)].map((m) => m[1]))].filter((x) => only.test(x))

/** Pictures of someone and of something, which are of one shape wherever they are. */
const OWN = ".tile, .tile *, .by *, .place, .ch-face, .mem-add, .av, .av *, .bubble b"
/** What the looks take for a fault and nobody sees. */
const FINE = [
  // The last pixel of what blurs away.
  /影子 .\t1$/,
  // The foot of a sheet, in the sheet's own colour, hides what scrolls under it; the line it is drawn with ends beyond the sheet.
  /footer\tdiv\.sheet\t描边 下/,
  // Without a bar of the phone's own at that edge there is nothing in it.
  /\ti\.edge\.is-low/,
  // The two that go from hit to hit stand over what is said.
  /button\.m-who\tbutton\.key\.is-plain\.is-icon/,
  // The column of my groups ends where another colour begins; under the one held, its shadow does too.
  /\tspan\.place[^\t]*\tdiv\.rail-l\t影子 [左右]/,
  // The foot of the names to mention is of the menu's own colour.
  /^corner\tdiv\.at-more\t/,
  // A menu stands over what it was opened from.
  /\tdiv\.menu\.[^\t]*is-pop[^\t]*\t蓝圈盖住/,
  // So does the key that jumps down, over what scrolls under it.
  /\tbutton\.down\.is-pop\t蓝圈盖住/,
  // All there is to write in where one looks for something: what is open says where the keys go.
  /^tab\tinput\tinput\tno ring/,
  // The models, while they are on their way or can't be picked: there is nothing to go to in there, and no dialog has a ring.
  /^tab\tdiv\.md\tdiv\.md\tno ring/,
  // Half under what is written in: the key that comes to it brings it up first, which "tabs" looks at.
  /\tdiv\.well\.is-field\t蓝圈盖住 下/,
  // Half out at the top of the faces, right under where one looks for them: the same.
  /^cut\tbutton[^\t]*\tlabel\.well\.is-field\t蓝圈盖住 上/,
]

const DEVS = { wide: { w: 1280, h: 800 }, phone: { w: 390, h: 844, touch: true } }
/** Nothing moves any more, but for what goes round for ever. */
const calm = (p) => p.waitForFunction(() => !document.querySelector(".is-leaving") && document.getAnimations().every((a) => a.timeline !== document.timeline || a.playState !== "running" || a.effect.getComputedTiming().endTime === Infinity))
async function look(p, found, where) {
  await calm(p)
  const say = (what, m) => {
    const key = what.join("\t")
    if (!FINE.some((x) => x.test(key))) found.set(key, (found.get(key) ?? new Set()).add(m ? `${where} “${m}”` : where))
  }
  const n = (x) => Math.round(x * 10) / 10
  for (const m of await p.evaluate(round, { own: OWN })) say(["corner", m.in, m.out, `${m.spot} ${m.when}`, `r ${n(m.r)}, ${n(m.dx)} and ${n(m.dy)} off: ${n(m.want)}, not ${n(m.have)}`])
  // What is under a dialog can't be come to, nor the page under the one that is open on a phone.
  await p.evaluate(() => (document.querySelectorAll("[data-over]").forEach((x) => x.removeAttribute("data-over")), [...document.querySelectorAll("[aria-modal=true]")].at(-1)?.setAttribute("data-over", ""), document.querySelectorAll("[inert]").forEach((x) => (x.style.visibility = "hidden"))))
  for (const m of await p.evaluate(cut, { edge: "body, .win, .mob", root: (await p.locator("[data-over]").count()) ? "[data-over]" : "body" }))
    if (!(m.what === "蓝圈" && (await p.evaluate(halfway, m)))) say(["cut", m.e, m.by, `${m.what} ${m.side}`, `${n(m.n)}`], m.text)
  // What is folded away is no room to scroll into.
  for (const [e, h] of await p.evaluate(() => [...document.querySelectorAll(".folds:not(.is-open), .slot:not(.is-open)")].filter((e) => e.scrollHeight > e.offsetHeight + 4).map((e) => [e.className, e.scrollHeight]))) say(["room", e, `${h}`])
  await p.evaluate(() => document.querySelectorAll("[inert]").forEach((x) => (x.style.visibility = "")))
}
/** In the page: whether it is where the scrolling happens to stand that cuts a ring. The Tab key scrolls on: `tabs` looks at those. */
const halfway = ({ e, by, side }) =>
  [...document.querySelectorAll(e)].some((x) => {
    let p = x.parentElement
    while (p && !/auto|scroll/.test(getComputedStyle(p).overflowY)) p = p.parentElement
    const q = x.closest(by)
    if (!p || !q) return false
    const a = p.getBoundingClientRect(), b = q.getBoundingClientRect()
    return side === "上" ? p.scrollTop > 0 && Math.abs(a.top - b.top) < 1 : side === "下" && p.scrollTop + p.clientHeight < p.scrollHeight - 1 && Math.abs(a.bottom - b.bottom) < 1
  })
function tell(part, found, seen) {
  const rows = [...found].sort((a, b) => b[1].size - a[1].size)
  fs.writeFileSync(path.join(out, `edges-${part}.tsv`), rows.map(([k, at]) => `${at.size}\t${k}\t${[...at].slice(0, 5).join("  ")}`).join("\n") + "\n")
  console.log(`     ${seen} looked at`)
  if (rows.length) throw new Error([`${rows.length} kinds, in ${out}/edges-${part}.tsv`, ...rows.slice(0, 6).map(([k]) => k.replaceAll("\t", " "))].join("\n"))
}
async function page(dev, lang, calm, more) {
  const v = await visit("nobody", { ...DEVS[dev], lang, calm, ...more })
  // Safari knows no such thing, and cut.mjs asks for it.
  await v.page.addInitScript(() => "overflowClipMargin" in CSSStyleDeclaration.prototype || Object.defineProperty(CSSStyleDeclaration.prototype, "overflowClipMargin", { get: () => "0px" }))
  return v
}
const GONE = /crashed|has been closed/
/**
 * Four pages side by side, each taking the next of `todo` until there is none. Safari's engine now and then gives up a page
 * while the rules that light things are put in (in `matchHasPseudoClass`, at any scene): that one is done again in a new page.
 */
async function lanes(dev, lang, todo, each, calm = false) {
  const again = new Map()
  const open = () => page(dev, lang, calm)
  await Promise.all([1, 2, 3, 4].map(async () => {
    let v = await open()
    for (let x; (x = todo.shift()); )
      try {
        await each(v, x)
      } catch (e) {
        const n = (again.get(x) ?? 0) + 1
        if (process.env.ENGINE !== "webkit" || n > 2 || !GONE.test(e.message)) throw e
        again.set(x, n)
        todo.push(x)
        v = await open()
      }
  }))
}
/** Opens a scene as it is with nobody having pressed anything. */
async function opens(v, scene, lang) {
  await v.go(`/?scene=${scene}&lang=${lang}`)
  await v.page.locator(".wide, .phone").first().waitFor()
  // The form for a new session stands before its models are pressed open.
  await v.page.waitForTimeout(/new-model/.test(scene) ? 1800 : 600)
  // What is looked for in a chat is gone to once it is found.
  if (!(await v.page.locator(".seekbar").count())) return
  await v.page.waitForFunction(() => document.querySelector(".seekbar [role=status]").textContent)
  await v.page.waitForTimeout(500)
}

/** Every scene, light and dark. */
async function every(part, dev, lang) {
  const found = new Map(), todo = [...SCENES]
  await step(`${SCENES.length} scenes, light and dark`, undefined, async () => {
    await lanes(dev, lang, todo, async (v, scene) => {
      await v.page.emulateMedia({ colorScheme: "light" })
      await opens(v, scene, lang)
      await look(v.page, found, scene)
      await v.page.emulateMedia({ colorScheme: "dark" })
      await v.page.waitForTimeout(50)
      await look(v.page, found, `${scene} (dark)`)
    })
    tell(part, found, SCENES.length * 2)
  })
}

/**
 * In the page: what is wrong with how the thing with the focus is seen, now that the Tab key came to it. What scrolls takes it in
 * by itself, but knows nothing of what fades at its ends, nor of a ring round what it takes in. Nothing when it has been here before.
 */
const at = (again) => {
  const e = document.activeElement, had = (window.had ??= new Set())
  if (!e || e === document.body || (!again && had.has(e))) return
  had.add(e)
  const css = (x) => getComputedStyle(x), kind = (x) => x.tagName.toLowerCase() + [...x.classList].filter((k) => !/^(is-|has-|state-layer|focus-ring)/.test(k)).slice(0, 2).map((k) => `.${k}`).join("")
  const out = [], say = (what, by, n) => out.push([kind(e), by && kind(by), what, `${Math.round(n * 10) / 10}`]), text = (e.getAttribute("aria-label") ?? e.textContent).trim().slice(0, 12)
  const over = []
  for (let p = e.parentElement; p; p = p.parentElement) over.push(p)
  const lit = [e, ...e.querySelectorAll("*"), ...over].find((x) => css(x).outlineStyle === "solid" && parseFloat(css(x).outlineWidth) >= 1)
  if (!lit) return say(css(e).outlineStyle === "auto" ? "the browser's own ring" : "no ring", e, 0), { text, out }
  const b = lit.getBoundingClientRect(), c = css(lit), round = Math.max(0, parseFloat(c.outlineWidth) + parseFloat(c.outlineOffset)), r = [b.left - round, b.top - round, b.right + round, b.bottom + round]
  const past = (p, box) =>
    ["left", "top", "right", "bottom"].forEach((side, i) => {
      const n = i > 1 ? r[i] - box[i] : box[i] - r[i]
      if (n > 0.75) say(`cut ${side}`, p, n)
    })
  let free = c.position
  for (let p = lit.parentElement; p; p = p.parentElement) {
    const s = css(p), q = p.getBoundingClientRect(), trim = s.clipPath.match(/^inset\(([-\d.px ]+)\)$/)?.[1].split(" ").map(parseFloat)
    // This cuts all there is in it, wherever it hangs.
    if (trim) past(p, [q.left + (trim[3] ?? trim[1] ?? trim[0]), q.top + trim[0], q.right - (trim[1] ?? trim[0]), q.bottom - (trim[2] ?? trim[0])])
    if (free === "fixed") continue
    if (free === "absolute" && s.position === "static" && s.transform === "none") continue
    if (s.position !== "static") free = s.position
    if (s.overflowX === "visible" && s.overflowY === "visible") continue
    const m = s.overflowX === "clip" ? parseFloat(s.overflowClipMargin?.match(/[\d.]+px/)?.[0] ?? 0) : 0, left = q.left + p.clientLeft - m, top = q.top + p.clientTop - m
    const box = [left, top, left + p.clientWidth + 2 * m, top + p.clientHeight + 2 * m]
    past(p, box)
    // Half into what fades it is still seen.
    const fade = /90deg/.test(s.maskImage) ? 0 : parseFloat(s.maskImage.match(/calc\(100% - ([\d.]+)px\), rgba\(0, 0, 0, 0\)/)?.[1] ?? 0), low = r[3] - (box[3] - fade)
    if (fade && low > fade * 0.55) say("fades", p, low)
  }
  // The corners of a round one are not its own.
  for (const [x, y] of (/%/.test(c.borderRadius) || parseFloat(c.borderRadius) > 14 ? [0.5] : [0.2, 0.5, 0.8]).flatMap((f) => [[b.left + b.width * f, b.top + 1.5], [b.left + b.width * f, b.bottom - 1.5]])) {
    let top = document.elementFromPoint(x, y)
    // What it stands over is still seen through what has no colour of its own; a menu goes over what it was opened from.
    while (top && !top.contains(e) && /(, 0\)|transparent)$/.test(css(top).backgroundColor) && css(top).backgroundImage === "none" && !/^(IMG|VIDEO|CANVAS)$/.test(top.tagName)) top = top.parentElement
    if (top && !top.contains(e) && !e.contains(top) && !lit.contains(top) && !top.closest(".menu, .down") && !out.some((o) => o[2] === "covered")) say("covered", top, 0)
  }
  return { text, out }
}
/** With the Tab key through all there is at every scene, and back again. Safari goes to keys only with Alt. */
async function tabs(part, dev, lang) {
  const found = new Map(), todo = [...SCENES]
  let n = 0
  await step("where the Tab key goes, forth and back", undefined, async () => {
    await lanes(dev, lang, todo, async (v, scene) => {
      const p = v.page
      await opens(v, scene, lang)
      await calm(p)
      for (const key of ["Tab", "Shift+Tab"].map((k) => (process.env.ENGINE === "webkit" ? `Alt+${k}` : k))) {
        await p.evaluate(() => (window.had = new Set()))
        for (let i = 0; i < 200; i++) {
          await p.keyboard.press(key)
          let it = await p.evaluate(at, false)
          if (!it) break
          n++
          // What was said before may have come in above it: once it has, it stands where it did.
          if (it.out.length) await p.waitForTimeout(400).then(async () => (it = (await p.evaluate(at, true)) ?? it))
          for (const o of it.out) {
            const k = ["tab", ...o].join("\t")
            if (!FINE.some((x) => x.test(k))) found.set(k, (found.get(k) ?? new Set()).add(`${scene} “${it.text}”`))
          }
        }
      }
    }, true)
    tell(part, found, n)
  })
}

/**
 * What goes along with the pointer (my groups down the side, the channels of a group in its settings), the first and the last
 * of them held; and my groups by the arrow keys from end to end, where there are more than there is room for.
 */
async function held(part) {
  const found = new Map()
  let n = 0
  await step("what is dragged, and the ends of my groups", undefined, async () => {
    // The mouse of Firefox is dead to what is dragged where there is touch.
    for (const [dev, scene, row, low] of [["wide", "main", ".rail-g", 400], ["phone", "group", ".rail-g", 400], ["wide", "set-hash", ".grip"], ["phone", "set-hash", ".grip"]]) {
      const { page: p, ...v } = await page(dev, "zh", true, process.env.ENGINE === "firefox" && { touch: false }), all = p.locator(row)
      await opens({ page: p, ...v }, scene, "zh")
      if (low) {
        await p.setViewportSize({ width: DEVS[dev].w, height: low })
        for (const key of ["ArrowUp", "ArrowDown"]) {
          await all.first().focus()
          for (let i = 0; i < (await all.count()); i++) {
            await p.keyboard.press(key)
            n++
            for (const o of (await p.evaluate(at, true)).out) found.set(["tab", ...o].join("\t"), new Set([`${dev} ${scene} ${key}`]))
          }
        }
        await p.setViewportSize({ width: DEVS[dev].w, height: DEVS[dev].h })
      }
      for (const dark of [false, true]) {
        await p.emulateMedia({ colorScheme: dark ? "dark" : "light" })
        for (const one of [all.first(), all.last()]) {
          const b = await one.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2
          await p.mouse.move(x, y)
          await p.mouse.down()
          await p.mouse.move(x, y + 12, { steps: 3 })
          await p.locator("[data-lift=up]").waitFor()
          n++
          await look(p, found, `${dev} ${scene} held${dark ? " (dark)" : ""}`)
          await p.keyboard.press("Escape")
          await p.mouse.up()
          await p.locator("[data-lift]").waitFor({ state: "detached" })
        }
      }
    }
    tell(part, found, n)
  })
}

/** In the page: what can be pressed in what is on top, each as `[what it is, what it is called]`. With `press`, marks the one that is that. */
const keys = (press) => {
  const top = [...document.querySelectorAll("[aria-modal=true]")].at(-1) ?? document, kind = (e) => [...e.classList].filter((k) => !/^(is-|has-|state-layer|focus-ring)/.test(k)).slice(0, 2).join(".")
  const all = []
  for (const e of top.querySelectorAll("button:not(:disabled), summary, [role=button], [role=option], [aria-haspopup]")) {
    const b = e.getBoundingClientRect()
    if (e.closest("[inert]") || !b.width || !b.height || b.right < 0 || b.left > innerWidth || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    let up = e.parentElement
    while (up && !kind(up)) up = up.parentElement
    const it = [`${up ? kind(up) : ""} > ${kind(e) || e.tagName}`, (e.getAttribute("aria-label") ?? e.textContent).trim().replace(/\d+/g, "0").slice(0, 24)]
    if (press && it.join() === press.join()) return document.querySelector("[data-next]")?.removeAttribute("data-next"), e.setAttribute("data-next", ""), true
    all.push(it)
  }
  return press ? false : all
}
/**
 * What a press on anything opens: everything at every scene, and everything in what that opened, once each. Of the same kind,
 * as the rows of a list are, `EACH` are enough; with ALL=1 so many at every scene, which takes long. Escape takes the page back; where it doesn't, the scene is opened again.
 * Safari's engine gives up the page when what has just opened is lit (see `lanes`): there it is only opened.
 */
const EACH = 3, DEEP = 3
async function pressed(part, dev, lang) {
  const found = new Map(), all = [new Set(), new Map()], todo = [...SCENES]
  let n = 0
  await step("what opens at a press, and what opens in that", undefined, async () => {
    await lanes(dev, lang, todo, async (v, scene) => {
      const [had, of] = process.env.ALL ? [new Set(), new Map()] : all, p = v.page, is = () => p.evaluate(keys, null).then((l) => `${p.url()} ${l.join("|")}`)
      const press = async (it) => {
        if (!(await p.evaluate(keys, it))) return false
        await p.locator("[data-next]").click({ timeout: 700 }).catch(() => p.evaluate(() => document.querySelector("[data-next]")?.click()))
        await p.waitForTimeout(80)
        return await calm(p).then(() => true)
      }
      const enter = async (path) => {
        await opens(v, scene, lang)
        await calm(p)
        for (const it of path) await press(it)
      }
      const walk = async (path) => {
        const mine = (await p.evaluate(keys, null)).filter((it) => !had.has(it.join()) && (of.get(it[0]) ?? 0) < EACH && (had.add(it.join()), of.set(it[0], (of.get(it[0]) ?? 0) + 1)))
        const was = await is()
        for (const it of mine) {
          const at = [...path, it], says = [scene, ...at.map((x) => x[1])].join(" → ")
          try {
            if (!(await press(it))) continue
            if ((await is()) !== was) {
              n++
              if (process.env.ENGINE !== "webkit") await look(p, found, says)
              if (at.length < DEEP) await walk(at)
              await p.keyboard.press("Escape")
              await p.waitForTimeout(80)
              await calm(p)
            }
            if ((await is()) !== was) await enter(path)
          } catch (e) {
            // The page was given up, not the key: `lanes` opens the scene anew, and this one is pressed then.
            if (GONE.test(e.message)) throw (had.delete(it.join()), e)
            found.set(`couldn't\t${e.message.split("\n")[0].slice(0, 160)}`, new Set([says]))
            await enter(path)
          }
        }
      }
      await enter([])
      await walk([])
    }, true)
    tell(part, found, n)
  })
}

/** In the page: each bubble as it was fitted and as wide as it may get, with where in a word its lines end and whose name shows in part. */
const fitted = () =>
  [...document.querySelectorAll(".m-line > .bubble")].map((el) => {
    const look = () => {
      const cut = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), r = document.createRange()
      for (let t; (t = walk.nextNode()); ) {
        if (t.parentElement.closest("time, .who")) continue
        for (let i = 0, y; i < t.data.length; i++) {
          r.setStart(t, i)
          r.setEnd(t, i + 1)
          const b = [...r.getClientRects()].at(-1)
          if (!b?.width) continue
          if (y !== undefined && b.top > y + 4 && /[\w.]{2}/.test(t.data.slice(i - 1, i + 1))) cut.push(`${t.data.slice(Math.max(0, i - 8), i)}|${t.data.slice(i, i + 6)}`)
          y = b.top
        }
      }
      return { cut, names: [...el.querySelectorAll(".quote > b, .who > *")].filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.textContent), tall: el.offsetHeight, wide: el.offsetWidth }
    }
    const now = look(), { width } = el.style
    el.style.width = ""
    const free = look()
    el.style.width = width
    return { now, free, out: [...el.querySelectorAll("*")].some((x) => x.getBoundingClientRect().right > el.getBoundingClientRect().right + 1) }
  })
async function words() {
  await step("no word is cut that fits on a line, no name that fits is shown in part, and it takes no more lines", undefined, async () => {
    const { page: p, ...v } = await page("wide", "zh", true), wrong = []
    await opens({ page: p, ...v }, "bare-words", "zh")
    await p.evaluate(() => {
      const names = [...document.querySelectorAll(".bubble .quote > b")]
      for (const [i, name] of ["支付网关回调补发与对账差异", "支付网关回调补发与对账差异排查以及退款重试的完整记录"].entries()) names.at(i - 2).firstChild.data = name
      document.head.append(Object.assign(document.createElement("style"), { id: "as" }))
    })
    let w = DEVS.wide.w, n = 0
    for (const size of [15, 18, 20])
      for (const most of [260, 300, 560]) {
        await p.evaluate(([a, b]) => (document.getElementById("as").textContent = `.m .bubble, .m .bubble * { font-size: ${a}px !important } .m .bubble { max-width: ${b}px !important }`), [size, most])
        // Of another width, the chat fits them anew.
        await p.setViewportSize({ width: (w -= 8), height: DEVS.wide.h })
        await p.waitForTimeout(250)
        for (const { now, free, out } of await p.evaluate(fitted)) {
          n += now.wide < free.wide
          if (now.cut.length > free.cut.length || now.names.length > free.names.length || now.tall !== free.tall || now.wide > most || out) wrong.push(`${size} px, ${most} wide: ${now.wide} of ${free.wide}, ${now.tall} high, not ${free.tall}${out ? ", something sticks out" : ""}: ${[...now.cut, ...now.names].join(", ")}`)
        }
      }
    if (wrong.length || n < 20) throw new Error(`${n} were narrowed, ${wrong.length} of them wrong: ${wrong.join("; ")}`)
  })
}

await run({
  words,
  wide: () => every("wide", "wide", "zh"),
  "wide-en": () => every("wide-en", "wide", "en"),
  phone: () => every("phone", "phone", "zh"),
  "phone-en": () => every("phone-en", "phone", "en"),
  "wide-tabs": () => tabs("wide-tabs", "wide", "zh"),
  "phone-tabs": () => tabs("phone-tabs", "phone", "zh"),
  held: () => held("held"),
  "wide-pressed": () => pressed("wide-pressed", "wide", "zh"),
  "phone-pressed": () => pressed("phone-pressed", "phone", "zh"),
})
