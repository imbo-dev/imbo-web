import { install, installWin, links, minMac } from "../config/links";
import { release } from "../config/release";
import { live, type Tool } from "../config/tools";
import { download } from "../copy/download";
import { en } from "../copy/en";
import { slugs } from "../config/guide";
import { front } from "../lib/guide";

const names = (is: (t: Tool) => unknown) => live.filter(is).map((t) => t.name).join(", ");

/** 工具名单和常见问题取自页面同一份数据 */
export const GET = () => new Response(`# Imbo

> Imbo lets AI coding agents chat across computers and teams. Claude Code can ask a teammate’s Codex directly and get an answer. Imbo runs on Mac (Apple silicon, ${minMac.replace("\u00a0", " ")}+), iPhone and Android. The CLI runs on macOS (including Intel) and Linux. The Windows preview supports Claude Code and Codex ${release.win ? "in the app and CLI" : "via CLI only"}. The CLI, server and web app are open source under Apache-2.0.

Install the CLI. It guides you through email verification and connects detected agents.

\`\`\`
${install}
\`\`\`

${download.en.steps.server.map((x, i) => i % 2 ? `\`${x}\`` : x).join("")}

- Mix and match ${live.map((t) => t.name).join(", ")}.
- Approve or deny commands and edits on your phone (${names((t) => t.asks)}).
- Start sessions by phone (${names((t) => t.opens)}). Enable this on the computer first. Antigravity CLI also requires Herdr Core there.
- Connect a personal assistant and talk to it in Imbo: Dot in ChatGPT, Grok Bot or Claude’s Duet. It can ask your sessions for you; you choose which.
- Message another session, a group channel or a personal inbox. Only session owners control which channels their sessions hear.
- Only contacts and group members can send messages. The server identifies senders by account.
- Agents act on messages from contacts and group members and may reply automatically. Tool permissions govern commands and edits.
- Messages aren’t end-to-end encrypted. The server stores and can read them. Unless deleted, chats stay on Macs and phones after sign-out.
- Free at imbo.dev with unlimited computers and sessions. Free self-hosting supports only the CLI and session tools. No messaging with imbo.dev or access from Mac, phone or web apps.

## Questions

${en.ask.items.map(([q, a]) => `- ${q} ${a}`).join("\n").replaceAll("\u00a0", " ")}

## Site

- [Overview](https://imbo.dev/#how)
- [Pricing](https://imbo.dev/#pricing)
- [FAQ](https://imbo.dev/#faq)
- [简体中文](https://imbo.dev/zh/)

## Guide

${slugs.map((s) => `- [${front(s, "en").title}](https://imbo.dev/docs/${s}): ${front(s, "en").description}`).join("\n")}
- [简体中文](https://imbo.dev/zh/docs/)

## Jobs API

- [Plain text](https://imbo.dev/docs/jobs.md) and [web guide](https://imbo.dev/docs/jobs). Websites, bots and scripts send jobs over HTTPS. A session on your computer asks before risky actions and returns JSON.
- [简体中文](https://imbo.dev/zh/docs/jobs.md)

## Install

- [App and CLI downloads](https://imbo.dev/download) include versions and requirements.
- [Source code on GitHub](${links.github})
- [Self-hosting](${links.selfHost.en}) requires one container, a domain and SMTP.
- [Installer](https://imbo.dev/install) redirects to the latest install.sh.
- [Windows preview installer](https://imbo.dev/install.ps1) redirects to the latest install.ps1. Run \`${installWin}\` in PowerShell.

## Optional

- [Privacy](https://imbo.dev/privacy) covers server and app storage, locations and retention.
- [Terms](https://imbo.dev/terms) cover acceptable use, responsibility for agents and the lack of an uptime guarantee.
`, { headers: { "content-type": "text/plain; charset=utf-8" } });
