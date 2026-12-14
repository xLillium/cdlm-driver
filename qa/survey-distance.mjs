import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readBatches} from '../src/assets.js'
import {SurveyRegion} from '../src/survey.js'
import {loadMap} from './map.mjs'
import assert from 'node:assert/strict'

// Recreate the actual material families without loading textures or a GPU.
// Each distance decision must match the independent scalar test, including
// the complementary skyline and the separate range for sun casters.
const groups=new Map(),casters=[]
const names=new Proxy({},{get:(_,key)=>typeof key==='string'&&key!=='then'?key:undefined})
for(const layer of ['autoroute','enclosures','houses','land','railway','roadwork','valley']){
  const data=gunzipSync(readFileSync(new URL('../public/map/'+layer+'.bin.gz',import.meta.url)))
  const tiles=await readBatches(layer,names,null,data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
  for(const t of tiles){
    t.part=null
    const key=t.obj.material
    let row=groups.get(key)
    if(!row)groups.set(key,row={tiles:[],layers:{isEnabled:()=>true}})
    row.tiles.push(t)
    if(t.obj.castShadow)casters.push({obj:t.obj,c:t.c})
  }
}
const depth={castShadow:true,tiles:casters.sort((a,b)=>a.c.z-b.c.z)}
const street=[...groups.values()]
const region=new SurveyRegion(street,[depth])
const net=loadMap(),route=net.getIntro(true)
const positions=[]
for(let s=0;s<route.length;s+=.8)positions.push(route.at(s))
for(const way of net.map.ways)if(!way.private)positions.push(way.route.at(way.route.length*.5))
let tests=0,passes=0,depthTests=0
for(const factor of [.65,1,1.32])for(const eye of positions){
  region.update(eye,factor)
  passes++
  for(const {tiles,region:{near}} of street){
    let n=0
    for(const t of tiles){
      const sq=(t.c.x-eye.x)**2+(t.c.z-eye.z)**2
      let visible=sq<(t.d*factor+t.r)**2
      if(t.bounds){
        const [left,top,right,bottom]=t.bounds
        const dx=Math.max(0,left-eye.x,eye.x-right),dz=Math.max(0,top-eye.z,eye.z-bottom)
        const close=dx*dx+dz*dz<(t.transition*factor)**2
        visible&&=t.layer==='vista'?!close:close
      }
      const cast=t.layer==='street'||t.layer==='house'?sq<(115+t.r)**2:t.layer==='hero'
      if(t.obj.visible!==visible||t.obj.castShadow!==cast)throw Error('Incorrect distance for '+t.obj.name)
      if(visible&&near[n++]!==t)throw Error('Tile order changed')
      tests++
    }
    assert.equal(n,near.length)
  }
  let n=0
  for(const t of casters){
    if(t.obj.visible&&t.obj.castShadow&&depth.region.near[n++]!==t)throw Error('Depth order changed')
    depthTests++
  }
  assert.equal(n,depth.region.near.length)
}
console.log(JSON.stringify({families:groups.size,tiles:tests/passes,positions:positions.length,passes,tests,depthTests}))
