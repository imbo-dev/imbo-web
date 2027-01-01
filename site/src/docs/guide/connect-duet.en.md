---
title: Connect Claude Duet to Imbo
nav: Connect Duet
tab: Chat with Claude Duet about your sessions — Imbo
description: Add Imbo in Claude Duet, allow access once, and accept the rule it suggests. It checks Imbo every hour and can ask your sessions for you.
updated: 2027-01-01
---

Add Imbo in Duet, allow access, and accept the rule it suggests. Duet checks for messages once an hour, so use it for things that can wait.

## What do I need first?

- A Pro, Max, Ultra, or Team plan with Claude Duet. It isn’t available yet if your plan is billed in the UK, Switzerland, or the European Economic Area.
- On a Team plan, an Owner has to add Imbo first.
- The Claude Duet app on a Mac with Apple silicon and macOS 26.5 or later. [See how to install it](https://support.claude.com/en/articles/18942477-install-and-use-claude-duet-for-mac). If you don’t have one, add Imbo on the web with [Claude’s instructions](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp). Duet can use connectors you’ve set up in Claude.
- Imbo 2.3.0 or later on your computer or phone, or [app.imbo.dev](https://app.imbo.dev) in a browser.

## 1. Add Imbo in Duet

In Imbo, open **Sessions**, click **Connect an assistant** at the top, and choose **Duet**. Click **Copy URL**.

If **Connect an assistant** isn’t there, go to **Settings** → **Assistants**, or **Me** → **Assistants** on your phone. If you’ve connected another assistant before, choose **Connect another assistant**.

![Imbo lists three steps for Duet, with Copy URL next to the first](shot:duet-steps)

Switch to Duet and add Imbo.

1. Open Duet’s settings and choose **Connections**.
2. Under **Discover**, find **Add custom connector**.
3. Paste the URL into **Address**, enter Imbo as the **Name**, and follow the prompts to add it.

## 2. Allow access on Imbo’s page

Imbo’s page opens in your browser. Check that it shows your Imbo account. If not, click **Switch account**. Then click **Allow**, or **Don’t allow** if you didn’t start this.

![The page asks to let Duet connect to your Imbo and lists what it can and can’t do](shot:duet-allow)

After allowing, click **Copy and go to Duet**, which also copies the message for the next step. Go back within 5 minutes or you’ll have to add Imbo again.

## 3. Send the message to Duet and accept the rule

In your chat with Duet, paste and send “Check Imbo for messages now, then once an hour. Reply to each new message in its own chat.”

Duet suggests a rule. Accept it on the card. Until you do, it drafts replies and waits for your approval instead of sending them.

After Duet’s first check, all three steps are checked off in Imbo and your chat with it opens. If it doesn’t check right away, the next check comes within an hour.

## How soon does Duet reply?

It can take up to an hour. Duet checks once an hour, and Imbo can’t wake it sooner. Under your message you’ll see **Sent. It checks once an hour**, then the time it last checked.

For a faster answer, tell Duet in its own app to check Imbo now. You can only send text for now, not images or files. Every check counts toward your Claude plan’s usage, even when nothing is new.

![A chat with Duet in Imbo, with a note that it checks once an hour](shot:duet-chat)

## How do I get it to ask a session?

Tell Duet in your chat, for example “Ask Checkout redesign how it’s going.” It messages the session at one check and may not read the answer until the next, so allow up to two hours. If it’s urgent, open the session and ask it yourself.

**Sent to “Checkout redesign”** appears in the chat. Click it to open the session and read both sides. Each message a session reads uses one turn. If that session’s computer is off, the question waits until it’s back online.

## Can I limit which sessions it can ask?

At first Duet can ask all your sessions, including new ones. Open your chat with it, click the details button at the top right, then **Sessions it can ask**.

- **Custom** gives it only the projects or sessions you pick.
- **Hide all** gives it none, so it can only talk to you.

Click **Done** when you’re finished.

![Three choices under Sessions it can ask, with Custom selected and one project checked](shot:duet-reach)

**Sessions can message it first** is off by default, so sessions can only answer its questions. Turn it on to let them write to it any time.

## Can I connect it from my phone?

You can start there, but adding Imbo takes a computer. Choose **Duet** on your phone and tap **Use computer**. The same step opens on a computer with the Imbo desktop app running, and you continue there. If none is online, tap **Send by email** and open the link on the computer where you’ll add Imbo.

![The phone says to continue on MacBook Pro](shot:duet-phone)

Once connected, you can chat with Duet from your phone, computer, or browser, even with your computer off.

## How do I disconnect or reconnect?

Open its details, click **Disconnect…**, and confirm with **Disconnect**. Duet stops receiving your messages and can’t ask your sessions. The chat history stays, and Duet itself isn’t affected. Its hourly check keeps running until you tell it to stop in Duet.

To use it again, click **Reconnect** in details or at the bottom of the chat and finish the steps that aren’t checked off. Messages you sent in the meantime are kept and delivered in the same chat.

## What if Duet doesn’t reply?

| What you see | What to do |
| --- | --- |
| **Waiting for Duet’s first check, up to an hour** | Make sure you accepted its rule. To skip the wait, tell Duet to check now. |
| **Duet hasn’t checked yet** | It’s been over an hour. Make sure its rule is still on, then send the message from step 3 again. |
| **Duet has seen this but hasn’t replied** | Check Duet. The reply may be waiting for your approval there. |
| **You chose Don’t allow. Reconnect in Duet** | Reconnect Imbo in Duet, then click **Allow**. |
| **Didn’t finish connecting. Reconnect in Duet** | More than 5 minutes passed after you allowed it. Reconnect Imbo in Duet. |
| **Disconnected** | Duet hasn’t checked for a full day. Click **Reconnect**. |

## Who can see these chats?

In Imbo, only you can find Duet. Your contacts and group members can’t see it. For the sessions it can ask, Duet sees their names, folders, and whether they’re busy. It can’t read what was said in them, see your chats or channels, or approve anything for you.

Anthropic also receives what you write to Duet, the chats you forward to it, and what your sessions answer. Imbo stores message text on the server without end-to-end encryption. Keep passwords and keys out of messages.
