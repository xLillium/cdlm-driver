import {loadMap} from './map.mjs'
import {strict as assert} from 'node:assert'
import {writeFileSync} from 'node:fs'
const n=loadMap()
const {x,z,dx,dz,len}=n.deck
const rows=[]
for(const side of ['south','north'])for(const offset of [-2.81,-2.14,-1.12,-.1,.1,1.12,2.14,2.81]){
  let maxStep=0,maxDelta=0,uncovered=0,misplaced=[],last=null
  for(let i=-500;i<=500;i++){
    const s=i*.02+(side==='south'?0:len)
    const u=x+(s*dx-offset*dz)/len,v=z+(s*dz+offset*dx)/len
    const a=n.contact.lookup(u,v,46)
    const y=n.height(u,v,46)
    if(last!=null)maxStep=Math.max(maxStep,Math.abs(y-last))
    maxDelta=Math.max(maxDelta,Math.abs(y-a.y))
    if(a.code!==2){
      uncovered++
      if(misplaced.length<3)misplaced.push([s,a.code,a.y])
    }
    last=y
  }
  rows.push({side,offset,maxStep,maxDelta,uncovered,misplaced})
}
console.table(rows.map(({misplaced,...row})=>row))
const problems=rows.filter(q=>q.maxStep>.025||q.maxDelta>.013||q.uncovered>1)
console.log(problems.slice(0,2))
assert(!problems.length)
writeFileSync('artifacts/deck.json',JSON.stringify({samples:rows.length*1001,rows},null,2))
