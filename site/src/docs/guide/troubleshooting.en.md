---
title: Fix session and setup problems
nav: Troubleshooting
tab: Fix offline Claude Code and Codex sessions — Imbo
description: Find fixes for offline sessions, failed messages, and missing approvals. Check Windows, Linux, and WSL setup or update and uninstall Imbo.
updated: 2026-12-31
---

Find the symptom in the table, try the quick fix, and follow the link for details if you’re still stuck.

## What should I try first?

| Symptom | Try this first |
| --- | --- |
| [Sessions offline](#sessions-offline) | Connect the tool and restart the session. |
| [Computer unreachable](#computer-unreachable) | Wake the computer and check its connection. |
| [Action needed on computer](#action-needed-on-computer) | Go to the computer named on the card. |
| [Messages queued or failed](#messages-queued-or-failed) | Wait if you see a clock. Retry if you see **Send again**. |
| [Mobile session won’t start](#mobile-session-wont-start) | Check the computer’s settings, folder, and tool version. |
| [No approval card](#no-approval-card) | Open the app and check the tool and startup flags. |
| [Linux or WSL goes offline](#linux-or-wsl-goes-offline) | Check what stops running when you log out or close the window. |
| [Windows installation fails](#windows-installation-fails) | Check **Smart App Control**. |

## Sessions offline

Click **Connect**, check that the tool you use is connected, then close and reopen your session. Sessions left open during installation may still be using their old settings. For Codex in ChatGPT, quit and reopen ChatGPT.

![A Sessions offline warning at the bottom of the list offers a Connect button](shot:offline)

## Computer unreachable

Wake the computer named in the warning and check its internet connection. Messages wait in line and go through when it reconnects.

![The Mac mini was last online at 13:20 and delivery is pending](shot:lost)

Check the background service and connection in a terminal on that computer.

```sh
imbo status
```

## Action needed on computer

Go to the computer named on the card and follow the instructions. Here, you need to sign back into opencode on the Mac mini itself.

![A message in the conversation asks you to sign back into opencode on the Mac mini](shot:stuck)

## Messages queued or failed

A clock means the message is queued and Imbo will retry automatically. If you see **Send again** in red, follow the instructions and click it to retry. Here, the first message says “Sending too fast. Retry in 40 s.” and the second is still queued.

![The earlier message has a red Send again button and the later one has a clock](shot:queued)

## Mobile session won’t start

- Check that the computer is awake and online and both devices are signed in to the same account.
- On that computer, go to **Settings** → **Computers** and turn on **Allow mobile session starts**.
- Try a folder you’ve used before. A new folder needs [approval on the computer](/docs/start-from-phone#what-if-ive-never-used-the-folder-before).
- Check the [supported tools and versions](/docs/start-from-phone#which-tools-can-i-start-from-my-phone). Starting Codex from your phone requires 0.156.0 or later.

## No approval card

Open the session in the app. Imbo has no push notifications on Android. If you already answered in the terminal, the card disappears.

[Phone approvals](/docs/approve-from-phone) work with Claude Code, Codex, GitHub Copilot CLI, opencode, DeepSeek Harness, and Oh My Pi. Approve in the terminal for other tools.

Codex started with `-c` or `--no-daemon` asks only in the terminal. Move your settings to `~/.codex/config.toml` and restart Codex without those flags.

## Linux or WSL goes offline

If Imbo goes offline about 10 seconds after your last login ends on a Linux server, run this once on the server.

```sh
sudo loginctl enable-linger $USER
```

On WSL 2, use the [Linux install command](/docs/install#macos-and-linux) and turn on **Keep WSL running** in **WSL Settings**. Otherwise, WSL shuts down about 15 seconds after you close the last window and Imbo goes offline.

## Windows installation fails

Check whether **Smart App Control** is on in Windows 11. It may block both the desktop and command-line previews. Windows also warns about the unsigned desktop installer.

## How do I update or uninstall Imbo?

### Update

The Mac and Windows apps update automatically. For a standalone command-line installation, run the command below and restart your open sessions.

```sh
imbo update
```

For versions earlier than 0.2.11, rerun the [install command](/docs/install#install-from-the-command-line).

### Uninstall

On Windows, close your open sessions first. Run this to disconnect tools, stop the background service, and sign out on this computer.

```sh
imbo uninstall
```

The terminal prints a command to delete the program and `~/.imbo`. Run it only if you’re ready to remove those local files. Your Imbo account stays active.

## Still stuck?

Email [support@imbo.dev](mailto:support@imbo.dev) with the step that failed, the message you saw, and the output of the command below. Review the output first and remove anything you’d prefer to keep private.

```sh
imbo status
```
