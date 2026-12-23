#!/usr/bin/env python3
"""Claude Code / Gemini CLI / Antigravity (agy) hook -> Domus /api/notify.

Stop, AfterAgent / Notification(permission) -> phone notification + dashboard status;
UserPromptSubmit, PostToolUse, BeforeAgent -> dashboard "running" only (no notification).

agy: PreInvocation -> "running", Stop -> notification (its hooks.json keys are camelCase).

Only fires inside tmux. Configured in ~/.claude/settings.json, ~/.gemini/settings.json and ~/.gemini/config/hooks.json. Prints nothing, except on
a Claude Stop in a session set to Away, where the server may send Claude back to work (give Stop a 60 s timeout).
"""
import json
import os
import subprocess
import sys
import urllib.request

PORT = os.environ.get("DOMUS_PORT", "8420")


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


def last_agy_text(path: str) -> str:
    """Last model reply in an agy transcript_full.jsonl."""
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
        if rec.get("source") == "MODEL" and rec.get("type") == "PLANNER_RESPONSE" and str(rec.get("content", "")).strip():
            return str(rec["content"]).strip()
    return ""


def main() -> None:
    if not os.environ.get("TMUX"):
        return
    try:
        data = json.load(sys.stdin)
    except ValueError:
        data = {}
    if not isinstance(data, dict):
        data = {}
    if "hookEventName" in data:
        print("{}", flush=True)  # agy parses hook stdout strictly; an empty object changes nothing
    event = data.get("hook_event_name", "")
    prompt, judge = "", False
    if event == "Stop":  # also when a Stop hook continued the turn: the real end must reach the phone
        kind = "stop"
        # not for a `claude -p` that an agent runs in this pane, nor while a background task will wake Claude anyway
        judge = os.environ.get("CLAUDE_CODE_ENTRYPOINT") == "cli" and not data.get("background_tasks")
        message = data.get("last_assistant_message") or last_assistant_text(data.get("transcript_path", ""))
    elif event == "AfterAgent":  # Gemini CLI
        if data.get("stop_hook_active"):
            return
        kind = "stop"
        message = data.get("prompt_response") or last_gemini_text(data.get("transcript_path", ""))
    elif data.get("hookEventName") == "Stop":  # agy
        # Esc in agy ends the loop as USER_CANCELED: the user is at the screen, so no alert
        kind = "idle" if data.get("terminationReason") == "USER_CANCELED" else "stop"
        message = data.get("error") or last_agy_text(data.get("transcriptPath", ""))
    elif data.get("hookEventName") == "PreInvocation":  # agy, before each model call
        kind, message = "running", ""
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
        if event == "UserPromptSubmit":
            prompt = str(data.get("prompt") or "")[:20_000]
            if prompt.startswith("<task-notification>"):  # a background task reporting back, not the user
                prompt = ""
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
    message = " ".join(str(message).split())[:20_000]
    body = json.dumps({"session": session, "kind": kind, "message": message, "prompt": prompt, "judge": judge,
                       "config": os.environ.get("CLAUDE_CONFIG_DIR", ""),
                       "transcript": data.get("transcript_path", "")}).encode()
    req = urllib.request.Request(f"http://127.0.0.1:{PORT}/api/notify", data=body,
                                 headers={"Content-Type": "application/json"})
    try:
        reply = json.loads(urllib.request.urlopen(req, timeout=55 if judge else 2).read())
    except (OSError, ValueError):
        return
    if judge and reply.get("continue"):
        print(json.dumps({"decision": "block", "reason": reply["continue"]}))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
