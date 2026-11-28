# keepalive-render

Keep a free-tier [Render](https://render.com) service awake by pinging any `*.onrender.com` URL every 10 minutes, from the terminal.

Render spins free web services down after ~15 minutes without traffic, and the next visitor waits 50+ seconds for a cold start. One request every 10 minutes is enough to keep the instance warm.

## Install

```bash
npx keepalive-render myapp.onrender.com
```

or globally:

```bash
npm install -g keepalive-render
keepalive-render myapp.onrender.com
```

Requires Node.js 18 or newer. No dependencies.

## Usage

```bash
keepalive-render <url> [options]
```

The URL can be given in any of these forms — `https` is assumed:

```bash
keepalive-render myapp.onrender.com
keepalive-render https://myapp.onrender.com
keepalive-render myapp                 # expands to myapp.onrender.com
```

Output:

```
keepalive-render 1.0.0
target  https://myapp.onrender.com/
every   10m (timeout 30s)
stop    Ctrl+C

15:53:02  ✓ 200  412 ms  · next at 16:03:02
16:03:03  ✓ 200  388 ms  · next at 16:13:03
```

Press `Ctrl+C` to stop. Failures are printed in red and the loop keeps going, so a deploy or a cold start never kills the monitor:

```
16:13:04  ✗ HTTP 503  1204 ms  · next at 16:23:04
```

### Options

| Flag | Default | Description |
| --- | --- | --- |
| `-i, --interval <time>` | `10` (minutes) | Time between pings. Accepts `90s`, `1h`, `500ms`, or a bare number of minutes. |
| `-t, --timeout <time>` | `30s` | Per-request timeout. |
| `-p, --path <path>` | the URL's own path | Path to request, e.g. `/health`. |
| `-b, --background` | off | Detach and keep running after the terminal closes, logging to `~/.keepalive-render/`. |
| `--once` | off | Ping once and exit: `0` on success, `1` on failure. |
| `-q, --quiet` | off | Only print failures. |
| `-v, --version` | | Print the version. |
| `-h, --help` | | Print help. |

### Examples

```bash
# default: every 10 minutes
keepalive-render myapp.onrender.com

# ping a health endpoint every 5 minutes
keepalive-render myapp --path /health --interval 5

# one-shot check for scripts and cron
keepalive-render myapp --once --quiet && echo "awake"

# keep several services warm at once
keepalive-render api --quiet & keepalive-render web --quiet &
```

## Running it in the background

`--background` detaches the monitor: it keeps running after you close the terminal and never holds your shell.

```bash
keepalive-render myapp --background
```

```
Running in the background (pid 48213).

  log   ~/.keepalive-render/myapp.onrender.com.log
  stop  kill 48213

Watch it with:  tail -f ~/.keepalive-render/myapp.onrender.com.log
```

Starting it twice for the same app is safe — the second run reports the PID that is already running instead of starting another monitor.

## Keeping it running across reboots

Background mode survives closing the terminal but not a reboot. To bring it back automatically:

```bash
# pm2 (recommended)
npm install -g pm2
pm2 start keepalive-render --name keepalive-myapp -- myapp.onrender.com
pm2 save && pm2 startup

# systemd (Linux)
# /etc/systemd/system/keepalive-myapp.service
[Unit]
Description=keepalive-render
After=network-online.target
[Service]
ExecStart=/usr/bin/npx keepalive-render myapp.onrender.com
Restart=always
[Install]
WantedBy=multi-user.target

# macOS launchd or a plain detached process
nohup npx keepalive-render myapp.onrender.com > ~/keepalive.log 2>&1 &
```

If you would rather not run a process at all, point a free uptime pinger (UptimeRobot, cron-job.org, a GitHub Actions schedule) at the same URL every 10 minutes.

## Notes

- A ping is a normal `GET` with a `keepalive-render` user agent; the response body is drained so the connection closes cleanly.
- Render's free tier includes 750 instance hours per month. Keeping one service awake around the clock uses most of that, which is the intended trade.
- This keeps a service warm; it does not stop Render from redeploying, sleeping on its own schedule, or failing health checks. Render's terms and free-tier behaviour are Render's to change.

## Publishing to npm

```bash
npm login                       # once, as the account that owns the name
npm view keepalive-render       # confirm the name is still free
npm publish --access public
```

Bump the version in `package.json` (`npm version patch`) and run `npm publish` again for each release. To publish under a scope instead, rename the package to `@aule-labs/keepalive-render` and keep `--access public` (scoped packages are private by default).

## License

MIT © Aule Labs
