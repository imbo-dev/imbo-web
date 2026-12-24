// 消息正文读成 Markdown：引用、列表、加粗套得再深也读得完，读出来的不超过 10 层，多出来的照原文留着：src/lib/markdown.ts。
//   node --test tests/markdown.mjs
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { registerHooks } from "node:module"
import { test } from "node:test"
import { Lexer, Tokenizer } from "marked"
import ts from "typescript"

registerHooks({
  resolve: (spec, ctx, next) => next(/^\.\/\w+$/.test(spec) ? `${spec}.ts` : spec, ctx),
  load(url, ctx, next) {
    if (!/\/src\/lib\/\w+\.ts$/.test(url)) return next(url, ctx)
    return { format: "module", source: ts.transpileModule(readFileSync(new URL(url), "utf8"), { compilerOptions: { module: "esnext", target: "esnext" } }).outputText, shortCircuit: true }
  },
})
const { asWritten, blocksOf, plain, quoted } = await import("../src/lib/markdown.ts"), { runsOf } = await import("../src/lib/highlight.ts")

const inside = (tokens) => tokens.flatMap((tk) => [...(tk.tokens ?? []), ...(tk.items ?? [])])
/** 套了几层：引用、列表、加粗、斜体、删除线，套在一起一共。 */
const NESTS = new Set(["blockquote", "list", "strong", "em", "del"])
function deepest(tokens) {
  let most = 0
  for (let layer = tokens.map((tk) => [tk, 0]); layer.length; ) {
    layer = layer.flatMap(([tk, n]) => {
      const now = n + (NESTS.has(tk.type) ? 1 : 0)
      most = Math.max(most, now)
      return inside([tk]).map((x) => [x, now])
    })
  }
  return most
}
const words = (tokens) => tokens.map((tk) => (inside([tk]).length ? words(inside([tk])) : tk.raw)).join("")

const make = (parts, times = 1) => parts.map(([how, what, n, m]) => (how === "重复" ? what.repeat(n > 40 ? Math.round(n * times) : n) : Array.from({ length: Math.round(m * Math.sqrt(times)) }, (_, i) => what.repeat(i) + n).join(""))).join("")
const samples = JSON.parse(readFileSync(new URL("marks.json", import.meta.url), "utf8"))
const spent = (go) => {
  const from = process.cpuUsage()
  go()
  return Math.round(process.cpuUsage(from).user / 1000)
}
/** 电脑忙的时候一次说不准：三次里最快的那次。 */
const fastest = (go) => Math.min(spent(go), spent(go), spent(go))
const { Reader } = await import("../src/lib/reader.ts")

test(`${samples.length} 种写法都读得完：不超过 10 层，每种不到 0.3 秒，字一个不少`, () => {
  for (const { name, parts } of samples) {
    const text = make(parts), blocks = new Reader().lex(text)
    assert.ok(deepest(blocks) <= 10, `${name}：${deepest(blocks)} 层`)
    const ms = fastest(() => new Reader().lex(text))
    assert.ok(ms < (text.length > 40_000 ? 900 : 300) || /反引号跟在|短横和围栏/.test(name), `${name}：${ms} 毫秒`)
    if (/^(引用|列表|星号|下划线|波浪|删除线|粗体|斜体|空格|超长|短)/.test(name)) assert.equal(words(blocks).match(/[a-z中粗]/g)?.length, text.match(/[a-z中粗]/g)?.length, `${name}：少了字`)
  }
})

test("同样的写法排到 1 MB，像附件里的 .md 那样，也读得完", () => {
  const slow = samples.map(({ name, parts }) => {
    const text = make(parts, 1_000_000 / make(parts).length).slice(0, 1_048_576)
    return [spent(() => new Reader().lex(text)), name]
  })
  assert.deepEqual(slow.filter(([ms]) => ms > 3000), [])
})

test("地址后面一长串括号，读得很快，也只去掉多出来的", () => {
  assert.ok(fastest(() => blocksOf("https://a" + ")".repeat(31_991) + Math.random())) < 100)
  for (const [text, url] of [["https://a.b/c_(d)).", "https://a.b/c_(d)"], ["https://a.b/(c", "https://a.b/(c"], ["https://a.b/[1])],", "https://a.b/[1]"], ["https://a.b?!", "https://a.b"]]) assert.equal(blocksOf(text)[0].tokens[0].href, url)
})

test("表格缺的格补得比字还多时不是表格，平常缺几格照样是", () => {
  assert.equal(blocksOf("|a".repeat(5000) + "\n" + "|-".repeat(5000) + "\n" + "|\n".repeat(6000))[0].type, "paragraph")
  assert.equal(blocksOf("|a|b|c|\n|-|-|-|\n|1|\n|2|3|")[0].type, "table")
})

// 消息最多 32000 字，每一种都套到那么长。
const MOST = 32_000
const nested = {
  引用: [">", "hi", ""],
  有空格的引用: ["> ", "hi", ""],
  列表: ["- ", "hi", ""],
  编号: ["1. ", "hi", ""],
  引用和列表交替: ["> - ", "hi", ""],
  加粗: ["*", "hi", "*"],
  删除线和斜体交替: ["~~a _b ", "hi", "_ ~~"],
}
for (const [name, [open, said, close]] of Object.entries(nested))
  test(`${name}套到 ${MOST} 字也读得完，最多 10 层，话还在`, () => {
    const n = Math.floor((MOST - said.length) / (open.length + close.length))
    const blocks = blocksOf(open.repeat(n) + said + close.repeat(n))
    assert.ok(deepest(blocks) <= 10, `${deepest(blocks)} 层`)
    assert.ok(words(blocks).includes(said), "最里面那句没了")
    plain(open.repeat(n) + said + close.repeat(n))
  })

test("引用、列表和加粗套在一起，一共算 10 层", () => {
  const bold = (n, said) => "*a ".repeat(n) + said + "*".repeat(n)
  const eight = blocksOf("> - ".repeat(4) + bold(5, "hi"))
  assert.equal(deepest(eight), 10)
  assert.ok(words(eight).includes("*a hi*"), "第 11 层没照原文写")
  assert.equal(deepest(blocksOf("> - ".repeat(4) + bold(2, "hi"))), 10)
  // 一格一格的表里也接着外面的数
  assert.equal(deepest(blocksOf("> - ".repeat(5) + "x\n" + "  ".repeat(5) + "\n\n| a |\n| - |\n| " + bold(12, "hi") + " |")), 10)
})

test("代码块里的 > 和 - 不算层数", () => {
  const code = "> ".repeat(40) + "- ".repeat(40) + "x"
  const [quote] = blocksOf("> ".repeat(10) + "```\n" + "> ".repeat(10) + code + "\n" + "> ".repeat(10) + "```")
  let tk = quote
  while (tk.type === "blockquote") tk = tk.tokens[0]
  assert.equal(tk.type, "code")
  assert.equal(tk.text, code)
})

test("一段里全是没收尾的记号，也不会读上几秒", () => {
  for (const open of ["**a *b ", "**a ", "_a ", "~~a ", "**a *b ** "]) {
    const from = performance.now()
    blocksOf(open.repeat(Math.floor(MOST / open.length)))
    // 没有上限时头一种要 5 秒
    assert.ok(performance.now() - from < 1000, `${JSON.stringify(open)} 读了 ${Math.round(performance.now() - from)} 毫秒`)
  }
})

test("很多下划线名字、没收尾的星号后面，加粗照样认", () => {
  const body = "read_the_row 2*3 *p ".repeat(200) + "**完**"
  assert.equal(blocksOf(body)[0].tokens.at(-1).type, "strong")
})

test("代码里的括号套几千层，照原样写，不上色", () => {
  for (const [lang, open] of [["js", "`${"], ["python", 'f"{'], ["swift", '"\\(']]) {
    const code = open.repeat(10_000)
    assert.equal(runsOf(code, lang).map((r) => r.text).join(""), code)
  }
})

test("10 层以内和原来读的一样", () => {
  const body = "> ".repeat(5) + "引用里的**粗*斜~~划~~体*字**\n\n" + Array.from({ length: 5 }, (_, i) => "  ".repeat(i) + `- 第 ${i + 1} 层`).join("\n") + "\n\n1. 一\n   - 二\n     > 三\n\n[链**接**](https://imbo.dev)"
  assert.deepEqual(JSON.parse(JSON.stringify(blocksOf(body))), JSON.parse(JSON.stringify(new Lexer({ gfm: true, breaks: true }).lex(body))))
})

test("第 10 层照画，第 11 层照原文写", () => {
  for (const mark of [">", "> "]) {
    const many = blocksOf(mark.repeat(5000) + "hi")
    assert.equal(deepest(many), 10)
    assert.equal(words(many).trim(), mark.repeat(4990) + "hi")
  }
  const ten = blocksOf("> ".repeat(10) + "hi")
  assert.equal(deepest(ten), 10)
  assert.equal(words(ten).trim(), "hi")
  const eleven = blocksOf("> ".repeat(11) + "hi")
  assert.equal(deepest(eleven), 10)
  assert.equal(words(eleven).trim(), "> hi")
})

test("marked 自己会抛错的写法：引用末尾是从 2 数起的列表，下一行没有 >", () => {
  for (const [body, start] of [["1. 步骤\n   > 2. 引用的第二条\n   接着说", 2], ["- 他说\n  > 2) 第二条\n  好", 2], ["- 他说\n  > -\n  好", ""]]) {
    assert.throws(() => new Lexer({ gfm: true, breaks: true }).lex(body))
    const [, quote] = blocksOf(body)[0].items[0].tokens
    assert.equal(quote.type, "blockquote")
    assert.equal(quote.tokens[0].type, "list")
    assert.equal(quote.tokens[0].start, start)
    assert.ok(/接着说|好/.test(words(blocksOf(body))))
    assert.ok(plain(body))
  }
})

test("**结论：** 后面直接跟字，合不上，写很多行也不当成坏消息", () => {
  const body = "**结论：**改完了，`make` 过，见 [说明](https://imbo.dev/a_b)。\n".repeat(600)
  assert.deepEqual(JSON.parse(JSON.stringify(new Reader().lex(body.slice(0, 7500)))), JSON.parse(JSON.stringify(new Lexer({ gfm: true, breaks: true }).lex(body.slice(0, 7500)))))
  assert.equal(blocksOf(body)[0].tokens.filter((x) => x.type === "link").length, 600)
})

test("不管读的时候因为什么抛错，整条照原文", () => {
  const list = Tokenizer.prototype.list
  Tokenizer.prototype.list = () => { throw new TypeError("raw") }
  try {
    assert.deepEqual(blocksOf("- 甲\n- 乙（抛错）").map((x) => [x.type, x.raw]), [["paragraph", "- 甲\n- 乙（抛错）"]])
    assert.equal(plain("- 甲\n- 乙（抛错）"), "- 甲 - 乙（抛错）")
  } finally {
    Tokenizer.prototype.list = list
  }
})

test("回复一段代码，引用里看得到代码：服务端给的一行没到收尾也一样，语言名不算", () => {
  const says = (preview, line) => assert.equal(quoted({ preview }), line)
  says("```ts a.ts // x const y = `k` ```", "a.ts // x const y = `k`")
  says("```ts a.ts // x const y =", "a.ts // x const y =")
  says("Try **this**: ```sh pnpm  test -- *.mjs", "Try this: pnpm test -- *.mjs")
  says("One ``` a * b * c ``` then *two*", "One a * b * c then two")
  says("See `a` and ```b```", "See a and b")
  says("half of **bold", "half of bold")
  assert.equal(quoted({ text: "```ts\nconst y\n```\nand" }), "const y and")
})

// 一个字上叠几百个附加符号，会盖住上面那行名字，看着像别人说的。量过哪些会叠高：WebKit 和 Chrome 里有 407 个，不只拉丁文那几段。
test("一个字最多叠 4 个附加符号，夹着看不见的字也不重新数", () => {
  const shown = (body) => blocksOf(body)[0].tokens.map((tk) => tk.text).join("")
  for (const mark of ["\u0301", "\u20DD", "\u06DA", "\u08F0", "\u0951", "\u1CD0", "\u302A", "\u{11D31}"]) {
    assert.equal(shown(`张${mark.repeat(300)}三`), `张${mark.repeat(4)}三`)
    for (const gap of ["\u200B", "\u2060", "\u034F", "\uFE0F", "\u{E0100}", "\u102D"]) {
      const seen = shown(`张${(mark.repeat(4) + gap).repeat(75)}三`)
      assert.equal(seen.split(mark).length - 1, 4, `夹着 U+${gap.codePointAt(0).toString(16)}`)
    }
  }
  const pile = "e" + "\u0301\u0323\u0489".repeat(100), few = "e\u0301\u0323\u0489\u0301"
  assert.equal(plain(`**${pile}**好`), `${few}好`)
  assert.equal(blocksOf(`\`\`\`\n${pile}\n\`\`\``)[0].text, few)
  // 太多了照原文写的那种也一样
  const long = "- a\n".repeat(5001) + pile
  assert.ok(shown(long).endsWith(few))
  assert.ok(asWritten(long))
})

test("平常的字一个不少：声调、注音、经文、表情、一个字带五六个符号的缅文和藏文", () => {
  for (const body of ["Việt Nam e\u0302\u0301", "ที่นี่", "בְּרֵאשִׁ֖ית", "ٱللَّهِ", "မြွှို့ မြွှို့", "ཧཱུྃ ཀྵྨླྺྃ", "👩🏽‍❤️‍👨🏻 1️⃣ 🏴\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}", "か゛き゚", "क्षि॒"]) assert.equal(blocksOf(body)[0].raw, body)
})
