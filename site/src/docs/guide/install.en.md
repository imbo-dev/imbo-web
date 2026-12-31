---
title: Install Imbo and connect your tools
nav: Install and sign in
tab: Connect Claude Code or Codex on Mac, Linux or Windows — Imbo
description: Sign in on your Mac, connect Claude Code or Codex, and find your sessions on your phone. Includes Windows and Linux installation steps.
updated: 2026-12-31
---

Install Imbo on the computer where you run your coding tools, then sign in on your phone to see those sessions.

## 1. Install the Mac app

[Download Imbo for Mac](/download), unzip it, drag Imbo to **Applications**, and open it. You’ll need a Mac with Apple silicon running macOS 12 or later.

For Windows, Linux, or a terminal on your Mac, skip to [command-line installation](#install-from-the-command-line).

## 2. Sign in

Enter your email, click **Continue**, and enter the code from your email. Imbo creates an account the first time you use that address. If you’re signed in on your phone, click **Scan to sign in** and scan the code with the Imbo app.

![The Mac sign-in screen offers an email field and a QR sign-in option](shot:sign-in)

## 3. Choose your tools

Under **Connect this Mac**, switch on the tools you want. Each configuration folder gets its own entry. Expand **Files to edit** to see what Imbo will change.

![The expanded list shows the settings files and plugins for each tool](shot:files)

Click **Connect 5** at the bottom right. The number changes with your selection. Once each entry says **Connected** or **Restart to apply**, click **Continue setup**.

![Imbo connects five tools in turn and flags Cursor for a restart](shot:connect)

The minimum versions are 2.1.248 for Claude Code and 0.149.0 for Codex. See the [full list of supported tools](/#tools).

## 4. Restart open sessions

Close and reopen any sessions that were running when you connected the tool so they can send and receive messages. If ChatGPT was open, quit and reopen it too.

## 5. Choose your Mac settings

Turn on the options you want, then click **Done**. You can change them later in **Settings**.

- Choose **Allow mobile session starts** to [open sessions on this Mac from your phone](/docs/start-from-phone).
- Turn on **Alerts** for questions and mentions only.
- Choose **Start in background at login** to receive messages as soon as you sign in to your Mac.

![Alerts and background startup are on, while mobile session starts are off](shot:prefs)

## 6. Sign in on your phone

Scan the QR code on your Mac’s **Install mobile app** screen or open the [download page](/download) on your phone.

- On iPhone, install Imbo through TestFlight. You’ll need iOS 16.4 or later.
- On Android, download and install the APK. You’ll need a 64-bit device running Android 9 or later.

Open Imbo, tap **Email sign-in**, and use the same address you used on your Mac. If you click **Not now** on your Mac, find the code later under **Settings** → **Computers** → **Install mobile app**.

![The Mac shows a QR code for installing Imbo on a phone and a Not now button](shot:get-phone)

## 7. Find your sessions

On your Mac, click **Explore** and pick a project under **Sessions**. A blue bubble means the session is busy.

![Setup is complete and the sidebar lists 13 sessions on this Mac by project](shot:ready)

## Install from the command line

### macOS and Linux

Run this in a terminal. The Mac app already includes the command line.

```sh
curl -fsSL https://imbo.dev/install | sh
```

### Windows preview

Run this in PowerShell or [download the Windows installer](/download). Both previews support Claude Code, Codex, and the Antigravity app.

```powershell
irm https://imbo.dev/install.ps1 | iex
```

Windows warns you because the app installer isn’t signed yet. On Windows 11, **Smart App Control** may block both installation methods when it’s on.

### Sign in and select tools

The install command runs `imbo setup` automatically. Sign in with your email code, wait for the background service to start, then select your tools. Restart any sessions that were already open.

To connect another tool later, run setup again.

```sh
imbo setup
```

By default, setup connects only the configuration folder your terminal uses. To connect every folder for a tool, run this instead.

```sh
imbo setup --all-folders
```

### Linux servers and WSL 2

Run this once on a Linux server to keep Imbo online after you log out. Otherwise, Imbo goes offline about 10 seconds after your last login ends.

```sh
sudo loginctl enable-linger $USER
```

In WSL 2, use the Linux install command, then turn on **Keep WSL running** in **WSL Settings**. Otherwise, WSL shuts down about 15 seconds after you close the last window, taking Imbo offline.
