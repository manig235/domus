"""Run with the Domus venv. After a reboot the recent sessions reopen with their conversation; a Domus restart reopens none."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402

now = time.time()
saved = {"boot": "old", "sessions": [{"name": "new", "used": now - 3600}, {"name": "stale", "used": now - 4 * 86400}]}
assert [s["name"] for s in server.sessions_to_restore(saved, "now", now)] == ["new"]
assert server.sessions_to_restore(saved, "old", now) == []   # only Domus restarted
assert server.sessions_to_restore({}, "now", now) == []      # first run, or an unreadable file

# a private tmux server, so the real sessions are never touched
tmp = Path(tempfile.mkdtemp())
real = server.TMUX
wrapper = tmp / "tmux"
wrapper.write_text(f'#!/bin/sh\nexec {real} -S {tmp}/sock -f /dev/null "$@"\n')
wrapper.chmod(0o755)
server.TMUX = str(wrapper)
server.OPEN_FILE = tmp / "open.json"
log = tmp / "talk.jsonl"
log.write_text("{}\n")
server.transcript_for = lambda s: log if s["name"] == "mine" else None
env = {k: v for k, v in os.environ.items() if k != "TMUX"}
try:
    for name, agent in (("mine", "claude"), ("foreign", ""), ("sh", "shell")):
        subprocess.run([str(wrapper), "new-session", "-d", "-s", name, "sleep 60"], check=True, env=env)
        if agent:
            subprocess.run([str(wrapper), "set-option", "-t", f"={name}:", "@agent", agent], check=True, env=env)
    subprocess.run([str(wrapper), "set-option", "-t", "=mine:", "@away", "1"], check=True, env=env)
    server.save_open_sessions()
    kept = json.loads(server.OPEN_FILE.read_text())
    assert [s["name"] for s in kept["sessions"]] == ["mine"], kept   # not a shell, not one Domus didn't create

    subprocess.run([str(wrapper), "new-session", "-d", "-s", "late", "sleep 60"], check=True, env=env)
    server.shutting_down = lambda: True
    server.save_open_sessions()
    assert json.loads(server.OPEN_FILE.read_text()) == kept          # the PC is going down: the list is left alone
    server.shutting_down = lambda: False
    subprocess.run([str(wrapper), "kill-session", "-t", "=late"], check=True, env=env)

    made = []
    server.history_index = lambda **_: [{"id": "abc", "file": str(log)}]
    def create(body):
        made.append((body.name, body.resume))
        subprocess.run([str(wrapper), "new-session", "-d", "-s", body.name, "sleep 60"], check=True, env=env)
    server.api_create = create
    server.restore_session(kept["sessions"][0])
    assert made == []                                                # already open: not opened twice
    subprocess.run([str(wrapper), "kill-server"], check=True, env=env)
    time.sleep(0.3)
    server.save_open_sessions()
    assert json.loads(server.OPEN_FILE.read_text()) == kept          # shutdown: the list survives tmux
    server.restore_session(kept["sessions"][0])
    assert made == [("mine", "abc")]
    assert [s["away"] for s in server.list_sessions()] == [True]
finally:
    subprocess.run([str(wrapper), "kill-server"], env=env, capture_output=True)
    shutil.rmtree(tmp)
print("check_restore: ok")
