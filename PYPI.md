# Domus

Domus is a browser workspace for Claude Code, Codex, Gemini (Antigravity CLI),
and shell sessions. Open projects side by side, choose an account profile per
session, and resume conversations. Sessions run in tmux on your Linux machine
or on a Linux host you connect to over SSH.

## Install the Linux beta

Install tmux, Python 3.11 or later, and [uv](https://docs.astral.sh/uv/).

```sh
uv tool install domus-agents
domus
```

Domus opens your browser. Choose **New shell session** in Setup to try it without
an AI account, or run `domus doctor` to see which tools are available. Keep the
private terminal link printed by Domus to yourself. It grants access to your
terminal while the server is running.

[Documentation and screenshots](https://github.com/manig235/domus)
· [Report an issue](https://github.com/manig235/domus/issues)
