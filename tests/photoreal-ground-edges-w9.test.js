import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3} from 'three'
import {loadMap} from '../qa/map.mjs'
import {geometryParts,SurfaceIndex} from '../src/contact.js'
import {easeKerbs} from '../src/road-craft.js'
import {coverage,groundCoverage} from '../src/coverage.js'
import {GrassRegion,footprints,selectRoots,tuftSlots} from '../src/grass.js'
import {lawnSurvey,splitterAt,vergeSurvey} from '../src/verges.js'
import {splitterKerbs} from '../src/plaza-craft.js'

function flat(value){
  const data=new Uint8ClampedArray(130*130*4).fill(value)
  return {at:(x,z)=>({u:Math.floor(x/128)*128,v:Math.floor(z/128)*128,data})}
}

test('the mairie and D952 path lips collect soil and grow clipped fans clear of paving',t=>{
  const net=loadMap(),{field,edges}=vergeSurvey(net),lawn=lawnSurvey(net,edges,false)
  const {west,north,nx,size,starts,data}=field
  const mask=coverage(net.extent),inside=footprints(net.map)
  for(const tile of net.contact.tiles)if(tile.code!==1)mask.scan(tile.pos,tile.index)
  const {covered,sealed}=groundCoverage(mask.pack(),net.extent)
  const blocked=(x,z,r)=>covered(Math.floor((x-west-r)*8),Math.floor((x-west+r)*8),
    Math.floor((z-north-r)*8),Math.floor((z-north+r)*8),false)||inside(x,z)
  blocked.sealed=sealed
  const grass=new GrassRegion(net,{blocked,lawn},flat(255),flat(0))
  for(const [name,x,z] of [['mairie',205.78,-26.07],['at850',.84,307.14]]){
    const e=edges.find(e=>e.soil&&Math.hypot(e.x-x,e.z-z)<.005&&e.len>1)
    assert.ok(e)
    const key=Math.floor((x-west)/size)+nx*Math.floor((z-north)/size)
    const channels=new Set()
    for(let i=starts[key]*8;i<starts[key+1]*8;i+=8)
      if(Math.hypot(data[i]-x,data[i+1]-z)<.005)channels.add(data[i+7])
    assert.ok(channels.has(0)&&channels.has(2),name+' gravel and soil distances')
    grass.populate(new Vector3(x,e.y,z),false,1000)
    let clipped=0,nearest=Infinity
    for(const {blocks} of grass.cells){
      const b=blocks[0]
      if(!b)continue
      for(let i=0;i<b.count*11;i+=11){
        const a=b.data,u=a[i],v=a[i+2],along=(u-x)*e.u+(v-z)*e.v
        const d=((v-z)*e.u-(u-x)*e.v)*e.sign
        if(along<0||along>e.len||d<0||d>.4)continue
        const span=.228-.112*Math.max(0,a[i+4]-1)
        assert.ok(!blocked(u,v,span),name+' full displacement clear')
        assert.equal(net.contact.lookup(u,v)?.code,1)
        if(a[i+4]<=2)continue
        assert.ok(a[i+3]>.01&&a[i+3]<.08&&span>0&&span<.05)
        nearest=Math.min(nearest,d-span*Math.max(Math.abs(e.u),Math.abs(e.v)))
        clipped++
      }
    }
    t.diagnostic(name+' clipped fans '+clipped+', nearest envelope '+nearest.toFixed(3)+' m')
    assert.ok(clipped>=3&&nearest>=0&&nearest<.1,name)
  }
  // The park identified by the map survey in photoreal-vegetation.
  // Plant even the gaps in the cover texture and select all directions.
  const park=new GrassRegion(net,{blocked:(x,z)=>inside(x,z),lawn},flat(255),flat(0))
  let peak=0
  for(let x=1147;x<=1155;x+=2)for(let z=-755;z<=-747;z+=2){
    const eye=new Vector3(x,net.groundAt(x,z),z)
    park.populate(eye,false,1000)
    let used=0
    for(const {blocks} of park.cells)if(blocks[0])used+=selectRoots(blocks[0],eye,park.regionId)
    peak=Math.max(peak,used)
  }
  t.diagnostic('dense park peak '+peak+' / '+tuftSlots)
  assert.equal(tuftSlots,120008)
  assert.ok(peak>110000&&peak<tuftSlots)
})

test('splitter wear follows whole kerb faces and leaves seats, toes and civic stones intact',()=>{
  const land=geometryParts(gunzipSync(readFileSync(new URL('../public/map/land.bin.gz',import.meta.url))).buffer)
  const slabs=new SurfaceIndex(land.filter(({g})=>g.m==='sidewalk'&&!g.finish))
  const worn=new Set(),heights=new Map(),lips=new Set()
  for(const part of land)if(part.g.m==='kerb'){
    easeKerbs(part)
    const {pos,uv,color,index}=part,before=pos.slice()
    splitterKerbs(part)
    for(let i=0;i<index.length;i+=3){
      const a=color[4*index[i]+3]
      assert.equal(a,color[4*index[i+1]+3])
      assert.equal(a,color[4*index[i+2]+3])
    }
    for(let i=0;i<pos.length/3;i++){
      const k=i*3,x=pos[k],z=pos[k+2],v=uv[2*i+1],frame=splitterAt(x,z)
      assert.equal(color[4*i+3],frame?0:255)
      assert.equal(x,before[k])
      assert.equal(z,before[k+2])
      if(!frame||v<.094||v>.1){assert.equal(pos[k+1],before[k+1]);continue}
      // The face shares XZ with the slab boundary. Inset bevels sit on
      // sloping triangles, except for a few corners outside the pour.
      const slab=slabs.lookup(x,z)
      if(v<.097){
        assert.ok(slab,'missing slab at splitter lip')
        lips.add(frame)
      }
      if(slab)assert.ok(pos[k+1]>=slab.y,`kerb below slab at ${x}, ${z}`)
      const drop=before[k+1]-pos[k+1]
      assert.ok(drop>=0&&drop<.01)
      if(drop>.003)worn.add(frame)
      const key=[x,z,v,before[k+1]].join('/')
      if(heights.has(key))assert.equal(heights.get(key),pos[k+1])
      heights.set(key,pos[k+1])
    }
  }
  assert.equal(lips.size,7)
  assert.equal(worn.size,7)
})
