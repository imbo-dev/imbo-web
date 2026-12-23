// The still pictures that stand in for the two characters until they are drawn, and where they can't be (src/sign/cast.tsx):
// every expression as it looks standing still, drawn by the code the pages use. Again after a change to src/sign/gl, with
// the dev server up:
//   PLAYWRIGHT=<playwright's index.mjs> node scripts/stills.mjs [http://localhost:5190]
import fs from "node:fs"

const { chromium } = await import(process.env.PLAYWRIGHT ?? "playwright")
const base = process.argv[2] ?? "http://localhost:5190"
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
let pics
try {
  const page = await browser.newPage({ deviceScaleFactor: 2, reducedMotion: "reduce" })
  // An empty page at the same address: the app itself isn't started.
  await page.route(`${base}/stills`, (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" }))
  // Here the processor may draw, which the pages leave to a graphics card.
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, o) {
      return get.call(this, kind, { ...o, failIfMajorPerformanceCaveat: false })
    }
  })
  await page.goto(`${base}/stills`)
  pics = await page.evaluate(async () => {
    const { act } = await import("/src/sign/gl/act.ts"), { FACES } = await import("/src/sign/gl/faces.ts")
    const R = 90, all = []
    for (const face of Object.keys(FACES))
      for (const dark of [0, 1]) {
        const canvas = document.body.appendChild(document.createElement("canvas")), at = (x) => ({ x, y: R * 2, r: R, face })
        canvas.style.cssText = `display: block; width: ${R * 8}px; height: ${R * 4}px`
        let drop
        // What is drawn can only be read in the frame that drew it.
        const url = await new Promise((done, fail) => {
          drop = act(canvas, () => ({ w: at(R * 2), k: at(R * 6) }), () => dark, () => done(canvas.toDataURL("image/webp", 0.86)))
          if (!drop) fail(new Error("no WebGL2 in this browser"))
        })
        drop()
        canvas.remove()
        all.push([`${face}${dark ? "-dark" : ""}.webp`, url])
      }
    return all
  })
} finally {
  await browser.close()
}
const to = new URL("../src/sign/stills/", import.meta.url)
fs.mkdirSync(to, { recursive: true })
for (const [name, url] of pics) {
  const data = Buffer.from(url.split(",")[1], "base64")
  fs.writeFileSync(new URL(name, to), data)
  console.log(name, data.length)
}
