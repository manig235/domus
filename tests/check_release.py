"""Run with an installed wheel, using its domus command on PATH."""
import json
import os
import re
import socket
import subprocess
import sys
import tempfile
from contextlib import contextmanager, redirect_stdout
from http.client import HTTPConnection
from http.cookies import SimpleCookie
from io import StringIO
from pathlib import Path
from urllib.parse import urlsplit
from unittest.mock import patch

from domus import launcher, server

assert server.agent_command("auto", "claude", "opus", "id", native=True) == "claude --model opus --resume id"
with patch.object(server, "CSWAP", "/missing/cswap"):
    assert server.cswap_accounts() == []

with tempfile.TemporaryDirectory() as home:
    cache, data, state = (Path(home) / d for d in ("cache", "data", "state"))
    (cache / "mobile-cc").mkdir(parents=True)
    (cache / "mobile-cc/titles.json").write_text("{}")
    (data / "mobile-cc").mkdir(parents=True)
    (data / "domus").mkdir()  # already migrated: the old folder must stay untouched
    with patch.object(server, "TRANSCRIPTS_FILE", cache / "domus/transcripts.json"), \
         patch.object(server, "PROFILE_ROOT", data / "domus/profiles"), patch.dict(os.environ, XDG_STATE_HOME=str(state)):
        server.migrate_old_dirs()
    assert (cache / "domus/titles.json").read_text() == "{}" and not (cache / "mobile-cc").exists()
    assert (data / "mobile-cc").is_dir() and not state.exists()

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]


@contextmanager
def running(state):
    command = ["domus", "--no-browser", "--port", str(port)]
    env = {**os.environ, "XDG_STATE_HOME": state, "XDG_CACHE_HOME": state + "/cache",
           "XDG_DATA_HOME": state + "/data", "DOMUS_SHARED": state + "/shared",
           "DOMUS_INBOX": state + "/inbox"}
    with subprocess.Popen(command, stdout=subprocess.PIPE, text=True, env=env) as proc:
        try:
            line = proc.stdout.readline().strip()
            assert line.startswith("Private terminal link"), line
            yield urlsplit(line.split()[-1])
        finally:
            proc.terminate()
            proc.wait(timeout=10)


def request(host, path, method="GET", body=None, **headers):
    client = HTTPConnection("127.0.0.1", port, timeout=4)
    try:
        client.request(method, path, body, headers={"Host": host, **headers})
        response = client.getresponse()
        return response.status, response.headers, response.read()
    finally:
        client.close()


with tempfile.TemporaryDirectory() as state:
    shared = Path(state) / "shared"
    shared.mkdir()
    upload = (
        b"--domus-test\r\nContent-Disposition: form-data; name=\"file\"; filename=\"example.html\"\r\n"
        b"Content-Type: text/html\r\n\r\n<p>File</p>\r\n--domus-test--\r\n"
    )
    multipart = {"Content-Type": "multipart/form-data; boundary=domus-test"}
    with running(state) as link:
        host = link.netloc
        origin = f"http://{host}"
        assert re.fullmatch(rf"domus-[0-9a-f]{{32}}-{port}\.localhost:{port}", host)
        assert link.scheme == "http" and link.path == "/login" and link.fragment
        assert request(host, link.path)[0] == 200
        assert request(host, "/api/setup")[0] == 403
        assert request(host, link.path, "POST", Authorization="Bearer wrong")[0] == 403
        bearer = "Bearer " + link.fragment
        assert request(host, link.path, "POST", Authorization=bearer, Origin="https://example.org")[0] == 403
        status, headers, _ = request(host, link.path, "POST", Authorization=bearer, Origin=origin)
        assert status == 200 and headers["Cache-Control"] == "no-store"
        cookies = SimpleCookie(headers["Set-Cookie"])
        cookie, = cookies.values()
        assert cookie["httponly"] and cookie["samesite"].lower() == "strict" and not cookie["domain"]
        auth = {"Cookie": f"{cookie.key}={cookie.value}"}
        assert b"profile-chips" in request(host, "/", **auth)[2]
        assert b"renderProfiles" in request(host, "/app.js", **auth)[2]
        status, _, body = request(host, "/api/setup", **auth)
        assert status == 200
        assert json.loads(body) == {"tools": {name: bool(path) for name, path in server.tool_paths().items()}}
        assert request(host, "/api/setup", **auth, Origin="https://example.org")[0] == 403
        assert request(host, "/api/setup", **auth, Host=f"127.0.0.1:{port}")[0] == 403
        assert request(host, "/api/setup", **auth, **{"Sec-Fetch-Site": "same-site"})[0] == 403
        assert request(host, "/api/setup", **auth, **{"X-Forwarded-For": "127.0.0.1"})[0] == 403
        assert request(host, "/api/files/upload", "POST", upload, **auth, **multipart, Origin=origin)[0] == 200
        assert (shared / "example.html").stat().st_mode & 0o777 == 0o600
        status, headers, body = request(host, "/files/example.html?inline=1", **auth)
        assert status == 200 and body == b"<p>File</p>"
        assert "sandbox" in headers.get_all("Content-Security-Policy")
        assert headers["X-Content-Type-Options"] == "nosniff"
        status, _, body = request(host, "/api/upload", "POST", upload, **auth, **multipart, Origin=origin)
        assert status == 200 and Path(json.loads(body)["path"]).stat().st_mode & 0o777 == 0o600
    with running(state) as restarted:
        assert restarted.netloc == host and restarted.fragment != link.fragment
        assert request(host, "/api/setup", **auth)[0] == 403
        assert request(host, link.path, "POST", Authorization=bearer)[0] == 403
    assert (Path(state) / "domus/browser-id").stat().st_mode & 0o777 == 0o600

doctor = subprocess.run(["domus", "doctor"], check=True, capture_output=True, text=True)
assert subprocess.check_output(["domus", "doctor"], text=True) == doctor.stdout
assert all(f"{name:7} {path or 'missing'}" in doctor.stdout for name, path in server.tool_paths().items())
output = StringIO()
with patch.object(sys, "argv", ["domus", "doctor"]), patch.object(server, "TMUX", "/missing/tmux"), redirect_stdout(output):
    try:
        launcher.main()
    except SystemExit as exc:
        assert exc.code == 1
    else:
        raise AssertionError("doctor succeeded without tmux")
assert "Install tmux" in output.getvalue()

print("check_release: ok")
