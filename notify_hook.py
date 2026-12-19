#!/usr/bin/env python3
"""Claude Code / Gemini CLI hook -> mobile-cc /api/notify.

Stop, AfterAgent / Notification(permission) -> phone notification + dashboard status;
UserPromptSubmit, PostToolUse, BeforeAgent -> dashboard "running" only (no notification).

Only fires inside tmux. Configured in ~/.claude/settings.json and ~/.gemini/settings.json;
prints nothing and never blocks the agent.
"""
import json
import os
import subprocess
import sys
import urllib.request

PORT = os.environ.get("MOBILE_CC_PORT", "8420")


def last_assistant_text(path: str) -> str:
    try:
        with open(path, "rb") as fh:
            fh.seek(0, 2)
            fh.seek(max(0, fh.tell() - 400_000))
            lines = fh.read().decode("utf-8", "ignore").splitlines()
    except OSError:
        return ""
    for line in reversed(lines):
        try:
            rec = json.loads(line)
        except ValueError:
            continue
        msg = rec.get("message") or {}
        if rec.get("type") != "assistant" or msg.get("role") != "assistant":
            continue
        content = msg.get("content")
        if isinstance(content, str) and content.strip():
            return content.strip()
        for part in reversed(content or []):
            if isinstance(part, dict) and part.get("type") == "text" and part.get("text", "").strip():
                return part["text"].strip()
    return ""


def last_gemini_text(path: str) -> str:
    """Last reply in a Gemini chat file (.jsonl records, or an older single-object .json)."""
    try:
        with open(path, encoding="utf-8", errors="ignore") as fh:
            raw = fh.read()
    except OSError:
        return ""
    try:
        recs = json.loads(raw).get("messages") or [] if path.endswith(".json") else []
    except (ValueError, AttributeError):
        recs = []
    for line in raw.splitlines() if not recs else []:
        try:
            recs.append(json.loads(line))
        except ValueError:
            continue
    for rec in reversed(recs):
        if isinstance(rec, dict) and rec.get("type") == "gemini":
            content = rec.get("content")
            if isinstance(content, list):
                content = "\n".join(p.get("text", "") for p in content if isinstance(p, dict))
            if isinstance(content, str) and content.strip():
                return content.strip()
    return ""


def main() -> None:
    if not os.environ.get("TMUX"):
        return
    try:
        data = json.load(sys.stdin)
    except ValueError:
        data = {}
    event = data.get("hook_event_name", "")
    if event == "Stop":
        if data.get("stop_hook_active"):
            return
        kind = "stop"
        message = data.get("last_assistant_message") or last_assistant_text(data.get("transcript_path", ""))
    elif event == "AfterAgent":  # Gemini CLI
        if data.get("stop_hook_active"):
            return
        kind = "stop"
        message = data.get("prompt_response") or last_gemini_text(data.get("transcript_path", ""))
    elif event == "Notification":
        ntype = data.get("notification_type", "")
        message = data.get("message", "")
        if ntype and ntype not in ("permission_prompt", "ToolPermission"):  # Claude, Gemini
            return
        if not ntype and "permission" not in message.lower():
            return  # e.g. the 60s "waiting for your input" reminder (Stop already covered it)
        kind = "permission"
    elif event == "SessionStart":  # new session or /clear: tells the server the new transcript at once
        kind, message = "idle", ""
    elif event in ("UserPromptSubmit", "PostToolUse", "BeforeAgent"):
        kind, message = "running", ""
    else:
        return
    pane = os.environ.get("TMUX_PANE", "")
    args = ["tmux", "display-message", "-p"] + (["-t", pane] if pane else []) + ["#S"]
    try:
        session = subprocess.run(args, capture_output=True, text=True, timeout=2).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        session = ""
    if not session:
        return
    message = " ".join(str(message).split())[:300]
    body = json.dumps({"session": session, "kind": kind, "message": message,
                       "transcript": data.get("transcript_path", "")}).encode()
    req = urllib.request.Request(f"http://127.0.0.1:{PORT}/api/notify", data=body,
                                 headers={"Content-Type": "application/json"})
    try:
        urllib.request.urlopen(req, timeout=2).read()
    except OSError:
        pass


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
