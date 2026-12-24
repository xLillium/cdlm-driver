import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {parkOnMap} from '../src/stationnement.js'
import {trafficSpecs} from '../src/vehicles.js'
import {RoadNetwork} from '../src/network.js'
import {addAutoroute} from '../src/autoroute.js'
import {geometryParts,SurfaceIndex} from '../src/contact.js'
const mapDir=()=>process.env.LANGEAIS_EXTENT==='wide'?'../data/wide/release/':'../public/map/'
const mapFile=(dir,name)=>new URL(dir+name+'.gz',import.meta.url)
const readRaw=(dir,name)=>gunzipSync(fs.readFileSync(mapFile(dir,name)))
const statKey=(dir,names)=>names.map(name=>{
  const p=mapFile(dir,name)
  if(!fs.existsSync(p))return `${name}:missing`
  const st=fs.statSync(p,{bigint:true})
  return `${name}:${st.size}:${st.mtimeNs}`
}).join('|')

// Cache only private immutable decoded map inputs and prebuilt SurfaceIndex
// backing buffers per extent+file-stat key. Every loadMap() call constructs a
// fresh RoadNetwork, fresh ground ArrayBuffer copy, fresh parsed world/autoroute
// objects, and a fresh SurfaceIndex with cloned TypedArrays and tile views so
// mutating any buffer on one map can never affect another call.
const immutableCache=new Map()

function loadImmutable(dir){
  const key=dir+'|'+statKey(dir,['ground.bin','world.json','autoroute.json','land.bin'])
  let entry=immutableCache.get(key)
  if(entry)return entry
  const ground=readRaw(dir,'ground.bin')
  const worldText=readRaw(dir,'world.json').toString('utf8')
  const initialWorld=JSON.parse(worldText)
  const autorouteText=initialWorld.highwayScene?readRaw(dir,'autoroute.json').toString('utf8'):null
  const land=readRaw(dir,'land.bin')
  const landBuf=land.buffer.slice(land.byteOffset,land.byteOffset+land.byteLength)
  const parts=geometryParts(landBuf)
  const contact=new SurfaceIndex(parts,initialWorld.extent??[-1500,-1500,1500,1500])
  const partIndex=new Map(parts.map((part,idx)=>[part,idx]))
  const tileIndices=contact.tiles.map(tile=>partIndex.get(tile))
  const tileCodes=contact.tiles.map(tile=>tile.code)
  entry={
    ground,
    worldText,
    initialWorld,
    autorouteText,
    landBuf,
    contactMeta:{nx:contact.nx,nz:contact.nz,west:contact.west,north:contact.north},
    cells:contact.cells,
    pool:contact.pool,
    masks:contact.masks,
    tileIndices,
    tileCodes,
  }
  if(immutableCache.size>=4)immutableCache.clear()
  immutableCache.set(key,entry)
  return entry
}

function cloneSurfaceIndex(entry){
  const landCopy=entry.landBuf.slice(0)
  const parts=geometryParts(landCopy)
  const tiles=entry.tileIndices.map((idx,k)=>{
    const part=parts[idx]
    part.code=entry.tileCodes[k]
    return part
  })
  return Object.assign(Object.create(SurfaceIndex.prototype),{
    ...entry.contactMeta,
    tiles,
    cells:new Uint32Array(entry.cells),
    pool:new Uint32Array(entry.pool),
    masks:new Uint8Array(entry.masks),
  })
}

export function loadMap(){
  const entry=loadImmutable(mapDir())
  const world=entry.initialWorld??JSON.parse(entry.worldText)
  entry.initialWorld=null
  const groundCopy=Uint8Array.from(entry.ground).buffer
  const net=new RoadNetwork(world,groundCopy)
  if(net.map.highwayScene&&entry.autorouteText)addAutoroute(net,JSON.parse(entry.autorouteText))
  net.contact=cloneSurfaceIndex(entry)
  net.parked=parkOnMap(net,net.map.parked??[],trafficSpecs)
  return net
}
if(process.argv[1]?.endsWith('map.mjs')){
  const net=loadMap()
  const tour=net.getIntro(true)
  console.log(net.nodes.size,net.links.length,tour?.length)
  let last
  const collisions=new Set(),jumps=[]
  for(let i=0;i<tour.length;i+=.5){
    const p=tour.at(i),q=net.sample(p.x,p.z)
    const next=tour.at(i+.5)
    const diff=Math.abs(q.y-net.height(next.x,next.z))
    if(p.way!==last){console.log(i,p.way.id,p.way.name,p.way.width,'at',p.x.toFixed(1),p.z.toFixed(1),q.y.toFixed(2));last=p.way}
    if(diff>.13)jumps.push([i,diff.toFixed(3)])
    for(const s of net.walls.at(p.x,p.z)){
      const t=Math.max(0,Math.min(1,((p.x-s.x)*s.dx+(p.z-s.z)*s.dz)*s.inv))
      if(Math.hypot(s.x+t*s.dx-p.x,s.z+t*s.dz-p.z)<1.17)collisions.add(s.feature.id)
    }
  }
  console.log('collision risks',Array.from(collisions),'height jumps',jumps.length,jumps.slice(0,28))
}
