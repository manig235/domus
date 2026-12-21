"""Exercise the chat-to-report flow with an isolated home and a stub model."""
import json
import os
import sys
import tempfile
import time
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


def wait_for_jobs():
    deadline = time.monotonic() + 6
    while server._fb_busy or server._report_busy:
        assert time.monotonic() < deadline, "Coach worker timeout"
        time.sleep(.01)


def reply(settings, text):
    return {"summary": "One fix", "ok": False, "details": "Corrected",
            "errors": [{"type": "agreement", "wrong": "he go", "right": "he goes", "rule": "Third person."}]}


with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {
    "HOME": tmp, "XDG_CACHE_HOME": tmp + "/cache", "XDG_CONFIG_HOME": tmp + "/config",
}):
    import server

    root = Path(tmp)
    messages = [{"kind": "user", "text": "he go to work"}]
    default = server.CoachSettings()
    inactive = default.model_copy(update={"save": False})
    custom = default.model_copy(update={"directory": "~/Grammar"})
    with patch.object(server, "run_coach", side_effect=reply) as model, patch.object(
        server, "load_coach", return_value=inactive
    ) as config:
        assert server.with_feedback(messages, False) == messages
        assert not model.called
        assert server.with_feedback(messages, True)[0]["fb"]["pending"]
        wait_for_jobs()
        assert model.call_count == 1 and not list(root.rglob("*.jsonl"))
        config.return_value = custom
        for _ in range(3):
            fb = server.with_feedback(messages, True)[0]["fb"]
            assert fb["summary"] == "One fix" and "_reports" not in fb and "errors" not in fb
        wait_for_jobs()
        assert model.call_count == 1
        folder = root / "Grammar"
        record = json.loads((folder / "error-log.jsonl").read_text())
        assert record["text"] == "he go to work" and record["errors"][0]["right"] == "he goes"
        report = next(folder.glob("*.md"))
        log = folder / "error-log.jsonl"
        assert "he goes" in report.read_text()
        assert folder.stat().st_mode & 0o777 == 0o700
        assert report.stat().st_mode & 0o777 == log.stat().st_mode & 0o777 == 0o600
        report.chmod(0o644)
        log.chmod(0o644)
        server.write_report(custom, messages[0]["text"], reply(custom, messages[0]["text"]))
        assert report.stat().st_mode & 0o777 == log.stat().st_mode & 0o777 == 0o600
        assert len(log.read_text().splitlines()) == 1
        config.return_value = custom.model_copy(update={"detail": "concise"})
        assert server.with_feedback(messages, False) == messages
        assert model.call_count == 1
        config.return_value = default
        with patch.object(server, "write_report", side_effect=PermissionError):
            server.with_feedback(messages, True)
            wait_for_jobs()
            assert server.with_feedback(messages, True)[0]["fb"]["reportError"]
        config.side_effect = server.HTTPException(404, "Unknown coach")
        assert server.with_feedback(messages, True, "bad")[0]["fb"]["error"]
        assert model.call_count == 1

    # the shared coach choice: unset until a device reports it, then every device reads it back
    assert server.coach_active() is None and server.api_sessions()["coach"] is None
    saved = server.save_coach(default)["id"]
    assert server.set_coach_active(server.CoachActive(on=True, coach=saved)) == {"on": True, "coach": saved}
    assert server.api_sessions()["coach"] == {"on": True, "coach": saved}
    assert json.loads(server.COACH_ACTIVE.read_text())["coach"] == saved
    try:
        server.set_coach_active(server.CoachActive(on=True, coach="0" * 64))
        raise AssertionError("unknown coach accepted")
    except server.HTTPException as exc:
        assert exc.status_code == 404
print("check_coach_flow: ok")
