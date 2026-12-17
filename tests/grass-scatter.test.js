import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {loadMap} from '../qa/map.mjs'
import {Driver} from '../src/driving.js'
import {Exploration} from '../src/navigation.js'
import {GrassRegion,footprints} from '../src/grass.js'
import {SurfaceIndex} from '../src/contact.js'
import {Grid} from '../src/math.js'
import {lawnSurvey,vergeSurvey} from '../src/verges.js'

// Build a deterministic spatially-varying CoverMap-shaped texture cache so both
// dense-meadow (vegDensity >= .95) and sparse/transition (vegDensity < .95) paths
// as well as Loire sediment bars are exercised identically across fast and reference runs.
function syntheticCover(seedOffset=0,dense=false){
  const tiles=new Map()
  const makeTile=(u,v)=>{
    const data=new Uint8ClampedArray(130*130*4)
    for(let j=0;j<130;j++)for(let i=0;i<130;i++){
      const o=4*(i+130*j)
      if(dense){
        data[o]=230
        data[o+1]=80+((i*7+j*13+seedOffset)&63)
      }else{
        const x=u+i-1,z=v+j-1
        const v1=.5+.5*Math.sin(x*.047+seedOffset)*Math.cos(z*.053-seedOffset)
        const v2=.5+.5*Math.sin((x+z)*.11+seedOffset)
        data[o]=Math.max(0,Math.min(255,Math.round((v1*.75+v2*.25)*255)))
        data[o+1]=Math.max(0,Math.min(255,Math.round((.25+.6*v2)*255)))
      }
      data[o+3]=255
    }
    return {u,v,data}
  }
  const fast={
    tiles,
    at(x,z){
      const u=Math.floor(x/128)*128,v=Math.floor(z/128)*128,key=u+v*8192
      let tile=tiles.get(key)
      if(!tile){tile=makeTile(u,v);tiles.set(key,tile)}
      return tile
    }
  }
  // Uncached cover view: identical samples, without .tiles so scatter() queries per root.
  const plain={at:(x,z)=>fast.at(x,z)}
  return {fast,plain}
}

// Wrap a real RoadNetwork so every cell-level precheck in grass.js falls back to
// its conservative uncached reference path (no contact.cells, no Grid.buckets,
// no water-grid range precheck, no deck AABB precheck).
function referenceNetwork(net){
  const wrapGrid=g=>({at:(x,z)=>g.at(x,z)})
  const proxy=Object.create(net)
  proxy.ox=null
  proxy.deck=null
  proxy.floors=wrapGrid(net.floors)
  proxy.walls=wrapGrid(net.walls)
  proxy.roads=wrapGrid(net.roads)
  proxy.contact={lookup:(x,z,h,out)=>net.contact.lookup(x,z,h,out)}
  proxy.index=(x,z)=>net.index(x,z)
  proxy.deckAt=(x,z,h,out)=>net.deckAt(x,z,h,out)
  proxy.floorAt=(x,z,y)=>net.floorAt(x,z,y)
  proxy.groundAt=(x,z)=>net.groundAt(x,z)
  proxy.nearestSegment=(x,z,opts,y)=>net.nearestSegment(x,z,opts,y)
  return proxy
}

function assertRegionsBitExact(actual,expected,label){
  assert.equal(actual.cells.length,expected.cells.length,`${label}: visible cell count`)
  const sortKey=c=>`${c.level}:${c.x}:${c.z}`
  const aCells=[...actual.cells].sort((p,q)=>sortKey(p).localeCompare(sortKey(q)))
  const eCells=[...expected.cells].sort((p,q)=>sortKey(p).localeCompare(sortKey(q)))
  let totalRoots=0
  for(let i=0;i<aCells.length;i++){
    const a=aCells[i],e=eCells[i]
    assert.equal(sortKey(a),sortKey(e),`${label}: cell key ${i}`)
    assert.equal(a.box.isEmpty(),e.box.isEmpty(),`${label}: cell ${sortKey(a)} empty`)
    if(!a.box.isEmpty()){
      assert.deepEqual(
        [a.box.min.x,a.box.min.y,a.box.min.z,a.box.max.x,a.box.max.y,a.box.max.z],
        [e.box.min.x,e.box.min.y,e.box.min.z,e.box.max.x,e.box.max.y,e.box.max.z],
        `${label}: cell ${sortKey(a)} box`
      )
    }
    assert.equal(a.blocks.length,e.blocks.length,`${label}: cell ${sortKey(a)} species blocks`)
    for(let b=0;b<a.blocks.length;b++){
      const ab=a.blocks[b],eb=e.blocks[b]
      if(!ab&&!eb)continue
      assert.ok(ab&&eb,`${label}: cell ${sortKey(a)} species ${b} presence`)
      assert.equal(ab.count,eb.count,`${label}: cell ${sortKey(a)} species ${b} count`)
      totalRoots+=ab.count
      const ad=ab.data.subarray(0,ab.count*11),ed=eb.data.subarray(0,eb.count*11)
      for(let k=0;k<ad.length;k++){
        if(ad[k]!==ed[k]){
          assert.fail(`${label}: cell ${sortKey(a)} species ${b} float[${k}] mismatch (${ad[k]} !== ${ed[k]})`)
        }
      }
    }
  }
  return totalRoots
}

test('grass cell prechecks and pure-ground triangle cache stay bit-exact across slopes, quays, bridges, walls and lawns',()=>{
  const net=loadMap()
  const refNet=referenceNetwork(net)
  const {edges}=vergeSurvey(net)
  const lawn=lawnSurvey(net,edges,false)
  const insideBuilding=footprints(net.map)
  const landscape={blocked:(x,z)=>insideBuilding(x,z),lawn}
  const d=new Driver(net,'clio')
  const nav=new Exploration(net,d)
  const place=id=>{
    const p=nav.places.find(q=>q.id===id)
    nav.travel(p)
    return new Vector3(p.x,net.groundAt(p.x,p.z),p.z)
  }
  const spots=[
    ['carrefour',place('carrefour'),false],
    ['piscine-lake-mixed',place('piscine'),false],
    ['piscine-lake-dense',place('piscine'),true],
    ['halles-walls-floors',place('halles'),false],
    ['pont-bridge-bars',new Vector3(net.deck.x+net.deck.dx*.15,46,net.deck.z+net.deck.dz*.15),false],
    ['chateau-slopes-walls',place('chateau'),false],
    ['quai-loire-edge',new Vector3(190,net.groundAt(190,320),320),true]
  ]
  const coverMixed=syntheticCover(0,false),barsMixed=syntheticCover(1.7,false)
  const coverDense=syntheticCover(0.5,true),barsDense=syntheticCover(2.3,true)
  let checkedRoots=0
  for(const [label,focus,dense] of spots){
    const cov=dense?coverDense:coverMixed,bar=dense?barsDense:barsMixed
    const fast=new GrassRegion(net,landscape,cov.fast,bar.fast)
    const ref=new GrassRegion(refNet,landscape,cov.plain,bar.plain)
    fast.populate(focus,false,1000)
    ref.populate(focus,false,1000)
    checkedRoots+=assertRegionsBitExact(fast,ref,label)
  }
  assert.ok(checkedRoots>150000,`expected substantial real-world root coverage, got ${checkedRoots}`)
})

test('shared triangle edges, steep slope seams and mixed road buckets match SurfaceIndex.lookup bit-for-bit',()=>{
  // Build a 16x16 m TIN with a shared diagonal seam across 4 m bucket boundaries,
  // a 2 cm vertical seam between overlapping ground triangles, and an adjacent road tile.
  const gPos=new Float32Array([
    0,45.0,0,   8,45.4,0,   8,45.8,8,   0,45.2,8,
    0,45.2,8,   8,45.8,8,   8,46.6,16,  0,46.0,16,
    8,45.4,0,  16,45.5,0,  16,46.0,8,   8,45.8,8
  ])
  const gIdx=new Uint16Array([0,1,2, 0,2,3, 4,5,6, 4,6,7, 8,9,10, 8,10,11])
  const rPos=new Float32Array([8,45.85,8, 16,46.05,8, 16,46.7,16, 8,46.65,16])
  const rIdx=new Uint16Array([0,1,2, 0,2,3])
  const contact=new SurfaceIndex([
    {g:{m:'ground'},pos:gPos,index:gIdx},
    {g:{m:'road'},pos:rPos,index:rIdx}
  ],[-4,-4,20,20])
  const width=16,depth=16,water=new Uint8Array(width*depth)
  // Mark one corner row as water so water/dry cell boundaries are tested too.
  for(let i=0;i<width;i++)water[i]=1
  const makeNet=fast=>({
    ox:-4,oz:-4,width,depth,water,
    index(x,z){
      const i=Math.max(0,Math.min(width-1,Math.round((x+4)*.5)))
      const j=Math.max(0,Math.min(depth-1,Math.round((z+4)*.5)))
      return i+width*j
    },
    groundAt:()=>45.5,
    deck:null,
    deckAt:()=>null,
    floors:new Grid(24),
    floorAt:(x,z,y)=>y,
    walls:new Grid(24),
    roads:new Grid(24),
    nearestSegment:()=>null,
    contact:fast?contact:{lookup:(x,z,h,out)=>contact.lookup(x,z,h,out)}
  })
  const cov=syntheticCover(3.1,false)
  const landscape={blocked:()=>false,lawn:()=>.25}
  const fastNet=makeNet(true),refNet=makeNet(false)
  refNet.ox=null
  const fast=new GrassRegion(fastNet,landscape,cov.fast,cov.fast)
  const ref=new GrassRegion(refNet,landscape,cov.plain,cov.plain)
  const focus=new Vector3(6,45.5,6)
  fast.populate(focus,false,1000)
  ref.populate(focus,false,1000)
  const roots=assertRegionsBitExact(fast,ref,'synthetic-seam')
  assert.ok(roots>500,`expected roots on synthetic mesh, got ${roots}`)
})

test('Carrefour to Piscine live streaming stays bounded and matches a cold Piscine scatter bit-for-bit',()=>{
  const net=loadMap()
  const {edges}=vergeSurvey(net)
  const lawn=lawnSurvey(net,edges,false)
  const insideBuilding=footprints(net.map)
  const landscape={blocked:(x,z)=>insideBuilding(x,z),lawn}
  const d=new Driver(net,'clio')
  const nav=new Exploration(net,d)
  nav.travel(nav.places.find(p=>p.id==='carrefour'))
  nav.go(nav.places.find(p=>p.id==='piscine'))
  const cov=syntheticCover(0,false),bar=syntheticCover(1.7,false)
  const live=new GrassRegion(net,landscape,cov.fast,bar.fast)
  const p0=nav.route.at(0),focus=new Vector3(p0.x,p0.y,p0.z)
  live.populate(focus,false,1000)
  assert.ok(live.cells.every(c=>c.ready),'preload must finish all visible cells')
  for(let s=0;s<=nav.route.length;s+=1.5){
    const pt=nav.route.at(s)
    live.populate(focus.set(pt.x,pt.y,pt.z),true,1.35)
    assert.ok(live.cache.size<=1200,`cache exceeded 1200 (${live.cache.size}) at s=${s}`)
  }
  const end=nav.route.at(nav.route.length)
  focus.set(end.x,end.y,end.z)
  live.populate(focus,false,0)
  const cold=new GrassRegion(net,landscape,cov.fast,bar.fast)
  cold.populate(focus,false,1000)
  const destRoots=assertRegionsBitExact(live,cold,'carrefour-to-piscine-arrival')
  assert.ok(destRoots>40000,`expected full lakeside grass coverage at arrival, got ${destRoots}`)
})
