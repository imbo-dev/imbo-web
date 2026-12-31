---
title: Start a session from your phone
nav: Start from your phone
tab: Start Claude Code or Codex from your phone — Imbo
description: Enable mobile session starts on your computer, then choose a task, tool, and folder on your phone. Pick up the same session back at your desk.
updated: 2026-12-31
---

Before you leave, enable mobile session starts on your computer and keep it awake and online.

## 1. Enable starts on the computer

Turn on **Allow mobile session starts** during setup or later under **Settings** → **Computers**. You can enable it only on the computer that will run the session.

![The first switch in local settings allows mobile session starts and is off here](shot:prefs)

You can also open a terminal on that computer and run this outside any agent session.

```sh
imbo spawn on
```

## 2. Describe the task on your phone

Sign in with the same account, tap **+** in the middle of the bottom bar, and choose **New session**. Under **Task description**, say what to check and whether to make changes. Try “Find out why the export hangs after 40,000 rows. Don’t change anything yet.”

## 3. Choose where to run the session

Choose a **Tool**, **Computer**, and **Folder**. Check the path and approval status, shown here as **Approval required**. You can also pick the **Model** and **Effort** here. Tap **Start**.

![Claude Code starts in storefront on a MacBook Pro, replies on the phone, and reads the export code](shot:spawn)

The session runs on the selected computer and the conversation opens on your phone. You can pick up the same session back at your desk. If closing the lid put your computer to sleep, wake it and try again.

## What if I’ve never used the folder before?

Tap **Choose another**, select the folder, and start the session. The first time you use a folder, the request waits for approval on that computer. In a terminal there, list pending requests and check the tool, path, and task.

```sh
imbo spawn
```

If there’s just one request and it looks right, approve it.

```sh
imbo spawn allow
```

If several are waiting, add a space after the command and enter the request number. The first few characters are enough if they identify just one request.

## How do I change the model later?

Open the session, tap the line with the model under its title, and choose a **Model** and **Effort**. In the desktop app, it’s below the message box. If the session is busy, your choice applies after the current turn.

Only this session changes. After you switch models, the next message rereads the whole chat and uses more.

## Which tools can I start from my phone?

- Claude Code 2.1.248 or later
- Codex 0.156.0 or later
- opencode 2.1 or later
- Antigravity CLI 1.6 or later with [Herdr Core](https://herdr.dev/core) installed on the computer
