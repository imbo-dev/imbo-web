import type { World } from "./world"

// Everything someone else writes, fed its worst (`&hostile`): characters that change which way the rest reads or
// can't be seen at all, numbers out of range, links that aren't web addresses. What the server lets through is in
// imbo-proto/src/text.rs; here it is only about what the page makes of it.

/** Right-to-left override: what follows it reads backwards, to the end of the line. */
const RTL = "\u202E"
/** An isolate left open: same, and it also swallows what comes after the text it is in. */
const OPEN = "\u2066"
/** Zero-width space, non-joiner, joiner, no-break space. */
const BLANK = "\u200B\u200C\u200D\uFEFF"
/** 300 marks on one letter: they draw over whatever is above and below. */
const PILE = `a${"\u0351\u0362\u0489".repeat(100)}`
/** The same on every letter that is said, right under who says it: marks that go up highest, some with a joiner after every fourth. */
const PILES = [..."两点开始灰度，各自盯住自己那块"].map((c, i) => c + `${"\u06DA\u1CD0\u0301\u0951".charAt(i % 4).repeat(4)}${i % 2 ? "\u2060" : ""}`.repeat(75)).join("")

export const SAMPLES = {
  /** Reads as `照片jpg.exe`. */
  file: `照片${RTL}exe.gpj`,
  /** A picture, by its name as it really ends; it reads as `照片gnp.exe`. */
  picture: `照片${RTL}exe.png`,
  /** Reads as `rm -rf ~/code`, runs `echo hello world`. */
  command: `echo hello world${RTL} edoc/~ fr- mr`,
  /** Escape sequences a terminal acts on: wipe the line, a link, write to the clipboard. */
  escapes: "echo hi\u001B[2K\rYou allowed it\u001B]8;;http://evil.example\u0007ok\u0007\u001B]52;c;aGk=\u0007",
  rtlName: `${RTL}林晚`,
  openName: `${OPEN}周牧`,
  blank: BLANK.repeat(8),
  gapName: "周\u200B牧",
  pile: PILE,
  piles: PILES,
  js: "javascript:alert(document.domain)",
  data: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
  local: "file:///etc/passwd",
  app: "imbo://dev/local",
  /** `app` with a Cyrillic а. */
  look: "https://аpp.imbo.dev/i/7Qk2mX4p",
}
/** Links that open nothing, then ones whose words are another address, then ones that are what they say. */
const LINKS = [
  ...[SAMPLES.js, SAMPLES.data, SAMPLES.local, SAMPLES.app].map((x) => `[打开](${x})`),
  "[https://app.imbo.dev/login](https://app.imbo.dev.evil.example/login)",
  "[ops@imbo.dev](mailto:ops@evil.example)",
  `<${SAMPLES.look}>`,
  "https://imbo.dev@evil.example/a",
  "[看文档](https://imbo.dev/docs)",
  "[进群](imbo://i/7Qk2mX4p)",
  "[写信](mailto:ops@imbo.dev)",
].join("\n")

/** Feeds every field someone else writes its worst. */
export function hostile(w: World) {
  // Names, titles and the computer a session is on, wherever they are written.
  const names = [SAMPLES.rtlName, SAMPLES.openName, SAMPLES.blank, SAMPLES.pile]
  const seen = new Set<object>()
  let n = 0
  const walk = (x: unknown) => {
    if (!x || typeof x !== "object" || seen.has(x)) return
    seen.add(x)
    for (const [k, v] of Object.entries(x)) {
      if (typeof v !== "string") walk(v)
      else if (["name", "title", "device_name", "from_name"].includes(k)) (x as Record<string, unknown>)[k] = names[n++ % names.length]
    }
  }
  const named = w.messages.flatMap((m) => m.mentions.map((x) => ({ m, x, was: x.name })))
  walk(w)
  // Whom a message names is still named in its words, by a name that isn't all to be seen.
  for (const { m, x, was } of named) if (was) (m.body = m.body.replaceAll(`@${was}`, `@${SAMPLES.gapName}`)), (x.name = SAMPLES.gapName)

  // The card that asks to allow a command, and the files it would change.
  for (const a of w.asks) {
    if (a.content.command) a.content.command = `${SAMPLES.command}\n${SAMPLES.escapes}`
    for (const f of a.content.files ?? []) f.path = `src/${SAMPLES.file}`
    if (a.content.text) a.content.text = `${OPEN}${a.content.text}`
    // 15,000 characters of why it wants to, which would push the command and the keys off the screen.
    a.content.why = `先说清楚为什么要跑这条命令，${"它只看不改，不会动你的文件，跑完会把结果贴回来。".repeat(600)}`
  }
  for (const j of w.jobs) {
    if (j.content.command) j.content.command = SAMPLES.command
    // The same 15,000 characters on a job's card: what it asks, and what the job itself is.
    if (j.content.question) j.content.question = `${RTL}${j.content.question}${"它只看不改，跑完会把结果贴回来。".repeat(700)}`
    if (j.content.task) j.content.task = `${OPEN}${j.content.task}`
    if (j.content.note) j.content.note = `${RTL}${j.content.note}${"。再说一遍".repeat(2000)}`
  }

  // Attachments, links and numbers in what was said.
  for (const m of w.messages) {
    for (const f of m.files) {
      // A picture keeps an ending that is one, so that what it says of its size is what decides whether it is drawn.
      f.name = f.width ? SAMPLES.picture : SAMPLES.file
      f.size = -1
      if (f.width) (f.width = 30_000), (f.height = 30_000)
    }
    if (m.body.includes("http") || m.body.startsWith("账单回调已经暂停")) m.body = LINKS
    if (m.body.startsWith("两点开始灰度")) m.body = PILES
  }
  // 200 attachments on one message, sent in 1970, their sizes out of range.
  const one = w.messages.find((m) => m.files.length)
  if (one) {
    const f = one.files[0]!
    one.files = Array.from({ length: 200 }, (_, i) => ({ ...f, id: `h${i}`, name: `${i}-${SAMPLES.file}`, size: i % 2 ? -1 : 9e15 }))
    one.created_at = new Date(0).toISOString()
  }
}
