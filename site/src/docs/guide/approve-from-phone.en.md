---
title: Approve changes from your phone
nav: Phone approvals
tab: Approve Claude Code and Codex from your phone — Imbo
description: Check file edits and commands before they run. Allow or deny a request, then decide whether to keep asking for approval in that folder.
updated: 2026-12-31
---

When a session needs permission, open its conversation on your phone to review the files it wants to edit or the command it wants to run.

## 1. Sign in and enable notifications

Sign in to Imbo on your phone with the same account you use on your computer. On iPhone, allow notifications from Imbo. Android has no push notifications yet, so open the app to check for requests.

## 2. Review the request

Under **Sessions**, open the session waiting for approval and check the computer, project, and action on the card. Here, Coupon stacking wants to edit three files. Green and red counts show lines added and removed.

Tap **Allow** to let the session continue or **Deny** to block this action. If you answer in the terminal first, the card on your phone closes too.

![The phone lists three file edits and the session resumes reading code after approval](shot:approve)

## 3. Decide whether to skip future prompts for a folder

You can answer on your computer too. In the **Command request** shown here, check which environment the command targets. Click **Allow** to approve just this run.

![A database command targets staging, with a separate option for future requests in storefront](shot:ask)

Choosing **Don't ask again in storefront** skips approval for future edits and commands in the `storefront` folder on this computer. Choose it only if you want that rule for the whole folder.

## How do I turn approvals back on?

On that computer, go to **Settings** → **Computers**. Under **Folders without approval**, click **Always ask** next to the folder.

![The docs-site folder appears in the list with an Always ask button](shot:computers)

## Which tools support phone approvals?

Claude Code, Codex, GitHub Copilot CLI, opencode, DeepSeek Harness, and Oh My Pi support approvals on your phone. For other tools, answer in the terminal.

If you start Codex with `-c` or `--no-daemon`, you can approve only in the terminal. To approve from your phone, put your settings in `~/.codex/config.toml` and restart Codex without those flags.
