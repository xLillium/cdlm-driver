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

// Cache only immutable decoded map inputs and the read-only SurfaceIndex per
// extent+file-stat key. Every loadMap() call still constructs a fresh RoadNetwork,
// fresh ground ArrayBuffer copy, and fresh parsed world/autoroute objects so no
// caller can leak mutable state across tests.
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
  const contact=new SurfaceIndex(geometryParts(landBuf),initialWorld.extent??[-1500,-1500,1500,1500])
  for(const tile of contact.tiles)Object.freeze(tile)
  Object.freeze(contact.tiles)
  Object.freeze(contact)
  entry={ground,worldText,initialWorld,autorouteText,contact}
  if(immutableCache.size>=4)immutableCache.clear()
  immutableCache.set(key,entry)
  return entry
}

export function loadMap(){
  const entry=loadImmutable(mapDir())
  const world=entry.initialWorld??JSON.parse(entry.worldText)
  entry.initialWorld=null
  const groundCopy=Uint8Array.from(entry.ground).buffer
  const net=new RoadNetwork(world,groundCopy)
  if(net.map.highwayScene&&entry.autorouteText)addAutoroute(net,JSON.parse(entry.autorouteText))
  net.contact=entry.contact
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
