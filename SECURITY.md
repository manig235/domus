# Domus security

Domus is a personal terminal for a single trusted user. Anyone with access can run commands,
read project files, inspect conversations, and use signed-in accounts with the host user's permissions.
Profiles separate CLI state and share the same operating system permissions.

## Access

- Run Domus as your own unprivileged user. The packaged launcher binds to loopback.
  Treat the private link like a password. Do not share it in screenshots, logs or support requests.
  Stop and restart the launcher to invalidate its previous link and browser session.
- For SSH, use hosts you trust and verify the host key. Each remote instance runs
  under the remote SSH account. The client opens a local port forward.
- The separate source-based service trusts local processes. Use it only on your
  personal machine with private Tailscale Serve. Keep it off shared hosts and public
  networks. Do not publish it via Funnel, a public proxy or an unrestricted listener.

## Local data

Chat transcripts, uploaded files, study reports and cached feedback may contain private
data. Keep these folders out of public repositories and shared backups. Turning off
a feature does not erase existing files. The Windows helper can copy transcripts to
your configured host. Review its destination before enabling sync.

Language Coach is opt-in. It sends message text to the provider you select.
Avoid enabling it for sessions containing secrets. Provider credentials are managed
by the provider CLI or the server environment.

## Reporting

Use [private vulnerability reporting](https://github.com/manig235/domus/security/advisories/new)
to contact the maintainers. Include the Domus version, operating system and affected component.
Remove credentials, private hostnames, account details, transcripts and session links.
