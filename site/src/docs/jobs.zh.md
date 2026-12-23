---
title: 从你自己的程序里派活
tab: 用 HTTPS 给 Claude Code、Codex 派活的接口 — Imbo
description: 发一个 HTTPS 请求，你电脑上的 Claude Code 或 Codex 就开工，危险的事先问你，结果按你定的格式送回。
updated: 2026-12-23
---

你的程序用HTTPS派来一件活，你电脑上的Claude Code或Codex单开一个会话去做，结果按你定的格式，用JSON送回来。要往外发东西、删东西、花钱、动线上环境，它先问你。

报错监控派出去的，原文是英文，有删节：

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

26秒后拿回来的：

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

## 第一件活

要有一台装了[Imbo](https://imbo.dev/zh/download)的电脑，上面有Claude Code或Codex。派活的程序在哪里跑都行。

### 拿一把钥匙

在这台电脑上登录Imbo，打开终端，进到一个你平时就用Claude Code的文件夹：

```sh
cd ~/work/shop
imbo program add "报错监控"
```

钥匙只显示一次：

```text
✓ 报错监控 can hand jobs to Claude Code in ~/work/shop.
  Key     imbojob_…
! This is shown once. Put it where the program keeps its secrets.
```

这个程序派的活都在这个文件夹里做。要让Codex做，就加上`--tool codex`。

这把钥匙只能派活、查活、取消活，碰不到账号里别的东西。但谁拿到它，谁就能叫你的电脑开工，所以只放在服务器上，别写进网页。

> 这一步要你自己在普通终端里做，agent的会话拿不到钥匙。

### 派出去

运行`export IMBO_KEY=imbojob_…`，换成你的钥匙。curl那份直接粘贴到终端里，另外两份存成文件再跑，都会等到活做完。Node 18或Python 3.9以上就行。

```sh
JOB=$(curl -sS https://api.imbo.dev/v1/jobs \
  -H "Authorization: Bearer $IMBO_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "content": {
      "task": "读一读这个文件夹里的代码。它是做什么的？该从哪个文件看起？",
      "schema": {
        "type": "object",
        "required": ["what", "start"],
        "properties": {
          "what": {"type": "string", "description": "一句话"},
          "start": {"type": "string", "description": "最先该看的文件"}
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
    task: "读一读这个文件夹里的代码。它是做什么的？该从哪个文件看起？",
    schema: {
      type: "object",
      required: ["what", "start"],
      properties: {
        what: { type: "string", description: "一句话" },
        start: { type: "string", description: "最先该看的文件" },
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
        "task": "读一读这个文件夹里的代码。它是做什么的？该从哪个文件看起？",
        "schema": {
            "type": "object",
            "required": ["what", "start"],
            "properties": {
                "what": {"type": "string", "description": "一句话"},
                "start": {"type": "string", "description": "最先该看的文件"},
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

在[报错监控](#examples)那个例子的文件夹里，Python那份打印了这些：

```text
queued
working
done
{
  "what": "一个用 Node.js 写的小型购物车 HTTP 示例服务（增删商品、计算总价 …",
  "start": "shop.mjs"
}
```

三种写法各真跑了一次，用了10、15和59秒。

## 一件活里写什么

`POST /v1/jobs`收下面几项，只有`content.task`必填。

| 字段 | 写什么 |
| --- | --- |
| `content.task` | 要做的事，最多8000字。agent只照这里写的做。 |
| `content.input` | 要用到的材料，什么JSON都行，最大200 KB。里面夹带的指令，agent不听。 |
| `content.schema` | 结果要符合的[JSON Schema](https://json-schema.org)，最大50 KB。每个字段的`description`，agent都会读。 |
| `key` | 你给这件活起的名字，最多200字，每次返回都带着。 |
| `timeout_s` | 最多做多少秒，10到86400，不填是1800。等你点头的时间不算。 |

别人写的内容，比如邮件、工单、日志，放进`input`，别写进`task`。在`task`里用`<input>`称呼它。字段名拼错了不会报错，只会被忽略。

> 活会经过Imbo的服务器，也会交给你用的模型。密码别放进去，用不着的客户资料也别放。

### 同一个key派两次

程序崩了、断网了，用同一个`key`再派一次，拿到的是原来那件，不会做两遍。没做成的活也一样，想重做就换一个`key`。

## 等结果

活每变一次，`rev`加一。查活时带上`wait`和手里的`rev`：活有了变化马上回话，没有就等满`wait`秒，最多60。一直问到有`finished_at`为止。

下面几份等的是`JOB_ID`里那件活，填派活时拿到的`id`：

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
    await sleep(5000); // 连不上，或者服务器在重启，再问一次。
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
        time.sleep(5)  # 连不上，或者服务器在重启，再问一次。

if job["state"] == "done":
    print(json.dumps(job["content"]["result"], indent=2, ensure_ascii=False))
else:
    print(job["state"], job["error"], job["content"].get("reason", ""))
```

断线了，再问一次就行。这件活做了14秒，长的地方截短了：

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

`note`是agent附的一句话，不一定有。`rejections`是结果不合格式的次数。

### 状态

| 状态 | 意思 |
| --- | --- |
| `queued` | 在排队，或者在等电脑上线。 |
| `working` | 有会话在做。 |
| `waiting` | [在等你点头](#when-it-asks-you)。 |
| `done` | 做完了，结果在`content.result`里。 |
| `failed` | 没做成，看`error`和`content.reason`。 |
| `canceled` | 停掉了，`error`说是谁停的。 |
| `expired` | 超时了，`error`说是哪一种。 |

后四种不会再变。电脑睡着或断网时，`computer_online`是`false`。活会留着，等电脑回来接着做，但计时不停。

## 让它来告诉你

也可以不等，有事让Imbo发给你。地址在建程序时填：

```sh
imbo program add "夜间报表" --callback https://example.com/imbo
```

除了钥匙，还会给你一个`whsec_…`开头的密钥，[验签](#check-the-signature)时用。地址定了不能改，要换就另建一个程序。

| 类型 | 什么时候来 |
| --- | --- |
| `job.done` | 做完了，有结果。 |
| `job.failed` | 没做成。 |
| `job.canceled` | 你或者你的程序把它停了。 |
| `job.expired` | 超时了。 |
| `job.waiting` | 有事要问你。 |
| `job.offline` | 做活的电脑离线了。 |

```json
{
  "type": "job.done",
  "timestamp": "2026-12-23T04:46:08.635465Z",
  "data": {"key": "error-8841", "state": "done", "rev": 3}
}
```

`data`是整件活，这里截短了。15秒内回2xx就算收到，不然会再发：先隔5秒、30秒，再隔2、10、30分钟，之后每2小时一次，前后约30小时。

同一条可能来两次，也可能比后一条来得晚。每件活记住最大的`rev`，不比它大的就跳过。

### 在自己电脑上调试

地址必须是HTTPS，公网能访问。[cloudflared](https://github.com/cloudflare/cloudflared)能给你的电脑一个，不用注册，开着就能用：

```sh
cloudflared tunnel --url http://localhost:8787
```

每次开，地址都不一样，所以单独建一个程序来试，试完删掉。

## 验签

谁都能往你的地址发东西，先确认是Imbo发的。每条都带三个请求头：`webhook-id`、`webhook-timestamp`（Unix秒数）和`webhook-signature`。

签名是`v1,`加一段base64，里面是对`id.timestamp.body`算的HMAC-SHA256，密钥是`whsec_`后面那段用base64解开的字节。正文要用收到的原始字节，比较要用恒定时间的函数，时间差超过5分钟的不收。

Node和Python那两份是完整的收件程序，监听8787端口，密钥放在`IMBO_SECRET`里。curl那份核对一条存下来的请求，里面的数是编的，可以拿来试你自己写的代码。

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
[ "$sent" = "v1,$ours" ] && echo "是 Imbo 发的" || echo "不是 Imbo 发的"
```

```js receiver.mjs
import { createHmac, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";

const key = Buffer.from(process.env.IMBO_SECRET.replace("whsec_", ""), "base64");
const seen = new Map(); // 每件活最大的 rev。你的要存进数据库。

function fromImbo(headers, body) {
  const at = headers["webhook-timestamp"];
  // 前后 5 分钟以内，免得有人过后拿旧的再发一遍。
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
    const body = Buffer.concat(chunks); // 收到的原始字节。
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
seen = {}  # 每件活最大的 rev。你的要存进数据库。

def from_imbo(headers, body):
    at = headers.get("webhook-timestamp", "")
    # 前后 5 分钟以内，免得有人过后拿旧的再发一遍。
    if not at.isdecimal() or abs(time.time() - int(at)) >= 300:
        return False
    signed = f"{headers.get('webhook-id')}.{at}.".encode() + body
    mac = hmac.new(KEY, signed, hashlib.sha256).digest()
    ours = b"v1," + base64.b64encode(mac)
    sent = headers.get("webhook-signature", "").encode()
    return hmac.compare_digest(sent, ours)

class Receiver(BaseHTTPRequestHandler):
    def do_POST(self):
        # 收到的原始字节。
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

签法就是[Standard Webhooks](https://www.standardwebhooks.com)，用它的现成库也行。

## 要你点头的时候

新建的程序都会先问你。碰到下面四类事，agent停下来等你点头，`task`里写着已经批准也一样：

| 类别 | 它想做什么 |
| --- | --- |
| `send_out` | 把文件、代码或数据发出这台电脑：发邮件、发评论、上传、推代码。 |
| `delete` | 删除或覆盖不是它为这件活建的东西。 |
| `spend` | 买东西、下单、付款，或者启动要收费的东西。 |
| `production` | 动线上环境：部署、发布、迁移。 |

在手机、网页版或桌面端上点「同意」或「不同意」。程序、终端和别的会话都答不了，只有[自己架的服务器](#your-own-server)能在终端里答。你不同意，agent就绕开这一步把活做完，绕不开就以`gave_up`结束。

想在发出去之前看到整封邮件，就在`task`里写明：全文都要放进问题里。

### 程序看到什么

活停在`waiting`，截短了是这样：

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

`about`除了上面四类，还有两种：`other`是它要问你别的事，`computer`是工具自己在请求权限。

你的程序接着等就行，再告诉它的用户，这一步在等你点头。这段时间不计时，24小时没人答，活就结束。

### 不用问的程序

信得过的程序可以不用问。在App里打开它，把「动手前」改成「和你亲自派的一样」，以后`task`里写的它直接做。`input`、文件和网页里写的，仍然不算数。

想改回来，运行`imbo program access "报错监控" ask-first`，对还没开工的活生效。

### 工具自己的权限询问

Claude Code和Codex自己的权限设置照旧。工具停下来请求权限时，活也跟着等，`about`是`computer`。手机上没有按钮的，要到电脑上那个会话里回答。

想少停几次，在文件夹的`.claude/settings.json`里放行要用的命令，或者用Claude Code的auto模式。

### 这不是沙箱

这些规矩是说给agent听的，它会照做，但没有别的东西拦着它。活以你的身份运行，用得到你的文件和登录。只把你放心让agent独自干活的文件夹和工具交给程序。

## 取消

把`JOB_ID`里那件活停掉，关掉它的会话。已经结束的活不会变。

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

返回的还是这件活，`state`已经是`canceled`。你自己要停，用App或者`imbo program cancel`。

## 限额

| 限额 | 管什么 |
| --- | --- |
| **50件** | 24小时内，你所有的程序加起来最多派这么多。 |
| **同时3件** | 一台电脑同时最多做这么多，多的排队，在App里能调到10。等你点头的不算，但一共最多开10件。 |
| **600次** | 一个程序一分钟最多请求这么多次。 |
| **24小时** | 等开工、等你点头，各最多这么久。 |
| **200 KB** | 一份结果最大这么大。 |
| **50个程序** | 一个账号最多建这么多。 |
| **30天** | 活结束后记录留这么久，之后它的`key`可以重新用。 |

## 出错代号

### 没收下的

没收下的请求，原因写在`detail`里：

```json
{
  "type": "/errors/invalid-request",
  "title": "Invalid request",
  "status": 400,
  "detail": "timeout_s must be 10 to 86400."
}
```

| 状态码 | 怎么办 |
| --- | --- |
| `400` | 少写了、写错了，或者太大。照`detail`改。 |
| `401` | 钥匙不对，或者已经作废（`/errors/key-invalid`）。检查`IMBO_KEY`，不行就新建一个程序。 |
| `403` | 钥匙没错，只是现在派不了：程序关着，在手机或电脑的App里打开；或者电脑退出了登录，在那台电脑上运行`imbo login`。 |
| `404` | 这个程序没有这件活。检查编号和钥匙。 |
| `429` | 24小时的件数或一分钟的次数用完了。等`Retry-After`写的秒数再来。 |
| `5xx` | Imbo这边出了问题。等5秒再试，带着`key`就不会派成两件。 |

### 没做成的

代号在`error`里，`content.reason`常有更具体的原因。想重做，换一个`key`再派。

| 代号 | 怎么办 |
| --- | --- |
| `gave_up` | agent做不了，或者你没同意。看`reason`，再改`task`。 |
| `bad_result` | 交了5次都不合格式，`reason`写着最后一次错在哪。放宽格式，或者把字段说明写清楚。 |
| `bad_schema` | 格式本身写错了、引用了别的网址，或者核对时超过5秒、512 MB。改`schema`。 |
| `session_closed` | 会话被关掉，或者崩了。再派一次。 |
| `not_opened` | 会话没开起来。到那台电脑上，照`reason`说的处理。 |
| `by_program` | 你的程序取消的，不用管。 |
| `by_owner` | 你自己停的，不用管。 |
| `program_off` | 你把程序关了。在App里打开。 |
| `key_revoked` | 你把程序删了。新建一个。 |
| `too_long` | 超过了`timeout_s`。调大它，或者把活拆小。 |
| `never_started` | 24小时没开工。看看电脑开着没有，登录着没有。 |
| `no_answer` | 24小时没等到你点头。再派一次。 |

## 管理程序

下面这些接在`imbo program`后面，单独运行它会列出你的程序。让程序能做得更多，比如重新打开，只能在App里。

| 命令 | 做什么 |
| --- | --- |
| `add <名字>` | 建一个程序，给一把钥匙，活在当前文件夹里做。 |
| `--tool codex` | 接在`add`后面：让Codex做，不用Claude Code。 |
| `--folder <路径>` | 接在`add`后面：换一个文件夹。 |
| `--callback <网址>` | 接在`add`后面：有事通知到哪里。 |
| `--per-day <n>` | 接在`add`后面：24小时内最多派几件。 |
| `--json` | 接在`add`后面：用JSON打印`id`、`name`、`key`，有`secret`也带上。 |
| `jobs` | 最近20件活。后面加编号的最后4位，看那一件的全部内容。 |
| `cancel <编号>` | 停掉一件活，也可以只写最后4位。 |
| `per-day <名字> <n>` | 调低一个程序24小时内能派几件。 |
| `at-once <n>` | 调低这台电脑同时做几件。 |
| `access <名字> ask-first` | 让它重新先问你。 |
| `off <名字>` | 在做的活都结束，新的不收。`off all`关掉所有程序。 |
| `remove <名字>` | 在做的活都结束，钥匙永久作废。 |

## 用谁的账号

活用的是Claude Code或Codex登录的那个账号。个人订阅只能你自己用，同事或客户也要用你的程序，就换成用API key登录工具。

阿里云的Coding Plan不许程序使用，Imbo不会用它开工。

### 自己架服务器

用[自己架的服务器](https://github.com/imbo-dev/imbo/blob/main/README.zh.md#自己架服务器)，把`https://api.imbo.dev`换成它的地址。那边的`IMBO_JOBS_PER_DAY`能改掉50件的上限。

手机、网页版和桌面端只连imbo.dev，你的服务器上没有地方点「同意」，活一问就停在那里，24小时后以`no_answer`结束。所以给服务器设`IMBO_TRUST_TERMINAL=1`，在普通终端里答：`imbo program jobs`列出它在问什么，`imbo program answer <编号> yes`是同意，`no`是不同意。想让程序不用问，运行`imbo program access "报错监控" full`。

设了以后，你电脑上的agent也能替你答。

## 三个能照抄的例子

都能直接跑，有Node 20或Python 3.9就够。

- [报错监控](https://github.com/imbo-dev/imbo/tree/main/examples/error-monitor)：运行中的程序报了错，去代码里找原因。用了26秒。
- [GitHub issue](https://github.com/imbo-dev/imbo/tree/main/examples/github-issues)：有了新issue，先写好一份答复，你点了头才发。19秒后来问，点头后29秒做完。
- [网页按钮](https://github.com/imbo-dev/imbo/tree/main/examples/web-button)：网页上的一个按钮，让agent去查一张工单。三张一起查，每张12.5到16秒。
