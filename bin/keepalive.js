#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { HELP, UsageError, parseArgs, resolveTarget } from '../lib/args.js'
import { startBackground, shortenPath } from '../lib/background.js'
import { monitor } from '../lib/cli.js'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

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

  if (!opts.target) {
    console.log(HELP)
    return 1
  }

  let target
  try {
    target = resolveTarget(opts.target)
  } catch (err) {
    if (err instanceof UsageError) {
      console.error(`error: ${err.message}`)
      return 2
    }
    throw err
  }

  if (opts.background && !opts.once) {
    const args = process.argv.slice(2).filter((arg) => arg !== '--background' && arg !== '-b')
    const result = startBackground(args, target)
    const log = shortenPath(result.paths.log)

    if (result.alreadyRunning) {
      console.log(`Already running in the background (pid ${result.pid}).`)
    } else {
      console.log(`Running in the background (pid ${result.pid}).`)
    }

    console.log(`
  log   ${log}
  stop  kill ${result.pid}

Watch it with:  tail -f ${log}`)
    return 0
  }

  return monitor(opts, target, pkg.version)
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err?.stack || String(err))
    process.exit(1)
  })
