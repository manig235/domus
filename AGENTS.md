# Domus (mobile-cc)

Domus is a FastAPI + xterm.js PWA for starting and attaching to tmux sessions that run Claude Code, Codex and Antigravity. It is used from the user's Android phone (as a WebView APK) and from a Windows desktop app.

**This repo is public.** Never commit:
- the tailnet hostname or IPs
- personal email addresses
- `android/release.keystore`
- `android/server.url`, which is gitignored and the only place the server URL lives

Grep each diff for these before you push.

## How it runs

- **Service:** the systemd user service `mobile-cc`, which runs `.venv/bin/python server.py` from this checkout on 127.0.0.1:8420. It is published over Tailscale with `tailscale serve`.
- **Sessions:** new sessions launch through `cswap run`, because the user switches between several Claude accounts with claude-swap. That is also why Claude Code Remote Control was rejected.
- **Running the tests:**
  - `.cjs` tests need Playwright. Run them with `NODE_PATH=/home/manig/etl-android/desktop/ui/node_modules node tests/<name>.cjs`.
  - Python checks need the Domus venv, either `.venv/bin/python` or `~/.local/share/uv/tools/domus-agents/bin/python`.

## Ship routine

After a change, finish the whole loop without asking. Why: the user once had to ask separately for the push and the APK.

1. If Android code changed, run `android/build.sh`. It copies the APK to `~/shared`.
2. If server or web code changed, run `systemctl --user restart mobile-cc`.
3. Commit and push.

## Windows release

- The version lives only in `WINDOWS_VERSION` in `server.py`; `windows/build.ps1` passes it to Inno Setup. Bump it before a release.
- Build: `gh workflow run windows.yml --ref <branch>`, download the `Domus-Windows` artifact, then `gh release create v<version> --prerelease --target <full sha>` with the exe, ZIP and SHA256SUMS. Point the README download links at the new tag. Copy `Domus-Setup.exe` to `~/shared`.
- Native Windows Domus shows an update notice from the GitHub releases list (not `/releases/latest`: every Windows release is a pre-release).
- **Linux server in the Windows app** (user decision 2026-12-20: one sidebar, both PCs; the PC is the top-level section, folders inside). The local server proxies `/api/linux/*` and `/ws/linux/<name>` to the one URL in `linux-server.json` (app data folder), as a server-side client: no browser Origin/Cookie forwarded, no redirects followed, Linux auth is this PC's Tailscale identity. In the page, Linux sessions are `linux:<name>`, folders `linux:<cwd>`, past items carry `pc: "linux"`; `api()` rewrites `/api/sessions/linux%3A…`. Linux files open over `\\<Windows share>\home`. Linux SSE notifications are not bridged.

## Design and product decisions

- **UI:** follow Wanted Montage (montage.wanted.co.kr/docs/components; token values are in github wanteddev/montage-web, packages/theme). The user named it as the design baseline.
- **Composer:** use the normal composer for replies, and show steering choices only when a message is waiting. Why: the user wants to write without having to work out the agent's current input mode.
- **Project links:** offer VS Code and SumatraPDF for them. Why: the user wants to work on the original file without downloading a second copy.
- **Files view** (`#/f`): it lists `~/shared` and polls it every 2 s, and the phone can upload into it. Why: browsing Samba with Samsung My Files refreshed too slowly. Use this view to move files to the phone.
- **APK:**
  - `android/` is a WebView wrapper with no Gradle. `build.sh` runs javac → d8 → aapt2 → apksigner, with the JDK at `~/.local/jdk`.
  - Keep `release.keystore`, or updates won't install over the old app.
  - When no VPN is up, the APK sends Tailscale's CONNECT_VPN broadcast (foreground only).
- **Notifications:** the user chose in-app APK alerts over Telegram, and wants them only for "response finished" and "waiting for permission". The path is:
  1. Stop and Notification(permission_prompt) hooks in `~/.claude/settings.json` run `notify_hook.py` (tmux only).
  2. The hook sends POST `/api/notify` (loopback only).
  3. The server pushes it on SSE `/api/events`.
  4. `NotifyService` in the APK shows the alert.
- **Choice prompts:** `screen_choices` reads them off the tmux screen and shows them as buttons. These are Claude permission and `AskUserQuestion` prompts, and Codex approvals. Antigravity's `ask_question` layout is not handled yet.

## Chat, terminal and links

- **Composer:** Chat uses one composer on both desktop and phone. Delivery controls appear only when the queue has something to act on.
- **Queues:** startup buffering and the CLI's own queue last for different lengths of time. Replaying a prompt after a handoff can duplicate work.
- **Terminal history:** a fullscreen terminal may have no tmux history. Keep the transcript and the original terminal output distinct.
- **Project links:** a project link belongs to the session's host.
  - A Windows browser that connects to Linux needs a mapping to the home share.
  - A launch on the Windows machine itself belongs to the desktop process.

## Pitfalls

- **Other field wiped (fixed 2026-12-20):** `renderFoot` compared raw `innerHTML`. `esc()`'s `&#39;` never round-trips, so any prompt with an apostrophe re-rendered the choice card on every poll and wiped the Other field mid-typing. Compare serialized forms instead.
- **Dead sockets:** `send()` drops input silently when the WebSocket isn't open, which is common on the phone after sleep. Keep the user's text instead of clearing the box.
- **Taildrop:** it needs sudo, because no operator is set.

## Project folders and Transcript

- A project name is a display label shared by devices on the same host. The folder path remains the stable key for sessions, histories, and Explorer links.
- A browser cannot open Explorer by itself, so clicking a folder copies `\\<share host>\home\<folder>` and also tries the optional `domus-folder` helper. The share host is the sidebar "Windows share" setting (per browser), defaulting to the page host. Why: the user did not want to install an app on every PC, and reaches Samba by Tailscale IP (Windows keys saved logins by server name).
- The Windows browser helper accepts relative folders only. The server and home share belong to local setup, never to the incoming link.
- Transcript is the concise conversation view. Prefer the provider's phase or tool metadata to guessing from prose, because a genuine answer may sound like a progress update.
