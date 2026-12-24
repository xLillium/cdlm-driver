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

// Match Node 22's default test file discovery conventions:
// - test.{c,m,}js, *.test.{c,m,}js, *-test.{c,m,}js, *_test.{c,m,}js, test-*.{c,m,}js
// - any .{c,m,}js file inside any `test/` directory
const TEST_FILE_RE = /^(?:test|.+[._-]test|test-.+)\.[cm]?js$/
const JS_EXT_RE = /\.[cm]?js$/

// Conservative static classifier: any match forces dedicated process isolation.
// Covers simple & compound assignments (=, ??=, ||=, &&=, +=, etc.), bracket
// property access, `delete`, Object/Reflect mutators, process controls,
// prototypes, timers, and module/timer mocks.
const PROP_ACCESS = String.raw`(?:\s*\.\s*[$\w]+|\s*\[\s*[^\]\n]+\])`
const ASSIGN_OP = String.raw`(?:[+\-*/%&|^]|<<|>>|>>>|\*\*|&&|\|\||\?\?)?=(?![=>])`
const GLOBAL_OBJ = String.raw`(?:globalThis|global|window|self)`
const PROCESS_ENV = String.raw`process(?:\s*\.\s*env|\s*\[\s*['"\x60]env['"\x60]\s*\])`
const ISOLATION_PATTERNS = [
  new RegExp(String.raw`\b${GLOBAL_OBJ}(?:${PROP_ACCESS})+\s*${ASSIGN_OP}`),
  new RegExp(String.raw`\b${GLOBAL_OBJ}(?:${PROP_ACCESS})+\s*(?:\+\+|--)`),
  new RegExp(String.raw`(?:\+\+|--)\s*${GLOBAL_OBJ}(?:${PROP_ACCESS})+`),
  new RegExp(String.raw`\b(?:Object\.(?:defineProperty|defineProperties|assign|setPrototypeOf)|Reflect\.(?:set|defineProperty|deleteProperty))\s*\(\s*(?:${GLOBAL_OBJ}|${PROCESS_ENV}|console|Date|Math)(?![$\w])`),
  new RegExp(String.raw`\bdelete\s+(?:${GLOBAL_OBJ}|${PROCESS_ENV})(?:${PROP_ACCESS})+`),
  /\bprocess(?:\s*\.\s*(?:chdir|exit|umask)\b|\s*\[\s*['"`](?:chdir|exit|umask)['"`]\s*\])/,
  new RegExp(String.raw`\b${PROCESS_ENV}(?:${PROP_ACCESS})+\s*${ASSIGN_OP}`),
  new RegExp(String.raw`\b(?:console|Date|Math)(?:${PROP_ACCESS})+\s*${ASSIGN_OP}`),
  new RegExp(String.raw`\bdelete\s+(?:console|Date|Math)(?:${PROP_ACCESS})+`),
  new RegExp(String.raw`\b(?:fetch|setTimeout|setInterval|clearTimeout|clearInterval)\s*${ASSIGN_OP}`),
  new RegExp(String.raw`(?:\.prototype|\[\s*['"\x60]prototype['"\x60]\s*\])(?:${PROP_ACCESS})+\s*${ASSIGN_OP}`),
  new RegExp(String.raw`\bdelete\s+[$\w.\[\]'"]+(?:\.prototype|\[\s*['"\x60]prototype['"\x60]\s*\])(?:${PROP_ACCESS})+`),
  /\b(?:Object\.(?:defineProperty|defineProperties|assign|setPrototypeOf)|Reflect\.(?:set|defineProperty|deleteProperty))\s*\(\s*[$\w.]+\.prototype\b/,
  /\bmock\.(?:module|timers)\b/,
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
  const walk = (dir, inTestDir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (ent.name.startsWith('.')) continue
      const full = join(dir, ent.name)
      const rel = relative(rootDir, full).replace(/\\/g, '/')
      if (ent.isDirectory()) {
        if (SKIP_DIRS.has(ent.name) || rel === 'qa/tmp') continue
        walk(full, inTestDir || ent.name === 'test')
      } else if (ent.isFile() && (TEST_FILE_RE.test(ent.name) || (inTestDir && JS_EXT_RE.test(ent.name)))) {
        out.push(rel)
      }
    }
  }
  walk(rootDir, false)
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

function normalizeTapPath(name, rootDir) {
  const unescaped = name.replace(/\\\\/g, '\\').replace(/\\/g, '/').replace(/^\.\//, '')
  const rootNorm = rootDir.replace(/\\/g, '/').replace(/\/+$/, '') + '/'
  return unescaped.startsWith(rootNorm) ? unescaped.slice(rootNorm.length) : unescaped
}

// Detect files for which Node synthesized a top-level passing file subtest
// because the file executed without registering any node:test cases.
export function detectZeroTestFiles(stdout, files, rootDir = ROOT) {
  const fileSet = new Set(files.map((f) => f.replace(/\\/g, '/').replace(/^\.\//, '')))
  const matched = new Set()
  const lines = stdout.split(/\r?\n/)
  let activeSubtest = null
  let sawNested = false
  for (const line of lines) {
    if (line.startsWith('    ') || line.startsWith('\t')) {
      if (activeSubtest !== null) sawNested = true
      continue
    }
    const sub = /^# Subtest: (.+)$/.exec(line)
    if (sub) {
      activeSubtest = sub[1].trim()
      sawNested = false
      continue
    }
    const ok = /^ok \d+ - (.+)$/.exec(line)
    if (ok) {
      const rawName = ok[1].replace(/\s+#\s*(?:SKIP|TODO)\b.*$/i, '').trim()
      const norm = normalizeTapPath(rawName, rootDir)
      if (!sawNested && fileSet.has(norm)) {
        matched.add(norm)
      }
      activeSubtest = null
      sawNested = false
    }
  }
  return [...matched].sort()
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
    const startMs = performance.now()
    const child = spawn(process.execPath, args, { cwd, env: cleanChildEnv(), stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => { stdout += chunk })
    child.stderr.on('data', (chunk) => { stderr += chunk })
    child.on('error', (err) => {
      const endMs = performance.now()
      resolve({
        code: 1,
        signal: null,
        stdout,
        stderr: `${stderr}\n${err.stack || err.message}`,
        startMs,
        endMs,
        ms: endMs - startMs,
      })
    })
    child.on('close', (code, signal) => {
      const endMs = performance.now()
      resolve({ code, signal, stdout, stderr, startMs, endMs, ms: endMs - startMs })
    })
  })
}

async function runWithPool(tasks, maxConcurrent) {
  const limit = Math.max(1, Math.min(maxConcurrent, tasks.length))
  const results = new Array(tasks.length)
  let nextIdx = 0
  const worker = async () => {
    while (true) {
      const idx = nextIdx++
      if (idx >= tasks.length) return
      results[idx] = await tasks[idx]()
    }
  }
  await Promise.all(Array.from({ length: limit }, worker))
  return results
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
  const isoReserve = isolated.length > 0 && totalBudget >= 2 ? Math.min(isolated.length, totalBudget >= 4 ? 2 : 1) : 0
  const shardBudget = shareable.length > 0 ? Math.max(1, totalBudget - isoReserve) : 0
  const shards = packShards(shareable, shardBudget, usesMap)
  const weightOf = (f) => WEIGHT_HINTS.get(f) ?? (usesMap.has(f) ? 2.5 : 0.4)
  const orderedIsolated = [...isolated].sort((a, b) => weightOf(b) - weightOf(a) || a.localeCompare(b))
  const isoFlag = isolationNoneFlag()

  // Single global worker pool across BOTH shared shards and dedicated
  // single-file isolated workers so active child processes never exceed
  // `totalBudget` (strictly serialized when `--workers=1`).
  const tasks = []
  for (let i = 0; i < shards.length; i++) {
    const batch = shards[i]
    tasks.push(() =>
      spawnNode(['--test', isoFlag, '--test-reporter=tap', ...batch], rootDir).then((res) => ({
        label: `shard-${i + 1}`,
        files: batch,
        ...res,
      }))
    )
  }
  for (let i = 0; i < orderedIsolated.length; i++) {
    const file = orderedIsolated[i]
    tasks.push(() =>
      spawnNode(['--test', isoFlag, '--test-reporter=tap', file], rootDir).then((res) => ({
        label: `isolated-${i + 1}`,
        files: [file],
        ...res,
      }))
    )
  }

  const t0 = performance.now()
  const results = await runWithPool(tasks, totalBudget)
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

    const zeroTestFiles = detectZeroTestFiles(r.stdout, r.files, rootDir)
    const reasons = []
    if (r.code !== 0) reasons.push(`exit=${r.code}`)
    if (r.signal !== null) reasons.push(`signal=${r.signal}`)
    if (!tap.parsed) reasons.push('missing-tap-summary')
    if (tap.parsed && tap.tests === 0) reasons.push('zero-tests')
    if (tap.parsed && tap.pass === 0) reasons.push(`zero-pass(skipped=${tap.skipped},todo=${tap.todo})`)
    if (tap.fail > 0) reasons.push(`fail=${tap.fail}`)
    if (tap.cancelled > 0) reasons.push(`cancelled=${tap.cancelled}`)
    if (zeroTestFiles.length > 0) reasons.push(`zero-test-files=${zeroTestFiles.join(',')}`)

    if (reasons.length > 0) {
      ok = false
      const parts = [
        `[${r.label}] ${reasons.join(' ')} files=${r.files.length}`,
      ]
      const failBlocks = extractTapFailures(r.stdout)
      if (failBlocks) parts.push(failBlocks)
      else if (r.stdout.trim()) parts.push(r.stdout.trim().slice(-2000))
      if (r.stderr.trim()) parts.push(r.stderr.trim().slice(-2000))
      failures.push(parts.join('\n'))
    }
  }

  if (summary.tests === 0 || summary.pass === 0) {
    ok = false
    if (failures.length === 0) {
      failures.push(
        `Suite finished with 0 passing tests (tests=${summary.tests}, skipped=${summary.skipped}, todo=${summary.todo}).`
      )
    }
  }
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
