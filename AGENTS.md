# Domus

Domus is a FastAPI + xterm.js PWA for starting and attaching to tmux sessions that run Claude Code, Codex and Antigravity. It is used from the user's Android phone (as a WebView APK) and from a Windows desktop app.

**This repo is public.** Never commit:
- the tailnet hostname or IPs
- personal email addresses
- `android/release.keystore`
- `android/server.url`, which is gitignored and the only place the server URL lives

Grep each diff for these before you push.

## How it runs

- **Service:** the systemd user service `domus`, which runs `.venv/bin/python server.py` from this checkout on 127.0.0.1:8420. It is published over Tailscale with `tailscale serve`.
- **Sessions:** new sessions launch through `cswap run`, because the user switches between several Claude accounts with claude-swap. That is also why Claude Code Remote Control was rejected.
- **Running the tests:**
  - `.cjs` tests need Playwright. Run them with `NODE_PATH=/home/manig/10_Projects/etl-android/desktop/ui/node_modules node tests/<name>.cjs`.
  - Python checks need the Domus venv, either `.venv/bin/python` or `~/.local/share/uv/tools/domus-agents/bin/python`.

## Ship routine

After a change, finish the whole loop without asking. Why: the user once had to ask separately for the push and the APK.

1. If Android code changed, run `DOMUS_SHARED=~/00_Inbox android/build.sh`. It copies the APK to `~/00_Inbox`.
2. If server or web code changed, run `systemctl --user restart domus`.
3. Commit and push.

## Windows release

- The version lives only in `WINDOWS_VERSION` in `server.py`; `windows/build.ps1` passes it to Inno Setup. Bump it before a release.
- Build: `gh workflow run windows.yml --ref <branch>`, download the `Domus-Windows` artifact, then `gh release create v<version> --prerelease --target <full sha>` with the exe, ZIP and SHA256SUMS. Point the README download links at the new tag. Copy `Domus-Setup.exe` to `~/00_Inbox`.
- Native Windows Domus shows an update notice from the GitHub releases list (not `/releases/latest`: every Windows release is a pre-release).
- **Linux server in the Windows app** (user decision 2026-12-20: one sidebar, both PCs; the PC is the top-level section, folders inside). The local server proxies `/api/linux/*` and `/ws/linux/<name>` to the server in `linux-server.json` (app data folder), as a server-side client: no browser Origin/Cookie forwarded, no redirects followed. In the page, Linux sessions are `linux:<name>`, folders `linux:<cwd>`, past items carry `pc: "linux"`; `api()` rewrites `/api/sessions/linux%3A…`. Linux files open over `\\<Windows share>\home`. Linux SSE notifications are not bridged. Language Coach runs only on Linux (`/api/coach` refuses on Windows), so in the Windows app it applies to Linux sessions and its settings go to `/api/linux/coach`; local sessions get none. The coach on/off and settings id are kept on the Linux server (`coach-active.json`, `coach` in `/api/sessions`), and every device follows them (user decision 2026-12-21: per-device coach settings were unintuitive). The first device to report sets them, so existing phones keep their choice.
- **SSH to the Linux server** (user decision 2026-12-20: typing `https://<host>.ts.net` was unintuitive; connect like VS Code Remote-SSH). `linux-server.json` holds `{"ssh": "user@host[:port]"}` (or a legacy `{"url"}`). `Tunnel` in `server.py` runs `ssh.exe -N -L 127.0.0.1:<free port>:127.0.0.1:8420` with BatchMode, restarts with backoff, and stops retrying on "Permission denied" (state `key`, the sidebar's **Set up key**: ssh-keygen + one visible ssh console that appends the key). Linux needs no change: tunneled requests arrive on its loopback with a `127.0.0.1:<port>` Host and no proxy headers, which `authorized()` already admits as local, so the SSH login is the authentication. Keep the proxy from adding `X-Forwarded-*`/`Tailscale-*` headers or a non-loopback Host, or Linux will refuse it. Pitfall: the tunnel's local port is reachable by other Windows users on the same PC (same as Remote-SSH).
- **Windows share host is automatic**: the Linux server reports `shareHost` (its `tailscale ip -4`, cached 10 min) in `/api/sessions`. Order in the page: the manual "Windows share" override, then the Linux server's report, then the page host. Why: the user's SMB only works as `\\<tailscale IPv4>\home`, and typing the IP was a chore.
- **Standalone window** (user decision 2026-12-20: own window instead of a browser tab). `windows/desktop.py` opens the local URL in pywebview (WebView2 via pythonnet; no Electron, so the size barely changes). A JS shim sends off-site links to the system browser and `window.open` (popped-out panes, "View in browser") to another pywebview window, which shares the sign-in cookie. Closing the main window quits (asks while local sessions run). `private_mode=False` with storage in `%LOCALAPPDATA%\Domus\WebView2`, or localStorage settings are lost each start. "Open in browser" is a Settings row shown only in that window. `--self-test` stays headless (imports the winforms backend to catch packaging errors). Unverified: whether WebView2 shows web Notifications (pywebview handles no notification events).

## Design and product decisions

- **Settings** (user decision 2026-12-26): all sidebar settings live in the Settings dialog because the sidebar menu was too long.
- **UI:** follow Wanted Montage (montage.wanted.co.kr/docs/components; token values are in github wanteddev/montage-web, packages/theme). The user named it as the design baseline.
- **Korean UI** (user request 2026-12-25): `static/i18n.js` maps each English source string to Korean, and the default follows the device language. New UI strings go through `t()` and need a Korean entry there; `tests/check_i18n.cjs` fails without one. Translate whole sentences with `{name}` placeholders. Never translate user data, text sent to agents or stored values, and don't name a local `t` in a function that shows text.
- **My folders** (user decisions 2026-12-25 and 2027-01-02, off by default): per device, the list can show only the folders ticked in "Choose folders" at its top. Only the user picks them, as in a VS Code workspace; sending a message no longer adds one, but starting a session in a folder does, or the new session would be hidden. A hidden session that needs approval puts a dot on "Show all", which must not move the list. It only tidies the list (localStorage). It is not access control: Domus admits one Tailscale login and runs everything as one Linux user. Real separation needs a Linux account and a Domus per person.
- **Portrait monitor** (user request 2027-01-02): 2 and 3 panes stack top to bottom when the window is taller than wide; 2×2 stays.
- **Fable and accounts** (user decision 2026-12-30): with Auto, a Fable session runs plain `claude` with the token in `~/.secrets/claude-fable-token` (`claude setup-token`) if it exists, and otherwise `cswap run N` on the account that reports a Fable limit. A missing token must not block the session, and the account row stays visible with Fable (the user objected to both). Without the token an automatic switch can still move the session, because `cswap run N` uses the shared default login when N is the active account. With the token, a running session that lacks it (tmux option `@pinned` unset) can't change to Fable from Domus.
- **Composer:** use the normal composer for replies, and show steering choices only when a message is waiting. Why: the user wants to write without having to work out the agent's current input mode.
- **Project links:** offer VS Code and SumatraPDF for them. Why: the user wants to work on the original file without downloading a second copy.
- **Clicks open on the PC that clicked** (user decision 2026-12-29): on Windows a click on a chat link opens the file in its default app, or a folder in File Explorer; the menu with VS Code and SumatraPDF moved to right-click.
  - A web page can't launch anything itself, so for a browser the Linux server finds the PC from the verified Tailscale address and runs `pc <PC> launch \\<share>\home\…`. The Windows app launches it locally.
  - Only document types in `OPENABLE` open. Everything else is only selected in Explorer, because an agent writes the links and opening a script would run it.
- **Files view** (`#/f`): it lists `DOMUS_SHARED` (default `~/shared`; `~/00_Inbox` on this server, set in a systemd drop-in) and polls it every 2 s, and the phone can upload into it. Why: browsing Samba with Samsung My Files refreshed too slowly. Use this view to move files to the phone.
- **APK:**
  - `android/` is a WebView wrapper with no Gradle. `build.sh` runs javac → d8 → aapt2 → apksigner, with the JDK at `~/.local/jdk`.
  - Keep `release.keystore`, or updates won't install over the old app.
  - When no VPN is up, the APK sends Tailscale's CONNECT_VPN broadcast (foreground only).
- **iPad** (user request 2026-12-27): no native app (that needs a Mac and a paid Apple account); the Home Screen web app uses the desktop panes with touch additions, all behind `iPad` in `app.js` and `body.ipad` in `app.css`. Below 700px (Split View) it falls back to the phone UI.
  - iPadOS reports itself as a Mac, so it is detected by touch points. Android tablets keep the phone UI.
  - Enter sends only while no soft keyboard shows (`body.kb`), because then a hardware keyboard is in use.
  - No alerts while the app is closed: iOS needs Web Push for that, which is not built.
  - Playwright can't show the iOS keyboard, so check keyboard changes on a real iPad.
- **Notifications:** the user chose in-app APK alerts over Telegram, and wants them only for "response finished" and "waiting for permission". The path is:
  1. Stop and Notification(permission_prompt) hooks in `~/.claude/settings.json` run `notify_hook.py` (tmux only).
  2. The hook sends POST `/api/notify` (loopback only).
  3. The server pushes it on SSE `/api/events`.
  4. `NotifyService` in the APK shows the alert.
- **Away** (user decision 2026-12-22, off by default, per session, Claude on Linux only): when Claude stops, a small model decides whether the user would only say "go ahead" and sends it back to work, at most 5 times per user message.
  - It never counts as the user's approval: payments, deleting, sending, credentials and publishing still wait for the user.
  - One hook judges first and alerts second. A separate Stop hook would run in parallel, so the phone would get "done" for a turn that goes on. The Stop hook needs a 60 s timeout in `~/.claude/settings.json`.
  - The judge reads `~/AGENTS.md` and the project's `AGENTS.md`, so a rule like "push without asking" there makes it continue more often.
  - On 60 past stops where the user answered "go", it continued 8. Most of the rest were push, release or delete questions.
  - Each judgment (go or stop, its reason, the end of the agent's message) and the user's next message are appended to `decisions.jsonl` beside `idle-days.json`. Why: it shows which questions the user always answers "go" to, and those belong in that project's `AGENTS.md` as allowed without asking.
  - Sessions with Away off are judged too, for that log only (user decision 2027-01-03: no session had Away on, so the log stayed empty). That judgment runs after the alert, never continues the work, is marked `shadow`, and costs one small-model call per stop. Debate sessions are skipped.
- **Running includes subagents** (user decision 2026-12-24): a Claude or Codex session whose own turn ended shows Running while a subagent it started still works (`shown_status`). `_status` keeps what the agent reported.
- **"Done" waits for subagents** (user decision 2026-12-24): the alert is held while they work, then the agent's next stop alerts. If they end or stall without waking the agent, `release_held` sends it after about 30 s. Known cost: a question the agent asked meanwhile alerts late too. Approval alerts are never held.
- **Missed alerts** (user decision 2026-12-22): an alert is sent once more after 10 minutes unless the user looked at the session (`/seen`) or answered. On desktop only input counts as looking, because the window can stay open with nobody there.
- **Prompt cache note** (user decision 2026-12-24): while the composer has focus, a line above it says whether Claude's cache is warm (minutes left) or cold (tokens the next message re-reads). `cacheUntil` is the last request plus the lifetime its log records (1 h or 5 min). In this machine's logs that matched: 2008 of 2013 follow-ups within an hour were warm, 0 of 38 later ones. Codex and agy log no lifetime, so theirs is a guess from the time since the last request (user decision 2026-12-25): "likely warm" within 1 h, nothing for 1–3 h, "likely cold" after 3 h. In this machine's logs, gaps of 10–60 min were warm in 65 of 70 (Codex) and 8 of 8 (agy), 1–3 h in 5 of 9 and 1 of 1, longer ones in 1 of 12 and 0 of 3. A change of account, model or `/compact` can make it cold early, which the note can't see.
- **Debate** (user decision 2026-12-28): `debate "<question>"` (`debate.py`, linked in `~/.local/bin`) makes Claude, Codex and Antigravity debate in ordinary sessions in the current folder, and saves the result to the Files view. When the user asks for a debate, run it in the background from the project's folder.
  - A script carries the replies word for word. A fourth session, Main (a neutral Claude), decides after each round: continue (5 rounds at most), ask the user, or finish with the verdict (user decision 2026-12-29: it judges by itself and asks only when the answer depends on the user). No debater moderates. A merged one-thread screen was left out until debates prove useful.
  - The sessions have the tmux option `@quiet` meanwhile: finished turns raise no alert, permission prompts still do. The verdict is the one "done" alert. The option `@debate` (the debate's name) stays: it groups the sessions in the lists and keeps the Language Coach off, because the script wrote the messages.
  - The New session form starts one too (user decision 2026-12-29): account `debate` runs the script in a session of its own, which closes at the end and stays open on an error. Ending it stops the debate. Without a project folder, all debates share `~/Domus/debates`, because the CLIs ask to trust every new folder.
  - The form has no question field: the user types the question to Main (user decision 2026-12-30). Main gets its role through `--append-system-prompt`, asks first if something essential is missing, and starts the debaters with `NEXT: START`. If Main is closed before that, the script ends the unused debaters. `question` stays in the API for `debate "<question>"` and for older Windows apps.
  - The chat shows the script's messages only as "Round n" (user decision 2026-12-30: messages from other sessions are clutter). They are still needed, because the agents can't see each other's sessions. `DEBATE_PROMPT` in `app.js` recognizes them by how the prompts in `debate.py` start, so change both together; `check_debate_ui.cjs` compares them.
  - Nobody changes files while the debate runs, because three agents in one folder would overwrite each other. After the verdict, a session does what the user asks it directly, edits included (user complaint 2027-01-02: the ban had no end, so Main refused to edit afterwards).
  - The PyPI package has no `debate.py`, because it lacks the status hooks the script waits for. `/api/profiles` reports `debate`, and the form hides the option without it.
  - Pitfall (2026-12-29): a `domus` restart once killed a running debate. The script now waits up to 3 min for Domus (a restart takes up to 90 s while a page is open), and judges "done" from a still screen because the restart forgets the status.
  - Antigravity asks to trust each new folder. The script alerts and waits; it never answers that prompt itself.
- **Reopening after a reboot** (user decision 2027-01-02): a reboot ends tmux, so Domus saves the open sessions every 30 s (`open-sessions.json`) and, when the boot id has changed, reopens those used in the last 3 days with the same name and conversation. Not all of them: about 57 Claude sessions were probably open before that reboot, and the server had stalled. Shells are not reopened, nor sessions Domus didn't create (no `@agent`), because their own service starts them. The list is not saved while systemd is shutting down, because the sessions end one by one.
- **Unused sessions end by themselves** (user decision 2027-01-02: old sessions piled up; 3 days by default, "End unused sessions" in Settings, one value for every device in `idle-days.json`). Unused means no new conversation entry. For Claude that is the last entry's own timestamp, not the file time or tmux activity: Claude Code touches idle transcripts and redraws its status line. Never ended: attached, running, waiting for approval, a debate in progress, or a shell with a program in front. The conversation stays in the history.
- **Lists keep still** (user decision 2027-01-02): folders and the sessions in them are sorted by recency only when the page starts (`keepPlace` in `app.js`); while it is open a row keeps its place and a new one joins the top. Why: the list re-sorted itself on every activity, so things were never where the user remembered them, and re-sorting when the app is reopened was enough for them. Dragged folders keep their saved order as before.
- **Copy buttons in chat** (user request 2027-01-02): one under each message (copies the Markdown source) and one in each code block (its code only).
- **Choice prompts:** `screen_choices` reads them off the tmux screen and shows them as buttons. These are Claude permission and `AskUserQuestion` prompts, and Codex approvals. Antigravity's `ask_question` layout is not handled yet.

## Chat, terminal and links

- **Composer:** Chat uses one composer on both desktop and phone. Delivery controls appear only when the queue has something to act on.
- **Queues:** startup buffering and the CLI's own queue last for different lengths of time. Replaying a prompt after a handoff can duplicate work.
- **Terminal history:** a fullscreen terminal may have no tmux history. Keep the transcript and the original terminal output distinct.
- **Project links:** a project link belongs to the session's host.
  - A Windows browser that connects to Linux needs a mapping to the home share.
  - A launch on the Windows machine itself belongs to the desktop process.

## Pitfalls

- **agy status:** agy reports through `~/.gemini/config/hooks.json` (PreInvocation → running, Stop → done), not `~/.gemini/settings.json`. Its hook stdout is parsed strictly as protojson, so `notify_hook.py` prints `{}` for agy events. There is no agy event for a permission wait.
- **`{"opened": true}` is not proof (2026-12-29):** Windows opens a background process's window behind the others, so check the PC's screen. `pc-helper.ps1` raises the new window. The Explorer route also once sat on the wrong function, so clicks succeeded and did nothing.
- **Which chat belongs to a Codex terminal (2026-12-30):** a Codex with its own engine holds its rollout, its subagents' rollouts and a `thread-writer-locks/<thread>.lock` (from the start, before the rollout exists). A Codex attached to the shared `app-server` daemon holds none of these; the daemon does. So "holds no rollout" doesn't mean "no conversation". Two attached sessions in one folder still can't be told apart.
- **Agent PC:** one choice shared by every session on the Linux server; the server only calls the `pc` CLI (`~/agent-memory/tools/pc`), which owns the state. Keep PC probes out of the session polling loop: they can take seconds.
- **Math in chat:** `md()` typesets `\[..\]`, `$$..$$`, `\(..\)` and `$..$` with vendored KaTeX (`static/vendor/katex`, woff2 only) behind `\u0001n\u0001` tokens. A lone `$..$` must look like TeX (`\ ^ _ { =`) or be ≤3 chars, so `$HOME and $PATH` and prices stay text.
- **Tear-off:** a sidebar session or stack item dragged out of the window and dropped on nothing opens in a popped-out window (`dragend` with `dropEffect` none and screen coordinates outside the window). Panes themselves are not drag sources.

- **Windows build folder (fixed 2026-12-20):** never stage the package in `build/domus`. PyInstaller works in `build/Domus`, which is the same folder on case-insensitive Windows, and `--clean` wiped the code. The frozen app then showed an import-error dialog that hung CI. `build.ps1` uses `src-build/`.

- **Other field wiped (fixed 2026-12-20):** `renderFoot` compared raw `innerHTML`. `esc()`'s `&#39;` never round-trips, so any prompt with an apostrophe re-rendered the choice card on every poll and wiped the Other field mid-typing. Compare serialized forms instead.
- **Coach settings files:** never edit `~/.config/domus/coaches/<id>.json` by hand, for example when moving the report folder. The name is the SHA-256 of the content, so an edited file is rejected with a 500 and feedback stops. Change the folder in the Language Coach dialog.
- **Dead sockets:** `send()` drops input silently when the WebSocket isn't open, which is common on the phone after sleep. Keep the user's text instead of clearing the box.
- **Old page on the phone (2026-12-30):** the APK keeps its page open for days, so web changes never reached it and the user had no Debate option. `/api/sessions` now reports `web` (newest static file time), and the phone reloads from an idle home screen when it changes (`reloadIfStale`). Desktop pages still need a manual reload.
- **Android Back (2026-12-31):** the APK asks the page first (`domusBack` in `app.js`), which closes the top dialog, sheet, sub-view or session and returns whether it did. Why: `WebView.canGoBack()` knows nothing of sheets, so Back on the home screen closed the app with New session open. Anything new that covers the screen belongs in `domusBack`.
- **Selection leaving the chat (2026-12-31):** a selection handle dragged over the top bar or the composer made Blink select everything up to that end of the transcript. The end can land outside the chat or at the chat's own start or end, so the `selectionchange` handler judges by what the chat shows: while the anchor stays put (a drag; Select all moves both ends), an end that is out of view is pulled back to the visible edge, and the chat scrolls a little. CSS can't do it (`user-select: contain` doesn't exist in Chrome). Checked with a mouse drag in Playwright only; Android's handles can't be driven there.
- **Sheet stuck open (fixed 2027-01-02):** `openSheet` added the `open` class a frame later, so a sheet closed within that frame slid in afterwards with no scrim and nothing to close it.
- **APK signing password:** `android/build.sh` prompts for it and hangs without a terminal. It is not stored on this machine, so an agent can't build the APK unless `DOMUS_KEYSTORE_PASSWORD` is set; the user runs the build.
- **Taildrop:** it needs sudo, because no operator is set.

## Project folders and Transcript

- A project name is a display label shared by devices on the same host. The folder path remains the stable key for sessions, histories, and Explorer links.
- A browser cannot open Explorer by itself. The server opens it through `pc`; when that fails, clicking a folder copies `\\<share host>\home\<folder>` and also tries the optional `domus-folder` helper. The share host is "Windows share" in Settings (per browser), defaulting to the Tailscale IPv4 the Linux server reports, then the page host. Why: the user did not want to install an app on every PC, and reaches Samba by Tailscale IP (Windows keys saved logins by server name).
- The Windows browser helper accepts relative folders only. The server and home share belong to local setup, never to the incoming link.
- Transcript is the concise conversation view. Prefer the provider's phase or tool metadata to guessing from prose, because a genuine answer may sound like a progress update.

## In progress

AI managing AI (user go-ahead 2027-01-03): widen the Away judge instead of building an orchestrator. Order: (1) decision log, done; (2) per-project "allowed without asking" rules chosen from that log; (3) a "verify" verdict: another model checks the diff and tests before the "done" alert; (4) a debate only when author and verifier still disagree; (5) one inbox for the questions waiting in all sessions; (6) goal-level distribution across sessions last, maybe never. Payments, deleting, sending and credentials always stay with the user.
