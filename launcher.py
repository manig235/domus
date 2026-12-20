"""Local browser launcher and optional OpenSSH tunnel."""
import argparse
import os
import re
import secrets
import shutil
import subprocess
import tempfile
import webbrowser
from pathlib import Path

import uvicorn
from starlette.datastructures import MutableHeaders
from starlette.requests import HTTPConnection
from starlette.responses import HTMLResponse, PlainTextResponse
from starlette.websockets import WebSocket

from . import server

LOGIN = """<!doctype html><meta charset=utf-8><title>Domus</title>
<p>Open the private link printed by Domus in your terminal.</p>
<script>
const key = location.hash.slice(1);
history.replaceState(null, "", "/login");
if (key) fetch("/login", {method:"POST", headers:{"Authorization":"Bearer "+key}})
  .then(r => { if (r.ok) location.replace("/"); });
</script>"""


def browser_id() -> str:
    # A dedicated hostname isolates cookies from other loopback services. Keep it
    # stable across restarts so the browser retains this installation's settings.
    candidate = secrets.token_hex(16)
    state_home = Path(os.environ.get("XDG_STATE_HOME") or server.HOME / ".local/state").expanduser()
    state = state_home / "domus"
    path = state / "browser-id"
    try:
        state.mkdir(mode=0o700, parents=True, exist_ok=True)
        if not path.exists():
            with tempfile.NamedTemporaryFile(mode="w", dir=state, encoding="ascii") as temp:
                temp.write(candidate)
                temp.flush()
                try:
                    os.link(temp.name, path)
                except FileExistsError:
                    pass  # A concurrent launcher wrote its ID first.
        existing = path.read_text(encoding="ascii").strip()
        if re.fullmatch(r"[0-9a-f]{32}", existing):
            return existing
    except (OSError, UnicodeError):
        pass
    return candidate


class LocalAccess:
    def __init__(self, app, port):
        self.app = app
        hostname = f"domus-{browser_id()}-{port}.localhost"
        self.host = hostname if port == 80 else f"{hostname}:{port}"
        self.origin = f"http://{self.host}"
        self.cookie = "domus_session"
        self.key = secrets.token_urlsafe(32)
        self.session = secrets.token_urlsafe(32)

    @property
    def url(self):
        return f"{self.origin}/login#{self.key}"

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket"):
            return await self.app(scope, receive, send)
        req = HTTPConnection(scope)
        share = server.native_share(scope.get("method", ""), scope["path"], req.headers)
        valid = (
            req.client is not None
            and req.client.host in server.LOOPBACK
            and req.headers.getlist("host") == [self.host]
            and not server.proxy_headers(req.headers)
            and server.origin_ok(req.headers, share=share)
        )
        authenticated = valid and secrets.compare_digest(
            req.cookies.get(self.cookie, "").encode("utf-8"), self.session.encode("ascii")
        )

        if scope["type"] == "websocket":
            if authenticated:
                return await self.app({**scope, server.LOCAL_ACCESS: True}, receive, send)
            return await WebSocket(scope, receive, send).close(code=4403)

        async def send_private(message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["cache-control"] = "no-store"
                headers["referrer-policy"] = "same-origin"
                headers.append("content-security-policy", "frame-ancestors 'none'")
                headers["x-frame-options"] = "DENY"
                headers["x-content-type-options"] = "nosniff"
            await send(message)

        response = PlainTextResponse("Forbidden", status_code=403)
        if valid and scope["path"] == "/login":
            if scope["method"] == "GET":
                response = HTMLResponse(LOGIN)
            if scope["method"] == "POST" and secrets.compare_digest(
                req.headers.get("authorization", "").encode("utf-8"), f"Bearer {self.key}".encode("ascii")
            ):
                response = PlainTextResponse("OK")
                response.set_cookie(self.cookie, self.session, httponly=True, samesite="strict")
        elif authenticated:
            return await self.app({**scope, server.LOCAL_ACCESS: True}, receive, send_private)
        elif valid and scope["path"] == "/" and scope["method"] == "GET":
            response = HTMLResponse(LOGIN)
        await response(scope, receive, send_private)


def main():
    parser = argparse.ArgumentParser(description="Open a private Domus terminal")
    parser.add_argument("--port", type=int, default=server.PORT)
    parser.add_argument("--ssh", metavar="HOST", help="OpenSSH destination with Domus installed")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("action", nargs="?", choices=["start", "accounts", "doctor"], default="start")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("Invalid port")
    if args.action == "doctor":
        if args.ssh:
            parser.error("Run domus doctor on the target host")
        tools = server.tool_paths()
        for name, path in tools.items():
            print(f"{name:7} {path or 'missing'}")
        if not tools["tmux"]:
            print("Install tmux before starting Domus (sudo apt install tmux).")
            raise SystemExit(1)
        return
    if args.action == "accounts":
        if args.ssh:
            parser.error("Run domus accounts on the target host")
        if not shutil.which(server.CSWAP):
            parser.error("Install cswap to manage multiple Claude accounts")
        raise SystemExit(subprocess.call([server.CSWAP, "tui"]))
    address = f"127.0.0.1:{args.port}"
    if args.ssh is not None:
        ssh = shutil.which("ssh")
        if not args.ssh or args.ssh.startswith("-") or not ssh:
            parser.error("Provide a valid destination and install OpenSSH")
        raise SystemExit(subprocess.call([
            ssh, "-t", "-a", "-x", "-S", "none", "-o", "ExitOnForwardFailure=yes", "-L", f"{address}:{address}",
            "--", args.ssh, f'PATH="$HOME/.local/bin:$PATH" exec domus --no-browser --port {args.port}'
        ]))
    if not shutil.which(server.TMUX):
        parser.error("Install tmux first (brew install tmux or sudo apt install tmux)")
    server.migrate_old_dirs()
    access = LocalAccess(server.app, args.port)

    class BrowserServer(uvicorn.Server):
        async def startup(self, sockets=None):
            await super().startup(sockets)
            if self.started:
                print(f"Private terminal link (do not share)  {access.url}", flush=True)
                if not args.no_browser:
                    webbrowser.open(access.url)

    BrowserServer(uvicorn.Config(access, host="127.0.0.1", port=args.port,
                                 proxy_headers=False, access_log=False)).run()
