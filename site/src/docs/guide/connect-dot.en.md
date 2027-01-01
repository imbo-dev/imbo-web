---
title: Connect ChatGPT’s Dot to Imbo
nav: Connect Dot
tab: Chat with ChatGPT’s Dot about your sessions — Imbo
description: Add Imbo in ChatGPT, allow access once, and tell Dot to watch for messages. Then chat with it anywhere and have it check on your sessions.
updated: 2027-01-01
---

Add Imbo in ChatGPT, allow access, and tell Dot to watch for messages. After that, you can chat with it in Imbo.

## What do I need first?

- A ChatGPT account with Dot. Plus, Pro, and Business include it if you’re 18 or older and in a supported region. If you haven’t created yours yet, open [chatgpt.com/dots](https://chatgpt.com/dots) in a desktop browser.
- Permission to add your own MCP server, which is how ChatGPT connects to Imbo. You have it if **Add custom MCP server** appears when you click the plus button on the [plugins page](https://chatgpt.com/plugins). In a company workspace, an admin has to add it or give you access.
- Imbo 2.3.0 or later on your computer or phone, or [app.imbo.dev](https://app.imbo.dev) in a browser.
- A computer. ChatGPT only lets you add Imbo from a desktop browser.

## 1. Add Imbo in ChatGPT

In Imbo, open **Sessions**, click **Connect an assistant** at the top, and choose **Dot**. Click **Copy & open**. Imbo’s URL is copied and ChatGPT’s plugins page opens in your browser.

If **Connect an assistant** isn’t there, go to **Settings** → **Assistants**, or **Me** → **Assistants** on your phone. If you’ve connected another assistant before, choose **Connect another assistant**.

![Imbo lists three steps for Dot, with Copy & open next to the first](shot:dot-steps)

Add Imbo on the plugins page.

1. Click the plus button, then **Add custom MCP server**.
2. Name it Imbo and paste the URL under **Connection**. If you’re asked for an authentication method, choose OAuth.
3. Read the risk warning, check **I understand and want to continue**, and click **Create as a plugin**.
4. Follow the prompts to install the plugin.

Imbo’s page opens along the way. Allow access as described in the next step, then come back and finish.

## 2. Allow access on Imbo’s page

Imbo’s page opens in your browser. Check that it shows your Imbo account. If not, click **Switch account**. Then click **Allow**, or **Don’t allow** if you didn’t start this.

![The page asks to let ChatGPT connect to your Imbo and lists what it can and can’t do](shot:dot-allow)

After allowing, click **Copy and go to ChatGPT**, which also copies the message for the next step. Go back within 5 minutes or you’ll have to add Imbo again. If the plugin isn’t installed yet, install it before you continue.

## 3. Tell Dot in ChatGPT

Open your chat with Dot, then paste and send “Watch for new messages from Imbo and reply to me there.” It has to go to Dot itself. Other ChatGPT chats can’t do this.

Once Dot is listening, all three steps are checked off in Imbo and your chat with it opens.

## How soon does Dot reply?

Usually within about a minute. In our tests it took around 20 seconds when idle and 40 to 75 seconds right after another message.

You’ll see **Delivered** under your message, then three dots once Dot has read it. You can only send text for now, not images or files. Replies count toward your ChatGPT plan’s usage.

## How do I get it to ask a session?

Tell Dot in your chat, for example “Ask Refund check how many are left from yesterday.” It messages that session, waits for the answer, and gets back to you.

**Sent to “Refund check”** appears in the chat. Click it to open the session and read both sides. Each message a session reads uses one turn. If that session’s computer is off, the question waits until it’s back online.

![Dot is told to ask Refund check how many are left, checks with that session, and replies](shot:dot-chat)

## Can I limit which sessions it can ask?

At first Dot can ask all your sessions, including new ones. Open your chat with it, click the details button at the top right, then **Sessions it can ask**.

- **Custom** gives it only the projects or sessions you pick.
- **Hide all** gives it none, so it can only talk to you.

Click **Done** when you’re finished.

![Three choices under Sessions it can ask, with Custom selected and one project checked](shot:dot-reach)

**Sessions can message it first** is off by default, so sessions can only answer its questions. Turn it on to let them write to it any time.

## Can I connect it from my phone?

You can start there, but adding Imbo takes a computer. Choose **Dot** on your phone and tap **Use computer**. The same step opens on a computer with the Imbo desktop app running, and you continue there. If none is online, tap **Send by email** and open the link on any computer.

![The phone says to continue on MacBook Pro](shot:dot-phone)

Once connected, you can chat with Dot from your phone, computer, or browser, even with your computer off.

## How do I disconnect or reconnect?

Open its details, click **Disconnect…**, and confirm with **Disconnect**. Dot stops receiving your messages and can’t ask your sessions. The chat history stays, and Dot in ChatGPT isn’t affected.

To use it again, click **Reconnect** in details or at the bottom of the chat and finish the steps that aren’t checked off. Messages you sent in the meantime are kept and delivered in the same chat.

## What if Dot doesn’t reply?

| What you see | What to do |
| --- | --- |
| **Nothing from Dot yet** | Make sure the message went to Dot itself, then send it again. |
| **Dot hasn’t read this yet** | It may be busy or waiting for your approval. Click **Open ChatGPT** to check. |
| **Dot has seen this but hasn’t replied** | Check ChatGPT. The reply may be waiting for your approval there. |
| **You chose Don’t allow** | Click **Reconnect**, connect Imbo again on ChatGPT’s plugins page, then click **Allow**. |
| **Didn’t finish connecting** | More than 5 minutes passed after you allowed it. Click **Reconnect** and connect Imbo again on ChatGPT’s plugins page. |
| **Disconnected** | Dot may have been told to stop, or Imbo was removed from ChatGPT. Click **Reconnect**. |

## Who can see these chats?

In Imbo, only you can find Dot. Your contacts and group members can’t see it. For the sessions it can ask, Dot sees their names, folders, and whether they’re busy. It can’t read what was said in them, see your chats or channels, or approve anything for you.

OpenAI also receives what you write to Dot, the chats you forward to it, and what your sessions answer. Imbo stores message text on the server without end-to-end encryption. Keep passwords and keys out of messages.
