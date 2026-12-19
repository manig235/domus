"""Local Windows ConPTY sessions. The application owns the children, not the browser tab."""
import asyncio
import contextlib
import json
import os
import threading
import time
from pathlib import Path

from fastapi import HTTPException, WebSocketDisconnect
from winpty import PtyProcess

_lock = threading.RLock()
_sessions = {}
TAIL_LIMIT = 512 * 1024


def command(argv, agent, home):
    env = dict(os.environ)
    if home:
        if agent == "codex":
            for key in ("OPENAI_API_KEY", "CODEX_API_KEY", "CODEX_ACCESS_TOKEN"):
                env.pop(key, None)
            env["CODEX_HOME"] = str(home)
            argv[1:1] = ["-c", "cli_auth_credentials_store=file"]
        else:
            for key in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_APPLICATION_CREDENTIALS"):
                env.pop(key, None)
            env.update(HOME=str(home), USERPROFILE=str(home), XDG_CONFIG_HOME=str(home / ".config"),
                       XDG_DATA_HOME=str(home / ".local/share"), XDG_STATE_HOME=str(home / ".local/state"),
                       XDG_CACHE_HOME=str(home / ".cache"))
            argv.insert(1, "--no-server")
    if argv[0].lower().endswith((".cmd", ".bat")):
        # npm shims require cmd. The caller only supplies validated model flags and UUIDs.
        argv = [str(Path(os.environ["SystemRoot"]) / "System32/cmd.exe"), "/d", "/v:off", "/c",
                *argv]
    return argv, env


class Session:
    def __init__(self, proc, name, folder, agent, model, effort, profile):
        now = int(time.time())
        self.proc = proc
        self.info = dict(name=name, path=str(folder), command=agent, agent=agent, windows=1,
                         created=now, activity=now, model=model, effort=effort,
                         profile=profile.get("id", ""), profileLabel=profile.get("label", ""))
        self.tail = bytearray()
        self.dropped = 0
        self.viewers = set()

    def read(self):
        try:
            while True:
                data = self.proc.read(65536)
                if not data and not self.proc.isalive():
                    break
                if data:
                    with _lock:
                        self.info["activity"] = int(time.time())
                        self.tail.extend(data.encode("utf-8", "replace"))
                        self.dropped += max(0, len(self.tail) - TAIL_LIMIT)
                        del self.tail[:-TAIL_LIMIT]
                        for loop, event in self.viewers:
                            loop.call_soon_threadsafe(event.set)
        except (EOFError, OSError):
            pass
        finally:
            with _lock:
                name = self.info["name"]
                if _sessions.get(name) is self:
                    del _sessions[name]
                for loop, event in self.viewers:
                    loop.call_soon_threadsafe(event.set)


def start(name, folder, argv, agent, model="", effort="", profile=None, home=None, login=False):
    argv, env = command(argv, agent, home)
    with _lock:
        if name in _sessions:
            raise HTTPException(409, "Session already exists.")
        try:
            proc = PtyProcess.spawn(argv, cwd=str(folder), env=env, dimensions=(40, 120))
        except Exception as exc:
            raise HTTPException(400, f"Cannot start {agent}: {exc}") from exc
        s = Session(proc, name, folder, "shell" if login else agent, model, effort, profile or {})
        _sessions[name] = s
        threading.Thread(target=s.read, daemon=True).start()
    return {"name": name}


def sessions():
    with _lock:
        return [dict(s.info, attached=len(s.viewers)) for s in _sessions.values()]


def rename(old, new):
    with _lock:
        if old not in _sessions:
            raise HTTPException(404, "No such session.")
        if new in _sessions:
            raise HTTPException(409, "Session already exists.")
        s = _sessions[new] = _sessions.pop(old)
        s.info["name"] = new


def stop(name):
    with _lock:
        s = _sessions.pop(name, None)
        if s:
            for loop, event in s.viewers:
                loop.call_soon_threadsafe(event.set)
    if s:
        with contextlib.suppress(OSError, EOFError):
            s.proc.terminate(force=True)


async def attach(ws, name):
    loop, event = asyncio.get_running_loop(), asyncio.Event()
    with _lock:
        s = _sessions.get(name)
        if s:
            s.viewers.add((loop, event))
    if not s:
        return await ws.close(code=4404)

    async def output():
        offset = 0
        while True:
            event.clear()
            with _lock:
                if _sessions.get(s.info["name"]) is not s:
                    return
                data = bytes(s.tail[max(0, offset - s.dropped):])
                offset = s.dropped + len(s.tail)
            if data:
                await ws.send_bytes(data)
            await event.wait()

    async def inputs():
        while True:
            msg = json.loads(await ws.receive_text())
            if msg.get("t") == "i":
                await asyncio.to_thread(s.proc.write, str(msg.get("d", "")))
            elif msg.get("t") == "r":
                rows = max(5, min(300, int(msg["rows"])))
                cols = max(20, min(500, int(msg["cols"])))
                await asyncio.to_thread(s.proc.setwinsize, rows, cols)

    tasks = [asyncio.create_task(output()), asyncio.create_task(inputs())]
    try:
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            task.result()
        await ws.close(code=4000)
    except (WebSocketDisconnect, OSError, RuntimeError, ValueError, KeyError):
        pass
    finally:
        with _lock:
            s.viewers.discard((loop, event))
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
