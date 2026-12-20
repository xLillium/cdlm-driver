// Compare independent WebGPU runs of the same route. Weight each drive
// equally in the median fps and keep every gap in the pooled percentiles.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const dirs=process.argv.slice(2)
assert.ok(dirs.length,'Pass one or more QA_OUT directories from drivetime.mjs')
const round=x=>Math.round(x*100)/100
const mean=values=>values.reduce((sum,n)=>sum+n,0)/values.length
const sorted=values=>values.slice().sort((a,b)=>a-b)
const percentile=(values,p)=>values[Math.ceil(p*values.length)-1]
const median=values=>{
  const a=sorted(values)
  return round((a[(a.length-1)>>1]+a[a.length>>1])/2)
}
const budget=1000/120
// Count completed frames in (start, end] for each full second of one
// drive. A hitch spanning two windows only submits a frame in the latter.
// Accumulate the logged milliseconds as integer hundredths to avoid drift.
function cadence(records){
  let elapsed=0,frames=0,window=0,atLeast120=0
  for(const row of records){
    elapsed+=Math.round(row[0]*100)
    const index=Math.ceil(elapsed/100000)-1
    if(index!==window){
      if(frames>=120)atLeast120++
      frames=0
      window=index
    }
    frames++
  }
  if(elapsed%100000===0&&frames>=120)atLeast120++
  return {seconds:Math.floor(elapsed/100000),atLeast120}
}
function summary(records){
  const ms=sorted(records.map(r=>r[0])),cpu=sorted(records.map(r=>r[1]))
  const late=ms.filter(x=>x>budget).length
  const overTwo=ms.filter(x=>x>budget*2).length
  return {
    frames:ms.length,fps:round(1000/mean(ms)),late,overTwo,
    over33:ms.filter(x=>x>1000/30).length,over50:ms.filter(x=>x>50).length,
    withinBudgetPct:round(100*(1-late/ms.length)),overTwoPct:round(100*overTwo/ms.length),
    p95Ms:percentile(ms,.95),p99Ms:percentile(ms,.99),worstMs:ms.at(-1),
    cpu50Ms:median(cpu),cpu95Ms:percentile(cpu,.95),cpu99Ms:percentile(cpu,.99),
    cpuWorstMs:cpu.at(-1),cpuOverTwo:cpu.filter(x=>x>budget*2).length,
    callbackOverBudgetPct:round(100*cpu.filter(x=>x>budget).length/cpu.length),
    avgTriangles:Math.round(mean(records.map(r=>r[5]))),avgDraws:Math.round(mean(records.map(r=>r[4]))),
    nativePct:round(100*records.filter(r=>r[19]===1).length/ms.length)
  }
}
// A row's RAF interval ends *before* that row's callback runs. Report
// the neighbours within this drive only. A long gap alone cannot tell
// us whether submission, the GPU or the browser delayed the next tick.
function extremes(records){
  let gap=0,slow=0
  for(let i=1;i<records.length;i++){
    if(records[i][0]>records[gap][0])gap=i
    if(records[i][1]>records[slow][1])slow=i
  }
  const interval=records[gap],callback=records[slow]
  return {
    longestGap:{ms:interval[0],metres:interval[2],frame:interval[6],previousCpuMs:records[gap-1]?.[1]??null},
    slowestCallback:{cpuMs:callback[1],metres:callback[2],frame:callback[6],nextGapMs:records[slow+1]?.[0]??null}
  }
}
let settings
const all=[],runs=[]
for(const dir of dirs){
  const data=JSON.parse(readFileSync(join(dir,'drive.json'),'utf8'))
  const {browser,config,params,output,records,end,fields}=data
  assert.ok(!data.eager&&!data.sampling&&!data.card&&!data.prior&&!config.trace&&
    !config.traceWindow&&!config.measure&&!config.isolate,'Use an uninstrumented drive')
  assert.deepEqual(data.errors,[])
  assert.deepEqual(data.warnings,[])
  assert.equal(end.backend,'WebGPU')
  assert.equal(end.audio,'running')
  assert.equal(end.collisions,data.start.collisions)
  assert.ok(data.finished&&records.length,'Route incomplete')
  const conditions={browser,params,graphics:end.graphics,output,config}
  settings??=conditions
  assert.deepEqual(conditions,settings,'Run with matching browser, route, graphics and resolution')
  for(const [i,name] of [[0,'ms'],[1,'cpu'],[2,'metres'],[4,'draws'],[5,'triangles'],[6,'frame'],[19,'sceneScale']])
    assert.equal(fields[i],name)
  for(const row of records){
    assert.ok(row[0]>0&&row[1]>=0&&row[19]>0)
    all.push(row)
  }
  assert.ok(records.every((r,i)=>!i||r[6]===records[i-1][6]+1),'Missing frames')
  runs.push({...summary(records),cadence:cadence(records),...extremes(records)})
}
const report={settings,medianFps:median(runs.map(r=>r.fps)),pooled:summary(all),runs}
report.pooled.cadence={
  seconds:runs.reduce((n,r)=>n+r.cadence.seconds,0),
  atLeast120:runs.reduce((n,r)=>n+r.cadence.atLeast120,0)
}
console.log('Median fps',report.medianFps,'from',runs.map(r=>r.fps))
console.log('All intervals',report.pooled)
if(process.env.QA_REPORT)writeFileSync(process.env.QA_REPORT,JSON.stringify(report,null,2)+'\n')
