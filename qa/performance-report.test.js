import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

function report(kind,samples){
  const root=mkdtempSync(join(tmpdir(),'langeais-timings-'))
  try{
    const path=join(root,'report.json')
    const script=fileURLToPath(new URL('./'+kind+'-report.mjs',import.meta.url))
    const dirs=samples.map((sample,i)=>{
      const dir=join(root,String(i))
      mkdirSync(dir)
      writeFileSync(join(dir,kind+'.json'),JSON.stringify(sample))
      return dir
    })
    const result=spawnSync(process.execPath,[script,...dirs],{
      env:{...process.env,QA_REPORT:path},encoding:'utf8'
    })
    if(result.error)throw result.error
    if(result.status!==0)throw Error(result.stderr)
    return JSON.parse(readFileSync(path,'utf8'))
  }finally{rmSync(root,{recursive:true,force:true})}
}

function drive(gaps){
  const fields=['ms','cpu','metres','kmh','draws','triangles','frame']
  fields[19]='sceneScale'
  const records=gaps.map((ms,i)=>{
    const row=[ms,7,0,45,300,800000,i+4]
    row[19]=1
    return row
  })
  return {browser:'test',config:{},params:'quality=high',output:[1920,1080],
    errors:[],warnings:[],start:{collisions:0},finished:true,fields,records,
    end:{graphics:'high',backend:'WebGPU',collisions:0,audio:'running'}}
}

test('drive medians weight runs equally and pooled intervals retain the hitch',()=>{
  const fast=drive([8,8,8,8]),slow=drive([10,70])
  slow.records[0][1]=62
  slow.records[1][19]=.75
  const {runs,pooled,medianFps}=report('drive',[fast,slow])
  assert.deepEqual(runs.map(r=>r.fps),[125,25])
  assert.equal(medianFps,75)
  assert.equal(pooled.fps,53.57)
  assert.equal(pooled.withinBudgetPct,66.67)
  assert.equal(pooled.callbackOverBudgetPct,16.67)
  assert.equal(pooled.cpu99Ms,62)
  assert.equal(pooled.cpuWorstMs,62)
  assert.equal(pooled.cpuOverTwo,1)
  assert.deepEqual(runs[1].longestGap,{ms:70,frame:5,metres:0,previousCpuMs:62})
  assert.deepEqual(runs[1].slowestCallback,{cpuMs:62,frame:4,metres:0,nextGapMs:70})
  assert.equal(runs[0].longestGap.previousCpuMs,null)
  assert.equal(pooled.over50,1)
  assert.equal(pooled.p95Ms,70)
  assert.equal(pooled.nativePct,83.33)
})

test('one-second windows include the boundary frame and never join partial drives',()=>{
  const exact=drive([...Array(119).fill(8),48,...Array(80).fill(8)])
  const interrupted=drive([1500,...Array(40).fill(8)])
  const {runs,pooled}=report('drive',[exact,interrupted])
  assert.deepEqual(runs[0].cadence,{seconds:1,atLeast120:1})
  assert.deepEqual(runs[1].cadence,{seconds:1,atLeast120:0})
  assert.deepEqual(pooled.cadence,{seconds:2,atLeast120:1})
  assert.equal(runs[1].longestGap.previousCpuMs,null)
})

test('incomplete or profiled drives cannot enter a timing comparison',()=>{
  const sample=drive([8,8])
  sample.records[1][6]++
  assert.throws(()=>report('drive',[sample]),/Missing frames/)
  assert.throws(()=>report('drive',[{...sample,sampling:true}]),/uninstrumented drive/)
})

test('startup keeps the revisit separate and counts time waiting for the first callback',()=>{
  const visit=(ready,wait,draw)=>({
    ready,paint:120,first:wait+draw,draws:[10,23,48],
    state:{screen:'play',car:'rive',audio:'running',graphics:'high',backend:'WebGPU'},
    stats:{screen:'title'},resources:[['/asset',5,10,1234]],
    input:[[0,wait,draw],[8,9,7],[17,18,6]],framesOver:1
  })
  const log={browser:'test',width:1920,height:1080,disk:true,mbit:100,
    errors:[],warnings:[],budgetMs:1000/120,runs:[visit(800,3,7),visit(600,8,13)]}
  const {groups}=report('startup',[log])
  const first=groups['WebGPU first'],second=groups['WebGPU revisit']
  assert.equal(first.medianNavigationToTitleMs,800)
  assert.equal(first.medianLongestLoadingIntervalMs,25)
  assert.equal(first.medianFirstPaintWithContentMs,120)
  assert.equal(second.medianNavigationToTitleMs,600)
  assert.equal(second.medianEnterToCallbackMs,8)
  assert.equal(second.medianFirstCallbackMs,13)
  assert.equal(second.medianEnterToSubmissionMs,21)
  assert.equal(second.late,1)
  assert.equal(second.intervals,2)
})
