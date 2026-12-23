#!/usr/bin/env python3
"""A local 2.0 server with something on it, for looking at the web app and for the scripts here.

    python3 tests/stage.py up                      # server, alice's computer with sessions, contacts, a group with a channel and a topic
    python3 tests/stage.py code alice@imbo.test    # the newest sign-in code sent there
    python3 tests/stage.py say bob alice "text"    # or to: main, channel, topic
    python3 tests/stage.py reply "Release notes" "text"    # one of alice's sessions, to her
    python3 tests/stage.py ask "pnpm test"         # a session's tool asks before it runs a command
    python3 tests/stage.py api alice GET /v1/agents
    python3 tests/stage.py job                     # a program hands over a job, which asks something
    python3 tests/stage.py down

Reads IMBO_TEST_HOME (short, /tmp/…), IMBO_TEST_PORT, WEB_ORIGIN (where the page is open) and IMBO_SCRIPTS (the
scripts folder of the imbo repo, beside this one's repo when unset). Nothing outside IMBO_TEST_HOME is touched.
"""

import http.client
import importlib.util
import json
import os
import re
import subprocess
import sys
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


def up():
    os.environ["IMBO_ADMIN_EMAILS"] = "alice@imbo.test"
    begin = P.up
    P.up = lambda contacts, **env: begin(contacts, IMBO_ADMIN_EMAILS="alice@imbo.test", **env)
    alice = W.begin(True)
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
    """From someone, to `c<conversation>`, `a<agent ID>`, an account ID, or a name in stage.json."""
    k = json.load(open(KEPT))
    to = f"c{k[to]}" if to in k else str(k["people"].get(to, to))
    print(send(app(who), to, " ".join(words)))


def reply(title, *words):
    """From one of alice's sessions to her, where she sees it among her sessions."""
    k = json.load(open(KEPT))
    alice = app("alice")
    a = next(a for a in do("GET", "/v1/agents", alice)["agents"] if a["id"] == k["agents"][title])
    print(json.dumps(a), send(computer("alice"), "me", " ".join(words), actor=a["session_id"]))


def api(who, method, path, body=None):
    """Any call, as someone's App."""
    print(json.dumps(do(method, path, app(who), body and json.loads(body)), indent=1, ensure_ascii=False))


def ask(*command):
    """A session's tool asks before it runs a command; says what it was told, or that nobody answered in 10 minutes."""
    x = A.Session("Checkout rewrite", "shop")
    h = x.ask(command=" ".join(command) or "pnpm test", description="Run the tests")
    print("asked", flush=True)
    print(A.said(h, 600), flush=True)


def job(*task):
    """A program of alice's hands over a job; her computer is played by this until the job is over."""
    J.P = P
    pc = J.Computer("alice", api=2)
    id, key, secret = J.add(pc, "Error watcher")
    s, b, _ = J.start(key, " ".join(task) or "Checkout answers 502 since 14:20. Find out why.")
    j = b["job"]["id"]
    assert pc.got("job", j), "no order"
    actor = pc.open(j)
    pc.report(j, actor, "ask", summary="Roll back the last release?", options=["Roll back", "Wait"])
    print(json.dumps({"program": id, "job": j}), flush=True)
    for _ in range(600):
        f = pc.got("answer", j, 1)
        if f:
            print(json.dumps(f), flush=True)
            print(pc.report(j, actor, "done", summary="Rolled back. Checkout answers again."), flush=True)
            return


if __name__ == "__main__":
    what, *more = sys.argv[1:]
    if what == "down":
        subprocess.run(["sh", P.ENV, "down"], check=True)
    else:
        globals()[what](*more)
