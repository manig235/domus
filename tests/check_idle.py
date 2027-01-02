"""Run with the Domus venv. Which sessions the idle watch ends: unused ones only, never one in use."""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402

now = time.time()
base = {"name": "x", "attached": 0, "quiet": False, "command": "bash", "agent": "shell",
        "activity": now - 4 * 86400, "created": now - 5 * 86400, "path": "/tmp"}
assert server.idle_sessions([base], now, 3) == ["x"]
assert server.idle_sessions([base], now, 0) == []          # off
assert server.idle_sessions([base], now, 7) == []
for change in ({"attached": 1}, {"quiet": True}, {"command": "node"}, {"activity": now - 3600}, {"created": now - 60}):
    assert server.idle_sessions([{**base, **change}], now, 3) == [], change
server._status["x"] = {"state": "waiting", "ts": int(now - 4 * 86400), "message": ""}
assert server.idle_sessions([base], now, 3) == []          # waiting for approval
server._status["x"]["ts"] = int(now)
assert server.last_used(base) >= now - 1                   # a fresh hook report counts as use
print("check_idle: ok")
