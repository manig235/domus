# Domus

**Many agents. One home.**

Manage Claude Code, Codex, Gemini (Antigravity CLI) and shell sessions from one workspace.
Open projects side by side, choose a profile for each session and pick up conversations
from another device. [Use several accounts](#manage-accounts-from-a-phone-or-desktop) side by side,
such as work and personal. Local sessions use ConPTY on Windows and tmux on Linux and macOS.

![Domus showing two example coding sessions](docs/desktop.png)

[See a sample conversation on mobile](docs/phone.png) · [First-run setup](docs/setup.png)

## Windows desktop preview (x64)

[Download Domus-Setup.exe](https://github.com/manig235/domus/releases/download/v0.2.0-beta.8/Domus-Setup.exe)
or [get the portable ZIP and checksums](https://github.com/manig235/domus/releases/tag/v0.2.0-beta.8).
The preview is unsigned. Windows may show a publisher warning.

1. Run the installer for your Windows account, or extract the entire portable ZIP and open `Domus.exe`.
2. Domus opens in its own window (Microsoft Edge WebView2, built into Windows 10 and 11). Closing it quits Domus.
3. Choose **New PowerShell session** to try a shell, or **New session** to select an agent.
   Select **Choose folder…**, pick a local project directory, then select **Create**.
4. For AI sessions, install and sign in to Claude Code, Codex or Antigravity CLI separately.
   Restart Domus after installing a CLI. Each provider handles its own network requests.

Python and the terminal runtime are bundled. You can use the app without Conda, WSL, SSH, Tailscale
or another computer. Live sessions end when you quit Domus, which asks first while any are running.
Links to other sites open in your default browser, and a popped-out pane opens a second Domus window.
**Open in browser** in **Settings** opens the same workspace in your browser instead. That private link
grants access to your terminal. Keep it private.

Domus checks GitHub Releases at startup and every 6 hours. When a newer Windows release exists, it shows
**Download** for the new installer and **Later** to skip that version. The check sends no personal data.

### Connect the Windows app to a Linux Domus

If Domus also runs on a Linux server you can reach with SSH, select **Linux server** in **Settings** and
enter the same destination you would give `ssh`: `user@host`, optionally with a port (`user@host:2222`).
A host alias from `~/.ssh/config` also works. Domus runs Windows' built-in OpenSSH client in the background
and forwards a local port to the server's Domus (port 8420 on its loopback), like VS Code Remote-SSH.
Nothing needs configuring on the server. The sidebar then shows **This PC** and **Linux server**, each with
its folders, live sessions and past conversations. Linux sessions open in Chat and Terminal next to local
ones, and **New session** under Linux browses the server's folders. The row shows **Connected**,
**Connecting**, **SSH key needed** or **Offline** with ssh's reason. The connection restarts by itself.

The first time, the server usually asks for a key. Select **Set up key**: Domus creates
`%USERPROFILE%\.ssh\id_ed25519` if it is missing and opens one SSH window. Type your server password there
once to add the key to `~/.ssh/authorized_keys`. Domus then reconnects. If the OpenSSH client is missing,
add it under Settings > System > Optional features.

Linux files and folders open over the server's Samba share as `\\<server>\home`. The server reports its own
Tailscale IPv4 for this, and **Windows share** shows the address in use. Set **Windows share** only to
override it. Clear the server to turn the group off. An `https://` Domus address from version 0.2.0-beta.5
still works, but it needs the PC to be signed in to Tailscale as the server's owner.

Use Terminal to answer permission questions and switch models in a running session.
Reader and Language Coach are unavailable in this Windows preview.
The optional [Windows helper](#windows-helper-setup) below is for a separate Linux host.

## Try the beta on Linux

Install tmux and [uv](https://docs.astral.sh/uv/). Domus needs Python 3.11 or later.
Install the [v0.1.0 beta wheel](https://github.com/manig235/domus/releases/tag/v0.1.0) directly.

```sh
uv tool install https://github.com/manig235/domus/releases/download/v0.1.0/domus_agents-0.1.0-py3-none-any.whl
domus
```

The Python distribution is called `domus-agents`. The separate `domus` package on
PyPI is unrelated. If you prefer a source checkout, run `uv run domus` in the repository.
See [Security](SECURITY.md) before using remote access.

The browser opens automatically. Choose **New shell session** in Settings to get started
without an AI account. Run `domus doctor` to check which tools Domus can find.
Use `--no-browser` to print the private link only. Opening that link grants terminal
access as your operating system user until the server stops. Keep it private.
Ctrl+C stops the web server. Existing tmux sessions stay on the machine.

### Upgrading from the old name

Domus used to be called `mobile-cc`. If you installed that wheel with uv, run
`uv tool uninstall mobile-cc` before installing the new one. On its first start Domus moves
`~/.cache/mobile-cc`, `~/.local/share/mobile-cc` and `~/.local/state/mobile-cc` to the same
places under `domus`, unless a `domus` folder already exists there. The source service is now
`domus.service` and expects the checkout at `~/domus`. If the service is already using port 8420,
start the launcher with `domus --port 8421`. The launcher uses a dedicated `.localhost` address
per installation and port, so browser settings saved under the old name stay there.

### Manage accounts from a phone or desktop

Open **Manage accounts** on the home screen or in the desktop sidebar.

1. Choose **Add profile**, select Codex or Gemini (Antigravity CLI), and give it a name such as Work.
2. Open the profile's login terminal. Follow the CLI's instructions to sign in with
   the intended account. Keep the terminal and any sign-in codes private.
3. Open **New session**, choose the agent and select Work under **Account**.
   Repeat with a second profile to use both accounts at once.

Choosing the default account keeps your existing CLI setup. Named profiles have
separate CLI settings and conversation storage. Codex uses a dedicated `CODEX_HOME`
and Gemini runs `agy` with its own home directory. Both run as your operating system user
and can access the same project files. The usage gauges show the default CLI accounts.
Removing a profile from the list preserves its local credentials and conversations.
It does not sign you out of the provider. Close login terminals when finished.

#### Claude

With a compatible cswap installation, run `domus accounts` for its interactive
manager. In New session, choose Claude and then Auto or a numbered account by label.
Auto follows cswap's directory mapping. Account data can take a minute to refresh.
If no accounts are returned, Auto launches the native Claude CLI with its current login.
Continuing a past Claude chat uses Auto.

With cswap accounts, Auto runs Fable on the account that has it. To keep automatic switching from moving those sessions, run `claude setup-token` with that account and save the token in
`~/.secrets/claude-fable-token` (`chmod 600`).

### Optional SSH

Install the wheel and tmux on the remote Linux machine too. On your computer, run

```sh
domus --ssh user@workstation --port 8421
```

Open the printed private link locally. OpenSSH forwards the same free loopback port
on both machines and starts a separate server on the remote host. SSH config aliases
work too. Keep the command running. Use a distinct port per host and one tab per link.
Files, accounts and sessions belong to the selected host.

### Existing Tailscale service

The following describes the separate source-based service for phones, notification hooks
and Windows wrappers. Those integrations do not authenticate to the packaged launcher.
Keep the service private and use a separate port if running both modes.

- `server.py` (FastAPI) listens on `127.0.0.1:8420` only. It runs as the systemd user service `domus`.
- `tailscale serve` publishes it at `https://<machine>.<tailnet>.ts.net/`, reachable from your tailnet only.
- Proxied requests use Tailscale identity checks. Only devices logged in as the same Tailscale user as this PC get in.
- Claude sessions run `claude` or `cswap run [N]` inside `tmux new-session`. When Claude exits, the session drops to a login shell.
- Uploads (📎, pasted images, Android share sheet) are saved to `~/inbox/`, and their paths go into your message.
  Claude Code reads them as image attachments.

## Codex and Gemini sessions

`POST /api/sessions` with `account: "codex"` or `"gemini"` starts that CLI instead of Claude ("gemini" runs the
Antigravity CLI, `agy`), and records it as the
tmux option `@agent`; `GET /api/sessions` reports it as `agent` (older sessions: guessed from the running command).
The chat view reads Codex rollouts (`~/.codex/sessions/`, newest `codex-tui` thread for the pane's folder) and
agy conversations (SQLite, `~/.gemini/antigravity-cli/conversations/<id>.db`, read-only; the folder's conversation comes
from agy's `cache/last_conversations.json`; past ones from `conversation_summaries.db`). Status and notifications:

- Codex has no hooks for this. The server tails the rollout every 2 s (task started/complete/aborted) and watches
  the tmux screen for Codex's approval prompt.
- agy: not wired up yet (no status badge or notifications; the old Gemini CLI hook in `notify_hook.py` doesn't apply).

## Using it

| Action | How |
|---|---|
| New session | Choose an agent or shell and press **Create**. Domus suggests a session name and creates a fresh folder under `~/Domus` on the session host. Edit the name if you like. Existing folders are preserved by adding a number to the new folder name. |
| Pick a folder | Select **Existing folder** to browse or enter a project path. Starting from a project's own New session button uses that folder automatically. |
| Type | Use the composer at the bottom (Korean IME works). ↑ sends the text and presses Enter. **Hold ↑** to insert without Enter. An empty ↑ is just Enter |
| Special keys | Key bar: Esc, ⇧Tab (mode switch), arrows, ⏎, Tab, ^C, 1/2/3 (permission prompts), /, ^O, ^R |
| Scroll back | Swipe down or scroll up with a mouse or trackpad. Tap the history indicator or type to return to live output |
| Images | 📎, paste into the composer, or share from Gallery → "Domus" (installed app only) |
| Copy text | ⋯ → Screen text |

**Language.** The interface is in English or Korean and follows your device. Change it with **Language · 언어**
in **Settings** or in a session's ⋯ menu.

**Project names.** Set the optional project name when creating a new workspace or use the pencil
beside a folder in the sidebar. Press Enter to save. Clearing a project name restores the path.
Names are shared across devices connected to the same Domus server. Sessions and files keep their names.

**File Explorer.** Click a project name on Windows to open its folder. The arrow beside it
expands or collapses the session list. Native Windows Domus opens Explorer directly. From a Windows
browser connected to Linux, the server opens it on the PC that clicked when its `pc` command (the one
behind **Agent PC**) reaches that PC. Otherwise the click copies the folder's path, and
the optional Domus Explorer helper registers the `domus-folder` link
type for the current Windows user. Build `windows/FolderLink.cs` as described in the source or
run the supplied DomusExplorer.exe. Enter the hostname you use for `\\server\home` and choose
**Enable Explorer links**. The helper only opens folders under that share. The browser may ask for
permission to open the external app.

**Phone home.** The home screen has the desktop sidebar's parts: the AI usage gauges on top (every 60 s while home is
open), then sessions grouped by folder (tap a folder to fold it; "New session" per folder; ✎ renames; ⋯ for options) with
each folder's "Past conversations". A past conversation opens full-screen, read-only; "Continue" resumes it as a new
session and opens it. To reorder folders, hold a folder header for a moment, then drag it up or down. Folder order and
open/closed state are the same browser settings the desktop layout uses.

**Chat links and images.** Open Markdown links to project documents such as
`[Notes](file:///path/to/project/notes.sty)` or `[Readme](README.md)`. Raster images such as
`![Plot](figures/plot.png)` appear inline. Click **Load image** to fetch an external image.
Local links use the session host's project folder. Hidden paths, files outside the project
(except uploaded images), and remote helper files are unavailable.

**Open project documents.** On a Windows PC, click a document link to open it in that PC's default
app, or a folder link to open File Explorer. Scripts, programs and other file types are only selected
in File Explorer. Right-click a link for browser viewing, copying its path, or opening it in VS Code;
other devices show these choices on a normal click. On a Windows PC connecting to a Linux server, this assumes the user's home
directory is shared as `\\server\home` on the same hostname. Native Windows Domus can launch
SumatraPDF from its standard install folders. For PDFs on a server, the optional
`windows/install-pdf-handler.ps1` runs in Windows PowerShell on the viewing PC. It registers
`domus-pdf` for the current user after confirmation. The handler asks before opening a PDF
from the selected server's home share. It does not change the default PDF viewer.

**Message delivery.** Use the normal Chat composer. Recognized Codex and Antigravity question
prompts show the live question and navigation keys. Your reply bypasses rewriting.
When Claude displays a queued-message shortcut, Domus offers **Send now** or **Keep queued**.
For Antigravity's default queue mode, Domus holds a new message while the interrupt hint is visible.
It sends the message on the next ready prompt if you take no action. Codex normally steers with Enter.
Startup buffering and approval prompts do not require a steering decision. Ctrl/⌘ + Enter remains
available for immediate guidance. CLI prompt wording and customized shortcuts can affect detection.

**Terminal history.** New Codex sessions run inline to preserve scrollback. Existing fullscreen
sessions without mouse reporting show a transcript on scroll when available. Transcript shows
prompts and answers, with image counts in place of attachments. It omits tool activity, status notes
and recognized progress messages. Older conversations may contain unmarked updates. Chat keeps
the detailed activity. The phone shortcut **Transcript** opens the same concise view. Windows uses the local terminal buffer for ordinary shell sessions.

**Choice prompts in Chat.** When a session is waiting on a numbered choice (Claude permission prompt or AskUserQuestion,
Codex approval), the chat view (phone and desktop) shows each option as a button with its full text. The server reads
it off the tmux screen on each chat poll (`screen_choices` in server.py, fixtures in `tests/screens/`). A button sends
the option's number key (single choice picks it; multi-select toggles it, ☑/☐ shown from the screen); Submit/Next moves
to that row with ↓ and presses Enter; "Type something" moves the cursor to that row and focuses the composer, so your
message (+ Enter) fills it in. "See options" (terminal) and Esc stay as fallbacks. For Gemini, Chat reads the live Antigravity CLI folder trust prompt
even before the first transcript exists. Review the folder path before choosing **Yes, I trust this folder**
or **No, exit**. If the CLI uses a different prompt format, open Terminal to review it.

**Away.** In a Claude session's ⋯ menu, turn on **Away** before you leave. When Claude stops halfway through work you
already asked for, a small model (Haiku, on your Claude account) sends it back to work, up to 5 times per message. It
stops for real choices and for paying, deleting, sending or publishing. The final alert lists what was continued.
It needs `notify_hook.py` as a Claude Code Stop hook with a 60-second timeout, so the packaged launcher can't use it.

**Missed alerts.** An alert you haven't looked at or answered is sent once more after 10 minutes.

**Subagents.** Above a session's chat (phone and desktop), a scrollable row of bubbles shows the subagents of the
conversation it shows: task, Running (live dot) or Done, model · effort. A bubble stays 10 minutes after its subagent
finishes. Claude: `~/.claude/projects/<proj>/<session id>/subagents/agent-<id>.meta.json` (+ `.jsonl`), nested ones too;
running = no `finished`/`stoppedByUser` and written in the last 2 minutes. Codex: rollouts of the last two days whose
`session_meta` says `thread_source: "subagent"` with this thread (or one of its subagents) as `parent_thread_id`;
running = a `task_started` with no later `task_complete`/`turn_aborted`, written in the last 2 minutes. The list comes
with each chat poll (`subagents` in `GET /api/sessions/{name}/chat`); `GET /api/subagents/{agent}/{id}/chat` reads one,
read-only, and refreshes while it runs. Phone: tap a bubble for a full-screen read-only view.

Sessions and past conversations whose folder is `/tmp` or under it are hidden from the app (`hidden_dir` in server.py);
the tmux sessions themselves are untouched.

**Debate.** In New session, choose **Debate**, then type your question in the Main session that opens. You can also run `./debate.py "your question"` in a
terminal. It needs Domus on Linux, run from this checkout with the status hooks set up. Claude, Codex and Antigravity each get an ordinary session there and argue for up to five rounds. A
fourth session, Main, asks you for anything essential that is missing, sums up each round and decides: another round, a question to you, or the verdict. You get an alert
for the verdict and for a question, and the full debate is saved to the Files view. All three
CLIs must be installed and signed in, and each round uses quota on all of them.

## Desktop (Windows PWA)

In a window at least 640px wide with a mouse, the same page becomes a desktop layout: sessions on the left, 1 / 2 / 2×2 panes on the right.
Click a live session or past conversation to focus the pane already showing it. Opening a different conversation uses the
focused pane if it is empty, then the first visible empty pane. If all visible panes are occupied, it opens on top of the focused pane.
Creating a new session also uses an empty pane first, then the least recently active pane.

Each pane keeps the current session and five previous entries. Use the back arrow or **Alt + backquote**
to switch to the previous entry, or open the count menu to choose one. Closing or popping out the current
entry reveals the one below it. Drag an entry from the count menu onto another pane to open it there.
The source pane stays open and the destination keeps its previous session in its history.
Use **×** to remove a history entry and leave the session running.
The browser remembers the stacks, drafts and Chat or Terminal view across reloads.

Reducing the pane count combines stacks and keeps the focused session visible. Expanding restores the
original groups where possible and splits the largest stack to fill any remaining empty panes.

You can drag a live session onto a specific pane. Each pane has Chat and Terminal views and its own composer: Enter sends, Shift+Enter adds a line, pasted or dropped images upload and show as chips.
Alt+1–4 focuses a pane, Alt+L cycles the layout, Alt+T switches Chat/Terminal, Esc in an empty composer sends Esc.
"Done" and "needs approval" events show as in-app toasts; Windows notifications are off until you turn them on in **Settings**.
The top of the sidebar shows AI usage (`GET /api/usage`, every 60 s): per agent a 5-hour and a weekly gauge, each with
its reset time (orange at 80%+). Claude is the active cswap account; Codex is the newest `rate_limits` reading in
`~/.codex/sessions` (a window whose reset time has passed shows 0%); Gemini is the "Gemini Models" group of
`agy usage --json` (Antigravity login; asked at most every 2 minutes, uses no quota).
The sidebar groups sessions by folder; each folder is a collapsible section (open/closed is remembered; folders with live sessions start open).
Drag a folder header to reorder folders: that order is kept, and folders you never moved show on top, most recently active first.
Rows and pane headers show the agent as an icon. In New session, pick Claude, Codex, Gemini or Shell by icon. Model chips for every agent but Shell ("Default" passes no flag; others become
`--model` for Claude and agy, `-m` for codex; the list is fixed in `MODELS` in server.py and app.js) and Effort chips
(`--effort X` for Claude and agy, `-c model_reasoning_effort=X` for Codex; `EFFORTS`; agy warns and picks another model when
the chosen one lacks that effort). A running Claude or Codex pane has model and effort
selects (`POST /api/sessions/{name}/model` with `model` and/or `effort`): the server opens the CLI's own picker (`/model`, and
`/effort` for Claude), moves to the row it reads off the screen and picks "this session only" (`s`), so your saved defaults
don't change (typing `/model X` would save a new default). If the picker doesn't open (busy, another prompt) you get an error
and nothing changes. Gemini (agy) panes show their start model and effort.
Subagent bubbles: nothing opens by itself. Click a bubble to open the subagent read-only in another pane (an empty one,
else the one talked in longest ago; never its parent's pane; 1-pane: in that pane), or drag it onto any pane. The pane shows its task, model · effort and Running/Done,
and stays when it's done until you close or replace it.
Each folder has "New session" and a "Past conversations" list
(Claude transcripts and Codex CLI/Desktop threads, `GET /api/history`). A past conversation opens read-only.
"Continue" starts a new tmux session that resumes it (`claude --resume <id>` directly or through cswap for Claude, `codex resume <id>` for Codex).
The ✎ button on a sidebar row or pane header renames in place (Enter saves, Esc cancels): a live session gets a new tmux
name (`POST /api/sessions/{name}/rename`); a past conversation gets a title kept only in this app
(`POST /api/history/{agent}/{id}/title`, stored in `~/.cache/domus/titles.json`; an empty title brings back the automatic one).
The layout is saved in the browser.

## Optional Windows helper for a Linux host

Claude Code, Codex and agy running on your Windows PC show up in a "Windows PC" group (sidebar and phone home).

- **`wm claude` / `wm codex` / `wm agy`** (any args after it go to the CLI) runs the CLI in that console window as usual,
  and also as a live session here (`win-<folder>-<n>`): Terminal + Chat views, and you can type into it. The Windows
  console decides the terminal size; a browser shows that size as is. ⋯ → End session ends the CLI there.
  Rename, model/effort switching, choice buttons and the phone's Reader view aren't available for these.
  Sessions started without `wm` aren't live here, but their conversations still show up (view-only) via `wm sync`.
- **`wm sync`** uploads the CLIs' transcripts (`%USERPROFILE%\.claude\projects`, `.codex\sessions`,
  `.gemini\antigravity-cli` conversations; changed in the last 60 days; a live agy db is copied with SQLite's backup)
  into `~/.cache/domus/windows/` here. That feeds the Chat view of `wm` sessions and the group's "Past conversations"
  (read-only; to continue one, run e.g. `wm claude --resume <id>` on Windows).

### Windows helper setup

The helper connects to a running Domus server exposed through Tailscale Serve.
It runs natively without WSL. Use Terminal for live sessions. Chat requires a separate transcript upload.

1. Open PowerShell with Python 3.12+ available. If using Conda, activate the same environment
   each time you run the helper.
2. Copy `windows\wm.py` and `windows\wm.cmd` together into
   `$HOME\Domus`. Use a project folder you trust as the working directory.
3. Replace the example URL with your own server. Anyone with access to that Domus instance
   can see and type into the terminal.

   ```powershell
   python -m pip install pywinpty "websockets>=13"
   $env:WM_SERVER = "https://machine.example.ts.net"
   & "$HOME\Domus\wm.cmd" codex
   ```

   Substitute `claude` or `agy` for `codex` to launch another installed CLI. The server setting
   lasts for this PowerShell session. To save it for future terminals, run
   `setx WM_SERVER "$env:WM_SERVER"`. Add the helper folder to your user PATH for the short `wm` command.
4. Only if you want to upload **all supported recent transcripts**, open another PowerShell
   with the same environment and server setting and run `& "$HOME\Domus\wm.cmd" sync`.
   This includes sessions started outside Domus.

The Windows PC passes the same check as a browser: `tailscale serve` hands over the caller's tailnet address and the
server asks `tailscale whois` whose device it is, so it must be logged in to Tailscale as you (not a tagged device).
Anyone who can use this app can type into those Windows sessions, same as with the tmux ones here.
Server side: `WS /api/remote` (the wrapper), `POST /api/windows/upload?path=&offset=&mtime=` (only the CLIs' transcript
folders and file types, 256 MB cap; `offset` appends to a growing `.jsonl`), `GET /api/windows/files`.
Tests: `.venv/bin/python tests/check_windows.py` (runs the server, `wm`'s link and uploader on Linux with a plain pty).

## Optional prompt rewriting

In agent Chat, click the sparkle button and choose a provider under **Settings → Auto-rewrite prompts**.
The setting starts off and applies across panes in this browser. Click the active sparkle to turn it off.
Domus sends your draft to the selected Claude or Codex CLI (default account) or Gemini API on the host.
This extra request may cost money. The edited prompt goes directly to the session without a review step.
The editor is asked to preserve your language and intent, but wording changes can affect meaning.
Keep rewriting off for sensitive or exact instructions.

Terminal input, shell sessions, slash commands and approval buttons bypass rewriting.
If editing fails, Domus restores the original draft. Cancel from the status line to stop delivery.
A provider request already in progress may still finish.

## Language Coach

Choose **Settings → Coach settings**, or **Language Coach**
in a session's ⋯ menu. New browsers start with coaching off.
Browsers that already enabled English feedback keep their previous settings.

Choose a native language, concise or detailed feedback, and whether to translate
messages into English. You can choose a model or leave it at the provider default.
The coach runs independently of the coding agent and the session's account.

| Provider | What the Domus host needs |
|---|---|
| Claude | A signed-in Claude CLI. The default model is Haiku. |
| Codex | A signed-in Codex CLI with ephemeral, read-only execution support. |
| Gemini | A `GEMINI_API_KEY` in the Domus server environment. The coach uses the Gemini API independently of `agy`. |

Turning the coach on allows Domus to send up to five recent user messages per live chat
to the selected provider, including text you wrote before turning it on. Reviews can
incur charges. The coach skips shell input prefixed with `! ` and removes standalone
absolute paths. Other text, including code, can still be sent. Past chats only display
cached feedback. Changing providers, models or language preferences can trigger fresh reviews.

### Local grammar reports

Enable **Save grammar errors to a study folder** and choose a folder under the home
directory on the Domus host. For SSH sessions this is the remote machine.
The default is `~/EnglishStudy`. The first correction creates two files.

- `YYYY-MM-DD.md` contains the day's messages, corrections and explanations.
- `error-log.jsonl` contains one structured record per reviewed message with errors,
  including the date, reviewed text and corrections.

Translations and correct messages do not generate report entries. Saving the same
review to a new folder reuses the cached result. If a write fails, fix the folder
and save the settings again. Turning off reports preserves existing files and keeps
the feedback cache at `~/.cache/domus/feedback.json`. Preferences are stored under
`~/.config/domus/coaches/` and selected per browser. The server honors the XDG cache
and configuration directories.

## Ops

```sh
systemctl --user restart domus       # after editing server.py (static files need only a reload)
journalctl --user -u domus -f        # logs
tailscale serve status                   # check the HTTPS mapping
tailscale serve --https=443 off          # unpublish
```

Restarting the service never kills tmux sessions (`KillMode=process`).
Use `DOMUS_PORT` to change the port and `DOMUS_INBOX` to change the upload folder. The source service accepts only loopback addresses for `DOMUS_HOST`.

## Android app

`android/` holds a small WebView wrapper (no Gradle). It adds in-app notifications, downloads from the Files view, and Tailscale auto-connect.

```sh
echo 'https://<machine>.<tailnet>.ts.net' > android/server.url   # gitignored
android/build.sh   # needs ~/Android/Sdk (build-tools 35, platform 35) and a JDK 17
```

The build prompts for a signing password or reads `DOMUS_KEYSTORE_PASSWORD`. Use a
private password for new builds. If upgrading, use the password for your existing key.
The first build creates `android/release.keystore`. Keep it: later builds must be signed with the same key to install over the app.


## Third-party assets

The UI draws on Wanted Montage. The distribution includes notices for
[xterm.js 5.5.0](static/vendor/licenses/xterm.txt),
[FitAddon 0.10.0](static/vendor/licenses/addon-fit.txt) and
[D2Coding 1.3.2](static/vendor/licenses/D2Coding.txt).
