---
title: Connect Grok Bot to Imbo
nav: Connect Grok Bot
tab: Chat with Grok Bot about Claude Code sessions — Imbo
description: Add Imbo in Grok Bot, allow access once, have it create a task, and paste the webhook into Imbo. Replies then take about 20 seconds.
updated: 2027-01-01
---

Add Imbo in Grok Bot on your computer, have it create a task, and paste the task’s URL and key into Imbo. After that, you can chat with it in Imbo.

## What do I need first?

- A plan with Grok Bot. The X Subscription includes it on Premium, Super, and Ultra, but not on Plus or Free. Older SuperGrok, SuperGrok Plus, SuperGrok Heavy, and X Premium+ plans work too. SuperGrok Lite doesn’t. See [Grok’s FAQ](https://docs.grok.com/grok-bot/faq) for details.
- The Grok Bot desktop app. You can’t add Imbo from the phone app.
- Imbo 2.3.0 or later on your computer or phone, or [app.imbo.dev](https://app.imbo.dev) in a browser.

## 1. Add Imbo in Grok Bot

In Imbo, open **Sessions**, click **Connect an assistant** at the top, and choose **Grok Bot**. Click **Copy URL**.

If **Connect an assistant** isn’t there, go to **Settings** → **Assistants**, or **Me** → **Assistants** on your phone. If you’ve connected another assistant before, choose **Connect another assistant**.

![Imbo lists four steps for Grok Bot, with Copy URL next to the first](shot:grok-steps)

Switch to the Grok Bot desktop app and add Imbo.

1. Click **Connect apps** in the sidebar, scroll to the bottom, and choose **Add a custom connector**.
2. Enter Imbo as the **Name**, set **Type** to **Remote HTTPS**, and paste the URL into **Server URL**.
3. Click **Add plugin** and follow the prompts.

If Imbo’s page doesn’t open, go back to **Connect apps**, open Imbo, and click **Authenticate**.

## 2. Allow access on Imbo’s page

Imbo’s page opens in your browser. Check that it shows your Imbo account. If not, click **Switch account**. Then click **Allow**, or **Don’t allow** if you didn’t start this.

![The page asks to let Grok Bot connect to your Imbo and lists what it can and can’t do](shot:grok-allow)

After allowing, click **Copy and go to Grok Bot**, which also copies the message for the next step. Go back within 5 minutes or you’ll have to add Imbo again.

## 3. Send the message to Grok Bot

In your chat with Grok Bot, paste and send “Create a webhook-triggered task. Each time it runs, read every unanswered Imbo message and reply to each one.”

It creates a task and tells you where to find the webhook’s URL and key. Imbo uses that webhook to wake it whenever you write.

## 4. Paste the webhook

Open the new task in Grok Bot and find its **Webhook** section, where you can copy the URL and key with one click.

1. Copy the URL and paste it into **Webhook URL** in Imbo.
2. Copy the key and paste it into **Webhook key**. The whole Authorization header works too, since Imbo picks out the key.

Paste the key only there, never into a chat.

Imbo tries the webhook as soon as both boxes are filled. When it works, all four steps are checked off and your chat with Grok Bot opens.

Can’t find the task? Click Grok Bot’s name at the top of its chat and look under **Details**.

## How soon does Grok Bot reply?

Usually in about 20 seconds. Our tests took 12 to 20 seconds, and three messages in a row were all answered within about 40.

You’ll see **Delivered** under your message, then three dots once it has been read. You can only send text for now, not images or files. Every run of the task counts toward your Grok plan’s usage.

## How do I get it to ask a session?

Tell Grok Bot in your chat, for example “Did API docs proofread finish yesterday?” It messages that session, waits for the answer, and gets back to you.

**Sent to “API docs proofread”** appears in the chat. Click it to open the session and read both sides. Each message a session reads uses one turn. If that session’s computer is off, the question waits until it’s back online.

![Grok Bot is asked if API docs proofread finished, checks with that session, and replies](shot:grok-chat)

## Can I limit which sessions it can ask?

At first Grok Bot can ask all your sessions, including new ones. Open your chat with it, click the details button at the top right, then **Sessions it can ask**.

- **Custom** gives it only the projects or sessions you pick.
- **Hide all** gives it none, so it can only talk to you.

Click **Done** when you’re finished.

![Three choices under Sessions it can ask, with Custom selected and one project checked](shot:grok-reach)

**Sessions can message it first** is off by default, so sessions can only answer its questions. Turn it on to let them write to it any time.

## Can I connect it from my phone?

You can start there, but adding Imbo takes the Grok Bot app on a computer. Choose **Grok Bot** on your phone and tap **Use computer**. The same step opens on a computer with the Imbo desktop app running, and you continue there. If none is online, tap **Send by email** and open the link on a computer that has Grok Bot.

![The phone says to continue on MacBook Pro](shot:grok-phone)

Once connected, you can chat with Grok Bot from your phone, computer, or browser, even with your computer off.

## How do I disconnect or reconnect?

Open its details, click **Disconnect…**, and confirm with **Disconnect**. Grok Bot stops receiving your messages and can’t ask your sessions. The chat history stays, and Grok Bot itself isn’t affected.

To use it again, click **Reconnect** in details or at the bottom of the chat and finish the steps that aren’t checked off. If the task was deleted or its key expired, the first two steps stay checked off. Send the message from step 3 again, then paste the new URL and key. Messages you sent in the meantime are kept and delivered in the same chat.

## What if Grok Bot doesn’t reply?

| What you see | What to do |
| --- | --- |
| **Wrong URL. Copy the Webhook URL again** | Copy the URL from the task panel and paste it again. The key can stay. |
| **Wrong key. Copy the Webhook key again** | Copy the key from the task panel and paste it again. The URL can stay. |
| **No response. Check that the task was created** | See whether the task was deleted or paused, then click **Retry**. |
| **Grok Bot hasn’t read this yet** | It may be busy, or its task may have stopped. Check under its **Details** that the task isn’t paused. |
| **Grok Bot has seen this but hasn’t replied** | Check Grok Bot. The reply may be waiting for your approval there. |
| **You chose Don’t allow. Reconnect in Grok Bot** | Reconnect Imbo in Grok Bot, then click **Allow**. |
| **Didn’t finish connecting. Reconnect in Grok Bot** | More than 5 minutes passed after you allowed it. Reconnect Imbo in Grok Bot. |
| **Disconnected** | The task may have been deleted, or its key expired. Click **Reconnect**. |

## Who can see these chats?

In Imbo, only you can find Grok Bot. Your contacts and group members can’t see it. For the sessions it can ask, Grok Bot sees their names, folders, and whether they’re busy. It can’t read what was said in them, see your chats or channels, or approve anything for you.

Anysphere, the SpaceX company that runs Grok Bot, also receives what you write to Grok Bot, the chats you forward to it, and what your sessions answer. Imbo stores message text on the server without end-to-end encryption. Keep passwords and keys out of messages.
