"""Profile lifecycle and tmux launch commands: .venv/bin/python tests/check_profiles.py."""

import shlex
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402


class Profiles(unittest.TestCase):
    def setUp(self):
        temp = self.enterContext(tempfile.TemporaryDirectory(prefix="domus data "))
        self.root = Path(temp)
        self.enterContext(patch.object(server, "PROFILE_ROOT", self.root / "profiles"))
        self.tmux = self.enterContext(patch.object(server, "tmux"))
        self.enterContext(patch.object(server, "session_exists", return_value=False))
        self.enterContext(patch.object(server, "remember_transcript"))
        self.enterContext(patch.object(server, "agent_executable", side_effect=lambda agent: f"/bin/{agent}"))
        self.claude = [{"number": 2, "label": "Existing"}]
        self.enterContext(patch.object(server, "cswap_accounts", return_value=self.claude))
        self.codex = self.create("codex", " Codex work  ")
        self.gemini = self.create("gemini", "Gemini work")

    def create(self, agent, label):
        return server.api_profile_create(server.NewProfile(agent=agent, label=label))

    def test_fresh_workspace(self):
        with patch.object(server, "HOME", self.root), patch.object(server, "WINDOWS", False):
            body = server.NewSession(name="demo", account="shell", auto_folder=True)
            server.api_create(body)
            first = self.root / "Domus" / "demo"
            self.assertIn(str(first), self.tmux.call_args.args)
            (first / "keep").write_text("original")
            server.api_create(body)
            second = first.with_name("demo-2")
            self.assertIn(str(second), self.tmux.call_args.args)
            self.assertEqual(list(second.iterdir()), [])
            self.assertEqual((first / "keep").read_text(), "original")
            with self.assertRaises(server.HTTPException):
                server.api_create(server.NewSession(name="../escape", account="shell", auto_folder=True))

    def test_debate(self):
        def start(**kw):
            return server.api_create(server.NewSession(**{"name": "d", "account": "debate", "question": "a; $(b) 'c'?", **kw}))
        with patch.object(server, "HOME", self.root):
            self.assertEqual(start(auto_folder=True), {"name": "d", "debaters": ["d-main", "d-claude", "d-codex", "d-gemini"]})
            args = self.tmux.call_args.args
            self.assertIn(str(self.root / "Domus" / "debates"), args)
            script = shlex.split(args[10].split(" || ")[0])
            self.assertEqual(script[1:], [str(server.DEBATE), "--name", "d", "--", "a; $(b) 'c'?"])
            start(auto_folder=True, question=" ")  # typed to Main later
            self.assertEqual(shlex.split(self.tmux.call_args.args[10].split(" || ")[0])[1:], [str(server.DEBATE), "--name", "d"])
            start(auto_folder=True)  # the same folder again, so it is trusted only once
            self.assertIn(str(self.root / "Domus" / "debates"), self.tmux.call_args.args)
            self.tmux.reset_mock()
            for bad in ({"name": "x" * 34}, {"dir": "~/missing"}, {"dir": "/etc"}):
                with self.assertRaises(server.HTTPException, msg=bad):
                    start(**bad)
            with patch.object(server, "session_exists", side_effect=lambda n: n == "d-codex"), self.assertRaises(server.HTTPException):
                start(auto_folder=True)
            with patch.object(server, "WINDOWS", True), self.assertRaises(server.HTTPException):
                start(auto_folder=True)
            self.tmux.assert_not_called()

    def test_fable_keeps_its_own_login(self):
        token = self.root / "fable token"
        body = {"name": "f", "dir": str(self.root), "model": "fable"}
        with patch.object(server, "FABLE_TOKEN", token):
            self.claude[:] = [{"number": 2, "active": True}, {"number": 1, "fable": True}]
            server.api_create(server.NewSession(**body))  # no token: the account that has Fable, never the other one
            self.assertIn(" run 1 -- --model fable; ", self.tmux.call_args.args[10])
            self.assertNotIn("@pinned", self.tmux.call_args.args)
            token.write_text("sk-test\n")
            server.api_create(server.NewSession(**body))
            args = self.tmux.call_args.args
            self.assertTrue(args[10].startswith(f"CLAUDE_CODE_OAUTH_TOKEN=\"$(cat '{token}')\" /bin/claude --model fable; "), args[10])
            self.assertEqual(args[-2:], ("@pinned", "1"))
            shown = subprocess.run(["sh", "-c", args[10].split("/bin/claude")[0] + "printenv CLAUDE_CODE_OAUTH_TOKEN"],
                                   capture_output=True, text=True)
            self.assertEqual(shown.stdout, "sk-test\n")
            server.api_create(server.NewSession(**{**body, "account": "2"}))  # an account the user picked wins
            self.assertIn(" run 2 -- --model fable; ", self.tmux.call_args.args[10])
            server.api_create(server.NewSession(**{**body, "model": "opus"}))
            self.assertNotIn("OAUTH", self.tmux.call_args.args[10])
            self.assertNotIn("@pinned", self.tmux.call_args.args)

    def test_running_session_switches_to_fable_only_when_pinned(self):
        with patch.object(server, "list_sessions", return_value=[{"name": "s", "agent": "claude"}]), \
                patch.object(server, "fable_token", return_value="T=1 "), patch.object(server, "claude_model") as switch, patch.object(server, "run") as run:
            run.return_value.stdout = ""
            with self.assertRaises(server.HTTPException):
                server.api_set_model("s", server.SetModel(model="fable"))
            switch.assert_not_called()
            run.return_value.stdout = "1\n"
            server.api_set_model("s", server.SetModel(model="fable"))
            switch.assert_called_once_with("s", "fable")

    def test_crud_retains_credentials_and_resolves_metadata(self):
        self.assertEqual(server.api_profiles(), {"profiles": [self.codex, self.gemini], "claude": self.claude, "debate": True})
        self.assertEqual(self.codex["label"], "Codex work")
        pid = self.codex["id"]
        cfg = server.profile_home(pid)
        self.assertEqual(cfg.stat().st_mode & 0o777, 0o700)
        auth = cfg / "auth.json"
        auth.write_text("test placeholder")

        edited = server.api_profile_rename(pid, server.ProfileLabel(label="New name"))
        self.assertEqual(edited, {**self.codex, "label": "New name"})
        self.assertEqual(server.api_profile_delete(pid), {"id": pid})
        self.assertEqual(server.api_profiles()["profiles"], [self.gemini])
        self.assertIn(edited, server.list_profiles(include_hidden=True))
        self.assertEqual(auth.read_text(), "test placeholder")
        with self.assertRaises(server.HTTPException) as missing:
            server.api_profile_login(pid)
        self.assertEqual(missing.exception.status_code, 404)

    def test_invalid_profiles_rejected(self):
        for agent, label in [("claude", "personal"), ("codex", "\t "), ("gemini", "bad\nname")]:
            with self.assertRaises(server.HTTPException) as error:
                self.create(agent, label)
            self.assertEqual(error.exception.status_code, 400)
        with self.assertRaises(server.HTTPException) as invalid:
            server.api_profile_login("../../outside")
        self.assertEqual(invalid.exception.status_code, 404)
        with self.assertRaises(server.HTTPException) as mismatch:
            server.api_create(server.NewSession(name="wrong", dir=str(self.root), account="gemini",
                                                profile=self.codex["id"]))
        self.assertEqual(mismatch.exception.status_code, 400)
        self.tmux.assert_not_called()

    def test_login_and_session_use_the_same_isolated_cli_home(self):
        for profile, flag in [(self.codex, "--device-auth"), (self.gemini, "--no-browser")]:
            agent, pid = profile["agent"], profile["id"]
            login = server.api_profile_login(pid)
            login_args = self.tmux.call_args.args
            self.assertEqual(login_args[3], login["name"])
            self.assertEqual(login_args[-8:-6], ("@agent", "shell"))
            self.assertEqual(login_args[-2:], ("@profile", pid))
            login_cli = shlex.split(login_args[10].split("; ", 1)[0])
            self.assertEqual(login_cli[-2:], ["login", flag])

            server.api_create(server.NewSession(name="work", dir=str(self.root), account=agent,
                                                profile=pid, model=server.MODELS[agent][0], effort="high"))
            args = self.tmux.call_args.args
            cli = shlex.split(args[10].split("; ", 1)[0])
            self.assertEqual(cli[:len(login_cli) - 2], login_cli[:-2])
            self.assertIn("@profile", args)
            if agent == "codex":
                self.assertIn(f"CODEX_HOME={server.profile_home(pid)}", cli)
                self.assertIn("OPENAI_API_KEY", cli)
                self.assertIn('cli_auth_credentials_store="file"', cli)
            else:
                self.assertIn(f"HOME={server.profile_home(pid)}", cli)
                self.assertIn("GOOGLE_APPLICATION_CREDENTIALS", cli)
                self.assertIn("--no-server", cli)

            server.api_create(server.NewSession(name="default", dir=str(self.root), account=agent))
            default_args = self.tmux.call_args.args
            self.assertEqual(shlex.split(default_args[10].split("; ", 1)[0]), [f"/bin/{agent}"] + (["--no-alt-screen"] if agent == "codex" else []))
            self.assertNotIn("@profile", default_args)

    def test_session_listing_uses_current_profile_label(self):
        pid = self.codex["id"]
        server.api_profile_rename(pid, server.ProfileLabel(label="Renamed"))
        server.api_profile_delete(pid)
        line = "\t".join(["work", "1", "0", "2", "1", str(self.root), "codex", "codex", "", "", pid, "", "", "d", "0"])
        with patch.object(server, "run", return_value=subprocess.CompletedProcess([], 0, line + "\n")):
            pane, = server.list_sessions()
        self.assertEqual((pane["profile"], pane["profileLabel"], pane["debate"]), (pid, "Renamed", "d"))

    def test_resume_uses_recorded_profile_and_resolves_explicit_default(self):
        sid = "29858b4c-4420-4ae4-bf34-5547550198de"
        pid = self.codex["id"]
        recorded = {"id": sid, "agent": "codex", "cwd": str(self.root), "profile": pid, "file": "work.jsonl"}
        default = {**recorded, "profile": "", "file": "default.jsonl"}
        with patch.object(server, "history_index", return_value=[recorded, default]):
            server.api_create(server.NewSession(name="resume-work", resume=sid))
            args = self.tmux.call_args.args
            self.assertIn(f"CODEX_HOME={server.profile_home(pid)}", shlex.split(args[10].split("; ", 1)[0]))
            self.assertIn(f" resume {sid}", args[10])
            server.remember_transcript.assert_called_with("resume-work", "work.jsonl")

            server.api_create(server.NewSession(name="resume-default", resume=sid, profile=""))
            args = self.tmux.call_args.args
            self.assertEqual(shlex.split(args[10].split("; ", 1)[0]), ["/bin/codex", "--no-alt-screen", "resume", sid])
            server.remember_transcript.assert_called_with("resume-default", "default.jsonl")


if __name__ == "__main__":
    unittest.main()
