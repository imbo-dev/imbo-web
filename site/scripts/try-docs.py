#!/usr/bin/env python3
"""把接入说明里的代码一段一段真跑一遍，对着本机起的服务端：curl、Node、Python 三种，中英两份。

    IMBO_TEST_HOME=/tmp/imbo-docs IMBO_TEST_PORT=18551 python3 scripts/try-docs.py <主仓库> en
    IMBO_TEST_HOME=/tmp/imbo-docz IMBO_TEST_PORT=18552 python3 scripts/try-docs.py <主仓库> zh

主仓库要先 cargo build 过，起服务端和建账号借它的 scripts/local-env.sh 和 job-tests.py。接活的
电脑由这个脚本扮：接到就开工，一秒后交一份合格式的结果，所以不用装编程工具，也不花额度。
代码按正文原样存成文件去跑，只换接口地址和 8787 端口。有一段没跑通就以 1 退出。
"""
import base64, hashlib, hmac, http.client, importlib.util, json, os, re, shutil, socket, subprocess, sys, threading, time
from pathlib import Path

REPO, LANG = Path(sys.argv[1]).resolve(), sys.argv[2]
DOC = Path(__file__).resolve().parent.parent / "src/docs" / f"jobs.{LANG}.md"
HOME = os.environ.setdefault("IMBO_TEST_HOME", f"/tmp/imbo-doc-{LANG}")
os.environ.setdefault("IMBO_TEST_PORT", "18551")
os.environ.update(L=HOME, IMBO=str(REPO / "target/debug/imbo"), I=str(REPO / "target/debug/imbo"), S=str(REPO / "target/debug/imbo-server"))
spec = importlib.util.spec_from_file_location("job", REPO / "scripts/job-tests.py")
J = importlib.util.module_from_spec(spec)
spec.loader.exec_module(J)
P, API = J.P, f"http://127.0.0.1:{J.P.PORT}"
WORK, FAILS, SHOW = Path(HOME) / "docs", 0, "-v" in sys.argv


def say(good, what, text=""):
    global FAILS
    FAILS += not good
    print(f"{'ok  ' if good else 'FAIL'} {LANG}  {what}", flush=True)
    if text and (SHOW or not good):
        print("".join(f"       | {line}\n" for line in text.strip().splitlines()[:40]), end="", flush=True)


def blocks():
    """[(在哪一节, [(语言, 文件名, 代码), …])]，连着的几块是一组。"""
    text, out, end, head = DOC.read_text(), [], -1, ""
    for m in re.finditer(r"^(#{2,3}) ([^\n]+)$|^```(\w+)(?: (\S+))?\n(.*?)^```$", text, re.M | re.S):
        if m[1]:
            head = m[2]
            continue
        one = (m[3], m[4], m[5])
        if out and not text[end : m.start()].strip() and out[-1][1][-1][0] in ("sh", "js") and m[3] in ("js", "python"):
            out[-1][1].append(one)
        else:
            out.append((head, [one]))
        end = m.end()
    return out


def sample(s):
    """照着 schema 编一份最小的合格结果。"""
    if "enum" in s:
        return s["enum"][0]
    kind = s.get("type", "string")
    if kind == "object":
        return {k: sample(v) for k, v in s.get("properties", {}).items()}
    if kind == "array":
        return [sample(s.get("items", {}))]
    return {"string": "checkout.py", "number": 1, "integer": max(1, s.get("minimum", 1)), "boolean": True}[kind]


class Agent(threading.Thread):
    """替电脑上的 agent 干活。任务里写着 ASK 的先问一句，写着 HOLD 的一直干着。"""

    def __init__(self, pc):
        super().__init__(daemon=True)
        self.pc = pc
        self.start()

    def run(self):
        while True:
            order = self.pc.got("job", wait=1)
            if order:
                threading.Thread(target=self.work, args=(order["job_id"], order["content"]), daemon=True).start()

    def work(self, id, content):
        actor, task = self.pc.open(id), content["task"]
        time.sleep(1)
        if "HOLD" in task:
            return
        if "ASK" in task:
            self.pc.report(id, actor, "ask", "send_out", question="Send it?")
            time.sleep(1)
            J.req("POST", f"/v1/programs/jobs/{id}/answer", P.app_token("dave@imbo.test"), {"n": 1, "allow": True, "content": {}})
        schema = content.get("schema")
        s, b, _ = self.pc.report(id, actor, "done", **({"result": sample(schema)} if schema else {"result": {"ok": True}}))
        if s != 200:
            say(False, "假电脑交结果", f"{s} {b}")


class Relay(J.Address):
    """程序填给 Imbo 的回调地址：转给正在试的那个收件程序，记下它回了什么。"""

    def __init__(self):
        super().__init__()
        self.to, self.codes = None, []
        outer, base = self, self.RequestHandlerClass

        class H(base):
            def do_POST(self):
                body = self.rfile.read(int(self.headers["content-length"]))
                sent = {k: v for k, v in self.headers.items() if k.lower().startswith(("webhook-", "content-type"))}
                code = post(outer.to, self.path, body, sent) if outer.to else 204
                outer.codes.append((json.loads(body)["type"], json.loads(body)["data"]["id"], code))
                self.send_response(code)
                self.send_header("content-length", "0")
                self.end_headers()

        self.RequestHandlerClass = H


def post(port, path, body, headers):
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    c.request("POST", path, body, headers)
    code = c.getresponse().status
    c.close()
    return code


def signed(secret, body, at=None, id="msg_1"):
    at = str(int(at or time.time()))
    mac = hmac.new(base64.b64decode(secret.removeprefix("whsec_")), f"{id}.{at}.".encode() + body, hashlib.sha256)
    return {"content-type": "application/json", "webhook-id": id, "webhook-timestamp": at,
            "webhook-signature": "v1," + base64.b64encode(mac.digest()).decode()}


def free():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Try:
    def __init__(self):
        P.up("alice:bob", IMBO_WEB_ORIGIN=P.ORIGIN, IMBO_CALLBACK_PRIVATE="1", IMBO_JOBS_PER_DAY="500")
        self.home, self.relay = J.home(), Relay()
        self.pc = J.Computer(self.home)
        self.program, self.key, self.secret = J.add(self.pc, callback=self.relay.url)
        Agent(self.pc)
        WORK.mkdir(parents=True, exist_ok=True)

    def job(self, how="", **more):
        """一件现成的活，给要用 JOB_ID 的那几段。"""
        return J.start(self.key, f"{how} Do it.", **more)[1]["job"]["id"]

    def command(self, lang, name, code, n, port):
        """存成文件，换掉地址和端口；怎么跑。"""
        code = code.replace("https://api.imbo.dev", API).replace("8787", str(port))
        at = WORK / f"{n:02}-{lang}"
        at.mkdir(exist_ok=True)
        file = at / (name or "run.sh")
        file.write_text(code)
        return {"sh": ["bash", "-eo", "pipefail"], "js": ["node"], "python": ["python3", "-B"]}[lang] + [str(file)], at

    def env(self, **more):
        clean = {k: v for k, v in os.environ.items() if not k.startswith("IMBO_")}
        return {**clean, "NO_PROXY": "*", "PYTHONUNBUFFERED": "1", "IMBO_KEY": self.key, "IMBO_SECRET": self.secret, **more}

    def once(self, what, lang, name, code, n):
        """跑完就退的那种：退出码 0，打印里有活的编号或结果，没有报错的字样。"""
        cmd, at = self.command(lang, name, code, n, 0)
        more = {}
        if "JOB_ID" in code:
            more["JOB_ID"] = self.job("HOLD" if "cancel" in code else "ASK" if "waiting" in code else "")
            time.sleep(0.3)
        t = time.time()
        r = subprocess.run(cmd, cwd=at, env=self.env(**more), capture_output=True, text=True, timeout=90)
        out = r.stdout + r.stderr
        bad = re.search(r"Traceback|Error:|/errors/|command not found|curl: \(|\"?\b(failed|expired)\b", out)
        say(r.returncode == 0 and r.stdout.strip() and not bad, f"{what}  {time.time() - t:.1f} 秒", out)
        if "cancel" in code and more:
            j = J.job(self.key, more["JOB_ID"])
            say(j["state"] == "canceled" and j["error"] == "by_program", f"{what}  活真的停了", str(j)[:200])

    def server(self, what, lang, name, code, n):
        """收回调的那种：Imbo 真发来的要收，改过的、旧的、没签的都不收，同一条来两次只算一次。"""
        port = free()
        cmd, at = self.command(lang, name, code, n, port)
        path = re.search(r"""["'](/[a-z/-]*(?:imbo|hook|callback)[a-z/-]*)["']""", code)
        path = path[1] if path else "/imbo"
        said = open(at / "out.txt", "w+")
        p = subprocess.Popen(cmd, cwd=at, env=self.env(), stdout=said, stderr=subprocess.STDOUT)
        heard = lambda: (at / "out.txt").read_text()
        try:
            end = time.time() + 8
            while time.time() < end:
                with socket.socket() as s:
                    if s.connect_ex(("127.0.0.1", port)) == 0:
                        break
                time.sleep(0.05)
            self.relay.to, self.relay.codes = port, []
            id = self.job("ASK")
            end = time.time() + 12
            while not any(k == "job.done" and i == id for k, i, _ in self.relay.codes) and time.time() < end:
                time.sleep(0.1)
            time.sleep(0.3)
            mine = [(k, c) for k, i, c in self.relay.codes if i == id]
            say([k for k, _ in mine] == ["job.waiting", "job.done"] and all(200 <= c < 300 for _, c in mine), f"{what}  Imbo 发来的都收下 {mine}", heard())
            if "webhook-signature" not in code.lower():
                return
            body = json.dumps({"type": "job.done", "timestamp": "2026-12-23T02:10:31.846Z", "data": {**J.job(self.key, id), "id": "0" * 8, "rev": 9}}).encode()
            send = lambda b, h: post(port, path, b, h)
            other = "whsec_" + base64.b64encode(b"x" * 32).decode()
            got = {"改过一个字": send(body.replace(b"done", b"dome", 1), signed(self.secret, body)), "别人签的": send(body, signed(other, body)),
                   "十分钟前的": send(body, signed(self.secret, body, time.time() - 600)), "没签名": send(body, {"content-type": "application/json"})}
            say(all(400 <= c < 500 for c in got.values()), f"{what}  该挡的都挡了 {got}", heard())
            before = heard()
            first = send(body, signed(self.secret, body)); time.sleep(0.2); one = heard()
            again = send(body, signed(self.secret, body)); time.sleep(0.2); two = heard()
            say(first // 100 == 2 and again // 100 == 2 and one != before and one == two, f"{what}  同一条来两次只算一次", heard())
        finally:
            self.relay.to = None
            p.terminate()
            p.wait()

    def shell(self, what, code, n):
        """只有命令行的那几块：imbo 的命令真跑，用 alice 的登录：她有真的后台程序，别的几段用的那台电脑是假的。"""
        lines = [l for l in code.splitlines() if re.match(r"\s*(imbo |cd |export |mkdir )", l)]
        if not any("imbo " in l for l in lines):
            return say(True, f"{what}  没有 imbo 的命令，跳过")
        home, folder = WORK / "home", WORK / "home/work/shop"
        folder.mkdir(parents=True, exist_ok=True)
        real = str(folder.resolve())
        (home / ".claude.json").write_text(json.dumps({"projects": {real: {"hasTrustDialogAccepted": True}, str(home.resolve()): {"hasTrustDialogAccepted": True}}}))
        (home / ".codex").mkdir(exist_ok=True)
        (home / ".codex/config.toml").write_text(f'[projects."{real}"]\ntrust_level = "trusted"\n')
        (home / "bin").mkdir(exist_ok=True)
        link = home / "bin/imbo"
        if not link.exists():
            link.symlink_to(REPO / "target/debug/imbo")
        env = self.env(HOME=str(home), PATH=f"{home}/bin:{os.environ['PATH']}", IMBO_HOME=f"{HOME}/alice", CLAUDE_CONFIG_DIR="", CODEX_HOME=str(home / ".codex"))
        env.pop("CLAUDE_CONFIG_DIR")
        script = "set -e\ncd ~/work/shop\n" + "\n".join(re.sub(r"(imbo program remove .+?)(\s+#|$)", r"\1 --yes\2", l) for l in lines)
        r = subprocess.run(["bash", "-c", script], cwd=folder, env=env, capture_output=True, text=True, timeout=60, stdin=subprocess.DEVNULL)
        say(r.returncode == 0, what, script + "\n---\n" + r.stdout + r.stderr)


def main():
    try:
        t = Try()
        for n, (head, group) in enumerate(blocks()):
            for lang, name, code in group:
                what = f"{n:02} {head or '开场'} · {name or lang}"
                if lang in ("json", "text"):
                    if lang == "json":
                        try:
                            json.loads(code)
                            say(True, f"{what}  是合法的 JSON")
                        except ValueError as e:
                            say(False, f"{what}  不是合法的 JSON", f"{e}\n{code}")
                elif lang == "sh" and len(group) == 1 and "curl" not in code:
                    t.shell(what, code, n)
                elif "8787" in code and lang != "sh":
                    t.server(what, lang, name, code, n)
                else:
                    t.once(what, lang, name, code, n)
    finally:
        subprocess.run(["sh", P.ENV, "down"], capture_output=True)
        shutil.rmtree(HOME, ignore_errors=True)
    print(f"{LANG}: {FAILS} 处没过" if FAILS else f"{LANG}: 全过")
    sys.exit(FAILS > 0)


if __name__ == "__main__":
    main()
