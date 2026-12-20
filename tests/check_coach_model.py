"""Provider request and prompt checks with no live model calls."""

import io
import json
import os
import subprocess
import sys
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402


assert server.feedback_text("这 /home/example/inbox/a.png") == "这"
assert server.feedback_text("مرحباً") == "مرحباً"
assert server.feedback_text("! echo привет") is None
assert server.feedback_text("१२३ ...") is None

with patch.object(server, "local_cli", side_effect=lambda name: f"/mock/{name}" if name == "codex" else None):
    with patch.dict(os.environ, {"GEMINI_API_KEY": " "}):
        assert server.coach_providers() == {"claude": False, "codex": True, "gemini": False}
    with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}):
        assert server.coach_providers() == {"claude": False, "codex": True, "gemini": True}

settings = server.CoachSettings()
korean = "이거 좀 빨리 고쳐줘 please"
english = "Please fix the 로그인 page"
assert server.coach_prompt(settings, korean) == (server.TRANSLATE_PROMPT.replace("{language}", "Korean"), True, False)
assert server.coach_prompt(settings, english) == (server.FEEDBACK_PROMPT.replace("{language}", "Korean"), False, False)

settings = server.CoachSettings(language="Spanish", detail="concise", translate=False)
prompt, translate, detect = server.coach_prompt(settings, "Por favor, corrige este error")
assert not translate and not detect
assert "Spanish speaker" in prompt and "Leave text in other languages as written" in prompt
assert "Keep the details brief" in prompt and "short example sentence" not in prompt

reply = '{"ok": false, "summary": "Please fix this", "errors": [{"type": "article"}], "translated": true}'
claude = subprocess.CompletedProcess([], 0, json.dumps({"result": reply}), "")
with patch.object(server, "local_cli", return_value="/mock/claude"), \
     patch.object(server.subprocess, "run", return_value=claude) as call, \
     patch.dict(os.environ, {"TMUX": "pane", "CLAUDE_CODE_ENTRYPOINT": "chat"}):
    fb = server.run_coach(server.CoachSettings(), korean)
    assert fb == {"ok": True, "summary": "Please fix this", "errors": [], "details": "", "translated": True}
    args = call.call_args.args[0]
    assert "--safe-mode" in args and "--no-session-persistence" in args and "--model=haiku" in args
    assert args[args.index("--tools") + 1] == ""
    assert call.call_args.kwargs["input"] == korean
    assert "TMUX" not in call.call_args.kwargs["env"] and "CLAUDE_CODE_ENTRYPOINT" not in call.call_args.kwargs["env"]
    assert server.run_coach(server.CoachSettings(), english)["translated"] is False

codex = subprocess.CompletedProcess([], 0, reply, "")
with patch.object(server, "local_cli", return_value="/mock/codex"), \
     patch.object(server.subprocess, "run", return_value=codex) as call:
    settings = server.CoachSettings(provider="codex", model="gpt-5.4-mini", language="Spanish")
    message = "Por favor, corrige el archivo \"de prueba\""
    fb = server.run_coach(settings, message)
    assert fb and fb["translated"] and fb["ok"] and not fb["errors"]
    args = call.call_args.args[0]
    flags = {"--ignore-user-config", "--ephemeral", "--skip-git-repo-check", "--no-subagents", "--model=gpt-5.4-mini",
             'web_search="disabled"', 'approval_policy="never"', "features.shell_tool=false"}
    assert args[:2] == ["/mock/codex", "exec"] and flags.issubset(args)
    assert args[args.index("--sandbox") + 1] == "read-only"
    prompt = call.call_args.kwargs["input"]
    assert 'Add the JSON boolean field "translated"' in prompt and "Spanish" in prompt
    assert json.loads(prompt.splitlines()[-1]) == message and message not in args
    codex.returncode = 1
    assert server.run_coach(settings, message) is None

response = {"candidates": [{"content": {"parts": [{"text": "internal reasoning", "thought": True}, {"text": reply}]}}]}
with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}), \
     patch.object(server, "urlopen", return_value=io.BytesIO(json.dumps(response).encode())) as request:
    settings = server.CoachSettings(provider="gemini", translate=False)
    fb = server.run_coach(settings, english)
    assert fb and not fb["translated"] and not fb["ok"] and fb["errors"]
    req = request.call_args.args[0]
    assert req.full_url.endswith("/models/gemini-3.8-flash:generateContent") and "test-key" not in req.full_url
    assert req.get_header("X-goog-api-key") == "test-key"
    payload = json.loads(req.data)
    assert "tools" not in payload and payload["contents"][0]["parts"][0]["text"] == english
    assert "Korean speaker" in payload["systemInstruction"]["parts"][0]["text"]

with patch.dict(os.environ, {"GEMINI_API_KEY": ""}), patch.object(server, "urlopen") as request:
    assert server.run_coach(server.CoachSettings(provider="gemini"), english) is None
    request.assert_not_called()

with patch.object(server, "run_text_model", return_value=json.dumps({"prompt":"원인을 찾아줘"})) as model:
    body = server.RewriteRequest(provider="codex", text="원인 좀")
    assert server.rewrite_prompt(body) == {"prompt":"원인을 찾아줘"}
    assert model.call_args.args[3] == body.text and not model.call_args.args[4].exists()
    for bad in (None, "invalid", *[json.dumps({"prompt":v}) for v in ("", "/help", "!run", "a\x1b[201~")]):
        model.return_value = bad
        try:
            server.rewrite_prompt(body)
        except server.HTTPException as error:
            assert error.status_code == 502
        else:
            raise AssertionError(bad)

print("ok")
