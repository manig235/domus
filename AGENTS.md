# Domus

- Chat uses one composer on desktop and phone. Delivery controls appear only for an actionable queue. Startup buffering and the CLI's own queue have different lifetimes. Replaying a prompt after handoff can duplicate work.
- A fullscreen terminal may have no tmux history. Preserve the distinction between a transcript and the original terminal output.
- A project link belongs to the session host. A Windows browser connecting to Linux needs a home share mapping, while a Windows-local launch belongs to the desktop process.
