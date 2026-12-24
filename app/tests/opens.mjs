// 别人写的链接开不开、去的地方和写的是不是一回事：src/lib/opens.ts。前两组样本和桌面端 crates/client/src/seen.rs 的一样。
//   node --test tests/opens.mjs
import assert from "node:assert/strict"
import { registerHooks } from "node:module"
import { test } from "node:test"

registerHooks({ resolve: (spec, ctx, next) => next(/^\.\/[\w-]+$/.test(spec) ? `${spec}.ts` : spec, ctx) })
const { address, elsewhere, inviteIn, opens } = await import("../src/lib/opens.ts")

test("only web pages, mail and a group's invite open", () => {
  for (const x of ["https://imbo.dev/a", "http://localhost:3000", "HTTPS://IMBO.DEV", "mailto:a@imbo.chat", "imbo://i/k3Jd-9"]) assert.ok(opens(x), x)
  for (const x of ["", "#top", "/etc", "https://", "file:///etc/passwd", "javascript:alert(1)", "java\nscript:alert(1)", "data:text/html,x", "smb://host/x", "ssh://host", "x-apple.systempreferences:", "vscode://file/x", "imbo://x/1", "imbo://i/", "imbo://i/a/b", "mailto:", "\u202ehttps://imbo.chat", "blob:https://imbo.dev/1", "tel:110"])
    assert.equal(opens(x), undefined, JSON.stringify(x))
  assert.equal(inviteIn(opens("imbo://i/k3Jd-9")), "k3Jd-9")
  assert.equal(inviteIn(opens("https://imbo.dev/i/k3Jd-9")), undefined)
})

test("the address of a link that says something else", () => {
  for (const [said, href, at] of [
    ["https://imbo.chat/", "https://imbo.chat"],
    ["imbo.chat", "https://imbo.chat"],
    ["a@imbo.chat", "mailto:a@imbo.chat"],
    ["https://a.com/中文", "https://a.com/%E4%B8%AD%E6%96%87"],
    ["看文档", "https://imbo.chat/docs", "https://imbo.chat/docs"],
    ["写信", "mailto:a@imbo.chat?subject=x", "a@imbo.chat"],
    ["进群", "imbo://i/k3Jd", "imbo://i/k3Jd"],
    ["https://\u0430pple.com/", "https://\u0430pple.com/", "https://xn--pple-43d.com"],
    ["https://imbo.chat@evil.example/a", "https://imbo.chat@evil.example/a", "https://evil.example/a"],
  ])
    assert.equal(address(said, opens(href)), at, said)
  assert.equal(address("x", opens(`https://imbo.chat/${"a".repeat(400)}`)).length, 301)
})

test("words that read as one address and open another are followed by the real one", () => {
  for (const [said, href, at] of [
    ["https://imbo.dev", "https://evil.example/login", "evil.example/login"],
    ["imbo.dev", "https://evil.example/login", "evil.example/login"],
    ["www.imbo.dev", "https://evil.example", "evil.example"],
    ["点 imbo.dev 登录", "https://evil.example", "evil.example"],
    ["（https://imbo.dev）", "https://evil.example", "evil.example"],
    ["https://imbo.dev", "https://imbo.dev.evil.example/", "imbo.dev.evil.example"],
    ["https://imbo.dev/a", "https://imbo.dev/b", "imbo.dev/b"],
    ["imbo.dev", "https://imbo.dev@evil.example/", "evil.example"],
    ["https://\u0430pple.com", "https://\u0430pple.com", "xn--pple-43d.com"],
    ["\u0430pple.com", "https://xn--pple-43d.com", "xn--pple-43d.com"],
    ["https://imbo.dev\u202e", "https://evil.example", "evil.example"],
    ["ops@imbo.dev", "mailto:ops@evil.example", "ops@evil.example"],
    ["https://imbo.dev", "mailto:ops@evil.example", "ops@evil.example"],
    ["https://imbo.dev/i/abc", "imbo://i/xyz", "imbo://i/xyz"],
    ["bun.sh", "https://evil.example", "evil.example"],
    ["https://imbo.dev", `https://evil.example/${"a".repeat(100)}`, `evil.example/${"a".repeat(47)}…`],
  ])
    assert.equal(elsewhere(said, opens(href)), at, said)
})

test("and the others are left as they are", () => {
  for (const [said, href] of [
    ["看文档", "https://imbo.dev/docs"],
    ["https://imbo.dev/", "https://imbo.dev"],
    ["imbo.dev", "https://www.imbo.dev"],
    ["github.com", "https://github.com/imbo-dev/imbo/pull/3"],
    ["github.com/imbo-dev/im…", "https://github.com/imbo-dev/imbo/pull/3"],
    ["https://en.wikipedia.org/wiki/Foo_(bar)", "https://en.wikipedia.org/wiki/Foo_(bar)"],
    ["ops@imbo.dev", "mailto:ops@imbo.dev?subject=x"],
    ["README.md", "https://github.com/imbo-dev/imbo/blob/main/README.md"],
    ["src/lib/opens.ts", "https://github.com/imbo-dev/imbo"],
    ["Next.js", "https://nextjs.org"],
    ["v2.0.1", "https://github.com/imbo-dev/imbo/releases"],
    ["main.rs:42", "https://github.com/imbo-dev/imbo/blob/main/src/main.rs#L42"],
    ["等 3.5 秒。", "https://imbo.dev"],
  ])
    assert.equal(elsewhere(said, opens(href)), undefined, said)
})
