import test from 'node:test'
import assert from 'node:assert/strict'
import {wallFeet} from '../src/landscape-craft.js'

const grade=(x,z)=>40+.05*x-.02*z
// Two occupied cells and a sentinel row value per original record.
function survey(nx=8,nz=6){
  const starts=new Uint32Array(nx*nz+1),filled=new Map([[3,2],[20,1],[nx*nz-1,3]])
  for(let i=0;i<nx*nz;i++)starts[i+1]=starts[i]+(filled.get(i)??0)
  const data=Float32Array.from({length:starts.at(-1)*8},(_,i)=>1000+i)
  return {starts,data,nx,nz,west:0,north:0,size:5,pad:1.36}
}
const rows=({starts,data},cell)=>Array.from({length:starts[cell+1]-starts[cell]},
  (_,i)=>[...data.subarray((starts[cell]+i)*8,(starts[cell]+i+1)*8)])
const metres=([x,z,u,v,len,y,slope],px,pz)=>{
  const t=Math.min(len,Math.max(0,(px-x)*u+(pz-z)*v))
  return {d:Math.hypot(px-x-u*t,pz-z-v*t),y:y+slope*t}
}

test('wall feet extend the margin survey without disturbing an existing edge',()=>{
  const field=survey(),next=wallFeet(field,[[6,7,27,16,.2,39,42,0]],grade)
  assert.equal(next.starts.length,field.starts.length)
  assert.equal(next.starts.at(-1)*8,next.data.length)
  let added=0
  for(let cell=0;cell<field.nx*field.nz;cell++){
    assert.ok(next.starts[cell+1]>=next.starts[cell])
    const before=rows(field,cell),after=rows(next,cell)
    assert.deepEqual(after.slice(0,before.length),before)
    for(const row of after.slice(before.length)){
      added++
      // Channel 2 is read by the soil alone, never by the road or paths.
      assert.equal(row[7],2)
      assert.ok(row[4]>0&&row[4]<=6)
    }
  }
  assert.ok(added>0)
})

test('both faces of a wall are found from any cell within the blend width',()=>{
  const next=wallFeet(survey(),[[6,7,27,16,.2,39,42,0]],grade)
  const length=Math.hypot(21,9),u=21/length,v=9/length
  for(let s=0;s<=length;s+=.37)for(const side of [-1,1])for(const off of [0,.4,1.3]){
    const r=side*(.2+off),x=6+u*s-v*r,z=7+v*s+u*r
    const near=rows(next,Math.floor(x/5)+8*Math.floor(z/5)).filter(r=>r[7]===2).map(r=>metres(r,x,z))
    const best=near.sort((a,b)=>a.d-b.d)[0]
    assert.ok(Math.abs(best.d-off)<.001,'at '+s)
    // The shader rejects an edge more than 46 cm above or below the soil.
    assert.ok(Math.abs(best.y-grade(x,z))<.1)
  }
})

test('fences, hedges, stubs and walls off the map leave the survey as it was',()=>{
  const field=survey()
  const segments=[[6,7,27,16,.2,39,42,1],[6,7,27,16,.2,39,42,2],[6,7,6.01,7,.2,39,42,0],[-90,-90,-80,-90,.2,39,42,0]]
  assert.equal(wallFeet(field,segments,grade),field)
})
