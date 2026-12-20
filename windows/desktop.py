"""Frozen Windows entry point. Only the authenticated loopback app is exposed."""
import asyncio
import ctypes
import http.client
import json
import logging
import os
import socket
import re
import sys
import tempfile
import threading
import time
import webbrowser
from pathlib import Path

import uvicorn
from websockets.asyncio.client import connect

from domus import server
from domus.launcher import LocalAccess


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


# Runs in every Domus window: links leaving the app open in the system browser, and window.open (popped-out
# panes, "View in browser" for files) opens another Domus window, which shares this one's sign-in.
SHIM = """(() => {
  if (window.domusShim) return;
  window.domusShim = true;
  const route = (href) => {
    const url = new URL(href, location.href);
    if (url.origin === location.origin) window.pywebview.api.popup(url.href);
    else if (/^https?:$/.test(url.protocol)) window.pywebview.api.external(url.href);
  };
  window.open = (href) => { if (href) route(String(href)); return { closed: false, focus() {}, close() {} }; };
  window.addEventListener("click", (e) => {
    const a = !e.defaultPrevented && e.target.closest && e.target.closest("a[href]");
    if (!a || a.hasAttribute("download")) return;
    if (a.target === "_blank" || new URL(a.href, location.href).origin !== location.origin) {
      e.preventDefault();
      route(a.href);
    }
  });
})();"""


def message(text, title="Domus", flags=0x10):  # MB_ICONERROR; works without a GUI toolkit, from any thread
    return ctypes.windll.user32.MessageBoxW(None, text, title, flags | 0x10000)  # MB_SETFOREGROUND


def desktop():
    import webview

    server.migrate_old_dirs()
    access, port, app, thread = serve()

    class Api:
        def popup(self, url):
            if url.startswith(access.origin + "/"):
                open_window(url, 1100, 800)

        def external(self, url):
            if url.startswith(("https://", "http://")):
                webbrowser.open(url)

        def browser(self):
            webbrowser.open(access.url)

    api = Api()

    def open_window(url, width, height):
        w = webview.create_window("Domus", url, js_api=api, width=width, height=height, min_size=(480, 360),
                                  background_color="#FFFFFF", text_select=True)
        w.events.loaded += lambda: w.evaluate_js(SHIM)
        return w

    main = open_window(access.url, 1360, 880)

    def pick():
        got = main.create_file_dialog(webview.FileDialog.FOLDER)
        return got[0] if got else ""

    server.app.state.pick_folder = pick

    def closing():
        # Quitting ends this PC's sessions; MB_YESNO | MB_ICONQUESTION, IDYES = 6
        if server.native.sessions() and message("End all local sessions and quit Domus?", "Quit Domus?", 0x24) != 6:
            return False
        for w in list(webview.windows):
            if w is not main:
                w.destroy()
        return True

    main.events.closing += closing
    webview.settings["ALLOW_DOWNLOADS"] = True  # file "download" links ask where to save, as in a browser
    data = Path(os.environ.get("LOCALAPPDATA") or Path.home()) / "Domus" / "WebView2"
    try:
        webview.start(private_mode=False, storage_path=str(data))  # keeps the page's settings (localStorage)
    finally:
        app.should_exit = True
        thread.join(8)


def self_test():
    """Headless (CI): the frozen server, its checks and the bundled pywebview, with no window."""
    import importlib.util
    # Find, don't import: importing the WinForms backend starts .NET/WinForms, which hung the headless CI runner.
    for mod in ("webview.platforms.winforms", "clr_loader", "pythonnet"):
        assert importlib.util.find_spec(mod), f"{mod} was not bundled"

    access, port, app, thread = serve()
    server.app.state.pick_folder = os.getcwd
    try:
        asyncio.run(check(access, port))
    finally:
        app.should_exit = True
        thread.join(8)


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
            import faulthandler
            hang_log = open("domus-test-error.txt", "a")  # noqa: SIM115  kept open for the watchdog
            faulthandler.dump_traceback_later(120, exit=True, file=hang_log)  # a hang prints every thread's stack
            self_test()
        except Exception:
            logging.exception("Installed app self-test failed")
            logging.shutdown()
            os._exit(1)
        os._exit(0)  # a leftover non-daemon thread must not keep the test process (and CI) waiting
    else:
        try:
            desktop()
        except Exception as exc:
            message(str(exc))
            raise SystemExit(1)
