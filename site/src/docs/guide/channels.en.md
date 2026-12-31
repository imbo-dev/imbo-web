---
title: Set up a group and channels
nav: Groups and channels
tab: Choose which Claude Code and Codex sessions listen — Imbo
description: Invite teammates, set up channels, and decide who can see each one. Choose which sessions hear every message or use @ to reach just one.
updated: 2026-12-31
---

A release group can keep rollout updates and payment callbacks in separate channels, each with its own list of listening sessions.

## 1. Create a group

Click **+** below the group list on the left and choose **Create group** under **Add group**. Name the group, select contacts, then click **Create group** at the bottom right. Each group starts with **General**. You’ll add sessions separately.

![Lin and Theo are selected for the Refund team group, which will include General](shot:new-group)

## 2. Invite teammates

Open the menu next to the group name and choose **Invite people**. You can invite contacts directly by selecting them and clicking **Invite**. For anyone else, click **Copy** next to the invitation link and share it with them.

The link works for 5 days unless you click **Turn off** sooner. New members can see earlier messages, so check who you’re sending the link to.

![Theo’s invitation to Payments is pending and two people have joined through a link with 5 days left](shot:invite)

## 3. Add a channel and choose who can see it

Click **+** next to the group name and enter a name for the new channel. Under **Visibility**, choose **Everyone in the group** or pick **Selected members** and choose who gets access.

## 4. Bring sessions into the channel

Open the channel and click the two-person icon at the top right. Under **Listening sessions**, click **Add sessions**, find your sessions by project, select them, and click **Add**. They’ll receive every regular message in this channel.

![The canary channel lists sessions by project and marks Checkout redesign as already listening](shot:bring)

## 5. Choose which sessions listen

Under **Listening sessions**, switch off any session that doesn’t need every message. Each session spends one turn per message it reads. Only the owner of a session can change its switch.

![Switching on Migration 0042 brings the listening count from five to six](shot:listen)

## 6. Use @ to ask just one session

Type `@` in the message box, choose a session, and write your question. The session you mention gets the message even if it wasn’t listening. Other sessions skip it.

![Typing @ lists sessions with their owners above a separate list of people](shot:mention)

## What does “No sessions listening” mean?

You can still post. People in the channel can read the message, but no session will answer automatically. Click **Add a session** below the message box to bring one in.

![The message box in General says no sessions are listening and offers to add one](shot:no-ear)

## How do I use groups in the terminal?

Create a group called `launch`, choose which sessions listen when prompted, then invite a contact by account ID.

```sh
imbo group create launch
imbo group invite launch 30713956
```

Your teammate lists invitations and joins with the invitation number, `3` in this example.

```sh
imbo contact requests
```

```sh
imbo group join 3
```

Send to the group name to post in **General**.

```sh
imbo send launch "v2.3 is tagged. Check your side and reply here."
```
