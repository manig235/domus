"""wm: Claude Code / Codex / agy on the Windows PC, shown in Domus.

    wm claude [args]    run the CLI here as usual, and mirror it to Domus (view + type)
    wm codex [args]
    wm agy [args]
    wm sync             upload the CLIs' transcripts (Chat view, past conversations); start it at login

Set WM_SERVER to your own Tailscale HTTPS origin before running wm.
Needs: Python 3.12+, `pip install pywinpty websockets`. On Linux/macOS it uses a plain pty (for testing).
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import os
import shutil
import sqlite3
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

SERVER = os.environ.get("WM_SERVER", "").rstrip("/")
AGENTS = ("claude", "codex", "agy")
TAIL = 256 << 10  # output re-sent after a reconnect, so the server can show the screen again


def log(*a) -> None:
    if sys.stderr:  # pythonw (the login task) has none
        print("wm:", *a, file=sys.stderr, flush=True)


# ---------------------------------------------------------------- the CLI's pseudo console

class Pty:
    """The CLI on a ConPTY (pywinpty) on Windows, a plain pty elsewhere. read() -> b"" once it exits."""

    def __init__(self, argv: list[str], cols: int, rows: int):
        if os.name == "nt":
            from winpty import PtyProcess

            exe = shutil.which(argv[0]) or argv[0]
            # npm installs CLIs as .cmd shims, which only cmd.exe can start
            argv = ["cmd.exe", "/c", exe, *argv[1:]] if exe.lower().endswith((".cmd", ".bat")) else [exe, *argv[1:]]
            self.p = PtyProcess.spawn(argv, dimensions=(rows, cols))
        else:
            import pty
            import subprocess

            self.fd, slave = pty.openpty()
            self.resize(cols, rows)
            self.p = subprocess.Popen(argv, stdin=slave, stdout=slave, stderr=slave, start_new_session=True, close_fds=True)
            os.close(slave)

    def read(self) -> bytes:
        while os.name == "nt":
            try:
                text = self.p.read(65536)  # pywinpty hands back decoded text
            except EOFError:
                return b""
            if text:
                return text.encode("utf-8", "replace")
            if not self.p.isalive():
                return b""
        try:
            return os.read(self.fd, 65536)
        except OSError:  # EIO: the CLI exited
            return b""

    def write(self, text: str) -> None:
        if os.name == "nt":
            self.p.write(text)
        else:
            data = text.encode()
            while data:
                data = data[os.write(self.fd, data):]

    def resize(self, cols: int, rows: int) -> None:
        if os.name == "nt":
            self.p.setwinsize(rows, cols)
        else:
            import fcntl
            import struct
            import termios

            fcntl.ioctl(self.fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))

    def kill(self) -> None:
        if os.name == "nt":
            self.p.terminate(force=True)
        else:
            self.p.kill()


class Console:
    """This window: keys go to the CLI raw (VT sequences), its output is drawn here as is."""

    def __enter__(self):
        if os.name == "nt":
            import ctypes

            k32 = ctypes.windll.kernel32
            self.k32, self.hin, self.hout = k32, k32.GetStdHandle(-10), k32.GetStdHandle(-11)
            mi, mo = ctypes.c_uint32(), ctypes.c_uint32()
            k32.GetConsoleMode(self.hin, ctypes.byref(mi))
            k32.GetConsoleMode(self.hout, ctypes.byref(mo))
            self.saved = (mi.value, mo.value, k32.GetConsoleCP(), k32.GetConsoleOutputCP())
            k32.SetConsoleCP(65001)
            k32.SetConsoleOutputCP(65001)
            # input: no line editing, echo or Ctrl+C handling (all for the CLI), keys as VT sequences
            k32.SetConsoleMode(self.hin, (mi.value & ~0x7) | 0x200)
            # output: processed + VT processing + no auto CR
            k32.SetConsoleMode(self.hout, mo.value | 0x1 | 0x4 | 0x8)
        elif sys.stdin.isatty():
            import termios
            import tty

            self.saved = termios.tcgetattr(0)
            tty.setraw(0)
        return self

    def __exit__(self, *exc):
        if os.name == "nt":
            mi, mo, cp, ocp = self.saved
            self.k32.SetConsoleMode(self.hin, mi)
            self.k32.SetConsoleMode(self.hout, mo)
            self.k32.SetConsoleCP(cp)
            self.k32.SetConsoleOutputCP(ocp)
        elif getattr(self, "saved", None):
            import termios

            termios.tcsetattr(0, termios.TCSADRAIN, self.saved)

    def read(self) -> bytes:
        return sys.stdin.buffer.raw.read(4096) if os.name == "nt" else os.read(0, 4096)

    def write(self, data: bytes) -> None:
        sys.stdout.buffer.write(data)
        sys.stdout.buffer.flush()

    def size(self) -> tuple[int, int]:
        s = shutil.get_terminal_size()
        return s.columns, s.lines


# ---------------------------------------------------------------- the link to the server

class Link:
    """The session's socket to the server (see server.py ws_remote); reconnects until the CLI exits."""

    def __init__(self, agent: str, cwd: str, size: tuple[int, int], server: str = SERVER):
        self.agent, self.cwd, self.size, self.name = agent, cwd, size, ""
        self.url = server.replace("https://", "wss://", 1).replace("http://", "ws://", 1) + "/api/remote"
        self.tail, self.q = bytearray(), None
        self.named = asyncio.Event()

    def output(self, data: bytes) -> None:
        self.tail += data
        del self.tail[:-TAIL]
        if self.q:
            self.q.put_nowait(data)

    def resized(self, cols: int, rows: int) -> None:
        self.size = (cols, rows)
        if self.q:
            self.q.put_nowait(json.dumps({"t": "size", "cols": cols, "rows": rows}))

    async def run(self, pty: Pty) -> None:
        from websockets.asyncio.client import connect
        from websockets.exceptions import WebSocketException

        delay = 1
        while True:
            sender = None
            try:
                async with connect(self.url, max_size=None) as ws:
                    await ws.send(json.dumps({"t": "hello", "agent": self.agent, "cwd": self.cwd, "name": self.name,
                                              "cols": self.size[0], "rows": self.size[1]}))
                    self.name = json.loads(await ws.recv())["name"]
                    self.named.set()
                    delay = 1
                    self.q = asyncio.Queue()
                    if self.tail:
                        self.q.put_nowait(bytes(self.tail))
                    sender = asyncio.create_task(self.send_loop(ws, self.q))
                    async for msg in ws:
                        m = json.loads(msg)
                        if m.get("t") == "i":
                            pty.write(str(m.get("d", "")))
                        elif m.get("t") == "kill":
                            pty.kill()
            except (OSError, WebSocketException, ValueError, KeyError, TypeError) as e:
                log("server:", repr(e))
            finally:
                self.q = None
                if sender:
                    sender.cancel()
            await asyncio.sleep(delay)
            delay = min(delay * 2, 30)

    @staticmethod
    async def send_loop(ws, q: asyncio.Queue) -> None:
        while True:
            await ws.send(await q.get())


async def mirror(pty: Pty, con, link: Link) -> None:
    """Pump the CLI's output to the console and the server, keys to the CLI; follow console resizes."""
    loop = asyncio.get_running_loop()
    done = asyncio.Event()

    def from_cli():
        while data := pty.read():
            con.write(data)
            loop.call_soon_threadsafe(link.output, data)
        loop.call_soon_threadsafe(done.set)

    def from_keys():
        while data := con.read():
            pty.write(data.decode("utf-8", "replace"))

    threading.Thread(target=from_cli, daemon=True).start()
    threading.Thread(target=from_keys, daemon=True).start()
    task = asyncio.create_task(link.run(pty))
    size = link.size
    while not done.is_set():
        # shortcut: polls the console size (Windows has no resize signal for console apps); 0.5 s lag is fine
        with contextlib.suppress(asyncio.TimeoutError):
            await asyncio.wait_for(done.wait(), 0.5)
        if (new := con.size()) != size:
            size = new
            pty.resize(*size)
            link.resized(*size)
    task.cancel()


def run_cli(agent: str, args: list[str]) -> int:
    if not shutil.which(agent):
        log(f"Cannot find {agent} on PATH. Install the CLI or open a terminal where {agent} --version works.")
        return 127
    try:
        from websockets.asyncio.client import connect  # noqa: F401
        if os.name == "nt":
            from winpty import PtyProcess  # noqa: F401
    except ImportError:
        log('Install the helper dependencies in this Python environment: python -m pip install --upgrade "websockets>=13"' +
            (" pywinpty" if os.name == "nt" else ""))
        return 2
    with Console() as con:
        cols, rows = con.size()
        pty = Pty([agent, *args], cols, rows)
        asyncio.run(mirror(pty, con, Link(agent, os.getcwd(), (cols, rows))))
    return 0


# ---------------------------------------------------------------- transcript uploader (wm sync)

# (folder under the home folder, file types); the server accepts these same paths only
WATCH = ((".claude/projects", (".jsonl", ".json")), (".codex/sessions", (".jsonl",)),
         (".gemini/antigravity-cli/conversations", (".db",)))
SINGLE = (".codex/session_index.jsonl", ".gemini/antigravity-cli/conversation_summaries.db",
          ".gemini/antigravity-cli/cache/last_conversations.json")
MAX_AGE = 60 * 86400  # older transcripts aren't uploaded
MAX_SIZE = 256 << 20


def scan(home: Path, now: float) -> dict[str, tuple[Path, float, int]]:
    """{server path: (file, mtime, size)}; a .db's counts its -wal, where agy's writes land first."""
    out = {}
    files = [f for d, kinds in WATCH for f in (home / d).rglob("*") if f.suffix in kinds] + [home / r for r in SINGLE]
    for f in files:
        try:
            st = f.stat()
            mt, size = st.st_mtime, st.st_size
            if f.suffix == ".db" and (wal := f.with_name(f.name + "-wal")).exists():
                st = wal.stat()
                mt, size = max(mt, st.st_mtime), size + st.st_size
        except OSError:
            continue
        if f.is_file() and now - mt < MAX_AGE:
            out[f.relative_to(home).as_posix()] = (f, mt, size)
    return out


def snapshot(db: Path) -> bytes:
    """A consistent copy of a SQLite db that agy may be writing (the backup API includes the WAL)."""
    with tempfile.TemporaryDirectory() as tmp:
        src = sqlite3.connect(db.resolve().as_uri() + "?mode=ro", uri=True, timeout=5)
        dst = sqlite3.connect(Path(tmp) / "copy.db")
        try:
            src.backup(dst)
        finally:
            src.close()
            dst.close()
        return (Path(tmp) / "copy.db").read_bytes()


class Sync:
    def __init__(self, home: Path, server: str = SERVER):
        self.home, self.server = home, server
        self.sent: dict[str, tuple] = {}   # path -> (mtime, size) last uploaded: two writes can share an mtime
        self.sizes: dict[str, int] = {}    # path -> size the server has (for appends)
        self.known: dict[str, list] | None = None

    def call(self, path: str, data: bytes | None = None) -> dict:
        req = urllib.request.Request(self.server + path, data=data, method="POST" if data is not None else "GET",
                                     headers={"Content-Type": "application/octet-stream"})
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.load(r)

    def upload(self, rel: str, f: Path, mt: float) -> None:
        offset, data = 0, None
        if f.suffix == ".db":
            data = snapshot(f)
        elif f.suffix == ".jsonl" and 0 < self.sizes.get(rel, 0) <= f.stat().st_size:
            offset = self.sizes[rel]  # transcripts only grow: send the new part
            with open(f, "rb") as fh:
                fh.seek(offset)
                data = fh.read()
        if data is None:
            data = f.read_bytes()
        if offset + len(data) > MAX_SIZE:
            return
        q = urllib.parse.urlencode({"path": rel, "offset": offset, "mtime": mt})
        try:
            self.sizes[rel] = self.call(f"/api/windows/upload?{q}", data)["size"]
        except urllib.error.HTTPError as e:
            if e.code != 409:
                raise
            self.sizes.pop(rel, None)  # the server's copy differs: send it whole
            self.upload(rel, f, mt)

    def once(self) -> int:
        """One pass: upload what changed. Returns how many files went up."""
        if self.known is None:  # after a restart: skip what the server already has
            self.known = self.call("/api/windows/files")["files"]
            for rel, (size, mt) in self.known.items():
                self.sizes[rel] = size
        n = 0
        for rel, (f, mt, size) in scan(self.home, time.time()).items():
            if self.sent.get(rel) == (mt, size):
                continue
            k = self.known.get(rel)
            if rel not in self.sent and k and abs(k[1] - mt) < 1 and (f.suffix == ".db" or k[0] == size):
                self.sent[rel] = (mt, size)
                continue
            try:
                self.upload(rel, f, mt)
            except urllib.error.HTTPError as e:  # refused (path, size): don't retry until the file changes
                log(rel, repr(e))
            except urllib.error.URLError:
                raise
            except (OSError, sqlite3.Error) as e:  # locked or gone mid-read: next pass
                log(rel, repr(e))
                continue
            self.sent[rel] = (mt, size)
            n += 1
        return n


def run_sync(every: float = 2) -> int:
    s = Sync(Path.home())
    while True:
        try:
            if n := s.once():
                log(f"uploaded {n} file(s)")
        except (OSError, ValueError) as e:  # server unreachable: try again
            log("server:", repr(e))
            time.sleep(10)
        time.sleep(every)


def main(argv: list[str]) -> int:
    if argv and (argv[0] == "sync" or argv[0] in AGENTS):
        try:
            url = urllib.parse.urlsplit(SERVER)
            valid = (url.scheme == "https" and url.hostname and url.port != 0 and
                     not (url.username or url.password or url.path or url.query or url.fragment))
        except ValueError:
            valid = False
        if not valid:
            log("Set WM_SERVER to your own HTTPS origin before starting a session or syncing.")
            return 2
    if argv[:1] == ["sync"]:
        return run_sync()
    if argv[:1] and argv[0] in AGENTS:
        return run_cli(argv[0], argv[1:])
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
