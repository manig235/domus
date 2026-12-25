"""Usage history index and graph data: .venv/bin/python tests/check_usage_history.py"""
import json, os, sys, tempfile, time, datetime
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server

tmp = Path(tempfile.mkdtemp())
server.USAGE_DB = tmp / "usage.sqlite3"
server.PROJECTS, server.CODEX_SESSIONS, server.AGY_DIR = tmp / "projects", tmp / "codex" / "sessions", tmp / "agy"
iso = lambda dt: datetime.datetime.fromtimestamp(time.time() - dt, datetime.timezone.utc).isoformat().replace("+00:00", "Z")
write = lambda p, recs: (p.parent.mkdir(parents=True, exist_ok=True), p.write_text("".join(json.dumps(r) + "\n" for r in recs)))

asst = lambda i, ago: {"type": "assistant", "timestamp": iso(ago), "message": {"id": i, "model": "claude-x", "usage": {
    "input_tokens": 1, "cache_read_input_tokens": 100, "cache_creation_input_tokens": 10, "output_tokens": 5}}}
write(server.PROJECTS / "p" / "a.jsonl", [asst("m1", 600), asst("m1", 600), asst("m2", 300)])
write(server.PROJECTS / "p" / "b.jsonl", [asst("m1", 600), asst("m3", 60)])          # resumed: m1 copied over
rl = lambda five, week: {"primary": {"used_percent": five, "window_minutes": 300}, "secondary": {"used_percent": week, "window_minutes": 10080}}
codex = [
    {"timestamp": iso(900), "type": "event_msg", "payload": {"type": "thread_settings_applied", "thread_settings": {"model": "gpt-6.2-sol", "service_tier": "ultrafast"}}},
    {"timestamp": iso(800), "type": "token_usage_record", "payload": {"response_id": "r1", "model": "gpt-6.2-sol", "usage": {
        "input_tokens": 1_000_000, "cached_input_tokens": 0, "output_tokens": 0}}},
    {"timestamp": iso(800), "type": "event_msg", "payload": {"type": "token_count", "info": {"total_token_usage": {"input_tokens": 1_000_000}}, "rate_limits": rl(10, 50)}},
    {"timestamp": iso(700), "type": "event_msg", "payload": {"type": "token_count", "info": None, "rate_limits": rl(20, 60)}},
    {"timestamp": iso(650), "type": "event_msg", "payload": {"type": "token_count", "info": None, "rate_limits": rl(0, 5)}},   # weekly reset
    {"timestamp": iso(600), "type": "event_msg", "payload": {"type": "token_count", "info": None, "rate_limits": rl(5, 8)}},
]
write(server.CODEX_SESSIONS / "2026" / "rollout-a.jsonl", codex)
old = [{"timestamp": iso(500), "ordinal": 1, "type": "event_msg", "payload": {"type": "token_count", "info": {"total_token_usage": {"input_tokens": 100, "output_tokens": 10}}}},
       {"timestamp": iso(400), "ordinal": 2, "type": "event_msg", "payload": {"type": "token_count", "info": {"total_token_usage": {"input_tokens": 300, "output_tokens": 20}}}}]
write(server.CODEX_SESSIONS / "2026" / "rollout-old.jsonl", old)                     # no per-response records: deltas
write(server.AGY_DIR / "brain" / "c1" / ".system_generated" / "logs" / "transcript_full.jsonl",
      [{"source": "MODEL", "step_index": 1, "created_at": iso(120), "model": "g", "input_tokens": 3, "cache_read_tokens": 7, "output_tokens": 2}])

server.usage_scan()
server.usage_scan()   # nothing new: no double counting
r = server.api_usage_history("5h")
a = r["agents"]
assert a["claude"]["tokens"] == 3 * 116 and a["claude"]["requests"] == 3, a["claude"]   # m1 once
assert a["codex"]["tokens"] == 1_000_000 + 320 and a["codex"]["requests"] == 3, a["codex"]
assert a["gemini"]["tokens"] == 12, a["gemini"]
assert a["codex"]["weekUsed"] == 10 + 3, a["codex"]   # 50->60 and 5->8; the reset doesn't count
assert r["codex"]["usd"] == 2.0 and r["codex"]["allowanceUsd"] == 12.0, r["codex"]    # $2/M uncached, x6 Ultrafast
assert r["codex"]["ultrafastTokens"] == 1_000_000
assert sum(b.get("claude", {}).get("tokens", 0) for b in r["buckets"]) == a["claude"]["tokens"]

with open(server.PROJECTS / "p" / "b.jsonl", "a") as fh:                             # appended later: read only the new line
    fh.write(json.dumps(asst("m4", 30)) + "\n")
server.usage_scan()
assert server.api_usage_history("5h")["agents"]["claude"]["requests"] == 4
codex_log = server.CODEX_SESSIONS / "2026" / "rollout-a.jsonl"                    # one session's share
server.find_pane = lambda name: {"agent": "codex"} if name == "s1" else None
server.token_log = lambda pane: codex_log
u = server.api_session_usage("s1", "5h")
assert u["agents"]["codex"]["tokens"] == 1_000_000 and u["agents"]["claude"]["tokens"] == 0, u["agents"]
assert u["agents"]["codex"]["share"] == round(1_000_000 / 1_000_320, 4) and u["agents"]["codex"]["weekUsed"] == 13.0
assert list(u["quota"]) == ["codex"]
try:
    server.api_usage_history("2w")
    raise AssertionError("bad window accepted")
except server.HTTPException as e:
    assert e.status_code == 400
print("check_usage_history: ok")
