"""debate.py: prompt detection, Main's decision, the turn wait and a Domus restart. No model, server or tmux: python3 tests/check_debate.py"""
import io
import sys
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import debate  # noqa: E402

RULE = "─" * 40
assert debate.ready(f"{RULE}\n❯ Try \"write a test\"\n{RULE}\n  ⏵⏵ auto mode on (shift+tab to cycle)\n")
assert debate.ready(f"{RULE}\n› Ask Codex to do anything\n{RULE}\n  GPT-6 medium · ~/x\n  ← for agents · ? for shortcuts")
assert debate.ready(f"{RULE}\n>\n{RULE}\n auto · Gemini Neon · high")
assert not debate.ready("> Yes, I trust this folder\n  No, exit\n  ↑/↓ Navigate · enter Confirm\n   auto · Gemini Neon · high")
assert not debate.ready("Do you want to proceed?\n❯ 1. Yes\n  2. No\n Esc to cancel")
assert not debate.ready("") and not debate.ready("user@host:~$ ")

assert debate.decision("Summary\n\nNEXT: CONTINUE") == ("Summary", "CONTINUE")
assert debate.decision("Verdict (1).\n**NEXT: FINISH**\n") == ("Verdict (1).", "FINISH")
assert debate.decision("No line at all") == ("No line at all", "")  # never loops on a missing line
assert debate.decision("NEXT: CONTINUE was wrong, so I finish") == ("NEXT: CONTINUE was wrong, so I finish", "")

assert debate.others({"claude": "a", "codex": "b"}, "claude") == "## Codex\nb"

# an old "done", or one whose answer is not in the transcript yet, is not this turn's answer
old, new = {"state": "done", "ts": 90}, {"state": "done", "ts": 105}
user, answer = {"kind": "user", "text": "q"}, {"kind": "assistant", "text": "first"}
steps = [(old, [user, answer]), ({"state": "running", "ts": 101}, []), (new, [user, answer]),
         (new, [user, answer, user]), (new, [user, answer, user, {"kind": "assistant", "text": "second"}])]
now = iter(steps)
state, activity = {}, 100


def call(path, *_):
    if path == "/sessions":
        state["step"] = next(now)
        return {"sessions": [{"name": "s", "status": state["step"][0], "activity": activity}]}
    return {"messages": state["step"][1]}


with patch.object(debate, "call", call), patch.object(debate.time, "sleep"), patch.object(debate.time, "time", return_value=100.5):
    assert debate.reply("s", 1, 100.5) == "second"

# after a restart the status is gone: a still screen with an answer counts, a moving one or a running turn does not
done = [user, answer, user, {"kind": "assistant", "text": "second"}]
clock = iter(range(105, 1000, 5))
running = ({"state": "running", "ts": 101}, done)
now, asked = iter([(None, done), running, running, running, (None, done)]), []
with patch.object(debate, "call", lambda p, *_: asked.append(p) or call(p)), patch.object(debate.time, "sleep"), \
        patch.object(debate, "screen", return_value="❯ "), \
        patch.object(debate.time, "time", side_effect=lambda: next(clock)):
    assert debate.reply("s", 1, 100) == "second"
assert asked.count("/sessions") == 5 and asked.count("/sessions/s/chat?transcript=1") == 1, asked

# a question to the user keeps the turn open for hours, also when a restart forgot that it is waiting
clock, screens = iter(range(0, 10**7, 600)), iter(["❯ 1. Yes\n  2. No\n Enter to select · Esc to cancel"] * 9 + ["❯ "])
now = iter([({"state": "waiting", "ts": 1}, done)] * 9 + [(None, done)] * 10)
with patch.object(debate, "call", call), patch.object(debate.time, "sleep"), \
        patch.object(debate, "screen", side_effect=lambda _: next(screens)), patch.object(debate.time, "time", side_effect=lambda: next(clock)):
    assert debate.reply("s", 1, 0) == "second"

# the question typed to Main: another session's transcript, a plain answer or an unfinished turn does not start the debate
START = {"kind": "assistant", "text": "Which is better, a or b?\n\nNEXT: START"}
hello = [{"kind": "user", "text": "hi"}, {"kind": "assistant", "text": "What should they debate?"}]
now = iter([(None, [user, START]), ({"state": "running", "ts": 1}, [user, START]), ({"state": "done", "ts": 2}, hello),
            ({"state": "waiting", "ts": 3}, hello), (None, [*hello, {"kind": "user", "text": "a or b?"}, START])])
with patch.object(debate, "call", call), patch.object(debate.time, "sleep"):
    assert debate.question_for("s") == "hi\n\na or b?\n\nThe question as Main understood it: Which is better, a or b?"
    with patch.object(debate, "call", return_value={"sessions": []}):
        assert debate.question_for("s") == ""

# Main closed before a question: only the idle debaters this run opened are ended, and nothing is saved
with patch.object(debate, "call", return_value={"sessions": []}), patch.object(debate, "tmux"), patch.object(debate.time, "sleep"), \
        patch.object(debate.signal, "signal"), patch.object(debate.subprocess, "run") as ran, patch.object(debate, "save") as saved, \
        patch.object(sys, "argv", ["debate", "--name", "d"]):
    debate.main()
assert [c.args[0][-1] for c in ran.call_args_list if "kill-session" in c.args[0]] == ["=d-claude", "=d-codex", "=d-gemini"]
assert not saved.called

refused, cut = debate.urllib.error.URLError(ConnectionRefusedError(111)), ConnectionResetError(104)
for body, errors, tries in ((None, [refused, cut], 3), ({}, [refused], 2), ({}, [cut], 1)):
    with patch.object(debate.urllib.request, "urlopen", side_effect=[*errors, io.BytesIO(b'{"ok": 1}')]) as opened, \
            patch.object(debate.time, "sleep"):
        try:
            assert debate.call("/x", body) == {"ok": 1} and tries > 1
        except ConnectionResetError:
            assert tries == 1
        assert opened.call_count == tries
print("ok")
