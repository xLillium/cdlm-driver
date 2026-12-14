// Build an offline viewer from original drives or the CSVs in a release.
// The graph stores the worst interval per column. The inspector retains every row.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {join,basename,dirname} from 'node:path'

const args=process.argv.slice(2)
assert.equal(args.length,6,'Pass new tag, old tag, new WebGPU and WebGL2 runs, then old WebGPU and WebGL2 runs')
const [current,previous,...paths]=args
for(const tag of [current,previous])assert.match(tag,/^v\d+\.\d+\.\d+$/)
assert.notEqual(current,previous)
const out=process.env.QA_OUT||'qa/tmp/drive-lens'
const read=f=>JSON.parse(readFileSync(f,'utf8'))
function load(f,version){
  if(f.endsWith('.csv')){
    const [fields,...rows]=readFileSync(f,'utf8').trim().split(/\r?\n/).map(s=>s.split(','))
    const report=read(join(dirname(f),'..','checks.json'))
    assert.equal(report.version,current)
    const stats=report.driving.find(d=>d.timingFile==='timings/'+basename(f))
    assert.ok(stats?.completed&&!stats.errors&&!stats.warnings&&!stats.collisions)
    assert.equal(stats.version,version)
    return {records:rows.map(r=>r.map(Number)),fields,stats,backend:stats.renderer,
      output:stats.resolution,config:stats.config,browser:stats.browser,quality:stats.quality}
  }
  const j=read(join(f,'drive.json'))
  assert.ok(j.finished&&!j.errors.length&&!j.warnings.length&&!j.end.collisions)
  assert.ok(j.end.audio==='running'&&!j.card&&!j.eager&&!j.prior&&!j.sampling)
  return {...j,quality:j.start.quality,backend:j.start.backend}
}
function pack(run,version){
  const {stats,records,fields,backend,config:c}=run
  assert.ok(c.guided&&c.traffic&&!c.trace&&!c.traceWindow&&!c.measure&&!c.isolate&&!c.events)
  assert.equal(c.weather,'nightrain')
  assert.equal(records.length,stats.frames)
  const indices=['ms','metres','kmh','cpu','betweenLoops','frame'].map(k=>fields.indexOf(k))
  assert.ok(indices.every(i=>i>=0))
  const buffer=Buffer.alloc(14*records.length)
  let late=0,worst=0,last,pre
  for(const [i,row] of records.entries()){
    const [ms,distance,speed,cpu,wait,frame]=indices.map(j=>row[j])
    assert.ok([ms,distance,speed,cpu,wait,frame].every(Number.isFinite))
    if(i>0){
      assert.equal(frame,last+1,'Incomplete frame sequence')
      assert.ok(distance>=pre,'Tour must progress monotonically')
    }else assert.ok(Math.abs(distance-134)<1)
    assert.ok(ms>0&&distance<1580&&speed>=0)
    if(ms>1000/60)late++
    worst=Math.max(worst,ms)
    const offset=i*14
    buffer.writeUInt32LE(Math.round(ms*100),offset)
    buffer.writeUInt32LE(Math.round(distance*100),offset+4)
    buffer.writeUInt16LE(Math.round(speed*100),offset+8)
    buffer.writeUInt16LE(Math.round(cpu*100),offset+10)
    buffer.writeUInt16LE(Math.round(wait*100),offset+12)
    last=frame
    pre=distance
  }
  assert.ok(pre>1578)
  assert.equal(stats.worst,worst)
  assert.equal(stats.late,late)
  return {version,backend,frames:records.length,p99:stats.p99,late,worst,data:buffer.toString('base64')}
}
const list=paths.map((path,i)=>load(path,i<2?current:previous))
for(const item of list)for(const key of ['browser','quality','output','config'])
  assert.deepEqual(item[key],list[0][key],key)
const {browser,output,quality}=list[0]
assert.match(browser,/^\d+(?:\.\d+)*$/)
assert.deepEqual(output,[1920,1080])
assert.equal(quality,'high')
assert.deepEqual(list.map(r=>r.backend),['WebGPU','WebGL2','WebGPU','WebGL2'])
const runs=list.map((d,i)=>pack(d,i<2?current:previous))
const template=readFileSync(new URL('./drive-lens.html',import.meta.url),'utf8')
const html=template.replace('/*DRIVES*/',()=>JSON.stringify(runs)).replaceAll('{{version}}',current)
  .replaceAll('{{browser}}',browser.split('.')[0])
mkdirSync(out,{recursive:true})
assert.ok(existsSync(join(out,'falloux.jpg')),'Put the in-game cover shot falloux.jpg in QA_OUT')
writeFileSync(join(out,'drive.html'),html)
console.log(runs.map(d=>[d.version,d.backend,d.frames,d.late,d.worst]),Buffer.byteLength(html),'bytes')
