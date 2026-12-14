import {loadMap} from './map.mjs'
import {random} from '../src/math.js'
import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

// Compare the height-only wheel and foot queries to full road descriptions.
// Exercise both levels of every mapped deck and the exact edge of its kerb.
const net=loadMap(),roll=random(37130),tour=net.getIntro(true)
const report={queries:0,levels:0,deck:0,curbs:0,wet:0,unindexed:0,maxDifference:0}
function test(x,z,h){
  const q=net.sample(x,z,h)
  const n=net.height(x,z,h)
  report.queries++
  if(q.curb)report.curbs++
  if(q.wet)report.wet++
  if(q.bridge)report.deck++
  if(h!=null&&h<q.y-3)report.levels++
  if(!net.contact)report.unindexed++
  report.maxDifference=Math.max(report.maxDifference,Math.abs(n-q.y))
  assert.equal(n,q.y)
}
for(let s=0;s<tour.length;s+=.35){
  for(const off of [-4.3,-3.006,-3.005,-.79,0,.79,3.005,3.006,4.35]){
    const p=tour.at(s,off)
    test(p.x,p.z,p.y)
    if(s<700)test(p.x,p.z,36)
  }
}
for(const w of net.map.ways){
  if(!w.route)continue
  for(let s=0;s<w.route.length;s+=4.75){
    const p=w.route.at(s,(roll()-.5)*(w.width+5))
    test(p.x,p.z,p.y)
    test(p.x,p.z,null)
  }
}
const [x0,z0,x1,z1]=net.extent
for(let i=0;i<32000;i++)test(x0+roll()*(x1-x0),z0+roll()*(z1-z0),i%2?null:30+roll()*83)
net.contact=null
for(let s=0;s<tour.length;s+=1.2){
  const p=tour.at(s,roll()*10-5)
  test(p.x,p.z,p.y)
}
assert.ok(report.curbs&&report.wet&&report.deck&&report.levels&&report.unindexed)
console.log(report)
if(process.env.QA_OUT){
  mkdirSync(process.env.QA_OUT,{recursive:true})
  writeFileSync(join(process.env.QA_OUT,'ground.json'),JSON.stringify(report,null,2)+'\n')
}
