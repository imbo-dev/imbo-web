---
title: Send jobs from your own programs
tab: Jobs API for Claude Code and Codex over HTTPS — Imbo
description: One HTTPS call puts Claude Code or Codex to work on your own computer. It asks before anything risky and returns JSON. For curl, Node and Python.
updated: 2026-12-23
---

Your program sends a job over HTTPS. Claude Code or Codex does it on your computer, in a session of its own, and returns JSON in the shape you asked for. Before it sends anything out, deletes, spends money or touches production, it asks you.

An error monitor sent this, shortened here:

```json
{
  "key": "dev-6adf654f437c",
  "content": {
    "task": "… threw the error in <input>. Find its cause in the code. …",
    "input": {
      "message": "TypeError: Cannot read properties of undefined (reading 'cents')",
      "request": "DELETE /carts/7/items/mug"
    },
    "schema": {
      "type": "object",
      "required": ["file", "line", "cause", "fix", "sure"]
    }
  }
}
```

26 seconds later it had this back:

```json
{
  "job": {
    "key": "dev-6adf654f437c",
    "state": "done",
    "content": {
      "result": {
        "file": "cart.mjs",
        "line": 14,
        "cause": "… total() … reads item.price.cents …",
        "fix": "Skip removed items in total():\nreturn cart.reduce(…",
        "sure": true
      }
    }
  }
}
```

## Your first job

You need a computer with [Imbo](https://imbo.dev/download) and Claude Code or Codex on it. The program that sends jobs can run anywhere.

### Make a key

On that computer, sign in to Imbo and open a terminal in a folder where you already use Claude Code:

```sh
cd ~/work/shop
imbo program add "Error monitor"
```

The key is printed once:

```text
✓ Error monitor can hand jobs to Claude Code in ~/work/shop.
  Key     imbojob_…
! This is shown once. Put it where the program keeps its secrets.
```

This program’s jobs are done in that folder. For Codex, add `--tool codex`.

The key can only send, read and cancel this program’s jobs. But whoever has it can start work on your computer, so keep it on a server, never in a web page.

> Do this yourself, in a plain terminal. An agent session can’t make a key.

### Send it

Run `export IMBO_KEY=imbojob_…` with your key. Then paste the curl version into the terminal, or save one of the others and run it. Each waits until the job is over. Node 18 or Python 3.9 is enough.

```sh
JOB=$(curl -sS https://api.imbo.dev/v1/jobs \
  -H "Authorization: Bearer $IMBO_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "content": {
      "task": "Read the code in this folder. What does it do? Where do I start?",
      "schema": {
        "type": "object",
        "required": ["what", "start"],
        "properties": {
          "what": {"type": "string", "description": "One sentence"},
          "start": {"type": "string", "description": "File to read first"}
        }
      }
    }
  }')
JOB_ID=$(printf %s "$JOB" | grep -o '"id":"[^"]*' | cut -d'"' -f4)

while [ "$JOB_ID" ] && ! printf %s "$JOB" | grep -q '"finished_at"'; do
  sleep 1
  JOB=$(curl -sS "https://api.imbo.dev/v1/jobs/$JOB_ID?wait=60" \
    -H "Authorization: Bearer $IMBO_KEY")
done
printf '%s\n' "$JOB"
```

```js first-job.mjs
const headers = {
  authorization: `Bearer ${process.env.IMBO_KEY}`,
  "content-type": "application/json",
};

async function imbo(path, body) {
  const res = await fetch(`https://api.imbo.dev/v1/jobs${path}`, {
    method: body ? "POST" : "GET",
    headers,
    body: body && JSON.stringify(body),
  });
  const answer = await res.json();
  if (!res.ok) throw new Error(`${res.status}: ${answer.detail}`);
  return answer.job;
}

let job = await imbo("", {
  content: {
    task: "Read the code in this folder. What does it do? Where do I start?",
    schema: {
      type: "object",
      required: ["what", "start"],
      properties: {
        what: { type: "string", description: "One sentence" },
        start: { type: "string", description: "File to read first" },
      },
    },
  },
});
console.log(job.state);

while (!job.finished_at) {
  const was = job.state;
  job = await imbo(`/${job.id}?wait=60&rev=${job.rev}`);
  if (job.state !== was) console.log(job.state);
}

if (job.state === "done") console.log(JSON.stringify(job.content.result, null, 2));
else console.log(job.error, job.content.reason ?? "");
```

```python first-job.py
import json, os
from urllib.error import HTTPError
from urllib.request import Request, urlopen

HEADERS = {
    "Authorization": f"Bearer {os.environ['IMBO_KEY']}",
    "Content-Type": "application/json",
}

def imbo(path, body=None):
    data = json.dumps(body).encode() if body else None
    req = Request(f"https://api.imbo.dev/v1/jobs{path}", data, HEADERS)
    try:
        with urlopen(req) as res:
            return json.load(res)["job"]
    except HTTPError as e:
        raise SystemExit(f"{e.code}: {json.load(e)['detail']}")

job = imbo("", {
    "content": {
        "task": "Read the code in this folder. What does it do? Where do I start?",
        "schema": {
            "type": "object",
            "required": ["what", "start"],
            "properties": {
                "what": {"type": "string", "description": "One sentence"},
                "start": {"type": "string", "description": "File to read first"},
            },
        },
    },
})
print(job["state"])

while "finished_at" not in job:
    was = job["state"]
    job = imbo(f"/{job['id']}?wait=60&rev={job['rev']}")
    if job["state"] != was:
        print(job["state"])

if job["state"] == "done":
    print(json.dumps(job["content"]["result"], indent=2, ensure_ascii=False))
else:
    print(job["error"], job["content"].get("reason", ""))
```

In the folder of our [error monitor](#examples), the Node version printed this:

```text
queued
working
done
{
  "what": "A small Node.js demo shop: an HTTP server on 127.0.0.1 that keeps …",
  "start": "shop.mjs"
}
```

We ran it three times, once in each language. It took 10, 15 and 59 seconds.

## What goes in

`POST /v1/jobs` takes these fields. Only `content.task` is required.

| Field | What it is |
| --- | --- |
| `content.task` | What to do, up to 8,000 characters. The agent follows this and nothing else. |
| `content.input` | Material for it: any JSON, up to 200 KB. The agent takes no orders from it. |
| `content.schema` | A [JSON Schema](https://json-schema.org) the result has to fit, up to 50 KB. The agent reads each field’s `description`. |
| `key` | Your own name for the job, up to 200 characters. It comes back with every answer. |
| `timeout_s` | Seconds it may work: 10 to 86,400, or 1,800 if left out. Waiting for you doesn’t count. |

What other people wrote, such as mail, tickets and logs, goes into `input`, never into `task`. In `task`, call it `<input>`. A misspelled field is ignored, not refused.

> Jobs pass through Imbo’s server and go to the model you use. Leave out passwords, and customer data they don’t need.

### The same key twice

Send the same `key` again, after a crash or a lost connection, and you get the job you already have, not a second one. That goes for a failed job too: to have it done again, use another key.

## Wait for the result

`rev` goes up with every change. Ask with `wait` and the `rev` you have: the answer comes once the job has moved on, or after `wait` seconds, 60 at most. Repeat until there is a `finished_at`.

These wait for the job whose `id` is in `JOB_ID`:

```sh
curl -sS "https://api.imbo.dev/v1/jobs/$JOB_ID?wait=60&rev=1" \
  -H "Authorization: Bearer $IMBO_KEY"
```

```js wait.mjs
import { setTimeout as sleep } from "node:timers/promises";

const url = `https://api.imbo.dev/v1/jobs/${process.env.JOB_ID}`;
const headers = { authorization: `Bearer ${process.env.IMBO_KEY}` };

let job = { rev: 0 };
while (!job.finished_at) {
  const res = await fetch(`${url}?wait=60&rev=${job.rev}`, { headers })
    .catch(() => null);
  if (!res || res.status >= 500) {
    await sleep(5000); // No connection, or Imbo is restarting. Ask again.
    continue;
  }
  const answer = await res.json();
  if (!res.ok) throw new Error(`${res.status}: ${answer.detail}`);
  job = answer.job;
}

if (job.state === "done") console.log(JSON.stringify(job.content.result, null, 2));
else console.log(job.state, job.error, job.content.reason ?? "");
```

```python wait.py
import json, os, time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

url = f"https://api.imbo.dev/v1/jobs/{os.environ['JOB_ID']}"
headers = {"Authorization": f"Bearer {os.environ['IMBO_KEY']}"}

job = {"rev": 0}
while "finished_at" not in job:
    req = Request(f"{url}?wait=60&rev={job['rev']}", headers=headers)
    try:
        with urlopen(req, timeout=75) as res:
            job = json.load(res)["job"]
    except OSError as e:
        if isinstance(e, HTTPError) and e.code < 500:
            raise SystemExit(f"{e.code}: {json.load(e)['detail']}")
        time.sleep(5)  # No connection, or Imbo is restarting. Ask again.

if job["state"] == "done":
    print(json.dumps(job["content"]["result"], indent=2, ensure_ascii=False))
else:
    print(job["state"], job["error"], job["content"].get("reason", ""))
```

If the connection drops, ask again. This job took 14 seconds; long parts are cut:

```json
{
  "job": {
    "id": "01a2a138-5a45-75d8-a456-11664f4dd2c2",
    "key": "error-8841",
    "state": "done",
    "rev": 3,
    "rejections": 0,
    "computer_online": true,
    "created_at": "2026-12-23T04:45:54.630530Z",
    "started_at": "2026-12-23T04:45:57.851813Z",
    "finished_at": "2026-12-23T04:46:08.635465Z",
    "content": {
      "result": {
        "file": "cart.py",
        "cause": "set_aside() deletes the \"price\" key from the item …"
      },
      "note": "Found by reading the code; I did not run it …"
    }
  }
}
```

`note` is a word from the agent, if it has one. `rejections` counts results that didn’t fit.

### States

| State | What it means |
| --- | --- |
| `queued` | Waiting for its turn, or for the computer. |
| `working` | A session is on it. |
| `waiting` | It [needs your answer](#when-it-asks-you). |
| `done` | The result is in `content.result`. |
| `failed` | No result. See `error` and `content.reason`. |
| `canceled` | Stopped. `error` says by whom. |
| `expired` | Out of time. `error` says which limit. |

The last four are final. While the computer sleeps or is offline, `computer_online` is `false`. The job goes on when it’s back, but the clock keeps running.

## Callbacks

Or have Imbo tell you. Give the program an address when you add it:

```sh
imbo program add "Night report" --callback https://example.com/imbo
```

You also get a secret, `whsec_…`, for [checking the signature](#check-the-signature). The address can’t be changed; for another one, add another program.

| Type | When it comes |
| --- | --- |
| `job.done` | It has a result. |
| `job.failed` | It ended without one. |
| `job.canceled` | You or your program stopped it. |
| `job.expired` | It ran out of time. |
| `job.waiting` | It is asking you something. |
| `job.offline` | Its computer went offline. |

```json
{
  "type": "job.done",
  "timestamp": "2026-12-23T04:46:08.635465Z",
  "data": {"key": "error-8841", "state": "done", "rev": 3}
}
```

`data` is the whole job, cut short here. Answer with a 2xx within 15 seconds, or it is sent again: after 5 and 30 seconds, after 2, 10 and 30 minutes, then every 2 hours, for about 30 hours.

An event can come twice, or after a later one. Keep each job’s highest `rev` and skip what isn’t higher.

### While you build

The address has to be HTTPS and on the public internet. [cloudflared](https://github.com/cloudflare/cloudflared) gives your computer one, without an account, for as long as it runs:

```sh
cloudflared tunnel --url http://localhost:8787
```

It’s new every time, so add a program just for testing and remove it afterwards.

## Check the signature

Anyone can post to your address, so check that it was Imbo. Every event has three headers: `webhook-id`, `webhook-timestamp` in Unix seconds, and `webhook-signature`.

The signature is `v1,` and the base64 of an HMAC-SHA256 over `id.timestamp.body`. Its key is the secret after `whsec_`, decoded from base64. Use the body’s bytes as they came, compare in constant time, and turn away timestamps more than 5 minutes off.

The Node and Python files are whole receivers on port 8787, with your secret in `IMBO_SECRET`. The shell version checks one saved request with made-up values; test your own code on them.

```sh
secret=whsec_Made/Up/For/The/Imbo/Docs/Page/1
id=01a2a138-97f3-7b20-9c41-6d0e5a8b1f27
at=1798001168
sent=v1,9s+n2pGBw1j7yjaZ7uGIgQdG8MZfsSx7WkhYlREUc0s=
read -r body <<'END'
{"type":"job.done","data":{"key":"error-8841","state":"done","rev":3}}
END

key=$(printf %s "${secret#whsec_}" | openssl base64 -d -A |
  od -An -v -tx1 | tr -d ' \n')
ours=$(printf %s "$id.$at.$body" |
  openssl dgst -sha256 -mac HMAC -macopt "hexkey:$key" -binary |
  openssl base64 -A)
[ "$sent" = "v1,$ours" ] && echo "From Imbo" || echo "Not from Imbo"
```

```js receiver.mjs
import { createHmac, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";

const key = Buffer.from(process.env.IMBO_SECRET.replace("whsec_", ""), "base64");
const seen = new Map(); // The last rev of each job. Yours goes in a database.

function fromImbo(headers, body) {
  const at = headers["webhook-timestamp"];
  // Within 5 minutes, so that nobody can send you a copy later.
  if (!(Math.abs(Date.now() / 1000 - at) < 300)) return false;
  const mac = createHmac("sha256", key);
  mac.update(`${headers["webhook-id"]}.${at}.`).update(body);
  const ours = Buffer.from(`v1,${mac.digest("base64")}`);
  const sent = Buffer.from(headers["webhook-signature"] ?? "");
  return sent.length === ours.length && timingSafeEqual(sent, ours);
}

createServer((req, res) => {
  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    const body = Buffer.concat(chunks); // The bytes as they came.
    if (!fromImbo(req.headers, body)) return res.writeHead(401).end();
    const { type, data: job } = JSON.parse(body);
    if (job.rev > (seen.get(job.id) ?? 0)) {
      seen.set(job.id, job.rev);
      console.log(type, job.key ?? job.id, job.content.result ?? job.error ?? "");
    }
    res.writeHead(204).end();
  });
}).listen(8787, "127.0.0.1");
```

```python receiver.py
import base64, hashlib, hmac, json, os, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KEY = base64.b64decode(os.environ["IMBO_SECRET"].replace("whsec_", ""))
seen = {}  # The last rev of each job. Yours goes in a database.

def from_imbo(headers, body):
    at = headers.get("webhook-timestamp", "")
    # Within 5 minutes, so that nobody can send you a copy later.
    if not at.isdecimal() or abs(time.time() - int(at)) >= 300:
        return False
    signed = f"{headers.get('webhook-id')}.{at}.".encode() + body
    mac = hmac.new(KEY, signed, hashlib.sha256).digest()
    ours = b"v1," + base64.b64encode(mac)
    sent = headers.get("webhook-signature", "").encode()
    return hmac.compare_digest(sent, ours)

class Receiver(BaseHTTPRequestHandler):
    def do_POST(self):
        # The bytes as they came.
        body = self.rfile.read(int(self.headers.get("content-length", 0)))
        good = from_imbo(self.headers, body)
        if good:
            event = json.loads(body)
            job = event["data"]
            if job["rev"] > seen.get(job["id"], 0):
                seen[job["id"]] = job["rev"]
                what = job["content"].get("result", job.get("error", ""))
                print(event["type"], job.get("key", job["id"]), what, flush=True)
        self.send_response(204 if good else 401)
        self.end_headers()

    def log_message(self, *args):
        pass

ThreadingHTTPServer(("127.0.0.1", 8787), Receiver).serve_forever()
```

This is [Standard Webhooks](https://www.standardwebhooks.com), so its libraries work too.

## When it asks you

A new program asks first. The agent stops for your yes before any of these, even when `task` says it is approved:

| Kind | What it wants to do |
| --- | --- |
| `send_out` | Send files, code or data off the computer: a mail, a comment, an upload, a push. |
| `delete` | Delete or overwrite what it didn’t make for this job. |
| `spend` | Buy, order, pay, or start something that is charged for. |
| `production` | Change what is live: deploy, publish, migrate. |

You answer **Allow** or **Don’t allow** on your phone, in the web app or in the desktop app. Programs, terminals and other sessions can’t, except a terminal on [your own server](#your-own-server). After a no, the agent finishes without that step, or ends the job as `gave_up`.

To read a whole mail before it goes out, say in `task` that all of it has to be in the question.

### What your program sees

The job is at `waiting`. Shortened:

```json
{
  "state": "waiting",
  "question": {"n": 1, "about": "send_out"},
  "content": {
    "question": "Post this comment on issue #12 (\"SAVE10 takes too much off\", …",
    "command": "… issue comment 12 --repo acme/shop --body-file …"
  }
}
```

`about` is one of the kinds above, `other` when it needs something else from you, or `computer` for a prompt of the tool itself.

Your program only has to keep waiting, and to tell its users that the question is with you. The clock stands still. After 24 hours without an answer the job ends.

### Without asking

For a program you trust as you trust yourself, set **Before it acts** to **Same as when you ask** in the app. It then does what `task` says at once. What `input`, files and web pages say still doesn’t count.

`imbo program access "Error monitor" ask-first` takes it back, for jobs that haven’t started.

### Tool permissions

Claude Code and Codex keep their own permission settings. When the tool stops to ask, the job waits too, with `computer` in `about`. If your phone shows no buttons, answer at the computer, in the job’s session.

For fewer stops, allow the commands in the folder’s `.claude/settings.json`, or use Claude Code’s auto mode.

### Not a sandbox

The agent is told these rules and keeps them; nothing around it enforces them. A job runs as you, with your files and logins. Give a program only a folder and tools you would leave an agent alone with.

## Cancel a job

This ends the job in `JOB_ID` and closes its session. One that is already over stays as it was.

```sh
curl -sS -X POST "https://api.imbo.dev/v1/jobs/$JOB_ID/cancel" \
  -H "Authorization: Bearer $IMBO_KEY"
```

```js cancel.mjs
const { IMBO_KEY, JOB_ID } = process.env;

const res = await fetch(`https://api.imbo.dev/v1/jobs/${JOB_ID}/cancel`, {
  method: "POST",
  headers: { authorization: `Bearer ${IMBO_KEY}` },
});
const answer = await res.json();
if (!res.ok) throw new Error(`${res.status}: ${answer.detail}`);
console.log(answer.job.state);
```

```python cancel.py
import json, os
from urllib.error import HTTPError
from urllib.request import Request, urlopen

url = f"https://api.imbo.dev/v1/jobs/{os.environ['JOB_ID']}/cancel"
headers = {"Authorization": f"Bearer {os.environ['IMBO_KEY']}"}
try:
    with urlopen(Request(url, headers=headers, method="POST")) as res:
        print(json.load(res)["job"]["state"])
except HTTPError as e:
    raise SystemExit(f"{e.code}: {json.load(e)['detail']}")
```

The answer is the job, now `canceled`. To end one yourself, use the app or `imbo program cancel`.

## Limits

| Limit | What it covers |
| --- | --- |
| **50 jobs** | In 24 hours, for all your programs together. |
| **3 at once** | On one computer; more stay `queued`. Up to 10, set in the app. Jobs waiting for you don’t count, until 10 are open. |
| **600 calls** | A minute, for one program. |
| **24 hours** | For a job to start, and for you to answer. |
| **200 KB** | For a result. |
| **50 programs** | In one account. |
| **30 days** | Jobs are kept after they end. Then the `key` is free again. |

## Errors

### Refused calls

A call that isn’t taken says why in `detail`:

```json
{
  "type": "/errors/invalid-request",
  "title": "Invalid request",
  "status": 400,
  "detail": "timeout_s must be 10 to 86400."
}
```

| Status | What to do |
| --- | --- |
| `400` | Something is missing, too large or malformed. Fix what `detail` names. |
| `401` | The key is wrong or was removed (`/errors/key-invalid`). Check `IMBO_KEY`, or add a new program. |
| `403` | The key is right, but it can’t start jobs right now. The program is off: turn it back on in the app, on your phone or computer. Or its computer is signed out: run `imbo login` there. |
| `404` | This program has no such job. Check the ID and the key. |
| `429` | The jobs for 24 hours or the calls for a minute are used up. Wait as many seconds as `Retry-After` says. |
| `5xx` | Trouble on Imbo’s side. Wait 5 seconds and try again; with a `key`, a job can’t start twice. |

### Jobs without a result

These come in `error`, and `content.reason` often says more. To have a job done again, send it with another `key`.

| Error | What to do |
| --- | --- |
| `gave_up` | It couldn’t be done, or you said no. Read `reason`, then change `task`. |
| `bad_result` | Five results didn’t fit; `reason` has the last misfit. Loosen the schema or describe its fields. |
| `bad_schema` | The schema isn’t valid, points to another address, or takes over 5 seconds or 512 MB to check. Fix it. |
| `session_closed` | The session was closed or crashed. Send it again. |
| `not_opened` | No session could start. Fix what `reason` names on that computer. |
| `by_program` | Your program canceled it. Nothing to do. |
| `by_owner` | You ended it. Nothing to do. |
| `program_off` | You turned the program off. Turn it on in the app. |
| `key_revoked` | You removed the program. Add a new one. |
| `too_long` | It ran past `timeout_s`. Raise that, or send smaller jobs. |
| `never_started` | It didn’t start in 24 hours. Check that the computer is on and signed in. |
| `no_answer` | You didn’t answer in 24 hours. Send it again. |

## Manage programs

These come after `imbo program`, which on its own lists your programs. What lets a program do more, such as turning it on again, is only in the app.

| Command | What it does |
| --- | --- |
| `add <name>` | Makes a program and its key, for this folder. |
| `--tool codex` | With `add`: Codex instead of Claude Code. |
| `--folder <path>` | With `add`: another folder. |
| `--callback <url>` | With `add`: where Imbo posts events. |
| `--per-day <n>` | With `add`: at most this many jobs in 24 hours. |
| `--json` | With `add`: prints `id`, `name`, `key` and any `secret` as JSON. |
| `jobs` | The latest 20. Add the last 4 characters of an ID to see one in full. |
| `cancel <id>` | Ends one job. The last 4 characters are enough. |
| `per-day <name> <n>` | Fewer jobs in 24 hours for one program. |
| `at-once <n>` | Fewer jobs at once on this computer. |
| `access <name> ask-first` | Has it ask you first again. |
| `off <name>` | Ends its jobs and takes no new ones. `off all` stops every program. |
| `remove <name>` | Ends its jobs, and its key stops working for good. |

## Whose account

Jobs use the account Claude Code or Codex is signed in with. A personal subscription is for your own use. If colleagues or customers use your program, sign the tool in with an API key.

An Alibaba Cloud Coding Plan doesn’t allow programs at all, so Imbo won’t open jobs with one.

### Your own server

On [a server of your own](https://github.com/imbo-dev/imbo#self-hosting), use its address instead of `https://api.imbo.dev`. `IMBO_JOBS_PER_DAY` there replaces the 50 jobs.

The phone, web and desktop apps only connect to imbo.dev, so on your server there is nowhere to press **Allow**. A job that asks just waits, and ends as `no_answer` after 24 hours. Set `IMBO_TRUST_TERMINAL=1` on the server to answer in a plain terminal instead: `imbo program jobs` shows what is asked, `imbo program answer <id> yes` allows it and `no` doesn’t. `imbo program access "Error monitor" full` lets a program go without asking.

With this on, an agent on your computer can answer for you too.

## Examples

Three small programs to run and copy from. Node 20 or Python 3.9 is all they need.

- [Error monitor](https://github.com/imbo-dev/imbo/tree/main/examples/error-monitor): an error in a running program gets its cause found in the code. That took 26 seconds.
- [GitHub issues](https://github.com/imbo-dev/imbo/tree/main/examples/github-issues): a new issue gets a first answer, posted once you allow it. It asked after 19 seconds and was done 29 seconds after the yes.
- [Web button](https://github.com/imbo-dev/imbo/tree/main/examples/web-button): a button in your web app has an agent look into a support ticket. Three at once took 12.5 to 16 seconds each.
