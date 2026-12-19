"""Plain asserts for the English-feedback filter and reply parser: .venv/bin/python tests/check_feedback.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402

ft = server.feedback_text
assert ft("Go ahead") == "Go ahead"
assert ft("이거 좀 빨리 고쳐줘 please") == "이거 좀 빨리 고쳐줘 please"  # mostly Hangul: translated
assert server.is_korean("이거 좀 빨리 고쳐줘 please") and not server.is_korean("fix the bug in 로그인 page please")
assert ft("ㅋㅋ") == "ㅋㅋ"
assert ft("fix the bug in 로그인 page please") == "fix the bug in 로그인 page please"  # mostly English
assert ft("/home/example/inbox/a.png ~/inbox/b.png") is None  # attachments only
assert ft("look at this /home/example/inbox/a.png") == "look at this"
assert ft("! ls -la") is None and ft("123 ...") is None and ft("") is None

pf = server.parse_feedback
good = '{"ok": false, "summary": "1 fix: article", "details": "**a apple** → **an apple**", ' \
       '"errors": [{"type": "article", "wrong": "a apple", "right": "an apple", "rule": "vowel sound"}]}'
r = pf(good)
assert r["ok"] is False and r["summary"] == "1 fix: article" and r["errors"][0]["right"] == "an apple", r
assert pf("```json\n" + good + "\n```") == r  # fenced
assert pf('{"ok": true, "summary": "Looks good", "details": "", "errors": []}')["ok"] is True
assert pf('{"ok": true, "summary": "x", "errors": [{"type": "tense"}]}')["ok"] is False  # errors win over ok
assert pf("not json") is None and pf('{"ok": true}') is None and pf("[1, 2]") is None and pf("{broken") is None
assert pf('{"summary": "s", "errors": "nope", "details": 5}') == {"ok": True, "summary": "s", "details": "", "errors": []}


def check_coach_storage():
    import datetime
    import json
    from concurrent.futures import ThreadPoolExecutor
    from tempfile import TemporaryDirectory
    from unittest.mock import patch

    from fastapi import HTTPException
    from pydantic import ValidationError

    with TemporaryDirectory() as tmp:
        base = Path(tmp)
        home = base / "home"
        home.mkdir()
        config = base / "config"
        with patch.object(server, "HOME", home), patch.dict("os.environ", {"XDG_CONFIG_HOME": str(config)}):
            defaults = server.load_coach("")
            assert defaults.model == "haiku" and defaults.directory == "~/EnglishStudy"
            assert server.CoachSettings(model=" ").model == "haiku"
            assert server.CoachSettings(provider="codex").model == ""
            settings = server.CoachSettings(provider="gemini", model="gemini-2.5-flash", language="한국어",
                                            directory=str(home / "Coach Reports"))
            saved = server.save_coach(settings)
            assert saved == server.save_coach(settings)
            assert server.load_coach(saved["id"]) == settings
            assert server.save_coach(settings.model_copy(update={"detail": "concise"}))["id"] != saved["id"]
            config_file = config / "domus" / "coaches" / f"{saved['id']}.json"
            assert config_file.stat().st_mode & 0o777 == 0o600
            for coach in ("f" * 64, "../bad"):
                try:
                    server.load_coach(coach)
                except HTTPException as exc:
                    assert exc.status_code == 404
                else:
                    raise AssertionError(f"Loaded unknown coach {coach}")
            for bad in ({"provider": "unknown"}, {"model": "--unsafe"}, {"language": " "},
                        {"detail": "unknown"}, {"save": "false"}, {"directory": "~/a/../b"},
                        {"directory": str(base / "elsewhere")}):
                try:
                    server.CoachSettings(**bad)
                except ValidationError:
                    pass
                else:
                    raise AssertionError(f"Accepted invalid coach settings {bad}")

            folder = home / "Coach Reports"
            server.write_report(settings.model_copy(update={"save": False}), "a apple", r)
            server.write_report(settings, "an apple", {"errors": []})
            server.write_report(settings, "사과", {**r, "translated": True})
            assert not folder.exists()
            folder.symlink_to(config, target_is_directory=True)
            assert server.load_coach(saved["id"]) == settings
            try:
                server.save_coach(settings)
            except HTTPException as exc:
                assert exc.status_code == 422
            else:
                raise AssertionError("Accepted a report directory outside the home directory")
            folder.unlink()

            with ThreadPoolExecutor(max_workers=4) as pool:
                list(pool.map(lambda original: server.write_report(settings, original, r),
                              ["a apple", "a apple", "Get a apple", "Use a apple"]))
            log = folder / "error-log.jsonl"
            day = datetime.date.today().isoformat()
            md = folder / f"{day}.md"
            entries = [json.loads(line) for line in log.read_text(encoding="utf-8").splitlines()]
            assert {entry["text"] for entry in entries} == {"a apple", "Get a apple", "Use a apple"}
            assert len(entries) == 3
            assert all(entry == {"date": day, "text": entry["text"], "errors": r["errors"]} for entry in entries)
            contents = md.read_text(encoding="utf-8")
            assert contents.count("a apple → an apple") == 3
            server.write_report(settings, "a apple", r)
            assert md.read_text(encoding="utf-8") == contents

            md.unlink()
            md.symlink_to(config_file)
            try:
                server.write_report(settings, "Another a apple", r)
            except OSError:
                pass
            else:
                raise AssertionError("Wrote through a symlink report file")
            assert server.load_coach(saved["id"]) == settings
            assert len(log.read_text(encoding="utf-8").splitlines()) == 3
            md.unlink()
            server.write_report(settings, "a apple", r)
            assert "a apple → an apple" in md.read_text(encoding="utf-8")
            assert len(log.read_text(encoding="utf-8").splitlines()) == 3


check_coach_storage()
print("ok")
