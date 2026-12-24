// What nobody can see, written out (src/lib/visible.ts):
//
//     node --test tests/visible.mjs
//
// The samples are those of the server's imbo-proto/src/text.rs, one for one: what_cannot_be_seen_is_written_out and
// a_message_reads_the_way_it_was_written.
import assert from "node:assert/strict"
import { test } from "node:test"
import { readable, visible } from "../src/lib/visible.ts"

test("what cannot be seen is written out", () => {
  for (const [text, seen] of [
    ["rm -rf build\n\tmake", "rm -rf build\n\tmake"],
    ["echo \u202Ecod.sh", "echo ⟨U+202E⟩cod.sh"],
    ["a\u200Bb\uFEFF\u2066c\u{E0041}", "a⟨U+200B⟩b⟨U+FEFF⟩⟨U+2066⟩c⟨U+E0041⟩"],
    ["ls\r\x1b[2K\x9b", "ls⟨U+000D⟩⟨U+001B⟩[2K⟨U+009B⟩"],
    ["全角，é \u{1F468}\u200D\u{1F469}\u200D\u{1F467}", "全角，é \u{1F468}\u200D\u{1F469}\u200D\u{1F467}"],
    ["npm i lod\u200Dash", "npm i lod⟨U+200D⟩ash"],
    ["می\u200Cخواهم", "می\u200Cخواهم"],
    // England's flag, then the same tag letters without a flag in front and without the one that ends them.
    ["\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F} Ben", "\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F} Ben"],
    ["Ben\u{E0067}\u{E007F}", "Ben⟨U+E0067⟩⟨U+E007F⟩"],
    ["\u{1F3F4}\u{E0067}\u{E0062}", "\u{1F3F4}⟨U+E0067⟩⟨U+E0062⟩"],
  ])
    assert.equal(visible(text), seen)
})

test("a message reads the way it was written", () => {
  for (const [text, seen] of [
    ["两行\n第二行\tx", "两行\n第二行\tx"],
    ["windows\r\nline", "windows\nline"],
    ["ok\r\x1b[1A\x1b[2K#7 alice", "ok⟨U+000D⟩⟨U+001B⟩[1A⟨U+001B⟩[2K#7 alice"],
    ["exe\u202Egpj.", "exe⟨U+202E⟩gpj."],
    ["a\u2066b\u2069", "a⟨U+2066⟩b⟨U+2069⟩"],
    ["a\u200Bb\uFEFFc\u00ADd\u200Fe", "a\u200Bb\uFEFFc\u00ADd\u200Fe"],
    ["\u{1F468}\u200D\u{1F469}\u200D\u{1F467} شلوم", "\u{1F468}\u200D\u{1F469}\u200D\u{1F467} شلوم"],
  ])
    assert.equal(readable(text), seen)
})
