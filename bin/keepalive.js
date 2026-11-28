#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { HELP, UsageError, parseArgs, resolveTarget } from '../lib/args.js'
import { startBackground, shortenPath } from '../lib/background.js'
import { monitor } from '../lib/cli.js'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

async function askForApp() {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    for (;;) {
      const answer = (await rl.question('Which Render app should I keep awake? ')).trim()
      if (!answer) return null
      try {
        return resolveTarget(answer)
      } catch (err) {
        if (!(err instanceof UsageError)) throw err
        console.error(`  ${err.message}`)
      }
    }
  } catch {
    return null
  } finally {
    rl.close()
  }
}

async function main() {
  let opts

  try {
    opts = parseArgs(process.argv.slice(2))
  } catch (err) {
    if (err instanceof UsageError) {
      console.error(`error: ${err.message}\n`)
      console.error(HELP)
      return 2
    }
    throw err
  }

  if (opts.help) {
    console.log(HELP)
    return 0
  }

  if (opts.version) {
    console.log(pkg.version)
    return 0
  }

  let target = null

  if (opts.target) {
    try {
      target = resolveTarget(opts.target)
    } catch (err) {
      if (err instanceof UsageError) {
        console.error(`error: ${err.message}`)
        return 2
      }
      throw err
    }
  } else if (process.stdin.isTTY) {
    target = await askForApp()
    if (!target) {
      console.log('Nothing to keep awake. Bye.')
      return 0
    }
  } else {
    console.log(HELP)
    return 1
  }

  if (opts.once || opts.foreground) {
    return monitor(opts, target, pkg.version)
  }

  // Detached by default: the terminal stays free. The child gets the resolved
  // target explicitly, since it has no TTY to prompt on and no argv of its own.
  const args = [
    target.toString(),
    '--foreground',
    '--every',
    `${opts.intervalMs}ms`,
    '--timeout',
    `${opts.timeoutMs}ms`,
  ]
  if (opts.path) args.push('--path', opts.path)
  if (opts.quiet) args.push('--quiet')

  const result = startBackground(args, target)
  const log = shortenPath(result.paths.log)

  console.log(
    result.alreadyRunning
      ? `Already running in the background (pid ${result.pid}).`
      : `Running in the background (pid ${result.pid}).`,
  )

  console.log(`\n  log   ${log}\n  stop  kill ${result.pid}\n\nWatch it with:  tail -f ${log}`)
  return 0
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err?.stack || String(err))
    process.exit(1)
  })
