import {loadMap} from './map.mjs'
import {track,project} from '../src/math.js'
import {writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const net=loadMap()
const walk=track(net.map.paths.find(p=>p.id===1297372552).pts.map(([x,z])=>({x,z})))
let y=net.height(walk.at(13).x,walk.at(13).z,39.56),maxStep=0,under=0,minGap=Infinity,hits=[]
const profile=[]
for(let s=13;s<61;s+=.15){
  const {x,z}=walk.at(s)
  const low=net.height(x,z,y)
  const deck=net.deckAt(x,z)
  maxStep=Math.max(maxStep,Math.abs(y-low))
  if(deck){
    under++
    minGap=Math.min(minGap,net.headroom(x,z,low)-low+.34)
    if(under%10===0)profile.push({x,z,low,deck:deck.y})
  }
  for(const seg of net.walls.at(x,z)){
    if(seg.feature.top!=null&&(seg.feature.top<low+.08||seg.feature.base>low+1.68))continue
    const t=project(seg,x,z)
    if(Math.hypot(x-seg.x-seg.dx*t,z-seg.z-seg.dz*t)<.27)hits.push(seg.feature.id)
  }
  y=low
}
const report={length:48,under,maxStep,minGap,hits:[...new Set(hits)],profile}
console.log(report)
assert(under>40&&minGap>4.8&&maxStep<.23&&hits.length===0)
writeFileSync('artifacts/towpath.json',JSON.stringify(report,null,2))
