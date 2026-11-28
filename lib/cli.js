import { ping } from './ping.js'

const colorEnabled = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR
const style = (code) => (text) => (colorEnabled ? `\x1b[${code}m${text}\x1b[0m` : String(text))
const dim = style('2')
const red = style('31')
const green = style('32')

export function formatDuration(ms) {
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)}s`
  return `${Math.round(ms / 1000)}s`
}

export function formatEvery(ms) {
  const seconds = ms / 1000
  const trim = (n) => String(Math.round(n * 100) / 100)
  if (seconds < 60) return `${trim(seconds)}s`
  if (seconds < 3600) return `${trim(seconds / 60)}m`
  return `${trim(seconds / 3600)}h`
}

function clock(date = new Date()) {
  return date.toTimeString().slice(0, 8)
}

function sleep(ms) {
  let cancel = () => {}
  const promise = new Promise((resolve) => {
    const timer = setTimeout(done, ms)
    function done() {
      clearTimeout(timer)
      cancel = () => {}
      resolve()
    }
    cancel = done
  })
  promise.cancel = () => cancel()
  return promise
}

export async function monitor(opts, target, version) {
  const url = new URL(target.toString())
  if (opts.path) url.pathname = opts.path
  if (!url.pathname) url.pathname = '/'
  url.hash = ''

  const label = url.host + (url.pathname === '/' ? '' : url.pathname)

  let stopped = false
  const pendingSleeps = new Set()

  const stop = () => {
    if (stopped) return
    stopped = true
    for (const waiter of pendingSleeps) waiter.cancel()
    pendingSleeps.clear()
    if (!opts.quiet && !opts.once) console.log(dim('\nstopped'))
  }

  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)

  if (!opts.quiet && !opts.once) {
    console.log(`${dim(`Keeping ${label} awake every ${formatEvery(opts.intervalMs)} · Ctrl+C to stop`)}`)
    if (!url.hostname.endsWith('.onrender.com')) {
      console.log(dim(`note: ${url.hostname} is not an .onrender.com app, pinging it anyway`))
    }
    console.log('')
  }

  let consecutiveFailures = 0
  let lastResult = null

  while (!stopped) {
    const result = await ping(url, { timeoutMs: opts.timeoutMs })
    lastResult = result
    if (stopped) break

    const time = dim(clock())

    if (result.ok) {
      const recovered = consecutiveFailures > 0 ? dim('  back up') : ''
      consecutiveFailures = 0
      if (!opts.quiet) {
        console.log(`${time}  ${green('✓')} ${result.status}  ${formatDuration(result.ms)}${recovered}`)
      }
    } else {
      consecutiveFailures += 1
      const what = result.status
        ? `${result.status}  ${formatDuration(result.ms)}`
        : `no response${result.error ? ` (${result.error})` : ''}`
      console.log(`${time}  ${red('✗')} ${red(what)}`)
      if (consecutiveFailures === 3) {
        console.log(dim('            still down — it may be asleep, crashed or deploying'))
      }
    }

    if (opts.once || stopped) break

    const waiter = sleep(opts.intervalMs)
    pendingSleeps.add(waiter)
    await waiter
    pendingSleeps.delete(waiter)
  }

  if (opts.once) return lastResult?.ok ? 0 : 1
  return 0
}
