"""mobile-cc: start, attach to and feed images into tmux + Claude Code sessions from a phone.

Listens on 127.0.0.1 only; `tailscale serve` puts it on HTTPS inside your tailnet.
Every request is checked with `tailscale whois`: only devices logged in as the same
Tailscale user as this machine get through. Plain local requests (no proxy headers)
are allowed, since anything local can already run tmux.
"""

from __future__ import annotations

import asyncio
import fcntl
import hashlib
import json
import mimetypes
import os
import re
import secrets
import shlex
import shutil
import signal
import struct
import subprocess
import termios
import time
from pathlib import Path
from urllib.parse import quote, urlsplit

from fastapi import FastAPI, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

HOME = Path.home()
BASE = Path(__file__).resolve().parent
STATIC = BASE / "static"
INBOX = Path(os.environ.get("MOBILE_CC_INBOX", HOME / "inbox")).expanduser()
SHARED = Path(os.environ.get("MOBILE_CC_SHARED", HOME / "shared")).expanduser().resolve()
HOST = os.environ.get("MOBILE_CC_HOST", "127.0.0.1")
PORT = int(os.environ.get("MOBILE_CC_PORT", "8420"))
MAX_UPLOAD = 25 * 1024 * 1024
NAME_RE = re.compile(r"^[A-Za-z0-9_-]{1,40}$")
TMUX = shutil.which("tmux") or "/usr/bin/tmux"
CSWAP = shutil.which("cswap") or str(HOME / ".local/bin/cswap")
TAILSCALE = shutil.which("tailscale") or "/usr/bin/tailscale"
LOOPBACK = {"127.0.0.1", "::1"}

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


# ---------------------------------------------------------------- auth

_owner: str | None = None
_whois: dict[str, tuple[str | None, float]] = {}


def owner_login() -> str:
    global _owner
    if _owner is None:
        out = subprocess.run([TAILSCALE, "status", "--json"], capture_output=True, text=True, timeout=5)
        st = json.loads(out.stdout)
        _owner = st["User"][str(st["Self"]["UserID"])]["LoginName"]
    return _owner


def whois_login(ip: str) -> str | None:
    now = time.monotonic()
    hit = _whois.get(ip)
    if hit and now - hit[1] < 300:
        return hit[0]
    login = None
    try:
        out = subprocess.run([TAILSCALE, "whois", "--json", ip], capture_output=True, text=True, timeout=5)
        if out.returncode == 0:
            info = json.loads(out.stdout)
            if not (info.get("Node") or {}).get("Tags"):  # tagged devices act for no user
                login = (info.get("UserProfile") or {}).get("LoginName")
    except (subprocess.SubprocessError, ValueError):
        pass
    _whois[ip] = (login, now)
    return login


def authorized(client_host: str | None, headers) -> bool:
    forwarded = headers.get("x-forwarded-for")
    if client_host in LOOPBACK and not forwarded and not headers.get("tailscale-user-login"):
        return True
    if client_host in LOOPBACK and forwarded:
        ip = forwarded.split(",")[0].strip()
    elif client_host in LOOPBACK:
        # Proxied by tailscale serve without X-Forwarded-For: trust its identity header.
        return headers.get("tailscale-user-login") == owner_login()
    else:
        ip = client_host or ""
    login = whois_login(ip)
    return login is not None and login == owner_login()


def origin_ok(headers) -> bool:
    origin = headers.get("origin")
    if not origin or origin == "null":
        return True
    return urlsplit(origin).netloc == headers.get("host")


@app.middleware("http")
async def guard(request: Request, call_next):
    client = request.client.host if request.client else None
    if not await asyncio.to_thread(authorized, client, request.headers):
        return JSONResponse({"detail": "forbidden"}, status_code=403)
    if request.method not in ("GET", "HEAD") and not origin_ok(request.headers):
        return JSONResponse({"detail": "bad origin"}, status_code=403)
    response = await call_next(request)
    if not request.url.path.startswith("/vendor/fonts/"):
        response.headers["Cache-Control"] = "no-cache"
    return response


# ---------------------------------------------------------------- tmux helpers

def run(*args: str, timeout: float = 10) -> subprocess.CompletedProcess:
    return subprocess.run(list(args), capture_output=True, text=True, timeout=timeout)


def tmux(*args: str) -> str:
    out = run(TMUX, *args)
    if out.returncode:
        raise HTTPException(400, out.stderr.strip() or "tmux failed")
    return out.stdout


def session_exists(name: str) -> bool:
    return run(TMUX, "has-session", "-t", f"={name}").returncode == 0


def list_sessions() -> list[dict]:
    fmt = "\t".join(
        "#{%s}" % k
        for k in (
            "session_name", "session_windows", "session_attached", "session_activity",
            "session_created", "pane_current_path", "pane_current_command",
        )
    )
    out = run(TMUX, "list-sessions", "-F", fmt)
    if out.returncode:  # "no server running" -> no sessions
        return []
    sessions = []
    for line in out.stdout.splitlines():
        parts = line.split("\t")
        if len(parts) != 7:
            continue
        name, windows, attached, activity, created, path, cmd = parts
        sessions.append({
            "name": name,
            "windows": int(windows or 0),
            "attached": int(attached or 0),
            "activity": int(activity or 0),
            "created": int(created or 0),
            "path": path,
            "command": cmd,
        })
    sessions.sort(key=lambda s: s["activity"], reverse=True)
    return sessions


def tilde(path: str) -> str:
    home = str(HOME)
    return "~" + path[len(home):] if path == home or path.startswith(home + "/") else path


_accounts: tuple[float, list[dict]] | None = None


def cswap_accounts() -> list[dict]:
    global _accounts
    if _accounts and time.monotonic() - _accounts[0] < 60:
        return _accounts[1]
    accounts = []
    try:
        out = run(CSWAP, "list", "--json", timeout=20)
        data = json.loads(out.stdout)
        for a in data.get("accounts", []):
            usage = a.get("usage") or {}
            accounts.append({
                "number": a["number"],
                "label": a.get("alias") or a.get("email", "").split("@")[0],
                "plan": (a.get("plan") or {}).get("label"),
                "active": bool(a.get("active")),
                "fiveHour": (usage.get("fiveHour") or {}).get("pct"),
                "sevenDay": (usage.get("sevenDay") or {}).get("pct"),
            })
    except (subprocess.SubprocessError, ValueError, KeyError):
        pass
    _accounts = (time.monotonic(), accounts)
    return accounts


# ---------------------------------------------------------------- API

# Claude's state per tmux session, fed by notify_hook.py: running | done | waiting.
_status: dict[str, dict] = {}


@app.get("/api/sessions")
def api_sessions():
    sessions = list_sessions()
    for s in sessions:
        s["path"] = tilde(s["path"])
        st = _status.get(s["name"])
        if st and st["state"] == "running" and time.time() - max(st["ts"], s["activity"]) > 90:
            st = {**st, "state": "idle"}  # no output for 90s: interrupted with Esc (no Stop hook fires)
        s["status"] = st
    live = {s["name"] for s in sessions}
    for gone in [k for k in _status if k not in live]:
        del _status[gone]
    return {"sessions": sessions}


@app.get("/api/accounts")
def api_accounts():
    return {"accounts": cswap_accounts()}


@app.get("/api/dirs")
def api_dirs():
    seen: list[str] = []
    for s in list_sessions():
        p = tilde(s["path"])
        if p not in seen:
            seen.append(p)
    try:
        subdirs = sorted(
            (d for d in HOME.iterdir() if d.is_dir() and not d.name.startswith(".")),
            key=lambda d: d.stat().st_mtime, reverse=True,
        )
    except OSError:
        subdirs = []
    for d in subdirs:
        p = tilde(str(d))
        if p not in seen:
            seen.append(p)
    if "~" not in seen:
        seen.insert(0, "~")
    return {"dirs": seen[:14]}


class NewSession(BaseModel):
    name: str
    dir: str = "~"
    account: str = "auto"  # "auto" | "<slot number>" | "codex" | "gemini" | "shell"


@app.post("/api/sessions")
def api_create(body: NewSession):
    if not NAME_RE.match(body.name):
        raise HTTPException(400, "Use letters, numbers, - or _ (max 40).")
    if session_exists(body.name):
        raise HTTPException(409, f"A session named {body.name} already exists.")
    folder = Path(body.dir.strip() or "~").expanduser()
    if not folder.is_absolute():
        folder = HOME / folder
    if not folder.is_dir():
        raise HTTPException(400, f"Folder not found: {body.dir}")

    shell = os.environ.get("SHELL", "/bin/bash")
    if body.account == "shell":
        command = f"exec {shlex.quote(shell)} -l"
    elif body.account in ("codex", "gemini"):
        # The service's PATH may lack ~/.local/bin, so look there too.
        exe = shutil.which(body.account) or shutil.which(body.account, path=str(HOME / ".local/bin"))
        if not exe:
            raise HTTPException(400, f"{body.account} is not installed on this PC.")
        command = f"{shlex.quote(exe)}; exec {shlex.quote(shell)} -l"
    else:
        cswap = shlex.quote(CSWAP) + " run"
        if body.account != "auto":
            if body.account not in {str(a["number"]) for a in cswap_accounts()}:
                raise HTTPException(400, f"Unknown cswap account: {body.account}")
            cswap += f" {body.account}"
        # When claude exits, drop to a login shell instead of closing the session.
        command = f"{cswap}; exec {shlex.quote(shell)} -l"
    tmux("new-session", "-d", "-s", body.name, "-c", str(folder), "-x", "120", "-y", "40", command)
    return {"name": body.name}


@app.get("/api/sessions/{name}/text")
def api_text(name: str, since: str = "", lines: int = 1500):
    """Pane text + scrollback with colors (-e), wrapped lines joined (-J), for the Reader view."""
    if not NAME_RE.match(name) or not session_exists(name):
        raise HTTPException(404, "No such session.")
    lines = max(50, min(lines, 5000))
    out = run(TMUX, "capture-pane", "-p", "-e", "-J", "-S", f"-{lines}", "-t", f"={name}:")
    if out.returncode:
        raise HTTPException(400, out.stderr.strip() or "capture failed")
    text = out.stdout.rstrip()
    alt = run(TMUX, "display-message", "-p", "-t", f"={name}:", "#{alternate_on}").stdout.strip() == "1"
    digest = hashlib.blake2b(text.encode(), digest_size=8).hexdigest()
    if since == digest:
        return {"hash": digest, "same": True, "alt": alt}
    return {"hash": digest, "text": text, "alt": alt}


# ---------------------------------------------------------------- chat view
# Claude Code's transcript JSONL, turned into chat bubbles. The hook tells us which file
# belongs to which tmux session; failing that, the newest transcript for the pane's folder.

TRANSCRIPTS_FILE = Path(os.environ.get("XDG_CACHE_HOME", HOME / ".cache")) / "mobile-cc" / "transcripts.json"
PROJECTS = HOME / ".claude" / "projects"
CHAT_KEEP = 1000


def _load_transcripts() -> dict[str, str]:
    try:
        return json.loads(TRANSCRIPTS_FILE.read_text())
    except (OSError, ValueError):
        return {}


_transcripts: dict[str, str] = _load_transcripts()


def remember_transcript(name: str, path: str) -> None:
    p = Path(path).expanduser()
    if p.suffix != ".jsonl" or not str(p.resolve()).startswith(str(PROJECTS.resolve()) + "/"):
        return
    if _transcripts.get(name) == str(p):
        return
    _transcripts[name] = str(p)
    try:
        TRANSCRIPTS_FILE.parent.mkdir(parents=True, exist_ok=True)
        TRANSCRIPTS_FILE.write_text(json.dumps(_transcripts))
    except OSError:
        pass


def transcript_for(name: str) -> Path | None:
    known = _transcripts.get(name)
    if known and Path(known).is_file():
        return Path(known)
    pane = next((s for s in list_sessions() if s["name"] == name), None)
    if not pane:
        return None
    folder = PROJECTS / re.sub(r"[^A-Za-z0-9]", "-", pane["path"])
    try:
        newest = max(folder.glob("*.jsonl"), key=lambda f: f.stat().st_mtime)
    except (ValueError, OSError):
        return None
    return newest


TAG_RE = re.compile(r"</?[a-z][a-z0-9_-]*(?:\s[^>]*)?>")


def tool_summary(name: str, inp: dict) -> str:
    for key in ("description", "command", "file_path", "pattern", "url", "query", "prompt", "path", "skill"):
        v = inp.get(key)
        if isinstance(v, str) and v.strip():
            return " ".join(v.split())[:160]
    for v in inp.values():
        if isinstance(v, str) and v.strip():
            return " ".join(v.split())[:160]
    return ""


def user_items(text: str) -> list[dict]:
    t = text.strip()
    if not t or t.startswith(("<local-command-stdout>", "<local-command-caveat>", "<system-reminder>", "Caveat:")):
        return []
    if t.startswith("<task-notification>"):
        m = re.search(r"<summary>(.*?)</summary>", t, re.S)
        return [{"kind": "note", "text": (m.group(1).strip() if m else "Background task finished")[:200]}]
    if "<command-name>" in t:
        cmd = re.search(r"<command-name>(.*?)</command-name>", t, re.S)
        args = re.search(r"<command-args>(.*?)</command-args>", t, re.S)
        line = ((cmd.group(1) if cmd else "") + " " + (args.group(1) if args else "")).strip()
        return [{"kind": "note", "text": line[:200]}] if line else []
    if t.startswith("<bash-input>"):
        return [{"kind": "user", "text": "! " + TAG_RE.sub("", t).strip()}]
    if t.startswith(("<bash-stdout>", "<bash-stderr>")):
        out = TAG_RE.sub("", t).strip()
        return [{"kind": "tool", "name": "Shell", "text": out[:160], "error": "<bash-stderr>" in t and bool(
            re.search(r"<bash-stderr>\S", t))}] if out else []
    if t.startswith("This session is being continued"):
        return [{"kind": "note", "text": "Context compacted"}]
    if "<pasted_content" in t:
        t = re.sub(r"<pasted_content[^>]*>", "", t).replace("</pasted_content>", "").strip()
    return [{"kind": "user", "text": t}]


class ChatCache:
    def __init__(self, path: Path):
        self.path, self.offset, self.items, self.tools, self.version = path, 0, [], {}, 0

    def update(self) -> None:
        size = self.path.stat().st_size
        if size < self.offset:  # rewritten: start over
            self.__init__(self.path)
        if size == self.offset:
            return
        with open(self.path, "rb") as fh:
            fh.seek(self.offset)
            chunk = fh.read()
        end = chunk.rfind(b"\n") + 1  # leave a half-written last line for next time
        self.offset += end
        for raw in chunk[:end].splitlines():
            try:
                self.add(json.loads(raw))
            except (ValueError, AttributeError, TypeError):
                continue
        del self.items[:-CHAT_KEEP]
        self.version += 1

    def add(self, rec: dict) -> None:
        kind = rec.get("type")
        if kind not in ("user", "assistant") or rec.get("isSidechain") or rec.get("isMeta"):
            return
        msg = rec.get("message") or {}
        content = msg.get("content")
        ts = rec.get("timestamp", "")
        if kind == "user":
            if isinstance(content, str):
                for it in user_items(content):
                    self.items.append({**it, "ts": ts})
                return
            texts, images = [], 0
            for part in content or []:
                if not isinstance(part, dict):
                    continue
                if part.get("type") == "tool_result":
                    if part.get("is_error") and part.get("tool_use_id") in self.tools:
                        self.tools[part["tool_use_id"]]["error"] = True
                elif part.get("type") == "text":
                    texts.append(part.get("text", ""))
                elif part.get("type") == "image":
                    images += 1
            text = "\n".join(texts)
            items = user_items(text) if text.strip() else []
            if images:
                if items and items[0]["kind"] == "user":
                    items[0]["images"] = images
                else:
                    items.insert(0, {"kind": "user", "text": "", "images": images})
            for it in items:
                self.items.append({**it, "ts": ts})
            return
        mid = msg.get("id")
        for part in content or []:
            if not isinstance(part, dict):
                continue
            if part.get("type") == "text" and part.get("text", "").strip():
                last = self.items[-1] if self.items else None
                if last and last["kind"] == "assistant" and last.get("mid") == mid:
                    last["text"] += "\n\n" + part["text"].strip()
                else:
                    self.items.append({"kind": "assistant", "text": part["text"].strip(), "mid": mid, "ts": ts})
            elif part.get("type") == "tool_use":
                it = {"kind": "tool", "name": part.get("name", "tool"),
                      "text": tool_summary(part.get("name", ""), part.get("input") or {}), "error": False, "ts": ts}
                self.tools[part.get("id")] = it
                if len(self.tools) > 2000:
                    for k in list(self.tools)[:1000]:
                        del self.tools[k]
                self.items.append(it)


_chats: dict[str, ChatCache] = {}


@app.get("/api/sessions/{name}/chat")
def api_chat(name: str, since: str = ""):
    if not NAME_RE.match(name) or not session_exists(name):
        raise HTTPException(404, "No such session.")
    path = transcript_for(name)
    if not path:
        return {"version": "none", "messages": [], "transcript": None}
    cache = _chats.get(str(path))
    if not cache:
        cache = _chats[str(path)] = ChatCache(path)
        if len(_chats) > 20:
            _chats.pop(next(iter(_chats)))
    try:
        cache.update()
    except OSError:
        raise HTTPException(404, "Transcript not readable.")
    version = f"{path.stem[:8]}.{cache.version}"
    status = _status.get(name)
    if since == version:
        return {"version": version, "same": True, "status": status}
    return {"version": version, "status": status, "messages": [{k: v for k, v in it.items() if k != "mid"} for it in cache.items],
            "transcript": path.stem}


@app.delete("/api/sessions/{name}")
def api_kill(name: str):
    if not NAME_RE.match(name) or not session_exists(name):
        raise HTTPException(404, "No such session.")
    tmux("kill-session", "-t", f"={name}")
    return {"ok": True}


async def save_upload(file: UploadFile) -> Path:
    INBOX.mkdir(parents=True, exist_ok=True)
    ext = Path(file.filename or "").suffix.lower()
    if not re.fullmatch(r"\.[a-z0-9]{1,8}", ext):
        ext = mimetypes.guess_extension(file.content_type or "") or ".bin"
    dest = INBOX / f"{time.strftime('%Y%m%d-%H%M%S')}-{secrets.token_hex(3)}{ext}"
    size = 0
    with open(dest, "wb") as fh:
        while chunk := await file.read(1 << 20):
            size += len(chunk)
            if size > MAX_UPLOAD:
                fh.close()
                dest.unlink(missing_ok=True)
                raise HTTPException(413, "File is larger than 25 MB.")
            fh.write(chunk)
    return dest


@app.post("/api/upload")
async def api_upload(file: UploadFile):
    dest = await save_upload(file)
    return {"path": str(dest)}


@app.post("/share")
async def share_target(request: Request):
    """Android share sheet -> PWA share_target. Saves files, hands paths to the UI."""
    form = await request.form()
    paths = []
    for value in form.getlist("files"):
        if isinstance(value, UploadFile) or hasattr(value, "read"):
            paths.append(str(await save_upload(value)))
    text = " ".join(str(form.get(k) or "") for k in ("title", "text", "url")).strip()
    fragment = "shared=" + quote(json.dumps({"paths": paths, "text": text}))
    return RedirectResponse(f"/#{fragment}", status_code=303)


# ---------------------------------------------------------------- shared folder
# Browse ~/shared straight from the app, so new files show up without Samba's client caching.

def shared_path(rel: str) -> Path:
    p = (SHARED / rel.strip("/")).resolve()
    if p != SHARED and SHARED not in p.parents:
        raise HTTPException(404, "Not found.")
    return p


@app.get("/api/files")
def api_files(path: str = ""):
    folder = shared_path(path)
    if not folder.is_dir():
        raise HTTPException(404, "Folder not found.")
    entries = []
    for e in folder.iterdir():
        if e.name.startswith("."):
            continue
        try:
            st = e.stat()
        except OSError:  # broken symlink
            continue
        entries.append({"name": e.name, "dir": e.is_dir(), "size": st.st_size, "mtime": int(st.st_mtime)})
    entries.sort(key=lambda x: x["mtime"], reverse=True)
    rel = "" if folder == SHARED else str(folder.relative_to(SHARED))
    return {"path": rel, "root": tilde(str(SHARED)), "entries": entries}


def free_name(folder: Path, name: str) -> Path:
    dest = folder / name
    stem, ext = Path(name).stem, Path(name).suffix
    n = 2
    while dest.exists():
        dest = folder / f"{stem} ({n}){ext}"
        n += 1
    return dest


@app.post("/api/files/upload")
async def api_files_upload(file: UploadFile, path: str = ""):
    folder = shared_path(path)
    if not folder.is_dir():
        raise HTTPException(404, "Folder not found.")
    name = Path((file.filename or "").replace("\\", "/")).name.lstrip(".").strip()
    if not name:
        name = time.strftime("upload-%Y%m%d-%H%M%S") + (mimetypes.guess_extension(file.content_type or "") or "")
    dest = free_name(folder, name[:200])
    part = dest.with_name(f".{dest.name}.part")
    try:
        with open(part, "wb") as fh:
            while chunk := await file.read(1 << 20):
                fh.write(chunk)
        part.rename(dest)
    finally:
        part.unlink(missing_ok=True)
    return {"name": dest.name}


@app.get("/files/{rel:path}")
def get_file(rel: str, inline: int = 0):
    p = shared_path(rel)
    if not p.is_file():
        raise HTTPException(404, "File not found.")
    media = "application/vnd.android.package-archive" if p.suffix.lower() == ".apk" else None
    return FileResponse(p, media_type=media, filename=p.name,
                        content_disposition_type="inline" if inline else "attachment")


# ---------------------------------------------------------------- notifications
# Claude Code hooks (notify_hook.py) POST here; the Android app listens on /api/events (SSE).

_events: list[dict] = []          # recent events, for Last-Event-ID catch-up
_event_seq = 0
_listeners: set[asyncio.Queue] = set()


class Notify(BaseModel):
    session: str
    kind: str = "stop"            # "stop" | "permission" | "running"
    message: str = ""
    transcript: str = ""          # Claude Code transcript_path, for the chat view


@app.post("/api/notify")
async def api_notify(body: Notify, request: Request):
    global _event_seq
    if (request.client.host if request.client else None) not in LOOPBACK or request.headers.get("x-forwarded-for") \
            or request.headers.get("tailscale-user-login"):
        raise HTTPException(403, "local only")
    name = body.session[:80]
    if body.transcript:
        remember_transcript(name, body.transcript)
    state = {"stop": "done", "permission": "waiting"}.get(body.kind, body.kind[:20])
    prev = _status.get(name) or {}
    _status[name] = {"state": state, "ts": int(time.time()),
                     "message": body.message[:300] if body.message or state != "running" else prev.get("message", "")}
    if body.kind == "running":
        return {"ok": True}
    _event_seq += 1
    ev = {"id": _event_seq, "session": body.session[:80], "kind": body.kind[:20],
          "message": body.message[:300], "ts": int(time.time())}
    _events.append(ev)
    del _events[:-50]
    for q in list(_listeners):
        q.put_nowait(ev)
    return {"ok": True, "listeners": len(_listeners)}


@app.get("/api/events")
async def api_events(request: Request):
    try:
        last = int(request.headers.get("last-event-id") or request.query_params.get("last") or 0)
    except ValueError:
        last = 0
    q: asyncio.Queue = asyncio.Queue()
    backlog = [e for e in _events if e["id"] > last] if last else []
    if last > _event_seq:  # server restarted: ids went back to 0
        backlog = list(_events)

    async def stream():
        _listeners.add(q)
        try:
            yield f"retry: 3000\n: hello {_event_seq}\n\n"
            for ev in backlog:
                yield f"id: {ev['id']}\ndata: {json.dumps(ev)}\n\n"
            while not await request.is_disconnected():
                try:
                    ev = await asyncio.wait_for(q.get(), timeout=20)
                    yield f"id: {ev['id']}\ndata: {json.dumps(ev)}\n\n"
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
        finally:
            _listeners.discard(q)

    return StreamingResponse(stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# ---------------------------------------------------------------- terminal

def set_winsize(fd: int, rows: int, cols: int) -> None:
    rows = max(5, min(int(rows), 300))
    cols = max(20, min(int(cols), 500))
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))


WHEEL_UP, WHEEL_DOWN = "1b 5b 3c 36 34 3b 31 3b 31 4d", "1b 5b 3c 36 35 3b 31 3b 31 4d"  # SGR mouse wheel


def scroll(name: str, lines: int) -> None:
    target = f"={name}:"
    flags = run(TMUX, "display-message", "-p", "-t", target,
                "#{pane_in_mode} #{alternate_on} #{mouse_sgr_flag}").stdout.split()
    in_mode = flags[:1] == ["1"]
    if not in_mode and flags[1:] == ["1", "1"]:
        # Fullscreen app with mouse reporting (Claude Code's fullscreen UI): there is no tmux
        # scrollback, so scroll the app itself with wheel events (~1 line per tick).
        ticks = 300 if lines == 0 else min(abs(lines), 200)
        wheel = WHEEL_UP if lines > 0 else WHEEL_DOWN
        run(TMUX, "send-keys", "-t", target, "-H", *(" ".join([wheel] * ticks)).split())
        return
    if lines > 0:
        if not in_mode:
            run(TMUX, "copy-mode", "-e", "-t", target)
        run(TMUX, "send-keys", "-t", target, "-X", "-N", str(min(lines, 200)), "scroll-up")
    elif lines < 0 and in_mode:
        run(TMUX, "send-keys", "-t", target, "-X", "-N", str(min(-lines, 200)), "scroll-down")
    elif lines == 0 and in_mode:
        run(TMUX, "send-keys", "-t", target, "-X", "cancel")


def write_all(fd: int, data: bytes) -> None:
    while data:
        n = os.write(fd, data)
        data = data[n:]


@app.websocket("/ws/{name}")
async def ws_terminal(ws: WebSocket, name: str):
    client = ws.client.host if ws.client else None
    if not await asyncio.to_thread(authorized, client, ws.headers) or not origin_ok(ws.headers):
        await ws.close(code=4403)  # before accept -> handshake refused, nothing leaks
        return
    await ws.accept()
    if not NAME_RE.match(name) or not session_exists(name):
        await ws.close(code=4404)  # after accept, so the browser sees the code
        return

    master, slave = os.openpty()
    set_winsize(master, ws.query_params.get("rows", 40), ws.query_params.get("cols", 80))
    env = {k: v for k, v in os.environ.items() if k != "TMUX"}
    env["TERM"] = "xterm-256color"
    env.setdefault("LANG", "en_US.UTF-8")
    # setsid -c gives the tmux client the pty as its controlling terminal.
    proc = subprocess.Popen(
        ["setsid", "-c", TMUX, "-u", "attach-session", "-t", f"={name}"],
        stdin=slave, stdout=slave, stderr=slave, env=env, close_fds=True,
    )
    os.close(slave)

    loop = asyncio.get_running_loop()
    queue: asyncio.Queue[bytes] = asyncio.Queue()

    def on_readable() -> None:
        try:
            data = os.read(master, 65536)
        except OSError:
            data = b""
        if not data:
            loop.remove_reader(master)
        queue.put_nowait(data)

    loop.add_reader(master, on_readable)

    async def pump_out() -> None:
        while (data := await queue.get()):
            await ws.send_bytes(data)
        await ws.close(code=4000)  # tmux client exited (session ended or detached)

    out_task = asyncio.create_task(pump_out())
    try:
        while True:
            msg = json.loads(await ws.receive_text())
            kind = msg.get("t")
            if kind == "i":
                write_all(master, str(msg.get("d", "")).encode())
            elif kind == "r":
                set_winsize(master, msg.get("rows", 40), msg.get("cols", 80))
            elif kind == "s":
                await asyncio.to_thread(scroll, name, int(msg.get("n", 0)))
    except (WebSocketDisconnect, RuntimeError, ValueError, OSError):
        pass
    finally:
        loop.remove_reader(master)
        out_task.cancel()
        if proc.poll() is None:
            proc.send_signal(signal.SIGHUP)  # detaches this client; the session lives on
        try:
            await asyncio.wait_for(asyncio.to_thread(proc.wait), 3)
        except asyncio.TimeoutError:
            proc.kill()
        os.close(master)


app.mount("/", StaticFiles(directory=STATIC, html=True), name="static")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=HOST, port=PORT, proxy_headers=False, log_level="info")
