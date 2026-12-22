/**
 * Development: API (Express + SQLite) and Vite dev server in one terminal.
 * Vite proxies `/api` to the API, so the browser sees one origin.
 *
 * Editing `.env` restarts the API too (Vite restarts itself on env changes):
 * the API child gets the untouched shell environment and reads `.env` itself
 * at boot, so it always sees the latest values.
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, watch } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envFile = path.join(root, '.env')

/** Minimal `.env` reader — only what Vite needs (PORT / API_URL). */
function readEnvFile(file) {
  const result = {}
  if (!existsSync(file)) return result
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line)
    if (!match) continue
    let value = match[2].trim()
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1)
    result[match[1]] = value
  }
  return result
}

// The shell's own environment wins over `.env` (same rule as the API server).
const baseEnv = { ...process.env }
const dotenv = readEnvFile(envFile)

const children = new Set()
let stopping = false
let apiChild = null

function startApi() {
  const child = spawn(process.execPath, ['server/index.mjs'], {
    cwd: root,
    env: baseEnv, // the API loads `.env` itself on every boot
    stdio: 'inherit',
  })
  apiChild = child
  children.add(child)
  child.on('exit', (code) => {
    children.delete(child)
    if (apiChild !== child || stopping) return // replaced by a restart, or shutting down
    console.error(`[dev] api exited with code ${code ?? 0} — stopping Vite`)
    stop(code ?? 1)
  })
  child.on('error', (error) => {
    console.error('[dev] api failed to start:', error.message)
    stop(1)
  })
}

function restartApi() {
  const previous = apiChild
  apiChild = null
  if (!previous || previous.exitCode !== null) {
    startApi()
    return
  }
  // Wait for the port to be released before binding the new API process.
  previous.once('exit', () => {
    if (!stopping) startApi()
  })
  previous.kill('SIGTERM')
}

function startWeb() {
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js'], {
    cwd: root,
    env: { ...baseEnv, ...dotenv },
    stdio: 'inherit',
  })
  children.add(child)
  child.on('exit', (code) => {
    children.delete(child)
    if (stopping) return
    console.error(`[dev] web exited with code ${code ?? 0} — stopping the API`)
    stop(code ?? 1)
  })
  child.on('error', (error) => {
    console.error('[dev] web failed to start:', error.message)
    stop(1)
  })
}

function stop(code = 0) {
  if (stopping) return
  stopping = true
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM')
  setTimeout(() => process.exit(code), 300)
}

process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))

// Restart the API when `.env` is saved (editors may replace the file, so watch
// the directory and filter by name; debounce the burst of events).
let envTimer = null
watch(root, { persistent: false }, (_event, filename) => {
  if (filename !== '.env' && filename !== '.env.local') return
  if (envTimer !== null) clearTimeout(envTimer)
  envTimer = setTimeout(() => {
    envTimer = null
    console.log('[dev] .env changed — restarting API…')
    restartApi()
  }, 200)
})

startApi()
startWeb()
