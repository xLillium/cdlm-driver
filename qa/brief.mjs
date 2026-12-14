// One line per tested renderer / resolution. The raw report stays on disk.
// Use a release tag, path to checks.json, or one or more live drive.json files.
import { readFileSync, readdirSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strict as assert } from 'node:assert'

const here = fileURLToPath(import.meta.url)
const root = fileURLToPath(new URL('../docs/releases/', import.meta.url))
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const count = n => Number.isSafeInteger(n) && n >= 0
const version = /^v\d+\.\d+\.\d+$/

// Early captures used version. Later ones include a build and sometimes
// several render paths on the same build. Keep all repeats of the default.
export function brief(data) {
  assert.ok(version.test(data.version) || data.version === 'live', 'Missing release version')
  assert.ok(Array.isArray(data.driving) && data.driving.length, 'No drive evidence')
  const rows = new Map()
  let excluded = 0
  for (const r of data.driving) {
    const build = r.build ?? r.version ?? data.version
    if (build !== data.version || (r.variant ?? 'default') !== 'default') {
      excluded++
      continue
    }
    const {renderer, resolution, quality, budgetMs, frames, late, worst} = r
    assert.ok(renderer && quality && resolution?.length === 2 && resolution.every(x => count(x) && x > 0),
      'Missing renderer, quality or dimensions')
    assert.ok(Number.isFinite(budgetMs) && budgetMs > 0 && count(frames) && frames > 0 &&
      count(late) && late <= frames && Number.isFinite(worst) && worst > 0, 'Invalid timing data')
    assert.ok((worst > budgetMs) === (late > 0), 'Peak and late count contradict each other')
    assert.ok(typeof r.completed === 'boolean' && [r.collisions,r.errors,r.warnings].every(count),
      'Incomplete safety checks')
    const key = [renderer, resolution.join('x'), quality, budgetMs].join(' ')
    if (!rows.has(key)) rows.set(key, {
      renderer, resolution, quality, budgetMs, runs:0, frames:0, late:0, worst:0, scaled:0,
      incomplete:0, collisions:0, errors:0, warnings:0,
    })
    const group = rows.get(key)
    group.runs++
    for (const k of ['frames','late','collisions','errors','warnings']) group[k] += r[k]
    if (!r.completed) group.incomplete++
    group.worst = Math.max(group.worst, worst)
    if (r.scaleCounts == null) group.scaled = null
    else {
      const pairs = Object.entries(r.scaleCounts)
      assert.ok(pairs.every(([s,n]) => Number.isFinite(+s) && +s > 0 && count(n)) &&
        pairs.reduce((a,[,n]) => a+n,0) === frames, 'Scale counts differ from frame count')
      if (group.scaled !== null) for (const [s,n] of pairs) if (+s < 1) group.scaled += n
    }
  }
  assert.ok(rows.size, 'No runs match the shipping build and default path')
  return {version:data.version, runtime:data.runtime?.slice(0,12), tests:data.unitTests,
    excluded, groups:[...rows.values()]}
}

export function live(d) {
  const scaleCounts = {}, ms = d.fields.indexOf('ms'), scale = d.fields.indexOf('sceneScale')
  assert.ok(ms >= 0 && d.records.length === d.stats.frames, 'Missing live intervals')
  let late = 0, worst = 0
  for (const row of d.records) {
    assert.ok(Number.isFinite(row[ms]) && row[ms] > 0, 'Invalid interval')
    if (row[ms] > d.budget) late++
    worst = Math.max(worst,row[ms])
    if (scale >= 0) scaleCounts[row[scale]] = (scaleCounts[row[scale]] ?? 0) + 1
  }
  assert.ok(late === d.stats.late && worst === d.stats.worst, 'Recorded intervals disagree with live statistics')
  const test = d.config
  const instrumented = !!(d.eager || d.card || d.sampling || d.resources?.length ||
    test.measure || test.isolate || test.traceWindow || test.trace)
  const report = brief({version:'live', driving:[{
    renderer:d.end.backend, resolution:d.output, quality:d.end.quality, budgetMs:d.budget,
    frames:d.records.length, late, worst, scaleCounts:scale < 0 ? null : scaleCounts,
    collisions:d.end.collisions - d.start.collisions, completed:d.finished,
    errors:d.errors.length, warnings:d.warnings.length,
  }]})
  return {...report, instrumented, route:[test.from,test.to], camera:test.view, weather:test.weather}
}

export function format(result) {
  const {version, runtime, tests, excluded, groups, route, instrumented} = result
  const header = route
    ? ['live', route.join('–')+'m', result.weather, result.camera, instrumented?'instrumented':'']
    : [version, runtime, tests != null ? tests+' tests' : '', excluded ? excluded+' other runs excluded' : '']
  return [header.filter(Boolean).join(' · '), ...groups.map(g => [
    g.renderer, g.resolution.join('×'), g.quality, g.runs+(g.runs === 1 ? ' run' : ' runs'),
    g.late+'/'+g.frames+' over '+g.budgetMs.toFixed(2)+'ms', 'worst '+g.worst+'ms',
    'scaled '+(g.scaled ?? '?'), 'incomplete '+g.incomplete, 'collisions '+g.collisions,
    'errors '+g.errors, 'warnings '+g.warnings,
  ].join(' '))].join('\n')
}

function main(args) {
  const json = args.includes('--json'), all = args.includes('--all')
  let targets = args.filter(x => !['--json','--all'].includes(x))
  if (!targets.length || all) {
    assert.ok(!targets.length, 'Choose --all or explicit inputs')
    const tags = readdirSync(root).filter(x => version.test(x))
      .sort((a,b) => a.localeCompare(b,'en',{numeric:true}))
    // Tooling releases do not add driving data. Only pick measured versions.
    const measured = tags.filter(t => readdirSync(join(root,t)).includes('checks.json'))
    targets = all ? measured : measured.slice(-1)
  }
  assert.ok(targets.length, 'No measured releases found')
  const results = targets.map(t => {
    const path = version.test(t) ? join(root,t,'checks.json') : t
    const d = read(path)
    if (version.test(t)) assert.equal(d.version,t)
    if (basename(path) === 'drive.json') return {source:t,...live(d)}
    return brief(d)
  })
  console.log(json ? JSON.stringify(results) : results.map((r,i) =>
    (r.source && targets.length > 1 ? targets[i]+'\n' : '')+format(r)).join('\n'))
}

if (process.argv[1] && resolve(process.argv[1]) === here) {
  try { main(process.argv.slice(2)) }
  catch (e) { console.error(e.message); process.exitCode = 1 }
}
