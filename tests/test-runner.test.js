import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  classifyFiles,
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

test('discoverTestFiles finds all repo test suites and skips node_modules, dist, and qa/tmp', () => {
  const files = discoverTestFiles()
  assert.ok(files.includes('qa/pacing.test.js'))
  assert.ok(files.includes('tests/delivery-cache.test.js'))
  assert.ok(files.includes('tests/test-runner.test.js'))
  assert.ok(files.every((f) => !f.startsWith('node_modules/') && !f.startsWith('dist/') && !f.startsWith('qa/tmp/')))
  assert.ok(files.length >= 145)
})

test('needsProcessIsolation conservatively isolates global, env, cwd, timer, and prototype mutations', () => {
  assert.equal(needsProcessIsolation('import test from "node:test"; test("ok", () => {});'), false)
  assert.equal(needsProcessIsolation('globalThis.document = mockDoc'), true)
  assert.equal(needsProcessIsolation('Object.defineProperty(globalThis, "window", { value: {} })'), true)
  assert.equal(needsProcessIsolation('delete globalThis.window'), true)
  assert.equal(needsProcessIsolation('process.chdir("/tmp")'), true)
  assert.equal(needsProcessIsolation('process.env.FOO = "bar"'), true)
  assert.equal(needsProcessIsolation('Date.now = () => 0'), true)
  assert.equal(needsProcessIsolation('Foo.prototype.bar = () => 1'), true)
  assert.equal(needsProcessIsolation('mock.module("x", () => ({}))'), true)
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

test('qa/map.mjs loadMap() returns fresh independent RoadNetwork instances while sharing frozen SurfaceIndex', () => {
  const a = loadMap()
  const b = loadMap()
  assert.notEqual(a, b)
  assert.notEqual(a.near, b.near)
  assert.notEqual(a.ground.buffer, b.ground.buffer)
  // Mutating a's mutable fields and ground buffer must not affect b
  a.near.list = ['sentinel']
  a.ground[0] = (a.ground[0] + 1) | 0
  assert.notDeepEqual(b.near.list, ['sentinel'])
  assert.notEqual(a.ground[0], b.ground[0])
  // Read-only SurfaceIndex is shared and frozen
  assert.equal(a.contact, b.contact)
  assert.equal(Object.isFrozen(a.contact), true)
  assert.equal(Object.isFrozen(a.contact.tiles), true)
  assert.equal(a.height(0, 0), b.height(0, 0))
})
