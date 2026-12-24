import test from 'node:test'
import assert from 'node:assert/strict'
import {track} from '../src/math.js'
import {roadField} from '../src/road-craft.js'
import {shoulderWear} from '../src/verges.js'
import {trackWords} from '../src/tyre-tracks.js'

const route=track([{x:0,z:0,y:42},{x:0,z:144,y:49.2}])
const way={id:37,width:5.8,route,paved:true}
function survey(w){
  return roadField({extent:[-12,-6,12,150],map:{ways:[w]}},[],!w.paved,trackWords)
}
function cuts({starts,data},cell){
  const rows=[]
  for(let i=starts[cell]*8;i<starts[cell+1]*8;i+=8){
    if(data[i+7]< -2)rows.push([...data.subarray(i,i+8)])
  }
  return rows
}

test('reinstatements are deterministic and respect the road grade and tyre history reserve',()=>{
  const field=survey(way),{starts,data}=field
  assert.deepEqual(data,survey(way).data)
  assert.equal(8*starts.at(-1)+trackWords,data.length)
  assert.ok(data.subarray(-trackWords).every(x=>x===0))
  const stations=new Set()
  for(let i=0;i<starts.length-1;i++)for(const [x,z,u,v,len,y,grade,tag] of cuts(field,i)){
    stations.add(z)
    assert.ok(Math.abs(Math.hypot(u,v)-1)<1e-6)
    assert.ok(len>.35&&len<3.6)
    assert.ok(Math.abs(y+grade*len-route.heightAt(z+v*len))<1e-5)
    assert.ok(Math.abs(x)-tag-2<way.width/2)
  }
  assert.ok(stations.size>=3)
})

test('the D952 trench and its seal reach all four cells at the grid crossing',()=>{
  const field=survey({...way,id:345780728,width:3.7,one:true})
  const rows=[]
  for(const z of [35.9,36.1])for(const x of [-1.6,1.6]){
    const cell=Math.floor((z-field.north)/6)*field.nx+Math.floor((x-field.west)/6)
    const list=cuts(field,cell)
    assert.equal(list.length,1)
    rows.push(list[0])
  }
  for(const row of rows)assert.deepEqual(row,rows[0])
  assert.ok(-rows[0][7]-2>1.6)
})

test('utility cuts skip suspended decks, rings, private drives and loose tracks',()=>{
  for(const flags of [{bridge:true},{ring:true},{private:true},{paved:false}]){
    const field=survey({...way,...flags})
    for(let i=0;i<field.starts.length-1;i++)assert.equal(cuts(field,i).length,0)
  }
})

test('washouts follow the asphalt side and grade without shifting the original root survey',()=>{
  const edge={x:3,z:-2,u:.8,v:.6,grade:.07,y:46,len:61,road:true,sign:1}
  const before={...edge}
  const cuts=shoulderWear([edge])
  assert.deepEqual(edge,before)
  assert.deepEqual(cuts,shoulderWear([edge,{...edge,road:false,walk:true}]))
  const path=shoulderWear([{...edge,road:false,soil:true}])
  assert.ok(path.length>0&&path.every(e=>!e.road))
  assert.ok(cuts.length>9)
  for(const sign of [-1,1])for(const b of shoulderWear([{...edge,sign}])){
    const dx=b.x-edge.x+b.u*b.len,dz=b.z-edge.z+b.v*b.len
    const along=dx*edge.u+dz*edge.v,inward=sign*(dx*edge.v-dz*edge.u)
    assert.ok(along>0&&along<=edge.len+1e-6)
    assert.ok(inward>=.058&&inward<=.253)
    assert.ok(Math.abs(b.y+b.grade*b.len-edge.y-edge.grade*along)<1e-6)
  }
})
