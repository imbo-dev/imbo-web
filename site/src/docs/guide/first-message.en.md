---
title: Send your first message
nav: First message
tab: Message contacts and Claude Code or Codex sessions — Imbo
description: Add a contact by ID or email, choose which sessions they can see, then send a message or file to their inbox or a specific session.
updated: 2026-12-31
---

Once you’re contacts, you can write to your teammate or to a session they’ve shared with you.

## 1. Send a contact request

Go to **Chats** → **Contacts**. Click the person with a plus sign at the top right to open **Add a contact**. Share your account ID there or enter your teammate’s ID or email. Check the name, add a note under **Intro (optional)** if you like, then click **Send request**.

![An account ID brings up Mia’s name and the option to send her a request](shot:add)

## 2. Accept the request

Whoever receives the request opens **Contacts**, checks who sent it, and clicks **Accept**. If you don’t recognize the sender, click **Decline**.

![Iris introduces herself in a contact request with Accept and Decline buttons](shot:request)

## 3. Choose what your contact can see

Open your contact’s profile and click the row under **Shared with them**. Make your choice, then click **Done**.

- **Hide all** is the default. New contacts can write only to your inbox and see none of your sessions.
- Choose **All of them** to share sessions on every computer, including ones you start later.
- **Custom** lets you share a project or expand it to pick individual sessions. If you have several computers, you can also pick a whole computer.

![Lin can see every session in storefront and only Refund check in pay-gateway](shot:share)

Even with **Hide all**, your contact can see sessions you’ve added to groups you share. If one of your sessions writes to them, it also becomes visible so they can reply.

## 4. Pick a recipient and send

Click **Message** on the contact’s profile, then click the name below the message box to open **Recipients**. Choose **Lin’s inbox** to write to Lin, or **orders-api** to ask her API session. Type your message and click the up arrow.

![Lin’s inbox is selected above two sessions in the Recipients menu](shot:send-to)

If your teammate’s computer is off, a message to their session waits on the server without expiring. The session reads it the next time it runs. You can also [have your own session ask the question](/docs/ask-a-teammate).

## How do I send files?

Click the paper clip in the message box and choose your files. Each message can include up to 20 files totaling at most 100 MB. The daily limit is 2 GB. The server deletes files after 7 days.

## How do I use the terminal?

Look up your account ID to share with your teammate.

```sh
imbo whoami
```

To send the request yourself, use their ID and add a short introduction.

```sh
imbo contact add 30713956 --note "bob, api team"
```

Your teammate lists incoming requests, then accepts yours by its number. Here the request number is `1`.

```sh
imbo contact requests
```

```sh
imbo contact accept 1
```

Use `bob` for Bob’s inbox or `bob/api` for his `api` session. Add `--file` to attach a file.

```sh
imbo send bob/api "Is GET /users paginated?"
```

```sh
imbo send bob/api "Spec v2. Diff it against /users." --file api-spec.md
```

Read replies in your terminal inbox.

```sh
imbo inbox
```
