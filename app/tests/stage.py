#!/usr/bin/env python3
"""A local 2.0 server with something on it, for looking at the web app and for the scripts here.

    python3 tests/stage.py up                      # server, alice's computer with sessions, contacts, a group with a channel and a topic
    python3 tests/stage.py code alice@imbo.test    # the newest sign-in code sent there
    python3 tests/stage.py say bob alice "text"    # or to: main, channel, topic
    python3 tests/stage.py reply "Release notes" "text"    # one of alice's sessions, to her
    python3 tests/stage.py ask "pnpm test"         # a session's tool asks before it runs a command
    python3 tests/stage.py ask --file src/a.ts     # or before it changes a file
    python3 tests/stage.py there                   # one that may only take an answer in its own window; reads what it does
    python3 tests/stage.py api alice GET /v1/agents
    python3 tests/stage.py closed "Old checks"     # a Codex session of alice's that is over
    python3 tests/stage.py many bob 40             # that many more sessions of someone's
    python3 tests/stage.py job                     # a program hands over a job, which asks something
    python3 tests/stage.py cli alice inbox         # any imbo command on someone's computer
    python3 tests/stage.py speaks "Release notes" channel "text"    # one of alice's sessions, into a conversation or to a session
    python3 tests/stage.py hears bob "claude-code:<session ID>"     # what that session of theirs gets when it asks for its messages
    python3 tests/stage.py ago 12 30               # as if message 12 was said 30 hours earlier
    python3 tests/stage.py plugged off claude-code # alice's computer lets no sessions be opened from elsewhere, and has that connected
    python3 tests/stage.py down

Reads IMBO_TEST_HOME (short, /tmp/…), IMBO_TEST_PORT, WEB_ORIGIN (where the page is open) and IMBO_SCRIPTS (the
scripts folder of the imbo repo, beside this one's repo when unset). Nothing outside IMBO_TEST_HOME is touched.
"""

import glob
import http.client
import importlib.util
import json
import os
import re
import subprocess
import sys
import threading
import time
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.environ.get("IMBO_SCRIPTS") or os.path.join(HERE, "../../../crates/scripts")
if "L" not in os.environ:
    os.execvp("sh", ["sh", "-c", '. "$0/local-env.sh"; exec python3 "$@"', SCRIPTS, os.path.abspath(__file__), *sys.argv[1:]])

sys.path.insert(0, SCRIPTS)
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("spawn", f"{SCRIPTS}/spawn-tests.py")
W = importlib.util.module_from_spec(spec)
spec.loader.exec_module(W)
A, P, J, L, until = W.A, W.P, W.J, W.L, W.until
P.ORIGIN = os.environ.get("WEB_ORIGIN", "http://localhost:5190")
KEPT = f"{L}/stage.json"
GRACE = "77777777-aaaa-bbbb-cccc-00000000000"
DRAFT = "The bank answers after 31 seconds. We wait 40 from Monday on."


def do(method, path, who, body=None, actor=None):
    """As someone's App, or as the session `actor` on the computer whose token `who` is."""
    h = {"content-type": "application/json", "imbo-api": "2", "authorization": f"Bearer {who}"}
    if actor:
        h["imbo-actor-session"] = f"claude-code:{actor}"
    c = http.client.HTTPConnection("127.0.0.1", P.PORT, timeout=30)
    c.request(method, path, json.dumps(body) if body is not None else None, h)
    r = c.getresponse()
    raw = r.read()
    assert r.status < 300, (method, path, r.status, raw[:600])
    return json.loads(raw) if raw else None


def app(name):
    return P.app_token(f"{name}@imbo.test")


def computer(name):
    return P.computer_token(f"{L}/{name}")


def send(who, to, body, actor=None, **more):
    return do("POST", "/v1/messages", who, {"to": to, "body": body, "client_msg_id": uuid.uuid4().hex, **more}, actor)["message_id"]


def fake(who, n, title):
    """A session of theirs, and its agent ID."""
    P.imbo(who, "dev", "fake-session", GRACE + str(n), "--title", title)
    t = app(who)
    return until(lambda: next((a["id"] for a in do("GET", "/v1/agents", t)["agents"] if a["title"] == title), None), 15), GRACE + str(n)


def recorded():
    """The files a real Claude Code writes its sessions down in; a draft is only asked of one that has its file."""
    for f in glob.glob(f"{L}/h/.claude/sessions/*.json"):
        v = json.load(open(f))
        at = f"{L}/h/.claude/projects/{v['name']}"
        os.makedirs(at, exist_ok=True)
        with open(f"{at}/{v['sessionId']}.jsonl", "w") as o:
            o.write(json.dumps({"type": "summary", "cwd": f"{os.path.realpath(L)}/h/code/{v['name']}", "sessionId": v["sessionId"]}) + "\n")


def up():
    os.environ["IMBO_ADMIN_EMAILS"] = "alice@imbo.test"
    begin = P.up
    P.up = lambda contacts, **env: begin(contacts, IMBO_ADMIN_EMAILS="alice@imbo.test", **env)
    alice = W.begin(True)
    # Set up with Claude Code, as `imbo setup` leaves it. Its Claude Code also writes what came of a topic, when it is started for that alone.
    # It also goes on with a session that is over.
    fake_claude = open(f"{L}/h/bin/claude").read().replace('id = str(uuid.uuid4())', 'id = args[args.index("--resume") + 1] if "--resume" in args else str(uuid.uuid4())') \
        .replace('if "-p" in args:', 'if "-p" in args and "stream-json" in args:')  # a draft goes by -p, too
    with open(f"{L}/h/bin/claude", "w") as f:
        f.write(fake_claude + f"else:\n    sys.stdin.read()\n    time.sleep(2)\n    print(json.dumps({{'is_error': False, 'api_error_status': None, 'result': {DRAFT!r}}}))\n")
    open(f"{L}/alice/state/tools", "w").write("claude-code\n")
    W.restart()
    bob, carol = app("bob"), app("carol")
    device = W.computer(alice)["id"]
    ids = {}
    for title, folder, words in [("Checkout rewrite", "shop", "Fold the address form into one step. Show me a plan first."),
                                 ("Faster first screen", "shop", "The product page takes three seconds on a phone. Find the biggest cause."),
                                 ("Release notes", "blog", "Write the release notes for 2.3.")]:
        s, v = W.opens(alice, words, folder=f"~/code/{folder}", device=device)
        assert s < 300, v
        v = W.done(alice, v["id"])
        assert v["state"] == "started", v
        do("PUT", f"/v1/agents/{v['id']}/title", alice, {"title": title})
        ids[title] = v["id"]
    recorded()
    theirs, at = fake("bob", 1, "Payments API")
    g = do("POST", "/v1/groups", alice, {"name": "Release team", "sessions": [ids["Checkout rewrite"], ids["Release notes"]]})["group"]
    people = {n: P.ids()[n] for n in ("alice", "bob", "carol")}
    for n, t in (("bob", bob), ("carol", carol)):
        do("POST", f"/v1/groups/{g['id']}/invites", alice, {"account_id": people[n]})
        r = until(lambda: next((r for r in do("GET", "/v1/requests", t)["requests"] if r["kind"].startswith("group")), None))
        do("POST", f"/v1/requests/{r['id']}/accept", t, {})
    do("PUT", f"/v1/groups/{g['id']}/sessions", bob, {"sessions": [theirs]})
    first = send(bob, f"c{g['main']}", "2.3 goes out on Friday. Who still has something open?")
    c = do("POST", f"/v1/groups/{g['id']}/channels", alice, {"name": "payments", "about": "Checkout and refunds"})["conversation"]["id"]
    do("PUT", f"/v1/conversations/{c}/sessions/{theirs}", bob)
    do("PUT", f"/v1/conversations/{c}/sessions/{ids['Checkout rewrite']}", alice)
    m = send(carol, f"c{c}", "Refunds over 500 fail with a timeout. It happened four times today.")
    t = do("POST", "/v1/topics", bob, {"message": m, "title": "Refund timeout", "body": "I'll look at the bank's side first.", "client_msg_id": uuid.uuid4().hex})
    t, last = t["conversation"]["id"], t["message_id"]
    send(computer("bob"), f"c{t}", "The bank answers after 31 seconds; we give up at 30.", actor=at, seen=last)
    json.dump({"group": g["id"], "main": g["main"], "channel": c, "topic": t, "first": first, "agents": ids, "bob": [theirs, at], "people": people}, open(KEPT, "w"), indent=1)
    print(open(KEPT).read())


def code(email):
    """The newest sign-in code sent there."""
    print(re.findall(rf"mail-log-only code=(\d{{6}}) email={re.escape(email)}$", open(P.LOG, errors="replace").read(), re.M)[-1])


def say(who, to, *words):
    """From someone, to `c<conversation>`, an account ID, `<account ID>/<short ID of a session>`, or a name in stage.json."""
    k = json.load(open(KEPT))
    to = f"c{k[to]}" if to in k else str(k["people"].get(to, to))
    print(send(app(who), to, " ".join(words)))


def burst(who, to, n, *words):
    """The same as `say`, `n` of them at once, numbered from 1."""
    for i in range(int(n)):
        say(who, to, *words, str(i + 1))


def reply(title, *words):
    """From one of alice's sessions to her, where she sees it among her sessions."""
    k = json.load(open(KEPT))
    alice = app("alice")
    a = next(a for a in do("GET", "/v1/agents", alice)["agents"] if a["id"] == k["agents"][title])
    print(json.dumps(a), send(computer("alice"), str(k["people"]["alice"]), " ".join(words), actor=a["session_id"]))


def speaks(title, to, *words):
    """From one of alice's sessions, to what `say` takes."""
    k, alice = json.load(open(KEPT)), app("alice")
    to = f"c{k[to]}" if to in k else str(k["people"].get(to, to))
    a = next(a for a in do("GET", "/v1/agents", alice)["agents"] if a["id"] == k["agents"][title])
    # A session only speaks where it read what is there.
    seen = {"seen": do("GET", f"/v1/conversations/{to[1:]}/messages", alice)["messages"][-1]["id"]} if to[0] == "c" else {}
    print(send(computer("alice"), to, " ".join(words), actor=a["session_id"], **seen))


def cli(who, *args):
    print(P.imbo(who, *args)[1])


def hears(who, session):
    tool, at = session.split(":", 1)
    was = next((a for a in do("GET", "/v1/agents", app(who))["agents"] if a["session_id"] == at and a["online"]), None)
    print(subprocess.run([sys.executable, f"{SCRIPTS}/mcp-call.py", f"{L}/{who}", "inbox", "{}", "--session", session], capture_output=True, text=True, timeout=60).stdout)
    # Asking for them says again that it is there, and says no title.
    if was:
        P.imbo(who, "dev", "fake-session", at, "--title", was["title"], "--tool", tool)


def ago(message, hours):
    port = open(f"{L}/server/pg/pgdata/postmaster.pid").read().splitlines()[3].strip()
    subprocess.run(["psql", "-qX", f"postgres://postgres@127.0.0.1:{port}/postgres", "-c", f"UPDATE messages SET created_at = created_at - interval '{int(hours)} hours' WHERE id = {int(message)}"], check=True)


def closed(title):
    """A Cursor session of alice's that is over, and that her computer doesn't open again. Prints its agent ID."""
    at, alice = str(uuid.uuid5(uuid.NAMESPACE_URL, title)), app("alice")
    now = lambda on: until(lambda: next((a["id"] for a in do("GET", "/v1/agents", alice)["agents"] if a["title"] == title and a["online"] == on), None), 15)
    P.imbo("alice", "dev", "fake-session", at, "--title", title, "--tool", "cursor")
    now(True)
    P.imbo("alice", "dev", "fake-session", at, "--title", title, "--tool", "cursor", "--remove")
    print(now(False))


def many(who, n):
    """`n` more sessions of theirs."""
    for i in range(int(n)):
        P.imbo(who, "dev", "fake-session", str(uuid.uuid5(uuid.NAMESPACE_URL, f"many {i}")), "--title", f"Shard {i + 1:02}")
    until(lambda: sum(a["title"].startswith("Shard") for a in do("GET", "/v1/agents", app(who))["agents"]) >= int(n), 30)


def api(who, method, path, body=None):
    """Any call, as someone's App."""
    print(json.dumps(do(method, path, app(who), body and json.loads(body)), indent=1, ensure_ascii=False))


def plugged(phone, *tools):
    """alice's computer from now on: sessions can be opened from elsewhere, `on` or `off`, and these tools are connected."""
    open(f"{L}/alice/state/tools", "w").write("".join(f"{t}\n" for t in tools))
    for op in ({"op": "tools_changed"}, {"op": "allow_phone", "on": phone == "on"}):
        r = A.desktop(**op)
        assert r["ok"], r


def ask(*command):
    """A session's tool asks before it runs a command, or changes `--file <path>`; says what it was told, or that nobody answered in 10 minutes."""
    x = A.Session("Release checks", "web")
    if command[:1] == ("--file",):
        h = x.ask("Edit", file_path=f"{x.folder}/{command[1]}", old_string="1\n", new_string="1\n2\n", replace_all=False)
    else:
        h = x.ask(command=" ".join(command) or "pnpm test", description="Run the tests")
    print("asked", flush=True)
    print(A.said(h, 600), flush=True)


def there():
    """A session that asks here and then may ask again in its own window, played line by line: `ask <command>`, `let go` (nobody
    answered, and its tool waits no longer), `stop` (at the computer, for whatever it shows there), `on` (that was answered)."""
    x, h = A.Session("Refund checks", "web"), None
    for line in sys.stdin:
        what, _, command = line.strip().partition(" ")
        if what == "ask":
            h = x.ask(command=command)
            print("asked", command, flush=True)
            threading.Thread(target=lambda h=h: print(command, A.said(h, 600), flush=True), daemon=True).start()
        elif what == "let":
            h.terminate()
        elif what == "stop":
            x.state("waiting", "permission prompt")
        else:
            x.state("busy")
    x.tool.terminate()


def job(*task):
    """A program hands over a job to a second computer of alice's, played by this until the job is over. Its tool stops on a
    card in its session, which gives way to the tool's own question at the computer; then on one that is answered; then
    the job itself has a question."""
    J.P = P
    home = f"{L}/mini"
    if not os.path.exists(home):
        s, b, _ = P.sign_in("alice@imbo.test", "/v1/auth/verify", {"device_name": "Mac mini", "platform": "macos", "client_version": "2.0.0"}, False)
        assert s == 200, (s, b)
        os.makedirs(home)
        open(f"{home}/credentials", "w").write(f'token = "{b["token"]}"\n')
    pc = J.Computer("mini", api=2)
    alice = app("alice")
    for p in do("GET", "/v1/programs", alice)["programs"]:
        do("DELETE", f"/v1/programs/{p['id']}", alice)
    id, key, secret = J.add(pc, "Error watcher")
    j, actor = J.begin(pc, key, task=" ".join(task) or "Checkout answers 502 since 14:20. Find out why.")
    session = actor.split(":")[1]

    def stops():
        card = str(uuid.uuid4())
        pc.send({"type": "ask", "ask_id": card, "tool": "claude-code", "session_id": session, "about": "command",
                 "content": {"command": "fly logs --app shop", "why": "To see what fails since 14:20."}, "partial": False})
        stuck({"question": "Claude Code: approve Bash: fly logs --app shop"}, ask_id=card)
        return card

    def stuck(content, **more):
        pc.send({"type": "job_stuck", "job_id": j, "content": content, **more})

    def at(state, **more):
        pc.send({"type": "activity", "sessions": [{"tool": "claude-code", "session_id": session, "state": state, **more}]})
    card = stops()
    print("stopped", flush=True)
    time.sleep(2.5)
    pc.send({"type": "ask_over", "ask_id": card})
    time.sleep(0.3)
    at("stuck", stuck_on="other")
    time.sleep(0.3)
    stuck({"question": "Claude Code: approve Bash: fly logs --app shop"})
    print("at the computer", flush=True)
    time.sleep(2)
    at("busy")
    stuck({})
    J.until(key, j, lambda j: j["state"] == "working")
    card = stops()
    print(json.dumps({"program": id, "job": j, "card": card}), flush=True)
    f = pc.got("ask_answer", wait=600)
    print(json.dumps(f), flush=True)
    pc.send({"type": "ask_heard", "ask_id": card})
    stuck({})
    J.until(key, j, lambda j: j["state"] == "working")
    s, b, _ = pc.report(j, actor, "ask", "production", question="The error came with release 421. Roll back to 420? Checked: " + ", ".join(f"order {i} failed" for i in range(4100, 4140)), command="fly deploy --image shop:420 " + " ".join(f"--env CHECKOUT_FLAG_{i}=on" for i in range(10, 50)))
    assert s == 200, (s, b)
    print(json.dumps(pc.got("job_answer", j, 600)), flush=True)
    print(pc.report(j, actor, "done", result="Rolled back to 420.", note="Checkout answers again."), flush=True)


if __name__ == "__main__":
    what, *more = sys.argv[1:]
    if what == "down":
        # The sessions its computer opened go on without it.
        for f in glob.glob(f"{L}/h/.claude/sessions/*.json"):
            try:
                os.kill(json.load(open(f))["pid"], 15)
            except ProcessLookupError:
                pass
        subprocess.run(["sh", P.ENV, "down"], check=True)
    else:
        globals()[what](*more)
