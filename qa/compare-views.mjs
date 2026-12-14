// Compare the actual frame buffer on two hosts with a previous release
// as a negative control. Use named static shots and the same GPU backend.
// Versioned gallery files are deliberately never the input to this check.
import {readFileSync as file} from 'node:fs'
import {join} from 'node:path'
import {PNG} from 'pngjs'
import assert from 'node:assert/strict'

const [old,current,candidate,...ids]=process.argv.slice(2)
assert.ok(old&&current&&candidate&&ids.length,'Expected old, current, candidate and at least one shot')
const reports=[old,current,candidate].map(src=>{
  const j=JSON.parse(file(join(src,'report.json')))
  assert.deepEqual(j.errors,[])
  assert.deepEqual(j.warnings,[])
  return j
})
const {backend,width,height}=reports[1]
for(const id of ids){
  const [a,b,c]=reports.map(({rows})=>rows.find(r=>r.id===id))
  assert.ok(a&&b&&c,id)
  for(const [j,r] of reports.entries()){
    assert.deepEqual([r.width,r.height,r.backend],[width,height,backend])
    const view=[a,b,c][j]
    for(const k of ['location','quaternion','fov','name','utc'])assert.deepEqual(view[k],b[k],id+' '+k)
  }
  const sources=[old,current,candidate].map(dir=>{
    const d=PNG.sync.read(file(join(dir,id+'.png')))
    assert.equal(d.width,width)
    assert.equal(d.height,height)
    return d.data
  })
  let changed=0,correct=0,error=0,delta=0
  for(let i=0;i<width*height*4;i+=4){
    let before=0,after=0
    for(let k=i;k<i+3;k++){
      before+=Math.abs(sources[0][k]-sources[1][k])
      after+=Math.abs(sources[2][k]-sources[1][k])
    }
    error+=after
    delta+=before
    // Strong edges and colours only. Whole-frame averages alone would
    // miss a small feature disappearing against an unchanged background.
    if(before>45){
      changed++
      if(after<before*.5)correct++
    }
  }
  const mean=v=>+(v/(3*width*height)).toFixed(4)
  console.log(backend,id,{changed,correct,change:mean(delta),error:mean(error)})
  assert.ok(changed>500,id+' does not distinguish the releases')
  assert.ok(correct>=.95*changed,id+' has fewer than 95% of the expected strong changes')
  assert.ok(error<delta*.12,id+' differs from the local capture')
}
