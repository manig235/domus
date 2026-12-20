"""Windows PC sessions, end to end on Linux: .venv/bin/python tests/check_windows.py

The real server runs in a thread; windows/wm.py's Link + Pty (plain pty here) play the wrapper, its Sync uploads a
fake Windows home folder (Windows-style cwds), and a websockets client plays the browser.
"""
import asyncio
import json
import os
import socket
import sqlite3
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "windows"))
import server  # noqa: E402
import wm  # noqa: E402
import uvicorn  # noqa: E402
from websockets.asyncio.client import connect  # noqa: E402

with patch.object(wm, "SERVER", "https://example.test"), patch.object(wm.shutil, "which", return_value=None), \
        patch.object(wm, "log") as log, patch.object(wm, "Console") as console:
    assert wm.main(["agy"]) == 127
    assert "agy" in log.call_args.args[0]
    console.assert_not_called()

# Update check: version order, release filtering, and the endpoint with the fetch mocked (no network)
vk = server.version_key
assert vk("0.2.0-beta.10") > vk("0.2.0-beta.9") > vk("0.2.0-beta.3") and vk("0.2.0") > vk("0.2.0-beta.10")
assert vk("v0.3.0-beta.1") > vk("0.2.0") and vk("0.2.0-rc.1") > vk("0.2.0-beta.9")
exe = lambda n: [{"name": "Domus-Setup.exe", "browser_download_url": f"https://example.test/{n}/Domus-Setup.exe"}]
releases = [{"tag_name": "v0.1.0", "assets": [{"name": "domus.whl"}]},
            {"tag_name": "v0.9.0", "assets": [{"name": "domus.whl"}]},
            {"tag_name": "v0.2.0-beta.10", "assets": exe("b10")},
            {"tag_name": "v0.2.0-beta.11", "assets": exe("b11"), "draft": True},
            {"tag_name": "v0.2.0-beta.9", "assets": exe("b9")}, {"tag_name": "nightly", "assets": exe("n")}]
assert server.newest_windows_release(releases) == {"latest": "0.2.0-beta.10", "url": "https://example.test/b10/Domus-Setup.exe"}
assert server.newest_windows_release(releases[:2]) is None


class FakeResponse:
    def __init__(self, body): self.body = body
    def __enter__(self): return self
    def __exit__(self, *a): pass
    def read(self, *a): return json.dumps(self.body).encode()


with patch.object(server, "WINDOWS", True), patch.object(server, "WINDOWS_VERSION", "0.2.0-beta.4"):
    with patch.object(server, "urlopen", return_value=FakeResponse(releases)) as fetch:
        server._update = (0.0, None)
        assert server.api_update() == {"current": "0.2.0-beta.4", "latest": "0.2.0-beta.10",
                                       "url": "https://example.test/b10/Domus-Setup.exe"}
        server.api_update()
        assert fetch.call_count == 1 and fetch.call_args.args[0].get_header("User-agent") == "Domus-update-check"
    with patch.object(server, "WINDOWS_VERSION", "0.2.0"):
        assert server.api_update() == {"current": "0.2.0"}
    with patch.object(server, "urlopen", side_effect=OSError("offline")):
        server._update = (0.0, None)
        assert server.api_update() == {"current": "0.2.0-beta.4"}
assert server.api_update() == {"current": None}

tmp = Path(tempfile.mkdtemp())
server.WIN_ROOT = tmp / "mirror"
server.PROJECTS, server.CODEX_SESSIONS = tmp / "none/projects", tmp / "none/sessions"  # keep this PC's own history out
server.AGY_DIR = tmp / "none/agy"
server.AGY_CONVS = server.AGY_DIR / "conversations"
server.CODEX_INDEX = tmp / "none/index.jsonl"
server.TITLES_FILE = tmp / "titles.json"
server._titles.clear()

# ---- upload paths: the trust boundary
mp = server.mirror_path
ok = [".claude/projects/C--Users-me-proj/5f37112c-00bf-4c3c-960f-b85cd81ad760.jsonl",
      ".claude/projects/C--Users-me-proj/5f37112c-00bf-4c3c-960f-b85cd81ad760/subagents/agent-a1.meta.json",
      ".codex/sessions/2026/12/19/rollout-2026-12-19T10-00-00-01a1deb4-ac63-70e2-a2ab-b5178f52bd48.jsonl",
      ".codex/session_index.jsonl", ".gemini/antigravity-cli/conversation_summaries.db",
      ".gemini/antigravity-cli/cache/last_conversations.json", ".gemini/antigravity-cli/conversations/x.db"]
for rel in ok:
    assert mp(rel) == server.WIN_ROOT / rel, rel
bad = ["", "/etc/passwd", "../x.jsonl", ".claude/projects/../../x.jsonl", ".claude/projects/a/./b.jsonl",
       ".claude/projects/a\\..\\b.jsonl", ".claude/projects/C:/x.jsonl", ".claude/projects/a b.jsonl",
       ".claude/projects/x.sh", ".claude/settings.json", ".codex/auth.json", ".ssh/authorized_keys",
       ".gemini/antigravity-cli/conversations/x.jsonl", ".claude/projects//x.jsonl", ".claude/projects/x.jsonl\x00",
       ".claude/projects/" + "a/" * 10 + "x.jsonl"]
for rel in bad:
    try:
        mp(rel)
        raise AssertionError(f"accepted {rel!r}")
    except server.HTTPException as e:
        assert e.status_code == 400
print("check_windows: ok (upload paths)")

# ---- the server, for real
sock = socket.socket()
sock.bind(("127.0.0.1", 0))
port = sock.getsockname()[1]
sock.close()
srv = uvicorn.Server(uvicorn.Config(server.app, host="127.0.0.1", port=port, log_level="warning",
                                   lifespan="off", proxy_headers=False))
server_thread = threading.Thread(target=srv.run, daemon=True)
server_thread.start()
while not srv.started:
    time.sleep(0.05)
URL = f"http://127.0.0.1:{port}"

TAILNET_HOST = "workstation.tailnet.example"
SERVE = {"Tailscale-User-Login": "owner@example.org", "X-Forwarded-For": "100.64.0.2",
         "X-Forwarded-Proto": "https"}


def served_request(path, method="GET", body=None, **headers):
    conn = HTTPConnection("127.0.0.1", port, timeout=5)
    try:
        conn.request(method, path, body, {"Host": TAILNET_HOST, **SERVE, **headers})
        res = conn.getresponse()
        return res.status, res.readline() if path == "/api/events" else res.read()
    finally:
        conn.close()


async def served_wrapper():
    async with connect(f"ws://{TAILNET_HOST}/api/remote", host="127.0.0.1", port=port,
                       proxy=None, additional_headers=SERVE) as ws:
        await ws.send(json.dumps({"t": "hello", "agent": "claude", "cwd": "C:\\Users\\me\\served"}))
        message = json.loads(await ws.recv())
        assert message["t"] == "name" and message["name"].startswith("win-served-")
        async with connect(f"ws://{TAILNET_HOST}/ws/{message['name']}", host="127.0.0.1", port=port,
                           proxy=None, origin=f"https://{TAILNET_HOST}", additional_headers=SERVE) as browser:
            assert json.loads(await browser.recv()) == {"t": "size", "cols": 80, "rows": 24}


with patch.object(server, "tailscale_owner", return_value=("owner@example.org", TAILNET_HOST)), patch.object(
    server, "whois_login", side_effect=lambda ip: "owner@example.org" if ip == "100.64.0.2" else None
):
    assert served_request("/api/setup")[0] == 200
    assert served_request("/api/windows/files")[0] == 200
    assert served_request("/api/events") == (200, b"retry: 3000\n")
    assert served_request("/api/setup", **{"X-Forwarded-For": "100.64.0.4, 100.64.0.2"})[0] == 200
    assert served_request("/api/setup", **{"Tailscale-User-Login": ""})[0] == 403
    assert served_request("/api/setup", **{"Tailscale-User-Login": "other@example.org"})[0] == 403
    assert served_request("/api/setup", **{"X-Forwarded-For": "100.64.0.4"})[0] == 403
    assert served_request("/api/setup", **{"Tailscale-Funnel-Request": "?1"})[0] == 403
    assert served_request("/api/setup", Host="unrelated.example")[0] == 403
    assert served_request("/api/setup", Origin=f"http://{TAILNET_HOST}")[0] == 403
    assert served_request("/api/notify", "POST", b'{"session":"test"}',
                          **{"Content-Type": "application/json"})[0] == 403
    assert served_request("/share", "POST", b"title=shared", Origin="null", **{
        "Content-Type": "application/x-www-form-urlencoded", "Sec-Fetch-Site": "none"
    })[0] == 303
    assert served_request("/share", "POST", b"title=shared", Origin="null", **{
        "Content-Type": "application/x-www-form-urlencoded", "Sec-Fetch-Site": "cross-site"
    })[0] == 403
    asyncio.run(served_wrapper())
print("check_windows: ok (Tailscale Serve request handling)")


def http(path, data=None, method=None):
    req = urllib.request.Request(URL + path, data=data, method=method)
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.load(r)


# ---- a fake Windows home: Claude, Codex and agy transcripts with Windows cwds
CWD = "C:\\Users\\me\\proj"
home = tmp / "winhome"
CL = "5f37112c-00bf-4c3c-960f-b85cd81ad760"
cl = home / ".claude/projects/C--Users-me-proj" / f"{CL}.jsonl"
cl.parent.mkdir(parents=True)
line = lambda role, text: json.dumps({"type": role, "cwd": CWD, "timestamp": "t", "message": {
    "id": text, "content": text if role == "user" else [{"type": "text", "text": text}]}}) + "\n"
cl.write_text(line("user", "hello from windows") + line("assistant", "Hi."))
CX = "01a1deb4-ac63-70e2-a2ab-b5178f52bd48"
day = time.strftime("%Y/%m/%d")
cx = home / ".codex/sessions" / day / f"rollout-2026-12-19T10-00-00-{CX}.jsonl"
cx.parent.mkdir(parents=True)
cx.write_text(json.dumps({"timestamp": "t", "type": "session_meta", "payload": {"id": CX, "cwd": CWD, "originator": "codex-tui"}}) + "\n"
              + json.dumps({"timestamp": "t", "type": "event_msg", "payload": {"type": "item_completed", "item": {
                  "type": "UserMessage", "content": [{"type": "text", "text": "codex on windows"}]}}}) + "\n")
(home / ".codex/session_index.jsonl").write_text(json.dumps({"id": CX, "thread_name": "Codex thread"}) + "\n")
AID = "29858b4c-4420-4ae4-bf34-5547550198de"
agy = home / ".gemini/antigravity-cli"
(agy / "conversations").mkdir(parents=True)
(agy / "cache").mkdir()
con = sqlite3.connect(agy / "conversations" / f"{AID}.db")
con.execute("PRAGMA journal_mode=WAL")  # like agy: writes sit in the -wal until a checkpoint
con.execute("CREATE TABLE steps (idx integer PRIMARY KEY, step_type integer, status integer, step_payload blob, error_details blob)")
# a user step: field 19 -> field 2 = the text (agy 1.6.1 layout, see check_chat.py)
text = b"agy on windows"
con.execute("INSERT INTO steps VALUES (0, 14, 3, ?, NULL)", (b"\x08\x0e" + b"\x9a\x01" + bytes([len(text) + 2]) + b"\x12" + bytes([len(text)]) + text,))
con.commit()
sums = sqlite3.connect(agy / "conversation_summaries.db")
sums.execute("CREATE TABLE conversation_summaries (conversation_id text, title text, preview text, step_count integer, "
             "workspace_uris text, parent_conversation_id text)")
sums.execute("INSERT INTO conversation_summaries VALUES (?, 'Agy title', 'p', 1, '[\"file:///c%3A/Users/me/proj\"]', '')", (AID,))
sums.commit()
(agy / "cache/last_conversations.json").write_text(json.dumps({"c:\\users\\me\\proj": AID}))
(home / ".claude/settings.json").write_text("{}")  # not a transcript: never uploaded

sync = wm.Sync(home, URL)
assert sync.once() == 6, server.api_windows_files()
mirror = server.WIN_ROOT
assert mirror.stat().st_mode & 0o777 == 0o700
assert (mirror / cl.relative_to(home)).stat().st_mode & 0o777 == 0o600
assert (mirror / cl.relative_to(home)).read_bytes() == cl.read_bytes()
assert not (mirror / ".claude/settings.json").exists()
copy = sqlite3.connect(mirror / ".gemini/antigravity-cli/conversations" / f"{AID}.db")
assert copy.execute("SELECT count(*) FROM steps").fetchone() == (1,)  # the WAL's rows made it into the snapshot
copy.close()
assert abs((mirror / cl.relative_to(home)).stat().st_mtime - cl.stat().st_mtime) < 0.01  # mtime kept
assert sync.once() == 0  # nothing changed
# a growing transcript goes up as an append; a fresh uploader skips what the server has
with open(cl, "a") as fh:
    fh.write(line("user", "second message"))
assert sync.once() == 1 and (mirror / cl.relative_to(home)).read_bytes() == cl.read_bytes()
assert wm.Sync(home, URL).once() == 0  # a fresh uploader (after a reboot) skips what the server has
rel = cl.relative_to(home).as_posix()
sync.sizes[rel] = 5  # the server's copy differs from what the uploader thinks: 409, then the whole file
with open(cl, "a") as fh:
    fh.write(line("assistant", "Sure."))
assert sync.once() == 1 and (mirror / rel).read_bytes() == cl.read_bytes()
for path, code in ((".ssh/authorized_keys", 400), ("../../x.jsonl", 400)):
    try:
        http(f"/api/windows/upload?path={path}", b"x")
        raise AssertionError(path)
    except urllib.error.HTTPError as e:
        assert e.code == code, (path, e.code)
server.WIN_MAX = 100
for offset in (0, (mirror / rel).stat().st_size):  # too big, whole or appended: refused, the mirror stays as it was
    before = (mirror / rel).read_bytes()
    try:
        http(f"/api/windows/upload?path={rel}&offset={offset}", b"y" * 200)
        raise AssertionError("over the cap")
    except urllib.error.HTTPError as e:
        assert e.code == 413
    assert (mirror / rel).read_bytes() == before and not (mirror / (rel + ".part")).exists()
server.WIN_MAX = 256 << 20
print("check_windows: ok (sync)")

# ---- past conversations from the mirror: one "Windows PC" group, Windows cwds, view-only
h = server.api_history()
win = next(f for f in h["folders"] if f["cwd"] == "Windows PC")
got = sorted((e["agent"], e["title"], e["cwd"], e["host"]) for e in win["items"])
assert got == [("claude", "hello from windows", CWD, "windows"), ("codex", "Codex thread", CWD, "windows"),
               ("gemini", "Agy title", CWD, "windows")], got
assert [m["text"] for m in server.api_history_chat("claude", CL)["messages"]] == ["hello from windows", "Hi.", "second message", "Sure."]
assert server.api_history_chat("codex", CX)["messages"][0]["text"] == "codex on windows"
assert server.api_history_chat("gemini", AID)["messages"][0]["text"] == "agy on windows"
pane = lambda agent: {"name": "x", "agent": agent, "path": CWD, "created": 0, "host": "windows"}
assert server.transcript_for(pane("gemini")) == mirror / ".gemini/antigravity-cli/conversations" / f"{AID}.db"  # key's case differs
assert server.transcript_for(pane("codex")) == mirror / cx.relative_to(home)
assert server.transcript_for(pane("claude")) == mirror / rel
assert server.uri_path("file:///home/u/my%20dir") == "/home/u/my dir"
try:  # a Windows conversation can't be resumed on this PC (use `wm claude --resume <id>` there)
    server.api_create(server.NewSession(name="t-win-resume", resume=CL))
    raise AssertionError("resumed")
except server.HTTPException as e:
    assert e.status_code == 404
print("check_windows: ok (history)")

# ---- a live `wm` session: the real Link + Pty (a plain pty here) and a browser on its terminal socket
CLI = r"""
import os, sys
print("ready", os.get_terminal_size(0).columns, flush=True)
for l in sys.stdin:
    l = l.strip()
    print("size", os.get_terminal_size(0).columns if l == "size" else "got:" + l, flush=True)
"""


class FakeConsole:
    def __init__(self):
        self.out, self.dims, self.stop = bytearray(), (100, 30), threading.Event()

    def read(self):
        self.stop.wait()
        return b""

    def write(self, data):
        self.out += data

    def size(self):
        return self.dims


real_init = server.Remote.__init__
def remote_init(self, *a):  # remember the server's loop, to drop the wrapper's socket from here below
    real_init(self, *a)
    self.loop = asyncio.get_running_loop()
server.Remote.__init__ = remote_init


async def until(ws, needle):
    buf = b""
    while needle not in buf:
        m = await asyncio.wait_for(ws.recv(), 5)
        buf += m if isinstance(m, bytes) else b""
    return buf


async def live():
    con = FakeConsole()
    pty = wm.Pty([sys.executable, "-c", CLI], 100, 30)
    link = wm.Link("claude", CWD, (100, 30), URL)
    task = asyncio.create_task(wm.mirror(pty, con, link))
    await asyncio.wait_for(link.named.wait(), 5)
    name = link.name
    assert name == "win-proj-1", name
    s = next(x for x in http("/api/sessions")["sessions"] if x["name"] == name)
    assert (s["host"], s["path"], s["agent"], s["status"]) == ("windows", CWD, "claude", None), s
    for _ in range(50):  # the CLI's first output reaches the server's replay buffer
        if b"ready 100" in server._remote[name].tail:
            break
        await asyncio.sleep(0.1)
    async with connect(f"ws://127.0.0.1:{port}/ws/{name}") as b:
        assert json.loads(await b.recv()) == {"t": "size", "cols": 100, "rows": 30}
        assert b"ready 100" in await b.recv()  # replayed output
        await b.send(json.dumps({"t": "r", "cols": 50, "rows": 10}))  # ignored: the Windows console owns the size
        await b.send(json.dumps({"t": "i", "d": "hello\r"}))
        await until(b, b"got:hello")
        assert b"got:hello" in con.out  # the local console shows it too
        con.dims = (90, 20)  # the Windows console was resized
        while (m := await asyncio.wait_for(b.recv(), 5)) != json.dumps({"t": "size", "cols": 90, "rows": 20}):
            pass
        await b.send(json.dumps({"t": "i", "d": "size\r"}))
        await until(b, b"size 90")
        # Chat of the live session: the folder's transcript, once it's written after the session started
        assert server.api_chat(name)["transcript"] is None
        with open(cl, "a") as fh:
            fh.write(line("user", "typed on windows"))
        assert sync.once() == 1
        r = server.api_chat(name)
        assert r["messages"][-1]["text"] == "typed on windows" and r["choices"] is None, r
        assert all(e["id"] != CL for f in server.api_history()["folders"] for e in f["items"])  # live: not "past"
        # the server drops the wrapper (as on a restart): it comes back under the same name, with its screen
        old = server._remote[name]
        asyncio.run_coroutine_threadsafe(old.ws.close(code=1012), old.loop).result(5)
        try:
            await until(b, b"never")
        except Exception as e:
            assert getattr(e, "rcvd", None) and e.rcvd.code == 4000, repr(e)
    # The server publishes the connection before the wrapper sends its replay frame.
    for _ in range(50):
        reopened = server._remote.get(name)
        if reopened is not None and reopened is not old and b"got:hello" in reopened.tail:
            break
        await asyncio.sleep(0.1)
    else:
        raise AssertionError("Timed out waiting for the reconnected wrapper to replay its output")
    assert b"ready 100" in reopened.tail
    async with connect(f"ws://127.0.0.1:{port}/ws/{name}") as b:
        await b.recv()
        assert b"got:hello" in await b.recv()
        http(f"/api/sessions/{name}", method="DELETE")  # End session: the wrapper ends the CLI
        try:
            await until(b, b"never")
        except Exception as e:
            assert getattr(e, "rcvd", None) and e.rcvd.code == 4000, repr(e)
    await asyncio.wait_for(task, 5)
    for _ in range(50):
        if name not in server._remote:
            break
        await asyncio.sleep(0.1)
    assert all(x["name"] != name for x in http("/api/sessions")["sessions"])
    con.stop.set()


past = time.time() - 60
os.utime(mirror / rel, (past, past))  # written before the session below started
asyncio.run(live())
srv.should_exit = True
server_thread.join(timeout=10)
assert not server_thread.is_alive(), "Test server failed to stop"
print("check_windows: ok (live session)")
