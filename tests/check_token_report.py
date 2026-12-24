"""Per-session token report for each CLI's log: .venv/bin/python tests/check_token_report.py"""
import json, sys, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server


def report(agent, recs):
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "log.jsonl"
        p.write_text("\n".join(json.dumps(r) for r in recs) + "\n")
        return server.token_report(p, agent)


asst = lambda i, **u: {"type": "assistant", "timestamp": "t", "message": {"id": i, "usage": u}}
r = report("claude", [
    {"type": "user", "message": {"content": "<system-reminder>x</system-reminder>"}},           # not a prompt
    {"type": "user", "message": {"content": "fix the bug"}},
    asst("m1", input_tokens=10, cache_creation_input_tokens=100, output_tokens=5, output_tokens_details={"thinking_tokens": 2}),
    asst("m1", input_tokens=10, cache_creation_input_tokens=100, output_tokens=5),                 # same response again
    {"type": "user", "message": {"content": [{"type": "tool_result", "content": "ok"}]}},          # tool result, same turn
    asst("m2", input_tokens=1, cache_read_input_tokens=110, output_tokens=4),
    {"type": "system", "subtype": "compact_boundary", "timestamp": "c", "compactMetadata": {"trigger": "manual", "preTokens": 115}},
    {"type": "user", "isCompactSummary": True, "message": {"content": "summary"}},
    {"type": "user", "message": {"content": "next"}},
    asst("m3", input_tokens=2, cache_creation_input_tokens=20, output_tokens=3),
])
assert [t["prompt"] for t in r["turns"]] == ["fix the bug", "next"], r["turns"]
assert r["totals"] == {"new": 13, "cache_read": 110, "cache_write": 120, "output": 12, "thinking": 2, "requests": 3}, r["totals"]
assert r["total"] == 255 and r["cacheHit"] == round(100 * 110 / 243, 1)
assert r["compactions"] == [{"ts": "c", "trigger": "manual", "before": 115, "after": 25}], r["compactions"]

rec = lambda rid, inp, cached, out, reason: {"type": "token_usage_record", "timestamp": "t", "payload": {"response_id": rid, "usage": {
    "input_tokens": inp, "cached_input_tokens": cached, "cache_write_input_tokens": 0, "output_tokens": out, "reasoning_output_tokens": reason}}}
user = lambda text: {"type": "response_item", "timestamp": "t", "payload": {"type": "message", "role": "user", "content": [{"type": "input_text", "text": text}]}}
r = report("codex", [user("<environment_context>x</environment_context>"), user("add tests"), rec("a", 100, 80, 10, 3), rec("a", 100, 80, 10, 3),
                     {"type": "compacted", "timestamp": "c", "payload": {}}, rec("b", 50, 0, 5, 0)])
assert r["totals"] == {"new": 70, "cache_read": 80, "cache_write": 0, "output": 15, "thinking": 3, "requests": 2}, r["totals"]
assert [t["prompt"] for t in r["turns"]] == ["add tests"] and r["compactions"][0]["after"] == 55, r

r = report("gemini", [{"source": "USER_EXPLICIT", "type": "USER_INPUT", "content": "<USER_REQUEST>\nhi\n</USER_REQUEST>\n<ADDITIONAL_METADATA>t</ADDITIONAL_METADATA>"},
                      {"source": "MODEL", "type": "PLANNER_RESPONSE", "input_tokens": 5, "cache_read_tokens": 15, "output_tokens": 2}])
assert r["turns"][0]["prompt"] == "hi" and r["totals"]["cache_read"] == 15 and r["total"] == 22 and not r["thinkingKnown"], r
print("check_token_report: ok")
