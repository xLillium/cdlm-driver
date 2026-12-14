import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {parkOnMap} from '../src/stationnement.js'
import {trafficSpecs} from '../src/vehicles.js'
import {RoadNetwork} from '../src/network.js'
import {addAutoroute} from '../src/autoroute.js'
import {geometryParts,SurfaceIndex} from '../src/contact.js'
const from=process.env.LANGEAIS_EXTENT==='wide'?'../data/wide/release/':'../public/map/'
const read=name=>gunzipSync(fs.readFileSync(new URL(from+name+'.gz',import.meta.url)))
export function loadMap(){
  const raw=read('ground.bin')
  const net=new RoadNetwork(JSON.parse(read('world.json')),raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
  if(net.map.highwayScene)addAutoroute(net,JSON.parse(read('autoroute.json')))
  const land=read('land.bin')
  net.contact=new SurfaceIndex(geometryParts(land.buffer.slice(land.byteOffset,land.byteOffset+land.byteLength)),net.extent)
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
