export class UsageError extends Error {}

const DEFAULT_INTERVAL_MS = 10 * 60 * 1000
const DEFAULT_TIMEOUT_MS = 30 * 1000

export const HELP = `keepalive-render — keep a Render app awake

  keepalive-render [your-app] [options]

  With no app it asks for the URL. Or pass myapp, myapp.onrender.com
  or a full https:// URL.

  -i, --every <time>    how often to ping (default: 10m)
  -t, --timeout <time>  give up on a ping after (default: 30s)
  -p, --path <path>     request this path instead (default: /)
  -f, --foreground      watch pings live instead of running detached
  -b, --background      run detached (default)
      --once            ping once, then exit
  -q, --quiet           only show failures
  -v, --version
  -h, --help

Examples
  keepalive-render
  keepalive-render myapp
  keepalive-render myapp --foreground --every 5m
  keepalive-render myapp --once

Render sleeps free apps after ~15 minutes of no traffic. A ping every
10 minutes keeps yours awake.`

export function parseArgs(argv) {
  const opts = {
    target: null,
    intervalMs: DEFAULT_INTERVAL_MS,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    path: null,
    background: false,
    foreground: false,
    once: false,
    quiet: false,
    help: false,
    version: false,
  }

  const args = [...argv]

  while (args.length > 0) {
    let arg = args.shift()

    // support --flag=value
    let inlineValue = null
    if (arg.startsWith('--') && arg.includes('=')) {
      const index = arg.indexOf('=')
      inlineValue = arg.slice(index + 1)
      arg = arg.slice(0, index)
    }

    const value = (name) => {
      if (inlineValue !== null) return inlineValue
      const next = args.shift()
      if (next === undefined) throw new UsageError(`${name} needs a value`)
      return next
    }

    switch (arg) {
      case '-h':
      case '--help':
        opts.help = true
        break
      case '-v':
      case '--version':
        opts.version = true
        break
      case '--once':
        opts.once = true
        break
      case '-b':
      case '--background':
        opts.background = true
        break
      case '-f':
      case '--foreground':
        opts.foreground = true
        break
      case '-q':
      case '--quiet':
        opts.quiet = true
        break
      case '-i':
      case '--every':
      case '--interval':
        opts.intervalMs = parseDuration(value('--every'), 'interval')
        break
      case '-t':
      case '--timeout':
        opts.timeoutMs = parseDuration(value('--timeout'), 'timeout')
        break
      case '-p':
      case '--path':
        opts.path = normalizePath(value('--path'))
        break
      default:
        if (arg.startsWith('-')) throw new UsageError(`unknown option: ${arg}`)
        if (opts.target) throw new UsageError(`unexpected argument: ${arg}`)
        opts.target = arg
    }

    if (inlineValue !== null) {
      const takesValue = ['-i', '--every', '--interval', '-t', '--timeout', '-p', '--path']
      if (!takesValue.includes(arg)) throw new UsageError(`${arg} does not take a value`)
    }
  }

  return opts
}

// "10" -> 10 minutes, "90s" -> 90 seconds, "1h" -> 1 hour, "500ms" -> 500 ms
export function parseDuration(input, name = 'duration') {
  const match = /^(\d+(?:\.\d+)?)\s*(ms|s|m|h)?$/i.exec(String(input).trim())
  if (!match) throw new UsageError(`invalid ${name}: ${input} (try 10, 90s or 1h)`)

  const amount = Number(match[1])
  const unit = (match[2] || 'm').toLowerCase()
  const multipliers = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 }
  const ms = amount * multipliers[unit]

  if (!Number.isFinite(ms) || ms < 100) {
    throw new UsageError(`${name} is too small: ${input} (minimum 100ms)`)
  }

  return Math.round(ms)
}

export function normalizePath(input) {
  const raw = String(input).trim()
  if (!raw) return '/'
  return raw.startsWith('/') ? raw : `/${raw}`
}

export function resolveTarget(input) {
  if (!input) throw new UsageError('no app given')

  let raw = String(input).trim()
  if (!raw) throw new UsageError('no app given')
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw}`

  let url
  try {
    url = new URL(raw)
  } catch {
    throw new UsageError(`that does not look like a URL: ${input}`)
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UsageError(`only http:// and https:// work, got ${url.protocol}`)
  }

  // "myapp" (no dot) is shorthand for a Render service
  if (!url.hostname.includes('.') && url.hostname !== 'localhost') {
    url.hostname = `${url.hostname}.onrender.com`
  }

  if (!url.pathname) url.pathname = '/'

  return url
}
