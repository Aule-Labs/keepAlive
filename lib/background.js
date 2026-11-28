import { spawn } from 'node:child_process'
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ENTRY = fileURLToPath(new URL('../bin/keepalive.js', import.meta.url))
const DIR = join(homedir(), '.keepalive-render')

export function statePaths(target) {
  const name = `${target.hostname}${target.pathname}`.replace(/[^\w.-]+/g, '_').replace(/[._]+$/, '')
  return {
    pid: join(DIR, `${name}.pid`),
    log: join(DIR, `${name}.log`),
  }
}

export function readPid(paths) {
  if (!existsSync(paths.pid)) return null
  const pid = Number(readFileSync(paths.pid, 'utf8').trim())
  return Number.isInteger(pid) && pid > 0 ? pid : null
}

export function isRunning(pid) {
  if (!pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err.code === 'EPERM'
  }
}

export function startBackground(args, target) {
  mkdirSync(DIR, { recursive: true })
  const paths = statePaths(target)

  const existing = readPid(paths)
  if (isRunning(existing)) return { alreadyRunning: true, pid: existing, paths }

  const fd = openSync(paths.log, 'a')
  const child = spawn(process.execPath, [ENTRY, ...args], {
    detached: true,
    stdio: ['ignore', fd, fd],
  })
  child.unref()
  closeSync(fd)

  writeFileSync(paths.pid, `${child.pid}\n`)
  return { pid: child.pid, paths }
}

export function shortenPath(path) {
  const home = homedir()
  return path.startsWith(home) ? `~${path.slice(home.length)}` : path
}
