"""Live token counting per CLI log format: .venv/bin/python tests/check_tokens.py"""
import json, sys, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server

new = lambda: {"offset": 0, "total": 0, "context": 0, "window": None, "last_id": None}
a = new()  # Claude: records of one response repeat its usage; sidechains don't count
for rec in [{"type": "assistant", "message": {"id": "m1", "usage": {"input_tokens": 1, "cache_read_input_tokens": 100, "output_tokens": 9}}}] * 2 + \
        [{"type": "assistant", "isSidechain": True, "message": {"id": "m2", "usage": {"input_tokens": 5}}}]:
    server.add_tokens(a, "claude", rec)
assert (a["total"], a["context"]) == (110, 110), a
use = lambda i, **u: {"type": "assistant", "timestamp": "2026-12-24T00:00:00.500Z", "message": {"id": i, "usage": u}}
start = 1798070400  # the same moment in epoch seconds
a = new()  # Claude's cache: lives as long as the last write asked for, from the last request; an API error renews nothing
for rec, until in ((use("m1", input_tokens=9), None),
                   (use("m2", input_tokens=9, cache_creation={"ephemeral_5m_input_tokens": 5}), start + 300),
                   (use("m3", input_tokens=9, cache_creation={"ephemeral_1h_input_tokens": 5}), start + 3600),
                   ({**use("m4", cache_read_input_tokens=9), "timestamp": "2026-12-24T00:10:00Z"}, start + 4200),
                   ({**use("m5", input_tokens=0), "timestamp": "2026-12-24T09:00:00Z"}, start + 4200)):
    server.add_tokens(a, "claude", rec)
    assert a.get("cacheUntil") == until and a["context"] == 9, (rec, a)
g = new()  # agy: cached input is reported apart
server.add_tokens(g, "gemini", {"source": "MODEL", "input_tokens": 2, "cache_read_tokens": 10, "output_tokens": 3})
assert (g["total"], g["context"], g.get("lastAt")) == (15, 15, None), g
server.add_tokens(g, "gemini", {"source": "MODEL", "input_tokens": 2, "created_at": "2026-12-24T00:00:00Z"})
assert g["lastAt"] == start, g
c = new()  # codex: running total plus the window; a repeated total is no new request
for at in ("2026-12-24T00:00:00Z", "2026-12-24T05:00:00Z"):
    server.add_tokens(c, "codex", {"type": "event_msg", "timestamp": at, "payload": {"type": "token_count", "info": {
        "total_token_usage": {"total_tokens": 500}, "last_token_usage": {"total_tokens": 120}, "model_context_window": 1000}}})
    assert (c["total"], c["context"], c["window"], c["lastAt"]) == (500, 120, 1000, start), c
with tempfile.TemporaryDirectory() as d:  # appended bytes only; a half-written line waits for the next pass
    p = Path(d) / "t.jsonl"
    line = json.dumps({"source": "MODEL", "input_tokens": 1, "output_tokens": 1})
    p.write_text(line + "\n" + line[:10])
    assert server.read_tokens(p, "gemini")["total"] == 2
    p.write_text(line + "\n" + line + "\n")
    assert server.read_tokens(p, "gemini")["total"] == 4
print("check_tokens: ok")
