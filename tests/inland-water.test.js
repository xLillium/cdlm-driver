import test from 'node:test'
import assert from 'node:assert/strict'
import {DataUtils} from 'three'
import {inlandCharts} from '../src/inland-water.js'
import {reachStations} from '../src/water-view.js'

function batch(...xyz){
  const pos=Float32Array.from(xyz)
  return {obj:{name:'land / river'},part:{pos,uv:new Float32Array(pos.length/3*2)}}
}

function read(atlas,u,v){
  const {width,data}=atlas.image
  const i=4*(u+width*v)
  return Array.from(data.subarray(i,i+4),DataUtils.fromHalfFloat)
}

test('the Douve cut takes precedence over the coarse terrain and leaves Loire UVs intact',()=>{
  const row={h:41.04,outer:[[0,0],[6,0],[6,3],[0,3],[0,0]],inner:[],openChannel:[[[0,1.5],[6,1.5]]]}
  const net={map:{waters:[row]},contact:{lookup:()=>({y:40.25})},index:()=>0,ground:[4200]}
  const loire=batch(0,35.59,0,10,35.5935,0,0,35.59,3)
  const branch=batch(0,row.h,0,6,row.h,0,3,row.h,1.5)
  const {atlas,tiles}=inlandCharts(net,[loire,branch])
  assert.equal(tiles.length,1)
  assert.ok(loire.part.uv.every(x=>x===0))
  const {width,height}=atlas.image,uv=branch.part.uv
  const sample=i=>read(atlas,Math.floor(width*uv[i]),Math.floor(height*uv[i+1]))
  assert.deepEqual(sample(0),[40.25,0,1,0])
  const [bed,bank,x,z]=sample(4)
  assert.equal(bed,40.25)
  assert.ok(Math.abs(bank-1.41)<.002)
  assert.deepEqual([x,z],[1,0])
})

test('cross sections share the downstream direction across reversed pairs and reset at the chart edge',()=>{
  const points=[]
  for(let i=0;i<129;i++)points.push(i,48,0,i,48,4,i+1,47.9,4,i+1,47.9,0)
  const reach=batch(...points)
  const net={map:{waters:[]},groundAt:()=>46.75}
  const {atlas}=inlandCharts(net,[reach])
  assert.equal(atlas.image.height,4)
  for(const [x,y] of [[4,0],[4,1],[1274,1],[4,2],[4,3]]){
    const [bed,bank,u,v]=read(atlas,x,y)
    assert.deepEqual([bed,bank,u,Math.abs(v)],[46.75,2,1,0])
  }
  assert.ok(reach.part.uv.every(x=>x>0&&x<1))
})

test('a culvert or a higher crossing cannot select an upstream reflection plane',()=>{
  const reach=batch(0,44,0,0,44,4,1,44,4,1,44,0, 6,43,0,6,43,4,7,43,4,7,43,0)
  const net={contact:{lookup:x=>({y:x?45:42,code:1})}}
  const stations=reachStations(net,reach.part)
  assert.equal(stations.length,1)
  assert.equal(stations[0].h,44)
  assert.equal(reachStations({contact:{lookup:()=>({y:40,code:2})}},reach.part).length,0)
})

test('lake surface returns are seated without moving islands, paths or banks',()=>{
  const row={h:39,outer:[[0,0],[10,0],[10,10],[0,10]],inner:[[[2,2],[4,2],[4,4],[2,4]]]}
  const net={map:{waters:[row]},index:()=>0,water:[2],groundAt:()=>39,
    contact:{lookup:x=>({code:x===6?3:1,y:39})}}
  const lake=batch(0,39,0,10,39,0,10,39,10)
  const p=Float32Array.of(1,39,1, 3,39,3, 6,39,6, 8,40,8, 11,39,9)
  const land={obj:{name:'land / ground'},part:{pos:p},box:{min:{x:1,y:39,z:1},max:{x:11,z:9}}}
  inlandCharts(net,[land,lake])
  assert.equal(p[1],Math.fround(38.76))
  assert.equal(land.box.min.y,p[1])
  assert.deepEqual([...p.slice(3)],[3,39,3,6,39,6,8,40,8,11,39,9])
})
