"""debate.py: prompt detection, stances and the turn wait. No model, server or tmux: python3 tests/check_debate.py"""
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
state = {}


def call(path, *_):
    if path == "/sessions":
        state["step"] = next(now)
        return {"sessions": [{"name": "s", "status": state["step"][0]}]}
    return {"messages": state["step"][1]}


with patch.object(debate, "call", call), patch.object(debate.time, "sleep"), patch.object(debate.time, "time", return_value=100.5):
    assert debate.reply("s", 1, 100.5) == "second"
print("ok")
