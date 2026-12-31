import openai from "@/brand/tools/openai.svg"
import { API } from "@/data/server"
import type { Key } from "@/i18n"
import dot from "./marks/dot.svg"
import duet from "./marks/duet.svg"
import grokBot from "./marks/grok-bot.png"

// The assistants that live in other clouds, one entry each: what it's called, where it's connected, in how many steps, what
// it's told and what is said while it's waited for. Every screen takes what sets them apart from here
// (prototype/parts/3-dot-homes.js).

export type Home = {
  /** What an agent of it has as its `tool`. */
  tool: string
  /** The last part of its own address, and of its page's here. */
  path: string
  /** What it is called, the program it is connected in, and whose it is. */
  mate: string
  app: string
  from: string
  /** The company that gets what is said to it, as its own privacy policy has it: Grok Bot's is Anysphere, not xAI. */
  by: string
  mark: string
  /** Connected on a web page: that page, the one where it is talked to, and the site's own logo. The others are connected in their own app. */
  web?: { page: string; chat: string; site: string }
  steps: 3 | 4
  /** Can't be told of a message; it looks by itself, once an hour at most. */
  slow?: boolean
  /** To connect it, what it is, how soon it answers, and whether one more can be connected. */
  link: Key
  what: Key
  pace: Key
  more: Key
  sub: Key
  /** Where in its app Imbo is added; `{url}` is pasted there. */
  add: Key
  /** The step where it is told to listen, the words for that, what is to be done besides, and what is said while and after. */
  tell: Key
  word: Key
  rule?: Key
  wait?: Key
  heard: Key
  miss?: [title: Key, why: Key]
  /** Once it is allowed: what these words are for. */
  after: Key
  hush: [Key, Key]
  /** Why it may not have read for so long, may be gone, and what goes when I disconnect it. */
  late: Key
  lost: Key
  cut: Key
  since: Key
}

export const HOMES: Home[] = [
  {
    tool: "dots",
    path: "dot",
    mate: "Dot",
    app: "ChatGPT",
    from: "ChatGPT",
    by: "OpenAI",
    mark: dot,
    web: { page: "https://chatgpt.com/plugins", chat: "https://chatgpt.com/", site: openai },
    steps: 3,
    link: "Connect Dot",
    what: "Your assistant in ChatGPT",
    pace: "In ChatGPT · Replies in about a minute",
    more: "Connected. Add another with a different account",
    sub: "ChatGPT · Cloud",
    add: "Open plugins and paste {url}",
    tell: "Tell Dot in ChatGPT",
    word: "Watch for new messages from Imbo and reply to me there.",
    wait: "Waiting for Dot",
    heard: "Dot replied",
    miss: ["Nothing from Dot yet", "Make sure it went to Dot, not another ChatGPT chat."],
    after: "Go back to ChatGPT and send this to Dot, so it receives what you write in Imbo.",
    hush: ["It remembers what you've told it in ChatGPT,", "and can ask your sessions for you."],
    late: "It may be busy, or waiting for your approval in ChatGPT.",
    lost: "It may have been told to stop in ChatGPT, or Imbo was removed there.",
    cut: "It will stop receiving your messages and can't ask your sessions. The chat history stays, and Dot in ChatGPT isn't affected.",
    since: "ChatGPT · Connected {when}",
  },
  {
    tool: "grok-bot",
    path: "grok",
    mate: "Grok Bot",
    app: "Grok Bot",
    from: "Grok",
    by: "Anysphere",
    mark: grokBot,
    steps: 4,
    link: "Connect Grok Bot",
    what: "Your assistant from Grok",
    pace: "From Grok · Replies in about 20 seconds",
    more: "Connected. Add another with a different account",
    sub: "Grok · Cloud",
    add: "Connect apps › Add a custom connector › Remote HTTPS, then paste {url}",
    tell: "Send to Grok Bot",
    word: "Create a webhook-triggered task. Each time it runs, read every unanswered Imbo message and reply to each one.",
    heard: "Task created",
    after: "Go back to Grok Bot and send it this. It will create a task that runs whenever you write.",
    hush: ["It can ask your sessions for you,", "and usually replies in about 20 seconds."],
    late: "It may be busy, or its task may have stopped.",
    lost: "Its task may have been deleted, or the Webhook key expired.",
    cut: "It will stop receiving your messages and can't ask your sessions. The chat history stays, and Grok Bot itself isn't affected.",
    since: "Grok · Connected {when}",
  },
  {
    tool: "claude-duet",
    path: "duet",
    mate: "Duet",
    app: "Duet",
    from: "Claude",
    by: "Anthropic",
    mark: duet,
    steps: 3,
    slow: true,
    link: "Connect Duet",
    what: "Your assistant from Claude",
    pace: "From Claude · Checks once an hour",
    more: "Connected. Add another with a different account",
    sub: "Claude · Checks once an hour",
    add: "Plugins › Connections › Discover › Add custom connector, then paste {url}",
    tell: "Send to Duet",
    word: "Check Imbo for messages now, then once an hour. Reply to each new message in its own chat.",
    rule: "It will suggest a rule. Accept it.",
    wait: "Waiting for Duet's first check, up to an hour. Accept the rule it suggests.",
    heard: "Checked",
    miss: ["{name} hasn't checked yet", "Make sure you sent this to Duet and accepted the rule it suggested."],
    after: "Go back to Duet and send it this. It will suggest a rule, and only replies on its own once you accept it.",
    hush: ["It checks messages once an hour,", "so it won't reply right away."],
    late: "Last checked at {time}, over an hour ago. Its rule may not be accepted, or it was turned off.",
    lost: "Its rule may not be accepted, or it was turned off.",
    cut: "It will stop receiving your messages and can't ask your sessions. The chat history stays, and Duet itself isn't affected.",
    since: "Claude · Connected {when}",
  },
]
/** One this version doesn't know counts for none. */
export const homeOf = (tool: string) => HOMES.find((h) => h.tool === tool)
/** The address to paste in its app, before the server gave one. */
export const addressOf = (h: Home) => `${API || location.origin}/mcp/${h.path}`
/** As it is shown. */
export const bare = (url: string) => url.replace(/^https?:\/\//, "")
