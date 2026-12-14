import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

// Pass directories produced by startup.mjs, one per browser process.
// Runs with a CPU profiler attached cannot be mixed into these readings.
const dirs=process.argv.slice(2)
assert.ok(dirs.length,'Pass one or more Chromium startup sample directories')
const round=x=>Math.round(x*100)/100
function median(values){
  const a=values.slice().sort((x,y)=>x-y)
  const i=a.length>>1
  return round(a.length%2?a[i]:(a[i-1]+a[i])/2)
}
const conditions=new Set(),groups=new Map()
for(const path of dirs){
  const log=JSON.parse(readFileSync(join(path,'startup.json'),'utf8'))
  assert.ok(!log.sampled&&!log.captured)
  assert.deepEqual(log.errors,[])
  assert.deepEqual(log.warnings,[])
  assert.equal(log.runs.length,2)
  for(const [index,d] of log.runs.entries()){
    const {state,input,draws}=d
    assert.deepEqual([d.stats.screen,state.screen,state.car,state.audio],['title','play','rive','running'])
    const label=state.backend+(index?' revisit':' first')
    const rows=groups.get(label)??[]
    groups.set(label,rows)
    conditions.add(JSON.stringify([log.browser,log.width,log.height,state.quality,input.length]))
    const intervals=input.slice(1).map((v,i)=>v[0]-input[i][0])
    const gaps=draws.slice(1).map((t,i)=>t-draws[i])
    assert.ok(gaps.length>0&&intervals.length>0)
    assert.equal(d.framesOver,intervals.filter(x=>x>1000/60).length)
    rows.push({
      navigationToTitleMs:round(d.ready),firstPaintWithContentMs:round(d.paint),
      longestLoadingIntervalMs:round(Math.max(...gaps)),
      enterToSubmissionMs:round(d.first),transferredBytes:d.resources.reduce((s,r)=>s+r[3],0),
      intervals:intervals.length,late:d.framesOver,worstMs:round(Math.max(...intervals))
    })
  }
}
assert.equal(conditions.size,1,'Run all samples with the same browser and quality settings')
const [browser,width,height,quality,frames]=JSON.parse([...conditions][0])
const result={browser,width,height,quality,frames,budgetMs:1000/60,groups:{}}
for(const [label,rows] of groups){
  const mid=key=>median(rows.map(r=>r[key]))
  const total=key=>rows.reduce((s,r)=>s+r[key],0)
  const summary={
    count:rows.length,medianNavigationToTitleMs:mid('navigationToTitleMs'),
    medianLongestLoadingIntervalMs:mid('longestLoadingIntervalMs'),
    medianEnterToSubmissionMs:mid('enterToSubmissionMs'),
    medianTransferredBytes:mid('transferredBytes'),
    late:total('late'),intervals:total('intervals'),worstMs:Math.max(...rows.map(r=>r.worstMs))
  }
  result.groups[label]={...summary,runs:rows}
  console.log(label,summary.medianNavigationToTitleMs,'ms to title,',summary.medianLongestLoadingIntervalMs,
    'ms loading gap,',summary.medianEnterToSubmissionMs,'ms to submit,',summary.late,'late of',summary.intervals,
    'worst',summary.worstMs)
}
if(process.env.QA_REPORT)writeFileSync(process.env.QA_REPORT,JSON.stringify(result,null,2)+'\n')
