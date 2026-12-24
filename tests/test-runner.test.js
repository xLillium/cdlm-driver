import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  classifyFiles,
  detectZeroTestFiles,
  discoverTestFiles,
  extractTapFailures,
  isolationNoneFlag,
  needsProcessIsolation,
  packShards,
  parseRunnerArgs,
  parseTapSummary,
  runHybridSuite,
} from '../scripts/run-tests.mjs'
import { loadMap } from '../qa/map.mjs'
import { SurfaceIndex } from '../src/contact.js'

test('discoverTestFiles finds all repo test suites and skips node_modules, dist, and qa/tmp', () => {
  const files = discoverTestFiles()
  assert.ok(files.includes('qa/pacing.test.js'))
  assert.ok(files.includes('tests/delivery-cache.test.js'))
  assert.ok(files.includes('tests/test-runner.test.js'))
  assert.ok(files.every((f) => !f.startsWith('node_modules/') && !f.startsWith('dist/') && !f.startsWith('qa/tmp/')))
  assert.ok(files.length >= 145)
})

test('discoverTestFiles matches Node 22 discovery rules including test/** ordinary JS files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cdlm-discover-test-'))
  try {
    mkdirSync(join(dir, 'test', 'nested'), { recursive: true })
    mkdirSync(join(dir, 'pkg', 'test'), { recursive: true })
    mkdirSync(join(dir, 'tests'), { recursive: true })
    mkdirSync(join(dir, 'qa', 'tmp', 'test'), { recursive: true })
    mkdirSync(join(dir, 'node_modules', 'test'), { recursive: true })
    mkdirSync(join(dir, 'dist', 'test'), { recursive: true })
    writeFileSync(join(dir, 'test', 'example.js'), 'export {}\n')
    writeFileSync(join(dir, 'test', 'nested', 'deep.mjs'), 'export {}\n')
    writeFileSync(join(dir, 'pkg', 'test', 'unit.cjs'), 'module.exports = {}\n')
    writeFileSync(join(dir, 'test', 'readme.txt'), 'not js\n')
    writeFileSync(join(dir, 'tests', 'helper.js'), 'export {}\n')
    writeFileSync(join(dir, 'tests', 'foo.test.js'), 'export {}\n')
    writeFileSync(join(dir, 'tests', 'test-bar.mjs'), 'export {}\n')
    writeFileSync(join(dir, 'qa', 'tmp', 'test', 'ignored.js'), 'export {}\n')
    writeFileSync(join(dir, 'node_modules', 'test', 'ignored.js'), 'export {}\n')
    writeFileSync(join(dir, 'dist', 'test', 'ignored.js'), 'export {}\n')

    const discovered = discoverTestFiles(dir)
    assert.deepEqual(discovered, [
      'pkg/test/unit.cjs',
      'test/example.js',
      'test/nested/deep.mjs',
      'tests/foo.test.js',
      'tests/test-bar.mjs',
    ])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('needsProcessIsolation conservatively isolates global, env, cwd, timer, and prototype mutations', () => {
  assert.equal(needsProcessIsolation('import test from "node:test"; test("ok", () => {});'), false)
  // Pure reads and equality comparisons must NOT falsely isolate
  assert.equal(needsProcessIsolation('const a = process.env["X"] === "1"; const b = globalThis.foo ?? 0;'), false)
  assert.equal(needsProcessIsolation('const obj = Object.assign(Object.create(SurfaceIndex.prototype), fast)'), false)
  assert.equal(needsProcessIsolation('const env = { ...process.env, QA_REPORT: path }'), false)

  // Simple assignments
  assert.equal(needsProcessIsolation('globalThis.document = mockDoc'), true)
  assert.equal(needsProcessIsolation('Object.defineProperty(globalThis, "window", { value: {} })'), true)
  assert.equal(needsProcessIsolation('process.chdir("/tmp")'), true)
  assert.equal(needsProcessIsolation('process["chdir"]("/tmp")'), true)
  assert.equal(needsProcessIsolation('process.env.FOO = "bar"'), true)
  assert.equal(needsProcessIsolation('Date.now = () => 0'), true)
  assert.equal(needsProcessIsolation('Foo.prototype.bar = () => 1'), true)
  assert.equal(needsProcessIsolation('mock.module("x", () => ({}))'), true)
  assert.equal(needsProcessIsolation('t.mock.timers.enable()'), true)

  // Compound assignments (??=, ||=, &&=, +=, etc.)
  assert.equal(needsProcessIsolation('globalThis.OffscreenCanvas??=class{}'), true)
  assert.equal(needsProcessIsolation('globalThis.GPUBufferUsage??={UNIFORM:64,COPY_DST:8}'), true)
  assert.equal(needsProcessIsolation('global.cache ||= {}'), true)
  assert.equal(needsProcessIsolation('window.flag &&= false'), true)
  assert.equal(needsProcessIsolation('process.env.PATH += ":/bin"'), true)
  assert.equal(needsProcessIsolation('Foo.prototype.bar ??= () => 1'), true)
  assert.equal(needsProcessIsolation('setTimeout ??= mockTimer'), true)

  // Bracket access mutations
  assert.equal(needsProcessIsolation('globalThis["foo"] = 1'), true)
  assert.equal(needsProcessIsolation("globalThis[key] ??= 'v'"), true)
  assert.equal(needsProcessIsolation("process.env['X'] = '1'"), true)
  assert.equal(needsProcessIsolation("process.env['X'] ||= '1'"), true)
  assert.equal(needsProcessIsolation("process['env']['X'] = '1'"), true)
  assert.equal(needsProcessIsolation("Object.assign(process['env'], { X: '1' })"), true)
  assert.equal(needsProcessIsolation("Foo.prototype['bar'] = () => 1"), true)
  assert.equal(needsProcessIsolation("Date['now'] = () => 0"), true)

  // Delete mutations
  assert.equal(needsProcessIsolation('delete globalThis.window'), true)
  assert.equal(needsProcessIsolation("delete globalThis['foo']"), true)
  assert.equal(needsProcessIsolation('delete process.env.FOO'), true)
  assert.equal(needsProcessIsolation("delete process.env['X']"), true)
  assert.equal(needsProcessIsolation("delete process['env']['X']"), true)
  assert.equal(needsProcessIsolation("delete Foo.prototype['bar']"), true)
  assert.equal(needsProcessIsolation('delete Date.now'), true)

  // Real repo files with compound globalThis assignments must route to isolated workers
  const classified = classifyFiles(['tests/photoreal-paving.test.js', 'tests/uniform-pages.test.js'])
  assert.deepEqual(classified.isolated, ['tests/photoreal-paving.test.js', 'tests/uniform-pages.test.js'])
  assert.deepEqual(classified.shareable, [])
})

test('isolationNoneFlag adapts cleanly between Node 22 and Node 23+', () => {
  assert.equal(isolationNoneFlag('22.14.0'), '--experimental-test-isolation=none')
  assert.equal(isolationNoneFlag('22.24.0'), '--experimental-test-isolation=none')
  assert.equal(isolationNoneFlag('24.12.0'), '--test-isolation=none')
})

test('packShards preserves every file once and spreads heaviest files across shards', () => {
  const files = [
    'tests/grass-scatter.test.js',
    'tests/photoreal-vegetation.test.js',
    'tests/pilot-safety.test.js',
    'tests/a.test.js',
    'tests/b.test.js',
    'tests/c.test.js',
  ]
  const usesMap = new Set(['tests/grass-scatter.test.js', 'tests/photoreal-vegetation.test.js', 'tests/pilot-safety.test.js'])
  const shards = packShards(files, 3, usesMap)
  assert.equal(shards.length, 3)
  assert.deepEqual(shards.flat().sort(), [...files].sort())
  // Each of the three heaviest suites should start in a separate shard.
  const heavyShardIndices = ['tests/grass-scatter.test.js', 'tests/photoreal-vegetation.test.js', 'tests/pilot-safety.test.js']
    .map((f) => shards.findIndex((s) => s.includes(f)))
  assert.equal(new Set(heavyShardIndices).size, 3)
})

test('parseRunnerArgs separates worker overrides from passthrough args', () => {
  assert.deepEqual(parseRunnerArgs([]), { workers: null, passthrough: [] })
  assert.deepEqual(parseRunnerArgs(['--workers=5']), { workers: 5, passthrough: [] })
  assert.deepEqual(parseRunnerArgs(['--concurrency', '3', 'tests/a.test.js']), {
    workers: 3,
    passthrough: ['tests/a.test.js'],
  })
  assert.deepEqual(parseRunnerArgs(['--test-name-pattern=foo']), {
    workers: null,
    passthrough: ['--test-name-pattern=foo'],
  })
  assert.throws(() => parseRunnerArgs(['--workers=0']), /Invalid --workers/)
  assert.throws(() => parseRunnerArgs(['--concurrency', 'abc']), /Invalid --concurrency/)
})

test('runHybridSuite propagates test failures and shard crashes strictly (never masks exit codes)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cdlm-runner-test-'))
  try {
    mkdirSync(join(dir, 'tests'), { recursive: true })
    mkdirSync(join(dir, 'qa', 'tmp'), { recursive: true })
    writeFileSync(join(dir, 'tests', 'pass-pure.test.js'), `
      import test from 'node:test'
      import assert from 'node:assert/strict'
      test('pure pass', () => { assert.equal(1 + 1, 2) })
    `)
    writeFileSync(join(dir, 'tests', 'pass-isolated.test.js'), `
      import test from 'node:test'
      import assert from 'node:assert/strict'
      globalThis.__runnerIsolatedProbe = 42
      test('isolated pass', () => { assert.equal(globalThis.__runnerIsolatedProbe, 42) })
    `)
    // Untracked qa/tmp test must be ignored by discovery
    writeFileSync(join(dir, 'qa', 'tmp', 'ignored.test.js'), 'throw new Error("must not run")')

    const discovered = discoverTestFiles(dir)
    assert.deepEqual(discovered, ['tests/pass-isolated.test.js', 'tests/pass-pure.test.js'])
    const classified = classifyFiles(discovered, dir)
    assert.deepEqual(classified.isolated, ['tests/pass-isolated.test.js'])
    assert.deepEqual(classified.shareable, ['tests/pass-pure.test.js'])

    const okRes = await runHybridSuite({ rootDir: dir, workers: 2 })
    assert.equal(okRes.ok, true)
    assert.equal(okRes.summary.tests, 2)
    assert.equal(okRes.summary.pass, 2)
    assert.equal(okRes.summary.fail, 0)

    // Add a failing test: suite must fail strictly and report the failure block
    writeFileSync(join(dir, 'tests', 'fail-case.test.js'), `
      import test from 'node:test'
      import assert from 'node:assert/strict'
      test('intentional failure', () => { assert.equal(1, 2) })
    `)
    const failRes = await runHybridSuite({ rootDir: dir, workers: 2 })
    assert.equal(failRes.ok, false)
    assert.equal(failRes.summary.fail, 1)
    assert.ok(failRes.failures.some((b) => b.includes('intentional failure')))

    // Replace failing test with an abrupt process crash before TAP summary
    rmSync(join(dir, 'tests', 'fail-case.test.js'))
    writeFileSync(join(dir, 'tests', 'crash-case.test.js'), 'process.exit(2)\n')
    const crashRes = await runHybridSuite({ rootDir: dir, workers: 2 })
    assert.equal(crashRes.ok, false)
    assert.ok(crashRes.failures.length >= 1)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('runHybridSuite fails strictly on all-skipped suites and zero-test files (no false greens)', async () => {
  const skipDir = mkdtempSync(join(tmpdir(), 'cdlm-runner-skip-'))
  try {
    mkdirSync(join(skipDir, 'tests'), { recursive: true })
    writeFileSync(join(skipDir, 'package.json'), '{"type":"module"}\n')
    writeFileSync(join(skipDir, 'tests', 'all-skipped.test.js'), `
      import test from 'node:test'
      test('skipped case', { skip: true }, () => {})
    `)
    const skipRes = await runHybridSuite({ rootDir: skipDir, workers: 1 })
    assert.equal(skipRes.ok, false)
    assert.equal(skipRes.summary.pass, 0)
    assert.equal(skipRes.summary.skipped, 1)
    assert.ok(skipRes.failures.some((b) => b.includes('zero-pass')))
  } finally {
    rmSync(skipDir, { recursive: true, force: true })
  }

  const emptyDir = mkdtempSync(join(tmpdir(), 'cdlm-runner-empty-'))
  try {
    mkdirSync(join(emptyDir, 'tests'), { recursive: true })
    writeFileSync(join(emptyDir, 'package.json'), '{"type":"module"}\n')
    writeFileSync(join(emptyDir, 'tests', 'zero-tests.test.js'), 'export const nothingRegistered = 1\n')

    const emptyOnlyRes = await runHybridSuite({ rootDir: emptyDir, workers: 1 })
    assert.equal(emptyOnlyRes.ok, false)
    assert.ok(emptyOnlyRes.failures.some((b) => b.includes('zero-test-files=tests/zero-tests.test.js')))

    // Even when co-scheduled in the same shard with a passing test file, zero-test file must fail
    writeFileSync(join(emptyDir, 'tests', 'real-pass.test.js'), `
      import test from 'node:test'
      import assert from 'node:assert/strict'
      test('real pass', () => { assert.equal(1, 1) })
    `)
    const mixedRes = await runHybridSuite({ rootDir: emptyDir, workers: 1 })
    assert.equal(mixedRes.ok, false)
    assert.ok(mixedRes.failures.some((b) => b.includes('zero-test-files=tests/zero-tests.test.js')))
    assert.deepEqual(
      detectZeroTestFiles(
        'TAP version 13\n# Subtest: tests\\\\zero-tests.test.js\nok 1 - tests\\\\zero-tests.test.js\n',
        ['tests/zero-tests.test.js', 'tests/real-pass.test.js'],
        emptyDir
      ),
      ['tests/zero-tests.test.js']
    )
  } finally {
    rmSync(emptyDir, { recursive: true, force: true })
  }
})

test('runHybridSuite enforces a single global worker budget across shared and isolated jobs (--workers=1 serializes)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cdlm-runner-budget-'))
  try {
    mkdirSync(join(dir, 'tests'), { recursive: true })
    writeFileSync(join(dir, 'package.json'), '{"type":"module"}\n')
    const logPath = join(dir, 'timestamps.ndjson')
    const logExpr = JSON.stringify(logPath)
    const sleepCode = `
      const sab = new Int32Array(new SharedArrayBuffer(4))
      const start = process.hrtime.bigint()
      Atomics.wait(sab, 0, 0, 75)
      const end = process.hrtime.bigint()
      appendFileSync(${logExpr}, JSON.stringify({ name, start: start.toString(), end: end.toString() }) + '\\n')
    `
    writeFileSync(join(dir, 'tests', 'pure-a.test.js'), `
      import test from 'node:test'
      import { appendFileSync } from 'node:fs'
      test('pure timing', () => { const name = 'pure-a'; ${sleepCode} })
    `)
    writeFileSync(join(dir, 'tests', 'isolated-a.test.js'), `
      import test from 'node:test'
      import { appendFileSync } from 'node:fs'
      globalThis.__budgetProbeA ??= true
      test('isolated A timing', () => { const name = 'isolated-a'; ${sleepCode} })
    `)
    writeFileSync(join(dir, 'tests', 'isolated-b.test.js'), `
      import test from 'node:test'
      import { appendFileSync } from 'node:fs'
      globalThis['__budgetProbeB'] = true
      test('isolated B timing', () => { const name = 'isolated-b'; ${sleepCode} })
    `)

    const res = await runHybridSuite({ rootDir: dir, workers: 1 })
    assert.equal(res.ok, true)
    assert.equal(res.summary.pass, 3)

    const entries = readFileSync(logPath, 'utf8')
      .trim()
      .split(/\r?\n/)
      .map((ln) => JSON.parse(ln))
      .map((e) => ({ name: e.name, start: BigInt(e.start), end: BigInt(e.end) }))
      .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))

    assert.equal(entries.length, 3)
    for (let i = 1; i < entries.length; i++) {
      assert.ok(
        entries[i - 1].end <= entries[i].start,
        `Expected strictly serialized execution for --workers=1, but ${entries[i - 1].name} ended at ${entries[i - 1].end} after ${entries[i].name} started at ${entries[i].start}`
      )
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('CLI passthrough executes explicit test files with strict exit code', () => {
  const out = execFileSync(
    process.execPath,
    ['scripts/run-tests.mjs', '--test-reporter=tap', '--test-name-pattern=isolationNoneFlag', 'tests/test-runner.test.js'],
    { encoding: 'utf8' }
  )
  const tap = parseTapSummary(out)
  assert.equal(tap.parsed, true)
  assert.equal(tap.pass, 1)
  assert.equal(tap.fail, 0)
  assert.equal(extractTapFailures('not ok 1 - boom\n  ---\n  err: 1\n  ...\nok 2 - fine'), 'not ok 1 - boom\n  ---\n  err: 1\n  ...')
})

test('qa/map.mjs loadMap() isolates RoadNetwork and SurfaceIndex TypedArrays across calls', () => {
  const a = loadMap()
  const originalLookup = a.contact.lookup(0, 0)
  assert.ok(originalLookup && Number.isFinite(originalLookup.y))
  assert.ok(a.contact instanceof SurfaceIndex)

  // Mutate mutable fields, ground buffer, AND SurfaceIndex TypedArrays on map a
  a.near.list = ['sentinel']
  a.ground[0] = (a.ground[0] + 1) | 0
  a.contact.masks.fill(0)
  a.contact.cells.fill(0)
  a.contact.pool.fill(0)
  a.contact.tiles[0].pos.fill(0)
  assert.equal(a.contact.lookup(0, 0), null)

  // A subsequent loadMap() must return fresh independent buffers and exact original lookup(0, 0)
  const b = loadMap()
  assert.notEqual(a, b)
  assert.notEqual(a.near, b.near)
  assert.notEqual(a.ground.buffer, b.ground.buffer)
  assert.notEqual(a.contact, b.contact)
  assert.notEqual(a.contact.masks.buffer, b.contact.masks.buffer)
  assert.notEqual(a.contact.cells.buffer, b.contact.cells.buffer)
  assert.notEqual(a.contact.pool.buffer, b.contact.pool.buffer)
  assert.notEqual(a.contact.tiles[0].pos.buffer, b.contact.tiles[0].pos.buffer)
  assert.notDeepEqual(b.near.list, ['sentinel'])
  assert.notEqual(a.ground[0], b.ground[0])
  assert.ok(b.contact instanceof SurfaceIndex)
  assert.deepEqual(b.contact.lookup(0, 0), originalLookup)
  assert.equal(b.height(0, 0), a.height(0, 0))
})
