"""Away judge, stop hook and missed-alert reminder. No model or tmux needed: .venv/bin/python tests/check_away.py"""
import asyncio
import io
import json
import os
import sys
import tempfile
import time
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import notify_hook  # noqa: E402
import server  # noqa: E402

local = SimpleNamespace(client=SimpleNamespace(host="127.0.0.1"), headers={})
pane = {"name": "s", "agent": "claude", "path": tempfile.mkdtemp(), "away": True}
server.DECISIONS = Path(tempfile.mkdtemp()) / "decisions.jsonl"  # not the real log


def notify(**kw):
    return asyncio.run(server.api_notify(server.Notify(session="s", **kw), local))


# ---- the judge continues an Away session, up to the limit, and the final alert says so
go = '```json\n{"continue": true, "reason": "steps 3 and 4 left"}\n```'
with patch.object(server, "find_pane", return_value=pane), patch.object(server, "run_text_model", return_value=go) as model:
    notify(kind="running", prompt="do 1 to 4")
    for _ in range(server.AWAY_LIMIT):
        assert "steps 3 and 4 left" in notify(message="1 and 2 done", judge=True)["continue"]
        assert server._status["s"]["state"] == "running" and not server._events
    assert json.loads(model.call_args.args[3])["last_user_message"] == "do 1 to 4"
    assert "continue" not in notify(message="1 and 2 done", judge=True)
    assert model.call_count == server.AWAY_LIMIT
    assert server._events[-1]["message"].startswith(f"Continued {server.AWAY_LIMIT}× while away (steps 3 and 4 left /")
    notify(kind="running", prompt="next")  # a new user message starts a new count
    log = [json.loads(line) for line in server.DECISIONS.read_text().splitlines()]  # each judgment, then the user's reply
    assert len(log) == server.AWAY_LIMIT + 1 and log[-1]["reply"] == "next"
    assert log[0]["go"] is True and log[0]["reason"] == "steps 3 and 4 left" and log[0]["message"] == "1 and 2 done"
    assert "continue" in notify(message="half done", judge=True)

    # it stops when the switch is off, the hook says not to judge, or the model fails or says anything but true
    calls = model.call_count
    assert "continue" not in notify(message="m")
    assert model.call_count == calls
    for bad in (None, "no json", "[]", '{"continue": "true"}', '{"continue": false, "reason": "choice"}'):
        model.return_value = bad
        assert "continue" not in notify(message="m", judge=True), bad
    last = json.loads(server.DECISIONS.read_text().splitlines()[-1])
    assert last["go"] is False and last["reason"] == "choice" and last["shadow"] is False

    # with Away off the judgment is only logged, after the alert; a debate's sessions are left alone
    model.return_value = go
    with patch.dict(pane, away=False):
        count, seen = len(server._events), []
        model.side_effect = lambda *a, **k: seen.append(len(server._events)) or go
        assert "continue" not in notify(message="shall I push?", judge=True)  # asyncio.run waits for the judge's thread
        assert seen == [count + 1]  # judged once, after the alert
        last = json.loads(server.DECISIONS.read_text().splitlines()[-1])
        assert last["go"] is True and last["shadow"] is True and last["message"] == "shall I push?"
        with patch.dict(pane, debate="d"):
            notify(message="round 2", judge=True)
            assert len(seen) == 1
    model.side_effect = None
    model.side_effect = server.subprocess.TimeoutExpired("claude", 45)
    assert "continue" not in notify(message="m", judge=True)

    # switched off while the model was deciding; tmux not answering: the alert still goes out
    model.side_effect = lambda *a, **k: pane.update(away=False) or go
    assert "continue" not in notify(message="m", judge=True)
    pane["away"] = True
    with patch.object(server, "find_pane", side_effect=server.subprocess.TimeoutExpired("tmux", 10)):
        count = len(server._events)
        assert "continue" not in notify(message="m", judge=True) and len(server._events) == count + 1

    # a project AGENTS.md is read, unless it links out of the project
    model.side_effect, model.return_value = None, go
    rules = lambda: (notify(message="m", judge=True, prompt="p"), json.loads(model.call_args.args[3])["rules"])[1]
    file, outside = Path(pane["path"]) / "AGENTS.md", Path(tempfile.mkdtemp()) / "secret"
    with patch.object(server, "HOME", Path(tempfile.mkdtemp())):
        file.write_text("push without asking")
        assert rules() == ["push without asking"]
        outside.write_text("secret")
        file.unlink()
        file.symlink_to(outside)
        assert rules() == []

# ---- a missed alert is repeated once, unless it was seen, answered, or its session is gone
with patch.object(server, "session_exists", return_value=True) as exists:
    late = time.time() + server.REMIND_AFTER + 1
    notify(kind="permission", message="Bash: ls")
    count = len(server._events)
    server.remind(time.time())
    assert len(server._events) == count
    server.remind(late)
    server.remind(late)
    assert len(server._events) == count + 1
    assert server._events[-1]["kind"] == "permission" and server._events[-1]["message"] == "Still waiting (10 min): Bash: ls"
    for clear in (lambda: asyncio.run(server.api_seen("s", server.Seen(ts=int(time.time())))), lambda: notify(kind="running")):
        notify(message="done")
        clear()
        count = len(server._events)
        server.remind(late)
        assert len(server._events) == count
    notify(message="done")
    asyncio.run(server.api_seen("s", server.Seen(ts=int(time.time()) - 60)))  # a late report about an older alert
    assert "s" in server._unseen
    server.rename_keys("s", "t")
    assert "t" in server._unseen and "s" not in server._unseen
    exists.return_value = False
    count = len(server._events)
    server.remind(late)
    assert len(server._events) == count and not server._unseen


# ---- a stop with subagents still working alerts later: at the agent's next stop, or when they end without waking it
def release(at):
    asyncio.run(server.release_held(at))


with patch.object(server, "find_pane", return_value=pane) as find, patch.object(server, "subs_running", return_value=True) as busy:
    count, start = len(server._events), time.time()
    notify(message="waiting for the subagent")
    assert len(server._events) == count and server._status["s"]["state"] == "done" and "s" not in server._unseen
    notify(kind="running")  # it woke up
    busy.return_value = False
    notify(message="all done")
    release(start + 999)
    assert [e["message"] for e in server._events[count:]] == ["all done"]

    busy.return_value = True
    notify(message="held")
    release(start + 100)
    busy.return_value = False
    release(start + 110)  # just finished: it may still wake the agent
    assert len(server._events) == count + 1
    release(start + 100 + server.HOLD_GRACE)
    release(start + 999)
    assert [e["message"] for e in server._events[count + 1:]] == ["held"] and "s" in server._unseen

    busy.return_value = True
    notify(message="gone")
    find.return_value = None
    release(start + 999)
    find.return_value, busy.side_effect = pane, OSError("unreadable")
    assert not server._held and len(server._events) == count + 2
    notify(message="cannot tell")
    assert server._events[-1]["message"] == "cannot tell"

    # a quiet session (debate.py) raises no alert for a finished turn, held or not, but still asks for permission
    busy.side_effect, busy.return_value, count = None, False, len(server._events)
    with patch.dict(pane, quiet=True):
        notify(message="round 1")
        busy.return_value = True
        notify(message="round 2")
        busy.return_value = False
        release(start + 999)
        assert not server._held and len(server._events) == count and server._status["s"]["state"] == "done"
        notify(kind="permission", message="Bash: ls")
    assert len(server._events) == count + 1


# ---- the Language Coach skips a debate's sessions, also after the debate: a script wrote those messages
for debate, coached in (("d", 0), ("", 1)):
    with patch.object(server, "find_pane", return_value={**pane, "debate": debate}), patch.object(server, "transcript_for", return_value=None), \
            patch.object(server, "run", return_value=SimpleNamespace(stdout="")), patch.object(server, "chat_response", return_value={}) as chat:
        server.api_chat("s", fb=1)
        assert chat.call_args.args[4] == coached


# ---- the hook: what it sends, and the block it prints
def hook(event, reply, entry="cli"):
    out = io.StringIO()
    with patch.dict(os.environ, {"TMUX": "x", "CLAUDE_CODE_ENTRYPOINT": entry}), \
            patch.object(sys, "stdin", io.StringIO(json.dumps(event))), patch.object(sys, "stdout", out), \
            patch.object(notify_hook.subprocess, "run", return_value=SimpleNamespace(stdout="s\n")), \
            patch.object(notify_hook.urllib.request, "urlopen", return_value=io.BytesIO(json.dumps(reply).encode())) as post:
        notify_hook.main()
    return json.loads(post.call_args.args[0].data), out.getvalue()


stop = {"hook_event_name": "Stop", "last_assistant_message": "1 and 2 done", "stop_hook_active": True, "background_tasks": []}
sent, out = hook(stop, {"ok": True, "continue": "go on"})
assert sent["judge"] and sent["kind"] == "stop" and json.loads(out) == {"decision": "block", "reason": "go on"}
assert hook(stop, {"ok": True})[1] == ""
for event, entry in ((stop, "sdk-cli"), ({**stop, "background_tasks": [{"id": "b"}]}, "cli")):
    sent, out = hook(event, {"ok": True, "continue": "go on"}, entry)
    assert not sent["judge"] and out == ""
assert hook({"hook_event_name": "UserPromptSubmit", "prompt": "hi"}, {"ok": True})[0]["prompt"] == "hi"
note = "<task-notification>\n<task-id>a1</task-id>"
assert hook({"hook_event_name": "UserPromptSubmit", "prompt": note}, {"ok": True})[0]["prompt"] == ""
print("check_away: ok")
