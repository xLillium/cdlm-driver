#!/usr/bin/env node
/**
 * Fast, CI-portable hybrid test runner for Langeais Rive 37.
 *
 * Why: `node --test --test-concurrency=4` spawns one fresh V8 process per test
 * file (145+ processes), re-parsing Three.js/TSL/WebGPU ESM graphs 145 times,
 * repeating `loadMap()` SurfaceIndex builds 19 times, and scheduling the slowest
 * `tests/p*` files alphabetically at the end.
 *
 * Strategy:
 *   1. Pass-through: any explicit test paths or `node --test` flags delegate
 *      directly to `node --test --test-concurrency=4 ...args`.
 *   2. Safe isolation split: files that touch globals (`globalThis`/`window`/
 *      `process.env`/`process.chdir`/prototypes/timers) always run in dedicated
 *      process-isolated Node workers (`node --test`).
 *   3. LPT-balanced shared-isolation shards: pure test files run in a small
 *      bounded pool of Node processes with `--experimental-test-isolation=none`
 *      (or `--test-isolation=none` on Node 23+), reusing parsed ESM modules and
 *      `qa/map.mjs`'s immutable SurfaceIndex cache while starting the heaviest
 *      files at t = 0.0 s.
 *   4. Strict failure propagation: any non-zero exit, signal, missing TAP
 *      summary, failed test, or cancelled test fails the run with exit code 1.
 */

import { spawn } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git'])

// Match Node's default test file discovery conventions.
const TEST_FILE_RE = /^(?:test|.+[._-]test|test-.+)\.[cm]?js$/

// Conservative static classifier: any match forces strict process isolation.
const ISOLATION_PATTERNS = [
  /\b(?:globalThis|global|window|self)\s*\.\s*\w+\s*=/,
  /\bObject\.(?:defineProperty|defineProperties|assign)\s*\(\s*(?:globalThis|global|window|self)\b/,
  /\bdelete\s+(?:globalThis|global|window|self)\s*\./,
  /\bprocess\.(?:chdir|exit|umask)\b/,
  /\bprocess\.env(?:\.\w+|\[\s*['"`])[^=]*=/,
  /\b(?:console|Date|Math)\.\w+\s*=/,
  /\b(?:fetch|setTimeout|setInterval|clearTimeout|clearInterval)\s*=/,
  /\.prototype\.\w+\s*=/,
  /\bmock\.module\b/,
]

const LOAD_MAP_RE = /from\s+['"][^'"]*qa\/map\.mjs['"]|\bloadMap\s*\(/

// Lightweight LPT scheduling hints (seconds) for the known heaviest files so
// cold runs (including CI) dispatch stragglers at t = 0. Never skips tests.
const WEIGHT_HINTS = new Map([
  ['tests/grass-scatter.test.js', 15.0],
  ['tests/photoreal-vegetation.test.js', 13.5],
  ['tests/pilot-safety.test.js', 10.5],
  ['tests/delivery-cache.test.js', 7.5],
  ['tests/smooth-motion.test.js', 5.0],
  ['tests/life-sound.test.js', 4.8],
  ['tests/wave3.test.js', 4.2],
  ['tests/anne.test.js', 3.4],
  ['tests/crosswalk.test.js', 3.4],
  ['tests/player-journey.test.js', 3.2],
  ['tests/clustered-lights.test.js', 3.2],
  ['tests/wayfinding.test.js', 3.0],
  ['tests/langeais-world.test.js', 3.0],
  ['tests/tennis.test.js', 2.8],
  ['tests/traffic-exact.test.js', 2.8],
  ['tests/seating.test.js', 2.6],
  ['tests/errands.test.js', 2.4],
  ['tests/touraine.test.js', 2.2],
  ['tests/rain-exact.test.js', 2.2],
])

export function isolationNoneFlag(nodeVersion = process.versions.node) {
  const major = Number(String(nodeVersion).split('.')[0])
  return major >= 23 ? '--test-isolation=none' : '--experimental-test-isolation=none'
}

export function discoverTestFiles(rootDir = ROOT) {
  const out = []
  const walk = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (ent.name.startsWith('.')) continue
      const full = join(dir, ent.name)
      const rel = relative(rootDir, full).replace(/\\/g, '/')
      if (ent.isDirectory()) {
        if (SKIP_DIRS.has(ent.name) || rel === 'qa/tmp') continue
        walk(full)
      } else if (ent.isFile() && TEST_FILE_RE.test(ent.name)) {
        out.push(rel)
      }
    }
  }
  walk(rootDir)
  return out.sort()
}

export function needsProcessIsolation(source) {
  for (const re of ISOLATION_PATTERNS) {
    if (re.test(source)) return true
  }
  return false
}

export function classifyFiles(files, rootDir = ROOT) {
  const isolated = []
  const shareable = []
  const usesMap = new Set()
  for (const rel of files) {
    const src = readFileSync(join(rootDir, rel), 'utf8')
    if (LOAD_MAP_RE.test(src)) usesMap.add(rel)
    if (needsProcessIsolation(src)) isolated.push(rel)
    else shareable.push(rel)
  }
  return { isolated, shareable, usesMap }
}

export function packShards(shareable, shardCount, usesMap = new Set()) {
  const count = Math.max(1, Math.min(shardCount, shareable.length))
  if (shareable.length === 0) return []
  const weightOf = (f) => WEIGHT_HINTS.get(f) ?? (usesMap.has(f) ? 2.5 : 0.4)
  const ordered = [...shareable].sort((a, b) => weightOf(b) - weightOf(a) || a.localeCompare(b))
  const shards = Array.from({ length: count }, () => ({ load: 0, hasMap: false, files: [] }))

  for (const f of ordered) {
    const base = weightOf(f)
    const isMap = usesMap.has(f)
    // Choose the shard with the lowest projected completion time, accounting
    // for the ~1.9 s cold SurfaceIndex cost saved when a shard already holds a
    // loadMap() caller.
    let best = shards[0]
    let bestProjected = Infinity
    for (const shard of shards) {
      const extra = isMap && !shard.hasMap ? 1.9 : 0
      const projected = shard.load + base + extra
      if (projected < bestProjected) {
        bestProjected = projected
        best = shard
      }
    }
    best.files.push(f)
    best.load = bestProjected
    if (isMap) best.hasMap = true
  }
  return shards.filter((s) => s.files.length > 0).map((s) => s.files)
}

export function parseTapSummary(stdout) {
  const pick = (key) => {
    const matches = [...stdout.matchAll(new RegExp(`^# ${key} (\\d+(?:\\.\\d+)?)`, 'gm'))]
    return matches.length ? Number(matches[matches.length - 1][1]) : null
  }
  const tests = pick('tests')
  const pass = pick('pass')
  const fail = pick('fail')
  const cancelled = pick('cancelled')
  const skipped = pick('skipped')
  const todo = pick('todo')
  const parsed = tests !== null && pass !== null && fail !== null
  return {
    parsed,
    tests: tests ?? 0,
    pass: pass ?? 0,
    fail: fail ?? 0,
    cancelled: cancelled ?? 0,
    skipped: skipped ?? 0,
    todo: todo ?? 0,
  }
}

export function extractTapFailures(stdout) {
  const lines = stdout.split(/\r?\n/)
  const out = []
  let capturing = false
  let baseIndent = 0
  for (const line of lines) {
    const m = /^(\s*)not ok\b/.exec(line)
    if (m) {
      capturing = true
      baseIndent = m[1].length
      out.push(line)
      continue
    }
    if (capturing) {
      const isIndentedDetail = line.startsWith(' '.repeat(baseIndent + 2))
      if (isIndentedDetail) {
        out.push(line)
      } else {
        capturing = false
      }
    }
  }
  return out.join('\n')
}

export function parseRunnerArgs(argv) {
  let workers = null
  const passthrough = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg.startsWith('--workers=') || arg.startsWith('--concurrency=')) {
      const val = Number(arg.split('=')[1])
      if (!Number.isInteger(val) || val < 1) {
        throw new Error(`Invalid ${arg.split('=')[0]} value: ${arg.split('=')[1]}`)
      }
      workers = val
      continue
    }
    if (arg === '--workers' || arg === '--concurrency') {
      const next = argv[i + 1]
      const val = Number(next)
      if (next === undefined || !Number.isInteger(val) || val < 1) {
        throw new Error(`Invalid ${arg} value: ${next ?? '(missing)'}`)
      }
      workers = val
      i++
      continue
    }
    passthrough.push(arg)
  }
  return { workers, passthrough }
}

function defaultWorkerBudget() {
  const envVal = Number(process.env.CDLM_TEST_WORKERS)
  if (Number.isInteger(envVal) && envVal >= 1) return Math.min(12, envVal)
  const cpus = availableParallelism()
  if (process.env.CI) return Math.max(2, Math.min(8, cpus))
  return Math.max(2, Math.min(8, Math.floor(cpus / 2)))
}

function cleanChildEnv() {
  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT
  return env
}

function spawnNode(args, cwd) {
  return new Promise((resolve) => {
    const t0 = performance.now()
    const child = spawn(process.execPath, args, { cwd, env: cleanChildEnv(), stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => { stdout += chunk })
    child.stderr.on('data', (chunk) => { stderr += chunk })
    child.on('error', (err) => {
      resolve({ code: 1, signal: null, stdout, stderr: `${stderr}\n${err.stack || err.message}`, ms: performance.now() - t0 })
    })
    child.on('close', (code, signal) => {
      resolve({ code, signal, stdout, stderr, ms: performance.now() - t0 })
    })
  })
}

export async function runHybridSuite({ rootDir = ROOT, workers = defaultWorkerBudget(), files = null } = {}) {
  const discovered = files ?? discoverTestFiles(rootDir)
  if (discovered.length === 0) {
    return {
      ok: false,
      summary: { tests: 0, pass: 0, fail: 0, cancelled: 0, skipped: 0, todo: 0 },
      durationMs: 0,
      failures: ['No test files discovered.'],
      shards: [],
    }
  }

  const { isolated, shareable, usesMap } = classifyFiles(discovered, rootDir)
  const totalBudget = Math.max(1, workers)
  const isoConcurrency = isolated.length > 0 ? Math.min(isolated.length, totalBudget >= 4 ? 2 : 1) : 0
  const shardBudget = shareable.length > 0 ? Math.max(1, totalBudget - isoConcurrency) : 0
  const shards = packShards(shareable, shardBudget, usesMap)
  const isoFlag = isolationNoneFlag()

  const jobs = []
  const t0 = performance.now()
  for (let i = 0; i < shards.length; i++) {
    const batch = shards[i]
    jobs.push(
      spawnNode(['--test', isoFlag, '--test-reporter=tap', ...batch], rootDir).then((res) => ({
        label: `shard-${i + 1}`,
        files: batch,
        ...res,
      }))
    )
  }
  if (isolated.length > 0) {
    jobs.push(
      spawnNode(
        ['--test', `--test-concurrency=${isoConcurrency}`, '--test-reporter=tap', ...isolated],
        rootDir
      ).then((res) => ({
        label: 'isolated',
        files: isolated,
        ...res,
      }))
    )
  }

  const results = await Promise.all(jobs)
  const durationMs = performance.now() - t0
  const summary = { tests: 0, pass: 0, fail: 0, cancelled: 0, skipped: 0, todo: 0 }
  const failures = []
  let ok = true

  for (const r of results) {
    const tap = parseTapSummary(r.stdout)
    summary.tests += tap.tests
    summary.pass += tap.pass
    summary.fail += tap.fail
    summary.cancelled += tap.cancelled
    summary.skipped += tap.skipped
    summary.todo += tap.todo

    const shardFailed =
      r.code !== 0 ||
      r.signal !== null ||
      !tap.parsed ||
      tap.tests === 0 ||
      tap.fail > 0 ||
      tap.cancelled > 0

    if (shardFailed) {
      ok = false
      const parts = [`[${r.label}] exit=${r.code} signal=${r.signal ?? 'none'} files=${r.files.length}`]
      const failBlocks = extractTapFailures(r.stdout)
      if (failBlocks) parts.push(failBlocks)
      else if (r.stdout.trim()) parts.push(r.stdout.trim().slice(-2000))
      if (r.stderr.trim()) parts.push(r.stderr.trim().slice(-2000))
      failures.push(parts.join('\n'))
    }
  }

  if (summary.tests === 0) ok = false
  return { ok, summary, durationMs, failures, shards: results }
}

async function main() {
  const rawArgs = process.argv.slice(2)
  const { workers, passthrough } = parseRunnerArgs(rawArgs)

  if (passthrough.length > 0) {
    const conc = workers ?? 4
    const hasConc = passthrough.some((a) => a === '--test-concurrency' || a.startsWith('--test-concurrency='))
    const nodeArgs = ['--test', ...(hasConc ? [] : [`--test-concurrency=${conc}`]), ...passthrough]
    const child = spawn(process.execPath, nodeArgs, { cwd: ROOT, env: cleanChildEnv(), stdio: 'inherit' })
    child.on('error', (err) => {
      console.error(err)
      process.exit(1)
    })
    child.on('close', (code, signal) => {
      if (signal) process.kill(process.pid, signal)
      process.exit(code ?? 1)
    })
    return
  }

  const res = await runHybridSuite({ rootDir: ROOT, workers: workers ?? defaultWorkerBudget() })
  if (res.failures.length > 0) {
    for (const block of res.failures) console.error(block)
  }
  console.log(`# tests ${res.summary.tests}`)
  console.log(`# suites 0`)
  console.log(`# pass ${res.summary.pass}`)
  console.log(`# fail ${res.summary.fail}`)
  console.log(`# cancelled ${res.summary.cancelled}`)
  console.log(`# skipped ${res.summary.skipped}`)
  console.log(`# todo ${res.summary.todo}`)
  console.log(`# duration_ms ${res.durationMs.toFixed(4)}`)
  if (!res.ok) process.exit(1)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
