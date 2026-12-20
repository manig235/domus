"""The Windows app's proxy to a Linux Domus: .venv/bin/python tests/check_linux_proxy.py

A stub FastAPI app plays the Linux server; the real server.app (as the native Windows app, WINDOWS patched) runs in a
thread twice: behind a LOCAL_ACCESS wrapper (the authenticated local page) and bare (any other caller).
"""
import asyncio
import contextlib
import json
import socket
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


tmp = Path(tempfile.mkdtemp())
with patch.object(server, "WINDOWS", True), patch.object(server, "LINUX_FILE", tmp / "linux-server.json"):
    server._linux.clear()
    # ---- off: no server set, nothing proxied
    assert server.linux_base() == ""
    assert request(LOCAL, "/api/linux/sessions")[0] == 404

    # ---- only the local page may set or use it
    body = json.dumps({"url": f"http://127.0.0.1:{UP}"}).encode()
    ct = {"Content-Type": "application/json"}
    assert request(OTHER, "/api/linux-server", "POST", body, **ct)[0] == 403
    assert request(LOCAL, "/api/linux-server", "POST", b'{"url":"https://a@b.example"}', **ct)[0] == 400
    status, data, _ = request(LOCAL, "/api/linux-server", "POST", body, **ct)
    assert status == 200 and json.loads(data)["url"] == f"http://127.0.0.1:{UP}"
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
    assert request(LOCAL, "/api/linux-server", "POST", json.dumps({"url": f"http://127.0.0.1:{dead}"}).encode(), **ct)[0] == 200
    status, data, _ = request(LOCAL, "/api/linux/sessions")
    assert status == 502 and json.loads(data)["detail"] == "Linux server unreachable."

    # ---- clearing it turns the feature off
    assert json.loads(request(LOCAL, "/api/linux-server", "POST", b'{"url":""}', **ct)[1]) == {"url": ""}
    assert request(LOCAL, "/api/linux/sessions")[0] == 404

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
