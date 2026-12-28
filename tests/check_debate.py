"""debate.py: prompt detection, stances, the turn wait and a Domus restart. No model, server or tmux: python3 tests/check_debate.py"""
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

assert debate.agrees("text\n\nSTANCE: AGREE") and debate.agrees("**STANCE: AGREE**\n") and debate.agrees("STANCE: **AGREE**")
assert not debate.agrees("STANCE: DISAGREE") and not debate.agrees("I agree") and not debate.agrees("STANCE: AGREE" + "x" * 80)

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
        patch.object(debate.time, "time", side_effect=lambda: next(clock)):
    assert debate.reply("s", 1, 100) == "second"
assert asked.count("/sessions") == 5 and asked.count("/sessions/s/chat?transcript=1") == 1, asked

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
