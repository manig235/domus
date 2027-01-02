"""Plain asserts for the codex/agy chat parsers and the agent heuristic: .venv/bin/python tests/check_chat.py"""
import shlex
import json
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402


def write(lines, suffix=".jsonl"):
    f = tempfile.NamedTemporaryFile("w", suffix=suffix, delete=False)
    f.write("".join(json.dumps(r) + "\n" for r in lines) if isinstance(lines, list) else json.dumps(lines))
    f.close()
    return Path(f.name)


def item(it, ts="t"):
    return {"timestamp": ts, "type": "event_msg", "payload": {"type": "item_completed", "item": it}}


# ---- codex
files = "\n# Files mentioned by the user:\n\n## a.png: /x/a.png\nImage attachment: true\n\n## My request:\nmake it blue\n"
codex = write([
    {"timestamp": "t", "type": "session_meta", "payload": {"cwd": "/w", "originator": "codex-tui"}},
    {"timestamp": "t", "type": "event_msg", "payload": {"type": "task_started"}},
    item({"type": "UserMessage", "content": [{"type": "text", "text": files},
                                             {"type": "image", "image_url": "data:image/png;base64,AAAA"}]}),
    item({"type": "Reasoning", "summary_text": []}),
    item({"type": "AgentMessage", "content": [{"type": "Text", "text": "On it.\n"}]}),
    item({"type": "CommandExecution", "command": ["/bin/bash", "-lc", "ls  -la"], "status": "completed", "exit_code": 0}),
    item({"type": "CommandExecution", "command": ["/bin/bash", "-lc", "false"], "status": "failed", "exit_code": 1}),
    item({"type": "FileChange", "changes": {"/w/a.py": {"type": "update"}}}),
    item({"type": "McpToolCall", "server": "srv", "tool": "fetch", "arguments": {"url": "http://e"}}),
    item({"type": "ContextCompaction"}),
    {"timestamp": "t", "type": "response_item", "payload": {"type": "message"}},
])
c = server.CodexChat(codex)
c.update()
assert c.items[0]["previews"] == ["data:image/png;base64,AAAA"]
got = [(i["kind"], i.get("name"), i["text"], i.get("images"), i.get("error")) for i in c.items]
assert got == [
    ("user", None, "make it blue", 1, None),
    ("assistant", None, "On it.", None, None),
    ("tool", "Shell", "ls -la", None, False),
    ("tool", "Shell", "false", None, True),
    ("tool", "Edit", "/w/a.py", None, False),
    ("tool", "srv.fetch", "http://e", None, False),
    ("note", None, "Context compacted", None, None),
], got
assert server.codex_user_text("# Files mentioned by the user:\n\n## r.txt: /r.txt\n\n## My request:\nhi").startswith("# Files")

# ---- agy (Antigravity CLI): SQLite steps with protobuf payloads, built here in agy 1.6.1's field layout
import sqlite3  # noqa: E402


def pb(*fields):
    """Encode (field, value) pairs: int -> varint, bytes/str -> length-delimited."""
    def varint(n):
        out = b""
        while True:
            out += bytes([n & 0x7F | (0x80 if n > 0x7F else 0)])
            n >>= 7
            if not n:
                return out
    out = b""
    for f, v in fields:
        if isinstance(v, int):
            out += varint(f << 3) + varint(v)
        else:
            v = v.encode() if isinstance(v, str) else v
            out += varint(f << 3 | 2) + varint(len(v)) + v
    return out


meta5 = lambda secs, *more: (5, pb((1, pb((1, secs), (2, 5))), *more))
call = lambda cid, name, args: pb((1, cid), (2, name), (3, json.dumps(args)))
result = lambda cid, name, args, out: pb((1, 132), meta5(30, (4, call(cid, name, args))), (140, pb((2, pb((1, out))))))
agy_dir = Path(tempfile.mkdtemp())
(agy_dir / "conversations").mkdir()
(agy_dir / "cache").mkdir()
AID = "29858b4c-4420-4ae4-bf34-5547550198de"
adb = agy_dir / "conversations" / f"{AID}.db"
con = sqlite3.connect(adb)
con.execute("CREATE TABLE steps (idx integer PRIMARY KEY, step_type integer, status integer, step_payload blob, error_details blob)")
steps = [
    (14, pb((1, 14), meta5(1797674214), (19, pb((2, "list files"), (3, pb((1, "list files"))))))),
    (15, pb((1, 15), meta5(1797674219), (20, pb((3, "thinking..."), (7, call("c1", "run_command", {"CommandLine": "ls  -la", "toolSummary": "List"})),
                                                (7, call("c2", "write_file", {"Content": "bye", "Path": "/w/out.txt"})))))),
    (132, result("c1", "run_command", {}, "Command exited with code 0.\n\nCommand output:\nx")),
    (132, result("c2", "write_file", {}, "Created file.")),
    (15, pb((1, 15), meta5(1797674223), (20, pb((1, "Done."), (8, "Done."))))),
    (99, b"\xff\xff"),  # unknown step type, garbage payload: skipped
]
con.executemany("INSERT INTO steps (idx, step_type, status, step_payload) VALUES (?, ?, 3, ?)",
                [(i, t, p) for i, (t, p) in enumerate(steps)])
con.commit()
real_agy = server.AGY_DIR, server.AGY_CONVS
server.AGY_DIR, server.AGY_CONVS = agy_dir, agy_dir / "conversations"
a = server.AgyChat(adb)
a.update()
got = [(i["kind"], i.get("name"), i["text"], i.get("error")) for i in a.items]
assert got == [
    ("user", None, "list files", None),
    ("tool", "run_command", "ls -la", False),
    ("tool", "write_file", "/w/out.txt", False),
    ("assistant", None, "Done.", None),
], got
assert a.items[0]["ts"] == "2026-12-19T09:56:54Z", a.items[0]
v = a.version
a.update()
assert a.version == v  # unchanged file: not re-read
con.execute("INSERT INTO steps VALUES (6, 15, 3, ?, NULL)", (pb((1, 15), (20, pb((7, call("c3", "run_command", {"CommandLine": "false"}))))),))
con.execute("INSERT INTO steps VALUES (7, 132, 3, ?, NULL)", (result("c3", "run_command", {}, "Command exited with code 1.\n"),))
con.commit()
os.utime(adb, ns=(0, adb.stat().st_mtime_ns + 10**9))  # make sure the stamp moves on coarse clocks
a.update()
assert a.version == v + 1 and a.items[-1]["name"] == "run_command" and a.items[-1]["error"], a.items[-1]

# which conversation a running pane shows, and the past-conversations list
(agy_dir / "cache" / "last_conversations.json").write_text(json.dumps({"/w": AID, "/x": "../../etc/passwd"}))
assert server.agy_conversation("/w") == adb and server.agy_conversation("/x") is None and server.agy_conversation("/y") is None
assert server.agy_conversation("/w", since=server.agy_mtime(adb) + 60) is None  # older than the tmux session
wal = adb.with_name(adb.name + "-wal")
wal.touch()  # an empty WAL that a reader created: not a write
os.utime(wal, (adb.stat().st_mtime + 99, adb.stat().st_mtime + 99))
assert server.agy_mtime(adb) == adb.stat().st_mtime_ns / 1e9
wal.unlink()
pane = {"name": "agy-t", "agent": "gemini", "path": "/w", "created": 0}
assert server.transcript_for(pane) == adb
sums = sqlite3.connect(agy_dir / "conversation_summaries.db")
sums.execute("CREATE TABLE conversation_summaries (conversation_id text, title text, preview text, step_count integer, "
             "workspace_uris text, parent_conversation_id text)")
sums.executemany("INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?)", [
    (AID, "Run  Shell Command", "p", 8, '["file:///w/my%20dir"]', ""),
    ("11111111-1111-1111-1111-111111111111", "sub", "p", 3, '["file:///w"]', AID),  # subagent
    ("22222222-2222-2222-2222-222222222222", "no file", "p", 3, '["file:///w"]', ""),
])
sums.commit()
assert server.agy_history() == [{"agent": "gemini", "id": AID, "cwd": "/w/my dir", "title": "Run Shell Command", "file": str(adb)}]
e = next(e for e in server.history_index() if e["agent"] == "gemini")
assert e["id"] == AID and e["mtime"] == int(server.agy_mtime(adb)), e
assert server.api_history_chat("gemini", AID)["messages"][0]["text"] == "list files"
server.remember_transcript("agy-t", "/etc/passwd.db")  # outside agy's folder: ignored
assert "agy-t" not in server._transcripts
con.close()
sums.close()
server.AGY_DIR, server.AGY_CONVS = real_agy
server.AGY_DIR = Path("/nonexistent")  # keep the real agy history out of the tests below
server.AGY_CONVS = server.AGY_DIR / "conversations"

# ---- agent heuristic (no @agent option)
h = server.AGENT_COMMANDS.get
assert (h("claude"), h("codex"), h("agy"), h("node"), h("bash"), h("zsh")) == \
    ("claude", "codex", "gemini", None, "shell", "shell")

# ---- history index: title from the first real user message, subagent threads skipped, strict ids
CID = "01a1deb4-ac63-70e2-a2ab-b5178f52bd48"
meta = lambda **kw: {"timestamp": "t", "type": "session_meta", "payload": {"id": CID, "cwd": "/w", **kw}}
user = item({"type": "UserMessage", "content": [{"type": "text", "text": "  fix\n the   bug " + "x" * 100}]})
e = server.history_head(write([meta(originator="Codex Desktop", thread_source="user"), user]), "codex")
assert (e["agent"], e["id"], e["cwd"]) == ("codex", CID, "/w") and e["title"] == ("fix the bug " + "x" * 100)[:80], e
assert server.history_head(write([meta(thread_source="subagent", source={"subagent": {}}), user]), "codex") is None
assert server.history_head(write([meta(source={"subagent": {}}), user]), "codex") is None
assert server.history_head(write([meta(thread_source="guardian_review"), user]), "codex") is None
assert server.history_head(write([meta(id="../../etc/passwd"), user]), "codex") is None
assert server.history_head(write([meta()]), "codex") is None  # no user message yet

claude_dir = Path(tempfile.mkdtemp())
cl = claude_dir / "5f37112c-00bf-4c3c-960f-b85cd81ad760.jsonl"
cl.write_text("".join(json.dumps(r) + "\n" for r in [
    {"type": "last-prompt"},
    {"type": "user", "cwd": "/real/path", "isMeta": True, "message": {"content": "meta"}},
    {"type": "user", "cwd": "/real/path", "message": {"content": "<command-name>/clear</command-name>"}},
    {"type": "user", "cwd": "/real/path", "isSidechain": True, "message": {"content": "side"}},
    {"type": "user", "cwd": "/real/path", "message": {"content": [{"type": "text", "text": "<pasted_content id=1>hello</pasted_content>"}]}},
]))
e = server.history_head(cl, "claude")
assert (e["id"], e["cwd"], e["title"]) == (cl.stem, "/real/path", "hello"), e
bad = claude_dir / "not-a-uuid.jsonl"
bad.write_text(cl.read_text())
assert server.history_head(bad, "claude") is None
for ok, sid in ((True, CID), (True, cl.stem), (False, CID.upper()), (False, CID + "\n"), (False, "../x"), (False, "")):
    assert bool(server.ID_RE.match(sid)) == ok, sid

# ---- app-only titles for past conversations (never written to the CLIs' files)
tmp = Path(tempfile.mkdtemp())
server.TITLES_FILE, server.TRANSCRIPTS_FILE = tmp / "titles.json", tmp / "transcripts.json"
server._titles.clear()
idx = [{"agent": "claude", "id": cl.stem, "cwd": "/w", "title": "auto", "auto_title": "auto", "file": str(cl), "mtime": 1}]
real_index, server.history_index = server.history_index, lambda: idx
T = lambda t, agent="claude", sid=cl.stem: server.api_history_title(agent, sid, server.Title(title=t))["title"]
assert T("  my\n  title ") == "my title" and json.loads(server.TITLES_FILE.read_text()) == {f"claude:{cl.stem}": "my title"}
assert len(T("y" * 500)) == 120
assert T("   ") == "auto" and json.loads(server.TITLES_FILE.read_text()) == {}  # empty = back to the automatic title
for agent, sid in (("codex", cl.stem), ("claude", CID), ("claude", "../x")):
    try:
        T("x", agent, sid)
        raise AssertionError((agent, sid))
    except server.HTTPException as err:
        assert err.status_code == 404
server.history_index = real_index
server._titles["claude:" + cl.stem] = "custom"
real_projects, server.PROJECTS = server.PROJECTS, tmp / "projects"
(tmp / "projects" / "-w").mkdir(parents=True)
moved = tmp / "projects" / "-w" / cl.name
moved.write_text(cl.read_text())
assert [(e["title"], e["auto_title"]) for e in server.history_index() if e["id"] == cl.stem] == [("custom", "hello")]

# ---- live session rename carries the name-keyed state over
server._status["old-n"] = {"state": "done"}
server._transcripts["old-n"] = str(moved)
server.rename_keys("old-n", "new-n")
assert "old-n" not in server._status and server._status["new-n"] == {"state": "done"}
assert "old-n" not in server._transcripts and json.loads(server.TRANSCRIPTS_FILE.read_text())["new-n"] == str(moved)
server.PROJECTS = real_projects

codex.unlink()

# ---- model allowlist and the command a new session runs
assert server.check_model("claude", "") == "" and server.check_model("codex", "gpt-6.2-sol") == "gpt-6.2-sol"
for agent, bad in [("claude", "opus; rm -rf ~"), ("gemini", "opus"), ("shell", "pro")]:
    try:
        server.check_model(agent, bad)
        raise AssertionError(f"accepted {agent} {bad}")
    except server.HTTPException:
        pass
u = "0123abcd-0000-0000-0000-000000000000"
assert server.agent_command("auto", "/c") == "/c run"
assert server.agent_command("2", "/c", "opus", u) == f"/c run 2 -- --model opus --resume {u}"
assert server.agent_command("auto", "/c", resume=u) == f"/c run -- --resume {u}"
assert server.agent_command("codex", "/x", "gpt-6.2-sol", u) == f"/x --no-alt-screen resume {u} -m gpt-6.2-sol"
assert server.agent_command("gemini", "/g", "gemini-4-neon", u) == f"/g --conversation {u} --model gemini-4-neon"

# a new or /clear'd session must not show the folder's previous conversation
with tempfile.TemporaryDirectory() as tmp:
    server.PROJECTS = Path(tmp)
    (Path(tmp) / "-w").mkdir()
    old = Path(tmp) / "-w" / "old.jsonl"
    old.write_text("")
    pane = {"name": "t", "agent": "claude", "path": "/w"}
    assert server.transcript_for({**pane, "created": old.stat().st_mtime + 60}) is None
    assert server.transcript_for({**pane, "created": 0}) == old
    server._transcripts["t"] = str(Path(tmp) / "-w" / "new.jsonl")  # SessionStart named it, not written yet
    assert server.transcript_for({**pane, "created": 0}) is None
    del server._transcripts["t"]
# numbered choice prompts read off the screen (fixtures captured from claude 2.1.352 / haiku; codex one is synthetic)
screens = Path(__file__).resolve().parent / "screens"
pick = lambda f: server.screen_choices((screens / f).read_text())
c = pick("claude-permission.txt")
assert c["title"] == "Do you want to proceed?" and [o["n"] for o in c["options"]] == [1, 2, 3, 4] and not c["multi"]
assert c["options"][3]["label"] == "No" and c["cursor"] == 0
c = pick("claude-ask-single.txt")
assert c["title"] == "Pick a color" and [o["label"] for o in c["options"]][:3] == ["Red", "Green", "Blue"]
assert c["options"][3].get("other") and c["submit"] is None
c = pick("claude-ask-multi-checked.txt")
assert c["multi"] and [o["checked"] for o in c["options"]] == [True, False, True, False] and c["submit"] == "Next"
c = pick("claude-ask-multi-lone.txt")
assert c["submit"] == "Submit" and c["cursor"] == 0 and c["options"][2].get("other")
assert pick("claude-ask-multi-onsubmit.txt")["cursor"] == 3  # cursor on the Submit row
assert pick("claude-ask-multi-typing.txt")["options"][2]["label"] == "kiwi"
assert [o["label"] for o in pick("claude-ask-review.txt")["options"]] == ["Submit answers", "Cancel"]
c = pick("codex-approval.txt")
assert c["title"] == "Would you like to run the following command? — $ date" and len(c["options"]) == 3
c = pick("claude-trust.txt")  # unnumbered list: arrows from the cursor, then Enter
assert [o["label"] for o in c["options"]] == ["No, exit", "Yes, I trust this folder"] and c["cursor"] == 0
assert c["options"][1]["keys"] == ["\x1b[B", "\r"] and c["options"][0]["keys"] == ["\r"]
assert c["title"].startswith("Files here can run code"), c["title"]
assert server.screen_choices("Steps:\n1. Do this\n2. Do that\n\n❯ 1. hi\n  esc to interrupt") is None
assert server.screen_choices("") is None

assert server.hidden_dir("/tmp") and server.hidden_dir("/tmp/claude-1000/x")
assert not server.hidden_dir("/tmpfoo") and not server.hidden_dir("/home/u/tmp")
print("check_chat: ok")
# a long question wraps behind a "│" gutter: the whole question is the title, and "Type something else" is the typed row
c = server.screen_choices((Path(__file__).parent / "screens" / "claude-ask-tabs-long.txt").read_text())
assert c["title"].startswith("When you start a new task") and c["title"].endswith("later on?"), c["title"]
assert [o.get("other", False) for o in c["options"]] == [False, False, True] and c["cursor"] == 0
print("check_chat: ok (screens)")

# ---- effort allowlist and flags
assert server.check_effort("claude", "xhigh") == "xhigh" and server.check_effort("gemini", "high") == "high"
for agent, bad in [("claude", "ultra"), ("codex", "high; rm -rf ~"), ("gemini", "none"), ("shell", "low")]:
    try:
        server.check_effort(agent, bad)
        raise AssertionError(f"accepted {agent} {bad}")
    except server.HTTPException:
        pass
assert server.agent_command("auto", "/c", system="it's $(x)") == "/c run -- --append-system-prompt " + shlex.quote("it's $(x)")
assert server.agent_command("auto", "/c", "opus", effort="max") == "/c run -- --model opus --effort max"
assert server.agent_command("auto", "/c", resume=u, effort="low") == f"/c run -- --effort low --resume {u}"
assert server.agent_command("codex", "/x", "gpt-6.2-sol", effort="xhigh") == "/x --no-alt-screen -m gpt-6.2-sol -c model_reasoning_effort=xhigh"
assert server.agent_command("codex", "/x", effort="low") == "/x --no-alt-screen -c model_reasoning_effort=low"
assert server.agent_command("gemini", "/g", "gemini-4-carbon", effort="low") == "/g --model gemini-4-carbon --effort low"
assert "ultra" not in server.EFFORTS  # Codex offers Ultra; Claude doesn't, so neither does this app

# ---- the CLIs' pickers as read off the screen (captured from Claude Code 2.1.352 and Codex 0.179)
claude_pick = """  Select model
  Your pick is the default for new sessions. For other models, use --model.
    1. Default (recommended)  Opus 5.5 · For complex work and everyday tasks
    2. Opus                   Opus 5.5 · For complex work and everyday tasks · ~2×
                              usage vs Sonnet
    3. Fable                  Fable 5.2 · For your toughest challenges · Requires
  ❯ 4. Sonnet ✔               Sonnet 5.5 · Most efficient for simpler tasks
    5. Haiku                  Haiku 5.5 · Fastest for quick answers
  ↑/↓ to navigate · s to use this session only · enter to save · esc to cancel"""
assert server.picker_rows(claude_pick, "Select model") == (
    [(1, "default (recommended)"), (2, "opus"), (3, "fable"), (4, "sonnet"), (5, "haiku")], 4)
codex_pick = """  Select Model and Effort
  1. GPT-6.3-Astra          Our most capable and intuitive model.
› 3. GPT-6.2-Sol (current)  Fast, go-to model for coding and everyday work.
  4. GPT-6.1 Terra          Efficient model that excels at visual understanding and"""
assert server.picker_rows(codex_pick, "Select Model and Effort") == (
    [(1, "gpt-6.3-astra"), (3, "gpt-6.2-sol"), (4, "gpt-6.1 terra")], 3)
codex_eff = """• Model changed to gpt-6.3-astra xhigh for this session only
  Select Reasoning Level for GPT-6.3-Astra
› 1. Low (default)    Fast responses with lighter reasoning
  4. Extra high       Extra high reasoning depth for complex problems
  5. More reasoning…  Max and Ultra consume usage limits faster
  enter default · s session · esc back"""
assert server.picker_rows(codex_eff, "Select Reasoning Level")[0] == [(1, "low (default)"), (4, "extra high"), (5, "more reasoning…")]

# ---- subagents: Claude <session>/subagents/agent-<id>.meta.json, Codex rollouts with thread_source "subagent"
import datetime  # noqa: E402
import os  # noqa: E402
import time  # noqa: E402
now = time.time()
proj = Path(tempfile.mkdtemp())
parent = proj / "5d01248f-20e8-443e-ba90-c870db47408f.jsonl"
parent.write_text("")
sd = proj / parent.stem / "subagents"
sd.mkdir(parents=True)
def sub(aid, meta, age):
    (sd / f"agent-{aid}.jsonl").write_text(json.dumps({"type": "user", "isSidechain": True, "message": {"content": "task " + aid}}) + "\n")
    (sd / f"agent-{aid}.meta.json").write_text(json.dumps(meta))
    for f in sd.glob(f"agent-{aid}.*"):
        os.utime(f, (now - age, now - age))
base = {"agentType": "general-purpose", "spawnDepth": 1, "pickedEffortModel": "claude-opus-5-5"}
sub("a1", {**base, "description": "Running one", "model": "opus", "effort": "medium"}, 5)
sub("a2", {**base, "description": "Done one", "model": "sonnet", "finished": True}, 60)
sub("a3", {**base, "description": "Fork", "model": "inherit", "isFork": True, "agentType": "fork"}, 300)  # stalled
sub("a4", {**base, "description": "Old", "model": "haiku", "finished": True}, 900)  # past the 10 minutes
sub("a5", {**base, "description": "Stopped", "model": "opus", "stoppedByUser": True}, 5)
got = [(x["id"], x["title"], x["model"], x["effort"], x["running"]) for x in server.subagents_for(parent, "claude")]
assert got == [("a1", "Running one", "opus", "medium", True), ("a5", "Stopped", "opus", "", False),
               ("a2", "Done one", "sonnet", "", False), ("a3", "Fork", "claude-opus-5-5", "", False)], got
# a session whose own turn ended shows Running while a subagent works, but still says when it needs the user
pane = {"name": "subs", "agent": "claude", "path": "/w", "activity": now}
with patch.object(server, "transcript_for", return_value=parent), patch.dict(server._status, clear=True):
    assert server.shown_status(pane)["state"] == "running"  # nothing reported yet (Domus restarted)
    for state, want in (("done", "running"), ("idle", "running"), ("waiting", "waiting")):
        server._status["subs"] = {"state": state, "ts": 7, "message": "m"}
        got = server.shown_status(pane)
        assert (got["state"], got["ts"], got["message"], "subs" in got) == (want, 7, "m", want != state), got
    server._status["subs"]["state"] = "done"
    with patch.object(server, "SUB_LIVE", 0):  # none running
        assert server.shown_status(pane)["state"] == "done"
assert server.subagents_for(None, "claude") == [] and server.subagents_for(parent, "gemini") == []
c = server.SidechainChat(sd / "agent-a1.jsonl")
c.update()
assert [(i["kind"], i["text"]) for i in c.items] == [("user", "task a1")]  # sidechain lines render in a subagent's own chat
c = server.ChatCache(sd / "agent-a1.jsonl")
c.update()
assert c.items == []  # ...but never in the parent's

# codex: first line trimmed from a real Codex Desktop 0.172 subagent rollout (ids kept, account fields dropped)
cx = Path(tempfile.mkdtemp())
day = cx / datetime.date.today().strftime("%Y/%m/%d")
day.mkdir(parents=True)
PID, SID, NID = "01a20d1c-df40-73d2-95b4-dd1ac18386d7", "01a20d22-6f87-7f61-a945-54368db831f5", "01a20d22-6f87-7f61-a945-54368db83100"
def rollout(tid, lines, age):
    f = day / f"rollout-2026-11-24T19-38-10-{tid}.jsonl"
    f.write_text("".join(json.dumps(r) + "\n" for r in lines))
    os.utime(f, (now - age, now - age))
    return f
spawn = lambda tid, par, nick, path: {"timestamp": "2026-11-24T10:38:10.330Z", "ordinal": 0, "type": "session_meta", "payload": {
    "session_id": PID, "id": tid, "parent_thread_id": par, "cwd": "/home/example/etl-android", "originator": "Codex Desktop",
    "cli_version": "0.172.0", "source": {"subagent": {"thread_spawn": {"parent_thread_id": par, "depth": 1,
    "agent_path": path, "agent_nickname": nick, "agent_role": None}}}, "thread_source": "subagent",
    "agent_nickname": nick, "agent_path": path, "model_provider": "openai"}}
ctx = {"timestamp": "t", "type": "turn_context", "payload": {"model": "gpt-6.1-sol", "effort": "high", "cwd": "/w"}}
ev = lambda t: {"timestamp": "t", "type": "event_msg", "payload": {"type": t}}
par = rollout(PID, [meta(id=PID, originator="codex-tui")], 5)
rollout(SID, [spawn(SID, PID, "Sagan", "/root/calendar_safety"), ev("task_started"), ctx,
              item({"type": "AgentMessage", "content": [{"type": "Text", "text": "checking"}]})], 5)
rollout(NID, [spawn(NID, SID, "Kuhn", "/root/calendar_safety/alarm"), ev("task_started"), ctx, ev("task_complete")], 30)
rollout("01a20d22-0000-7f61-a945-54368db83199", [spawn("01a20d22-0000-7f61-a945-54368db83199", "someone-else", "X", "/root/x"),
                                                  ev("task_started")], 5)
guard = spawn("01a20d22-0000-7f61-a945-54368db83198", PID, "G", "/root/g")
guard["payload"].update(thread_source="guardian_review", source={"subagent": {"other": "guardian"}})
rollout("01a20d22-0000-7f61-a945-54368db83198", [guard, ev("task_started")], 5)
real_cs, server.CODEX_SESSIONS = server.CODEX_SESSIONS, cx
got = [(x["id"], x["title"], x["model"], x["effort"], x["running"]) for x in server.subagents_for(par, "codex")]
assert got == [(SID, "Sagan · calendar_safety", "gpt-6.1-sol", "high", True),
               (NID, "Kuhn · alarm", "gpt-6.1-sol", "high", False)], got
assert server.sub_file("codex", SID).name.endswith(SID + ".jsonl")
r = server.api_sub_chat("codex", SID)
assert r["sub"]["running"] and r["status"] == {"state": "running"} and [m["text"] for m in r["messages"]] == ["checking"]
for agent, sid in (("codex", "../x"), ("codex", "*"), ("gemini", SID), ("claude", "nope")):
    try:
        server.api_sub_chat(agent, sid)
        raise AssertionError((agent, sid))
    except server.HTTPException as err:
        assert err.status_code == 404
server.CODEX_SESSIONS = real_cs
print("check_chat: ok (effort, pickers, subagents)")

# ---- profile roots isolate live lookups, history, titles and children even when conversation IDs match
with tempfile.TemporaryDirectory() as scratch:
    scratch = Path(scratch)
    with patch.multiple(server, PROFILE_ROOT=scratch / "profiles", CODEX_SESSIONS=cx, CODEX_INDEX=scratch / "none.jsonl",
                        AGY_DIR=agy_dir, AGY_CONVS=agy_dir / "conversations", PROJECTS=scratch / "none",
                        WIN_ROOT=scratch / "windows", TITLES_FILE=scratch / "titles.json",
                        TRANSCRIPTS_FILE=scratch / "transcripts.json", _titles={}, _transcripts={}):
        codex_profile = server.api_profile_create(server.NewProfile(label="Work Codex", agent="codex"))
        agy_profile = server.api_profile_create(server.NewProfile(label="Work Gemini", agent="gemini"))
        work_codex, work_agy = codex_profile["id"], agy_profile["id"]
        profile_sessions = server.profile_home(work_codex) / "sessions"
        work_day = profile_sessions / day.relative_to(cx)
        work_day.mkdir(parents=True)
        work_parent = work_day / par.name
        root_meta = meta(id=PID, originator="codex-tui", cwd="/w")
        for file, text in ((par, "default chat"), (work_parent, "work chat")):
            task_end = {"type": "event_msg", "payload": {"type": "task_complete", "last_agent_message": text}}
            user_item = item({"type": "UserMessage", "content": [{"type": "text", "text": text}]})
            file.write_text("".join(json.dumps(r) + "\n" for r in (root_meta, user_item, task_end)))
        index = profile_sessions.parent / "session_index.jsonl"
        index.write_text(json.dumps({"id": PID, "thread_name": "Work index title"}) + "\n")
        work_sub = next(day.glob(f"*{SID}.jsonl"))
        (work_day / work_sub.name).write_text(work_sub.read_text().replace("Sagan", "Work Sagan").replace("checking", "work checking"))
        base_pane = {"name": "default-codex", "agent": "codex", "path": "/w", "created": 0}
        work_pane = {**base_pane, "name": "work-codex", "profile": work_codex, "profileLabel": "Work Codex"}
        assert server.transcript_for(base_pane) == par
        assert server.transcript_for(work_pane) == work_parent  # same cwd, different rollout cache key
        server.remember_transcript(work_pane["name"], str(par))
        assert server.transcript_for(work_pane) == work_parent  # stale mapping from another root is ignored
        server.remember_transcript(work_pane["name"], str(work_parent))
        assert server._transcripts[work_pane["name"]] == str(work_parent)
        with patch.object(server, "list_sessions", return_value=[base_pane, work_pane]):
            assert server.codex_poll({}) == [("default-codex", "stop", "default chat", False),
                                             ("work-codex", "stop", "work chat", False)]
            with patch.object(server, "run") as run:
                run.return_value.stdout = ""
                subs = server.api_chat("work-codex")["subagents"]
            assert [(s["id"], s["profile"], s["title"]) for s in subs] == [(SID, work_codex, "Work Sagan · calendar_safety")]
            assert all(e["id"] != PID for f in server.api_history()["folders"] for e in f["items"])
        assert server.api_sub_chat("codex", SID, profile=work_codex, host="")["messages"][0]["text"] == "work checking"
        default = server.api_history_chat("codex", PID, profile="", host="")
        work = server.api_history_chat("codex", PID, since=default["version"], profile=work_codex, host="")
        assert work["messages"][0]["text"] == "work chat"
        assert server.history_entry("codex", PID, work_codex, "")["title"] == "Work index title"
        server.api_history_title("codex", PID, server.Title(title="Renamed"), profile=work_codex, host="")
        assert server.history_entry("codex", PID, work_codex, "")["title"] == "Renamed"
        assert server.history_entry("codex", PID, "", "")["title"] == "default chat"

        work_agy_dir = server.profile_home(work_agy) / ".gemini" / "antigravity-cli"
        for rel in ("conversations/" + adb.name, "cache/last_conversations.json", "conversation_summaries.db"):
            dest = work_agy_dir / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes((agy_dir / rel).read_bytes())
        agy_pane = {**base_pane, "name": "work-agy", "agent": "gemini", "profile": work_agy}
        assert server.transcript_for(agy_pane) == work_agy_dir / "conversations" / adb.name
        assert server.history_entry("gemini", AID, work_agy, "")["profileLabel"] == "Work Gemini"
        assert server.api_history_chat("gemini", AID, profile=work_agy, host="")["messages"][0]["text"] == "list files"
        server.write_profile(codex_profile, hidden=True)
        assert all(e["profile"] != work_codex for e in server.history_index())
        assert server.transcript_for(work_pane) == work_parent
        assert server.history_entry("codex", PID, work_codex, "")["title"] == "Renamed"
print("check_chat: ok (profile transcripts)")


# ---- folder browser (New session form): home only, dot folders hidden, mkdir validation
from fastapi import HTTPException  # noqa: E402

home = Path(tempfile.mkdtemp()).resolve()
server.HOME = home
for d in ("b", "A", "c/deep", ".git"):
    (home / d).mkdir(parents=True)
(home / "file.txt").write_text("x")
(home / "etc").symlink_to("/etc")


def refused(fn, *a, code=403):
    try:
        fn(*a)
    except HTTPException as e:
        assert e.status_code == code, (e.status_code, e.detail)
        return
    raise AssertionError(f"not refused: {a}")


r = server.api_browse("~")
assert r == {"path": "~", "parent": None, "dirs": ["A", "b", "c", "etc"], "truncated": False}, r  # etc listed, but can't enter
assert ".git" in server.api_browse("~", hidden=1)["dirs"]
assert server.api_browse("~/c")["parent"] == "~" and server.api_browse(str(home / "c"))["path"] == "~/c"
assert server.api_browse("c")["dirs"] == ["deep"]
for bad in ("~/..", "~/c/../..", "/etc", "~/etc", "/"):
    refused(server.api_browse, bad)
refused(server.api_browse, "~/nope", code=404)
refused(server.api_browse, "~/file.txt", code=404)
assert server.api_mkdir(server.MkDir(path="~/c", name=" new ")) == {"path": "~/c/new"} and (home / "c/new").is_dir()
refused(server.api_mkdir, server.MkDir(path="~/c", name="new"), code=409)
for bad in ("", " ", ".", "..", "a/b", "a\\b", "a\x00b", "x" * 256):
    refused(server.api_mkdir, server.MkDir(path="~", name=bad), code=400)
refused(server.api_mkdir, server.MkDir(path="~/etc", name="x"))
refused(server.api_mkdir, server.MkDir(path="/tmp", name="x"))
print("check_chat: ok (folder browser)")

# ---- usage strip: Claude active account, Codex rate limits from the newest token_count
accs = [{"active": False, "fiveHour": 90, "sevenDay": 90},
        {"active": True, "fiveHour": 32.0, "sevenDay": 8.0, "fiveReset": "2026-12-18T04:40:00+00:00", "weekReset": None}]
assert server.claude_usage(accs) == {"five": 32.0, "week": 8.0, "fiveReset": 1797568800.0, "weekReset": None}
assert server.claude_usage(accs[:1]) is None and server.claude_usage([]) is None

croot = Path(tempfile.mkdtemp())
(croot / "2026/12/18").mkdir(parents=True)


def tc(ts, five, week, r5, r7):
    return {"timestamp": ts, "type": "event_msg", "payload": {"type": "token_count", "info": None, "rate_limits": {
        "primary": {"used_percent": five, "window_minutes": 300, "resets_at": r5},
        "secondary": {"used_percent": week, "window_minutes": 10080, "resets_at": r7}}}}


old = croot / "2026/12/18/rollout-a.jsonl"
old.write_text(json.dumps(tc("2026-12-18T01:00:00Z", 50.0, 60.0, 2000, 9000)) + "\n")
new = croot / "2026/12/18/rollout-b.jsonl"
new.write_text("".join(json.dumps(r) + "\n" for r in [tc("2026-12-18T00:00:00Z", 1.0, 1.0, 2000, 9000),
                                                         tc("2026-12-18T00:30:00Z", 3.0, 13.0, 2000, 9000),
                                                         {"timestamp": "t", "type": "event_msg", "payload": {"type": "task_complete"}}]))
u = server.codex_usage(croot, 1000)  # rollout-a has the newest reading even though rollout-b was written later
assert u == {"five": 50.0, "week": 60.0, "fiveReset": 2000, "weekReset": 9000,
             "asOf": server.iso_epoch("2026-12-18T01:00:00Z")}, u
u = server.codex_usage(croot, 5000)  # 5-hour window already reset, weekly not
assert (u["five"], u["fiveReset"], u["week"], u["weekReset"]) == (0, None, 60.0, 9000), u
assert server.codex_usage(Path(tempfile.mkdtemp()), 0) is None
agy = {"command": {"data": {"groups": [
    {"name": "Gemini Models", "buckets": [
        {"window": "weekly", "remaining_fraction": 0.75, "reset_time": "2026-12-25T01:17:31Z"},
        {"window": "5h", "remaining_fraction": 1, "reset_time": "2026-12-18T06:17:31Z"}]},
    {"name": "Claude and GPT models", "buckets": [{"window": "5h", "remaining_fraction": 0.1}]}]}}}
g = server.agy_usage(agy)
assert (g["five"], g["week"]) == (0, 25.0) and g["fiveReset"] == server.iso_epoch("2026-12-18T06:17:31Z"), g
assert server.agy_usage({}) is None and server.agy_usage({"command": {"data": {"groups": []}}}) is None
print("check_chat: ok (usage)")

# a prompt typed while Claude works arrives mid-turn as a queued_command attachment: still the user's bubble
q = server.ChatCache(write([
    {"type": "user", "timestamp": "t1", "message": {"role": "user", "content": "first"}},
    {"type": "attachment", "timestamp": "t2", "attachment": {"type": "queued_command", "prompt": "also this", "commandMode": "prompt"}},
    {"type": "attachment", "timestamp": "t3", "attachment": {"type": "queued_command", "prompt": "/x", "commandMode": "bash"}},
]))
q.update()
assert [(i["kind"], i["text"]) for i in q.items] == [("user", "first"), ("user", "also this")], q.items
print("check_chat: ok (mid-turn prompts)")

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp) / "project"
    root.mkdir()
    (root / "notes.sty").write_text("notes")
    (root / "plot.png").write_bytes(b"png")
    (root / ".hidden.md").write_text("private")
    outside = root.parent / "outside.md"
    outside.write_text("private")
    blocked = ["../outside.md", str(outside), ".hidden.md", "missing.md"]
    if os.name != "nt":
        (root / "linked.md").symlink_to(outside)
        blocked.append("linked.md")
    with patch.object(server, "find_pane", return_value={"path":str(root)}):
        assert server.chat_file("notes.sty", session="a").media_type == "text/plain"
        with patch.object(server, "HOME", root.parent):
            assert server.chat_file_info("notes.sty", session="a")["homePath"] == "project/notes.sty"
        from types import SimpleNamespace
        with patch.object(server, "WINDOWS", True), patch.object(server.subprocess, "Popen") as launch:
            request = SimpleNamespace(scope={server.LOCAL_ACCESS:True})
            (root / "test.pdf").write_bytes(b"%PDF")
            exe = root / "SumatraPDF" / "SumatraPDF.exe"
            exe.parent.mkdir()
            exe.touch()
            with patch.dict(os.environ, {"LOCALAPPDATA":str(root)}):
                assert server.open_sumatra(request, "test.pdf", session="a") == {"opened": True}
                launch.assert_called_once_with([str(exe),str((root / "test.pdf").resolve())],cwd=exe.parent)
            for scope, filename in [({}, "test.pdf"), (request.scope, "notes.sty")]:
                try:
                    server.open_sumatra(SimpleNamespace(scope=scope), filename, session="a")
                except server.HTTPException as err:
                    assert err.status_code in (403,400)
                else:
                    raise AssertionError(filename)
        # Linux: a click opens on the PC that sent it; a script is only selected in Explorer
        from starlette.requests import Request
        req = Request({"type":"http", "headers":[(b"x-forwarded-for", b"100.64.0.7")]})
        node = lambda system: SimpleNamespace(stdout=json.dumps(
            {"Node":{"Name":"office.tail.ts.net.", "Hostinfo":{"OS":system}}}))
        (root / "docs").mkdir()
        (root / "deck a.pptx").touch()
        (root / "run.py").touch()
        with patch.object(server, "HOME", root.parent), patch.object(server, "run", return_value=node("windows")), \
                patch.object(server, "pc_run") as pc:
            for name, args in [("deck a.pptx", ["\\\\nas\\home\\project\\deck a.pptx"]),
                               ("docs", ["\\\\nas\\home\\project\\docs"]),
                               ("run.py", ["explorer.exe", '/select,"\\\\nas\\home\\project\\run.py"'])]:
                server.open_chat_file(req, name, session="a", share="nas")
                pc.assert_called_with("office", "launch", *args, timeout=60)
            server.open_explorer(req, server.ExplorerFolder(cwd="~/project", share="nas"))
            pc.assert_called_with("office", "launch", "\\\\nas\\home\\project", timeout=60)
            assert server.chat_file_info("deck a.pptx", session="a")["viewable"] is False
            pc.reset_mock()
            server.run.return_value = node("android")
            for name in ("docs", *blocked):
                try:
                    server.open_chat_file(req, name, session="a", share="nas")
                except server.HTTPException as err:
                    assert err.status_code == 404
                else:
                    raise AssertionError(name)
            pc.assert_not_called()
        # the route once pointed at the wrong function, so clicks succeeded and did nothing
        assert {r.path:r.endpoint for r in server.app.routes if hasattr(r, "endpoint")}["/api/projects/explorer"] is server.open_explorer
        assert server.chat_file(str(root / "plot.png"), session="a").media_type == "image/png"
        for name in blocked:
            try:
                server.chat_file(name, session="a")
            except server.HTTPException as err:
                assert err.status_code == 404
            else:
                raise AssertionError(name)

# Transcript is a projection. Detailed Chat keeps progress, commands and previews.
cache = server.CodexChat(Path("unused"))
cache.add(item({"type":"UserMessage", "content":[{"type":"text", "text":"What changed?"}]}))
for phase, text in [("commentary","Checking"), ("final_answer","Ready")]:
    cache.add(item({"type":"AgentMessage","phase":phase,"content":[{"type":"Text","text":text}]}))
assert server.transcript_messages(cache.items) == [
    {"kind":"user","text":"What changed?"}, {"kind":"assistant","text":"Ready"}]
assert cache.items[1]["text"] == "Checking"
cache = server.ChatCache(Path("unused"))
cache.add({"type":"assistant","message":{"id":"one","content":[
    {"type":"text","text":"Checking"}, {"type":"tool_use","name":"Shell","input":{}}]}})
cache.add({"type":"assistant","message":{"id":"two","content":[{"type":"text","text":"Ready"}]}})
assert server.transcript_messages(cache.items) == [{"kind":"assistant","text":"Ready"}]
assert server.transcript_messages([{"kind":"user","text":"","images":1,"previews":["unused"]},
    {"kind":"note","text":"Context compacted"}, {"kind":"tool","text":"shell"},
    {"kind":"assistant","text":"Unmarked"}]) == [{"kind":"user","text":"[1 image]"},
    {"kind":"assistant","text":"Unmarked"}]
with tempfile.TemporaryDirectory() as root:
    labels = Path(root) / "projects.json"
    with patch.object(server, "PROJECT_NAMES", labels), patch.object(server, "_project_names", {}):
        for title in ("수업 자료", ""):
            server.name_project(server.ProjectName(cwd="~/project", name=title))
            assert json.loads(labels.read_text()) == ({"~/project":title} if title else {})
    with patch.object(server, "WINDOWS", True), patch.object(server.subprocess, "Popen") as launch:
        try:
            server.open_explorer(SimpleNamespace(scope={}), server.ProjectFolder(cwd="~/project"))
        except server.HTTPException as e:
            assert e.status_code == 403
        else:
            raise AssertionError("Remote Explorer launch")
        launch.assert_not_called()
print("check_chat: ok (transcript and project labels)")

# ---- the transcript a pane's own CLI holds open wins over "newest in the folder"
if sys.platform == "linux":  # read from /proc
    with tempfile.TemporaryDirectory() as d:
        root = Path(d) / "conversations"
        (Path(d) / "presence").mkdir()
        root.mkdir()
        cid = "c19923e3-f8b5-4c65-9cf1-ee95a766ac72"
        (root / f"{cid}.db").touch()
        (root / "rollout-x.jsonl").write_text('{"payload": {"thread_source": "user", "source": "cli"}}\n')
        os.utime(root / "rollout-x.jsonl", (1, 1))
        # codex holds its subagents' rollouts open too; a newer one must not replace the main chat
        (root / "rollout-sub.jsonl").write_text(
            '{"payload": {"thread_source": "subagent", "source": {"subagent": {"thread_spawn": {}}}}}\n')
        with open(Path(d) / "presence" / f"{cid}.lock", "w"), open(root / "rollout-x.jsonl"), open(root / "rollout-sub.jsonl"):
            assert server.open_transcript(os.getpid(), "gemini", root) == root / f"{cid}.db"
            assert server.open_transcript(os.getpid(), "codex", root) == root / "rollout-x.jsonl"
        assert server.open_transcript(os.getpid(), "gemini", root) is None
        assert server.open_transcript(0, "codex", root) is None

# ---- no message sent yet: an empty chat, not the one of another session in the same folder
if sys.platform == "linux":
    import fcntl
    with tempfile.TemporaryDirectory() as d:
        root, locks, day = Path(d) / "sessions", Path(d) / "thread-writer-locks", datetime.date.today().strftime("%Y/%m/%d")
        (root / day).mkdir(parents=True)
        locks.mkdir()
        ids = [f"01a2c4fc-b842-7a00-a0d4-63828011be3{n}" for n in range(3)]
        mine, other, blank = ids
        rollouts = [root / day / f"rollout-2026-12-30T00-00-0{n}-{i}.jsonl" for n, i in enumerate(ids[:2])]
        for n, f in enumerate(rollouts):
            f.write_text('{"payload": {"cwd": "/w", "originator": "codex-tui", "source": "cli"}}\n')
            os.utime(f, (time.time() + n, time.time() + n))  # the other session's is the newest
        with patch.object(server, "CODEX_SESSIONS", root), patch.object(server, "_transcripts", {}):
            pane = {"name": "s", "agent": "codex", "path": "/w", "created": 0, "pid": 0}
            assert server.transcript_for(pane) == rollouts[1]
            with open(locks / f"{other}.lock", "w") as fh:
                fcntl.flock(fh, fcntl.LOCK_EX)
                server._codex_paths.clear()
                assert server.transcript_for(pane) == rollouts[0]  # the other terminal's codex has it locked
                (Path(d) / "app-server-daemon").mkdir()
                (Path(d) / "app-server-daemon" / "daemon.pid").write_text(json.dumps({"pid": os.getpid()}))
                server._codex_paths.clear()
                assert server.transcript_for(pane) == rollouts[1]  # locked by the daemon: may be this terminal's
            server._codex_paths.clear()
            for thread, want in ((blank, None), (mine, rollouts[0])):
                with open(locks / f"{thread}.lock", "w"):
                    assert server.transcript_for({**pane, "pid": os.getpid()}) == want
    with tempfile.TemporaryDirectory() as d:
        for sub in ("cache", "conversations", "presence"):
            (Path(d) / sub).mkdir()
        (Path(d) / "cache" / "last_conversations.json").write_text(json.dumps({"/w": cid}))
        (Path(d) / "conversations" / f"{cid}.db").write_text("x")
        assert server.agy_conversation("/w", d=Path(d))
        with open(Path(d) / "presence" / f"{cid}.lock", "w") as fh:
            fcntl.flock(fh, fcntl.LOCK_EX)
            assert server.agy_conversation("/w", d=Path(d)) is None
print("open transcript ok")
