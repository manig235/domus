"""Frozen Windows entry point. Only the authenticated loopback app is exposed."""
import asyncio
import ctypes
import http.client
import json
import logging
import os
import concurrent.futures
import socket
import re
import sys
import tempfile
import threading
import time
import tkinter as tk
import webbrowser
from pathlib import Path
from tkinter import filedialog, messagebox, ttk

import uvicorn
from websockets.asyncio.client import connect

from mobile_cc import server
from mobile_cc.launcher import LocalAccess


def serve():
    # Do not propagate PyInstaller's DLL search path to agent processes.
    ctypes.windll.kernel32.SetDllDirectoryW(None)
    listener = socket.socket()
    listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
    try:
        listener.bind(("127.0.0.1", 8420))
    except OSError:
        listener.bind(("127.0.0.1", 0))
    port = listener.getsockname()[1]
    access = LocalAccess(server.app, port)
    app = uvicorn.Server(uvicorn.Config(access, proxy_headers=False, log_config=None, access_log=False,
                                       loop="asyncio", http="h11", ws="websockets-sansio",
                                       timeout_graceful_shutdown=3))
    thread = threading.Thread(target=app.run, kwargs={"sockets": [listener]}, daemon=True)
    thread.start()
    for _ in range(150):
        if app.started:
            return access, port, app, thread
        if not thread.is_alive():
            break
        time.sleep(.05)
    raise RuntimeError("Domus could not start its local server.")


def desktop(test=False):
    root = tk.Tk()
    root.withdraw()
    root.title("Domus")
    root.resizable(False, False)

    def pick():
        return filedialog.askdirectory(parent=root, title="Open a project in Domus", mustexist=True) or ""

    server.app.state.pick_folder = pick
    access, port, app, thread = serve()
    panel = ttk.Frame(root, padding=24)
    panel.pack()
    ttk.Label(panel, text="Domus", font=("Segoe UI", 20, "bold")).pack(anchor="w")
    ttk.Label(panel, text="Running on this PC. Keep this window open to keep sessions alive.").pack(pady=12)
    ttk.Button(panel, text="Open Domus in browser", command=lambda: webbrowser.open(access.url)).pack(fill="x")

    def quit_app():
        if server.native.sessions() and not messagebox.askyesno("Quit Domus?", "End all local sessions and quit?"):
            return
        root.withdraw()
        app.should_exit = True
        thread.join(8)
        root.destroy()

    root.protocol("WM_DELETE_WINDOW", quit_app)
    root.deiconify()
    if test:
        # Drive the same GUI and server, substituting only the interactive dialogs.
        server.app.state.pick_folder = lambda: str(root.tk.call("pwd"))
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            result = pool.submit(asyncio.run, check(access, port))

            def poll():
                if result.done():
                    root.quit()
                else:
                    root.after(100, poll)

            root.after(100, poll)
            root.mainloop()
            app.should_exit = True
            thread.join(8)
            root.destroy()
            result.result()
    else:
        root.after(150, lambda: webbrowser.open(access.url))
        root.mainloop()


async def check(access, port):
    headers = {"Host": access.host, "Origin": access.origin}

    def request(method, path, data=None, status=200):
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
        conn.request(method, path, json.dumps(data) if data else None, headers)
        r = conn.getresponse()
        body = r.read()
        conn.close()
        assert r.status == status, (path, r.status, body[:300])
        if r.getheader("Set-Cookie"):
            headers["Cookie"] = r.getheader("Set-Cookie").split(";")[0]
        return body

    request("GET", "/api/setup", status=403)
    headers["Authorization"] = "Bearer " + access.key
    request("POST", "/login")
    del headers["Authorization"]
    assert b"Domus" in request("GET", "/")
    assert b"sendCompose" in request("GET", "/app.js")
    assert json.loads(request("GET", "/api/setup"))["windowsLocal"]
    headers["Content-Type"] = "application/json"
    assert json.loads(request("POST", "/api/pick-folder"))["path"]
    with tempfile.TemporaryDirectory(prefix="Domus project ") as folder:
        request("POST", "/api/sessions", {"name": "demo", "account": "shell", "dir": folder})
        assert json.loads(request("GET", "/api/sessions"))["sessions"][0]["name"] == "demo"
        request("GET", "/api/sessions/demo/chat")
        # ConPTY can emit terminal setup sequences well before PowerShell accepts input.
        output = b""
        try:
            async with connect(f"ws://{access.host}/ws/demo", host="127.0.0.1", port=port, proxy=None,
                               origin=access.origin, additional_headers={"Cookie": headers["Cookie"]}) as ws:
                await ws.send(json.dumps({"t": "r", "cols": 100, "rows": 30}))
                async with asyncio.timeout(25):
                    while not re.search(rb"PS [^\r\n]*>", output):
                        chunk = await ws.recv()
                        output += chunk
                        if b"\x1b[6n" in chunk:
                            await ws.send(json.dumps({"t": "i", "d": "\x1b[1;1R"}))
                    await ws.send(json.dumps({"t": "i", "d": "Set-Content proof.txt (21 * 2)\r"}))
                    proof = Path(folder) / "proof.txt"
                    while not proof.exists() or proof.read_bytes().strip() != b"42":
                        await asyncio.sleep(.1)
        except Exception:
            logging.exception("PowerShell test failed. Terminal output %r", output[-500:])
            request("DELETE", "/api/sessions/demo")
            raise
        request("POST", "/api/sessions/demo/rename", {"name": "renamed"})
        request("DELETE", "/api/sessions/renamed")
        assert not json.loads(request("GET", "/api/sessions"))["sessions"]
        # Exercise npm-style shims with a space in the executable path, offline.
        shim = Path(folder) / "codex.cmd"
        shim.write_text("@echo off\necho DOMUS_READY %*\nset /p result=\n")
        os.environ["PATH"] = folder + os.pathsep + os.environ["PATH"]
        request("POST", "/api/sessions", {"name": "agent", "account": "codex", "dir": folder, "effort": "high"})
        async with connect(f"ws://{access.host}/ws/agent", host="127.0.0.1", port=port, proxy=None,
                           origin=access.origin, additional_headers={"Cookie": headers["Cookie"]}) as ws:
            data = b""
            while b"model_reasoning_effort=high" not in data:
                data += await asyncio.wait_for(ws.recv(), 10)
            assert b"DOMUS_READY" in data
        request("DELETE", "/api/sessions/agent")


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        try:
            logging.basicConfig(filename="domus-test-error.txt", level=logging.ERROR)
            desktop(test=True)
        except Exception:
            logging.exception("Installed app self-test failed")
            raise SystemExit(1)
    else:
        try:
            desktop()
        except Exception as exc:
            messagebox.showerror("Domus", str(exc))
            raise SystemExit(1)
