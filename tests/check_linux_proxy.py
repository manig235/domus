"""The Windows app's proxy to a Linux Domus: .venv/bin/python tests/check_linux_proxy.py

A stub FastAPI app plays the Linux server; the real server.app (as the native Windows app, WINDOWS patched) runs in a
thread twice: behind a LOCAL_ACCESS wrapper (the authenticated local page) and bare (any other caller). A fake `ssh`
(a TCP forwarder) stands in for OpenSSH, so the SSH tunnel is exercised end to end against the bare server.app,
whose guard plays the Linux side.
"""
import asyncio
import contextlib
import json
import os
import socket
import subprocess
import sys
import tempfile
import threading
import time
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402
import uvicorn  # noqa: E402
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect  # noqa: E402
from fastapi.responses import RedirectResponse  # noqa: E402
from websockets.asyncio.client import connect  # noqa: E402
from websockets.exceptions import ConnectionClosed  # noqa: E402

# ---- URL validation: https host only (http just for loopback), normalized
ok = {"https://srv.tailnet.ts.net": "https://srv.tailnet.ts.net", " https://SRV.example/ ": "https://srv.example",
      "https://srv.example:8443": "https://srv.example:8443", "http://127.0.0.1:9": "http://127.0.0.1:9"}
for raw, want in ok.items():
    assert server.linux_url(raw) == want, raw
for bad in ["http://srv.example", "ftp://srv.example", "https://user@srv.example", "https://a:b@srv.example",
            "https://srv.example/api", "https://srv.example?x=1", "https://srv.example#f", "https://srv.example:99999",
            "srv.example", "https://", "https://srv_example", "https://srv.example:443@evil.example",
            "https://-bad.example", "javascript:alert(1)", "https://srv.example\\@evil.example"]:
    try:
        server.linux_url(bad)
    except server.HTTPException as e:
        assert e.status_code == 400
    else:
        raise AssertionError(f"accepted {bad!r}")

# ---- SSH destinations: user@host[:port], validated because they become an ssh argv element
ok = {"me@srv": "me@srv", " Me.N-a_1@SRV.Example:22 ": "Me.N-a_1@srv.example", "srv:2222": "srv:2222",
      "me@100.64.0.1": "me@100.64.0.1", "me@srv:022": "me@srv"}
for raw, want in ok.items():
    assert server.ssh_target(raw) == want, raw
for bad in ["-oProxyCommand=calc", "me@-oProxy", "me@srv;rm -rf ~", "me @srv", "me@srv:0", "me@srv:99999", "@srv",
            "me@", "a@b@c", "me@srv/x", "me@srv:22:1", "", "me@[::1]", "$(x)@srv", "me@srv`id`", "me@srv x",
            "me@srv\nother", "-me@srv", "me@srv-", "me@.srv", "https://srv.example"]:
    try:
        server.ssh_target(bad)
    except server.HTTPException as e:
        assert e.status_code == 400
    else:
        raise AssertionError(f"accepted {bad!r}")
argv = server.ssh_argv("ssh", "me@srv:2222", 50123)
assert argv[-2:] == ["--", "me@srv"] and argv[argv.index("-p") + 1] == "2222", argv
assert argv[argv.index("-L") + 1] == f"127.0.0.1:50123:127.0.0.1:{server.LINUX_DOMUS_PORT}"
for opt in ["BatchMode=yes", "ExitOnForwardFailure=yes", "ServerAliveInterval=15", "StrictHostKeyChecking=accept-new"]:
    assert opt in argv, opt
assert {"-N", "-T"} <= set(argv) and server.ssh_argv("ssh", "srv", 1)[-2:] == ["--", "srv"]
cmd = server.key_command("ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIabc+/= me@pc's laptop\n")
assert "echo 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIabc+/=' >> ~/.ssh/authorized_keys" in cmd and "laptop" not in cmd
for bad in ["ssh-ed25519 AAAA'; rm -rf ~; '", "evil AAAA", ""]:
    try:
        server.key_command(bad)
    except server.HTTPException:
        pass
    else:
        raise AssertionError(bad)

# ---- the Linux side admits the tunnel: loopback, a 127.0.0.1 Host, no proxy headers. Nothing else gets weaker.
from starlette.datastructures import Headers  # noqa: E402

assert server.authorized("127.0.0.1", Headers({"host": "127.0.0.1:50123", "user-agent": "Domus-Windows"}))
assert not server.authorized("100.64.0.5", Headers({"host": "127.0.0.1:50123"}))
assert not server.authorized("127.0.0.1", Headers({"host": "evil.example"}))
assert not server.authorized("127.0.0.1", Headers({"host": "127.0.0.1:1", "x-forwarded-for": "100.64.0.5"}))

# ---- the Linux server reports its Tailscale IPv4 for \\ip\home links (cached; nothing if Tailscale is absent)
def fake_run(out, code=0):
    return lambda *a, **k: subprocess.CompletedProcess(a, code, out, "")


with patch.object(server, "run", fake_run("100.64.0.9\n")):
    server._share = (0.0, "")
    assert server.share_host() == "100.64.0.9"
with patch.object(server, "run", fake_run("boom")):
    assert server.share_host() == "100.64.0.9"  # cached
    server._share = (0.0, "")
    assert server.share_host() == ""
with patch.object(server, "run", fake_run("100.64.0.9\n")):
    server._share = (0.0, "")
    assert server.api_sessions()["shareHost"] == "100.64.0.9"

# ---- the stub Linux server
seen: list[dict] = []
up = FastAPI()


@up.api_route("/api/{rest:path}", methods=["GET", "POST", "DELETE"])
async def echo(request: Request, rest: str):
    if rest == "moved":
        return RedirectResponse("https://evil.example/", status_code=302)
    if rest == "missing":
        raise HTTPException(404, "No such session.")
    seen.append({"path": rest, "query": request.url.query, "method": request.method, "body": await request.body(),
                 "headers": {k.lower(): v for k, v in request.headers.items()}})
    return {"sessions": [{"name": "work", "path": "~/mobile-cc"}], "rest": rest}


@up.websocket("/ws/{name}")
async def ws_echo(ws: WebSocket, name: str):
    await ws.accept()
    if name == "gone":
        await ws.close(code=4404)
        return
    await ws.send_bytes(b"hello " + name.encode() + b" " + ws.url.query.encode())
    seen.append({"ws_headers": {k.lower(): v for k, v in ws.headers.items()}})
    with contextlib.suppress(WebSocketDisconnect):
        while True:
            msg = await ws.receive_text()
            await ws.send_bytes(b"got:" + msg.encode())


async def local(scope, receive, send):  # what windows/desktop.py's LocalAccess passes for the signed-in page
    if scope["type"] in ("http", "websocket"):
        scope = {**scope, server.LOCAL_ACCESS: True}
    return await server.app(scope, receive, send)


def serve(app):
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    srv = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning", lifespan="off",
                                       proxy_headers=False))
    srv.thread = threading.Thread(target=srv.run, daemon=True)
    srv.thread.start()
    while not srv.started:
        time.sleep(0.05)
    return srv, port


servers = [serve(a) for a in (up, local, server.app)]
(_, UP), (_, LOCAL), (_, OTHER) = servers


def request(port, path, method="GET", body=None, **headers):
    conn = HTTPConnection("127.0.0.1", port, timeout=10)
    try:
        conn.request(method, path, body, {"Host": f"127.0.0.1:{port}", **headers})
        r = conn.getresponse()
        return r.status, r.read(), r
    finally:
        conn.close()


FAKE_SSH = f"""#!{sys.executable}
import asyncio, json, os, sys
d = os.environ["FAKE_SSH_DIR"]
argv = sys.argv[1:]
with open(os.path.join(d, "calls.jsonl"), "a") as f:
    f.write(json.dumps(argv) + "\\n")
if "-N" not in argv:
    sys.exit(0)  # the key install
mode = open(os.path.join(d, "mode")).read().strip()
if mode == "deny":
    sys.exit(sys.stderr.write("me@srv.example: Permission denied (publickey,password).\\n") and 255)
if mode == "dns":
    sys.exit(sys.stderr.write("ssh: Could not resolve hostname srv.example: Name or service not known\\n") and 255)
lp = int(argv[argv.index("-L") + 1].split(":")[1])
up = int(open(os.path.join(d, "upstream")).read())


async def pipe(r, w):
    try:
        while data := await r.read(65536):
            w.write(data)
            await w.drain()
    finally:
        w.close()


async def handle(r, w):
    ur, uw = await asyncio.open_connection("127.0.0.1", up)
    await asyncio.gather(pipe(r, uw), pipe(ur, w), return_exceptions=True)


async def main():
    await (await asyncio.start_server(handle, "127.0.0.1", lp)).serve_forever()

asyncio.run(main())
"""
FAKE_KEYGEN = f"""#!{sys.executable}
import sys
key = sys.argv[sys.argv.index("-f") + 1]
open(key, "w").write("PRIVATE")
open(key + ".pub", "w").write("ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIfake domus\\n")
"""

tmp = Path(tempfile.mkdtemp())
LINUX_SAVED = tmp / "linux-server.json"
with patch.object(server, "WINDOWS", True), patch.object(server, "LINUX_FILE", LINUX_SAVED):
    server._linux.clear()
    # ---- off: no server set, nothing proxied
    assert server.linux_base() == ""
    assert request(LOCAL, "/api/linux/sessions")[0] == 404

    # ---- only the local page may set or use it
    body = json.dumps({"server": f"http://127.0.0.1:{UP}"}).encode()
    ct = {"Content-Type": "application/json"}
    assert request(OTHER, "/api/linux-server", "POST", body, **ct)[0] == 403
    for bad in [b'{"server":"https://a@b.example"}', b'{"server":"-oProxyCommand=x"}', b'{"server":"me@srv;id"}']:
        assert request(LOCAL, "/api/linux-server", "POST", bad, **ct)[0] == 400, bad
    status, data, _ = request(LOCAL, "/api/linux-server", "POST", body, **ct)
    assert status == 200 and json.loads(data) == {"server": f"http://127.0.0.1:{UP}", "linuxState": None}
    server._linux.clear()  # read back from the file
    assert server.linux_base() == f"http://127.0.0.1:{UP}"
    assert request(OTHER, "/api/linux/sessions")[0] == 403
    with patch.object(server, "WINDOWS", False):  # the Linux build never proxies
        assert request(LOCAL, "/api/linux/sessions")[0] == 403

    # ---- an API call: method, query, body and content type go through; the browser's cookie and origin don't
    status, data, _ = request(LOCAL, "/api/linux/sessions/work/rename?x=1&y=%2F", "POST", b'{"name":"new"}',
                              Cookie="mobile_cc_session=secret", Origin=f"http://127.0.0.1:{LOCAL}", **ct)
    assert status == 200 and json.loads(data)["rest"] == "sessions/work/rename", data
    got = seen.pop()
    assert got["method"] == "POST" and got["query"] == "x=1&y=%2F" and got["body"] == b'{"name":"new"}'
    assert got["headers"]["content-type"] == "application/json"
    assert "cookie" not in got["headers"] and "origin" not in got["headers"]
    assert got["headers"]["host"] == f"127.0.0.1:{UP}"
    status, data, _ = request(LOCAL, "/api/linux/sessions")
    assert json.loads(data)["sessions"][0]["name"] == "work"
    seen.clear()
    # upstream errors keep their status; redirects aren't followed; odd paths and streaming/wrapper routes refused
    status, data, _ = request(LOCAL, "/api/linux/missing")
    assert status == 404 and json.loads(data)["detail"] == "No such session."
    status, _, r = request(LOCAL, "/api/linux/moved")
    assert status == 302 and r.getheader("location") is None
    for path in ["/api/linux/events", "/api/linux/notify", "/api/linux/remote", "/api/linux/linux/x",
                 "/api/linux/a/../b", "/api/linux/", "/api/linux/a//b"]:
        assert request(LOCAL, path)[0] == 404, path
    assert not seen
    # cross-site page: the usual origin guard still applies
    assert request(LOCAL, "/api/linux/sessions", "POST", b"{}", Origin="https://evil.example", **ct)[0] == 403

    # ---- the terminal WebSocket bridge
    async def bridge():
        async with connect(f"ws://127.0.0.1:{LOCAL}/ws/linux/work?cols=90&rows=30", proxy=None,
                           origin=f"http://127.0.0.1:{LOCAL}", additional_headers={"Cookie": "c=secret"}) as ws:
            assert await ws.recv() == b"hello work cols=90&rows=30"
            await ws.send(json.dumps({"t": "i", "d": "ls\r"}))
            assert await ws.recv() == b'got:{"t": "i", "d": "ls\\r"}'
        h = seen.pop()["ws_headers"]
        assert "cookie" not in h and "origin" not in h
        async with connect(f"ws://127.0.0.1:{LOCAL}/ws/linux/gone", proxy=None) as ws:
            try:
                await ws.recv()
            except ConnectionClosed as e:
                assert e.rcvd.code == 4404, e  # the client reloads the list and drops an ended session
            else:
                raise AssertionError("expected close")
        for port, name in ((OTHER, "work"), (LOCAL, "bad%20name")):
            try:
                async with connect(f"ws://127.0.0.1:{port}/ws/linux/{name}", proxy=None) as ws:
                    await ws.recv()
            except ConnectionClosed as e:
                assert e.rcvd is None or e.rcvd.code == 4403, e
            except Exception as e:  # refused before accept: a failed handshake
                assert "403" in str(e) or "4403" in str(e) or "rejected" in str(e).lower(), e
            else:
                raise AssertionError("bridge opened for " + name)

    asyncio.run(bridge())

    # ---- unreachable server: a short error, not a hang or a 500
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    dead = s.getsockname()[1]
    s.close()
    assert request(LOCAL, "/api/linux-server", "POST", json.dumps({"server": f"http://127.0.0.1:{dead}"}).encode(), **ct)[0] == 200
    status, data, _ = request(LOCAL, "/api/linux/sessions")
    assert status == 502 and json.loads(data)["detail"] == "Linux server unreachable."

    # ---- clearing it turns the feature off
    assert json.loads(request(LOCAL, "/api/linux-server", "POST", b'{"server":""}', **ct)[1])["server"] == ""
    assert request(LOCAL, "/api/linux/sessions")[0] == 404

    # ---- SSH: a fake ssh records its argv and either refuses, fails, or forwards -L to the bare server.app
    fake = tmp / "fake"
    fake.mkdir()
    (fake / "mode").write_text("deny")
    (fake / "upstream").write_text(str(OTHER))
    (fake / "ssh").write_text(FAKE_SSH)
    (fake / "ssh-keygen").write_text(FAKE_KEYGEN)
    for f in ("ssh", "ssh-keygen"):
        (fake / f).chmod(0o755)
    os.environ["FAKE_SSH_DIR"] = str(fake)

    def calls():
        return [json.loads(x) for x in (fake / "calls.jsonl").read_text().splitlines()]

    def wait_state(want, timeout=20):
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            st = server.linux_state()
            if st and st["state"] == want:
                return st
            time.sleep(0.1)
        raise AssertionError(f"state {server.linux_state()} != {want}")

    with patch.object(server, "ssh_exe", lambda name="ssh": str(fake / name)), patch.object(server, "HOME", tmp):
        status, data, _ = request(LOCAL, "/api/linux-server", "POST", b'{"server":"me@srv.example:2222"}', **ct)
        assert status == 200 and json.loads(data)["server"] == "me@srv.example:2222"
        assert json.loads(LINUX_SAVED.read_text()) == {"ssh": "me@srv.example:2222"}
        # auth refused -> "key", and no retry loop
        assert wait_state("key")["detail"] == "SSH key needed"
        n = len(calls())
        time.sleep(1.5)
        assert len(calls()) == n == 1
        first = calls()[0]
        assert first[-2:] == ["--", "me@srv.example"] and "BatchMode=yes" in first and first[first.index("-p") + 1] == "2222"
        status, data, _ = request(LOCAL, "/api/linux/sessions")
        assert status == 502 and json.loads(data)["detail"] == "SSH key needed"
        # Set up key: creates ~/.ssh/id_ed25519, runs ssh once (visible on Windows) with the install command
        (fake / "mode").write_text("forward")
        assert request(OTHER, "/api/linux-server/key", "POST", b"", **ct)[0] == 403
        assert request(LOCAL, "/api/linux-server/key", "POST", b"", **ct)[0] == 200
        assert (tmp / ".ssh" / "id_ed25519").exists()
        # the install ssh exits 0 -> a fresh tunnel, which now connects; the Linux guard admits the tunneled request
        assert wait_state("connected")
        install = next(c for c in calls() if "-N" not in c)
        assert install[-3:-1] == ["--", "me@srv.example"] and "authorized_keys" in install[-1]
        assert "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIfake" in install[-1]
        status, data, _ = request(LOCAL, "/api/linux/setup")
        assert status == 200 and "tools" in json.loads(data), data
        base = server.linux_base()
        assert base.startswith("http://127.0.0.1:") and base != f"http://127.0.0.1:{OTHER}"
        # ssh dies with an error -> offline with ssh's own last line, then retried
        (fake / "mode").write_text("dns")
        server._linux["tunnel"].proc.kill()
        assert wait_state("offline")["detail"] == "ssh exited (-9)"  # killed: no message of its own
        end = time.monotonic() + 10
        while "Could not resolve hostname" not in server.linux_state()["detail"] and time.monotonic() < end:
            time.sleep(0.1)  # the retry reports ssh's own last line
        status, data, _ = request(LOCAL, "/api/linux/sessions")
        assert status == 502 and "Could not resolve" in json.loads(data)["detail"]
        n = len(calls())
        time.sleep(3.5)
        assert len(calls()) > n, "retried with backoff"
        # a stored config is read back; clearing it stops the tunnel
        tunnel = server._linux["tunnel"]
        server._linux.clear()
        tunnel.stop()
        assert server.linux_target() == "me@srv.example:2222"
        request(LOCAL, "/api/linux-server", "POST", b'{"server":""}', **ct)
        assert "tunnel" not in server._linux and server.linux_state() is None

    # ---- Linux files over the Windows share
    assert server.share_path("srv.example", "mobile-cc/a.pdf") == "\\\\srv.example\\home\\mobile-cc\\a.pdf"
    for host, rel in [("srv", "../x"), ("srv", "/etc/x"), ("srv", "a\\b"), ("srv", "c:x"), ("bad host", "x"), ("", "x")]:
        try:
            server.share_path(host, rel)
        except server.HTTPException:
            pass
        else:
            raise AssertionError((host, rel))

for srv, _ in servers:
    srv.should_exit = True
for srv, _ in servers:
    srv.thread.join(10)  # Python 3.11 can segfault at exit while server threads still run
print("check_linux_proxy: ok")
