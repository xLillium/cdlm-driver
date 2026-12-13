import fs from 'node:fs'
import {loadMap} from './map.mjs'
import {Driver,STEP} from '../src/driving.js'
import {Exploration} from '../src/navigation.js'
import {angle,dist,project} from '../src/math.js'
import {pilot} from './pilot.mjs'
const net=loadMap()
const start=new Driver(net)
const map=new Exploration(net,start)
const report={streets:[],problems:[],drives:[],overpasses:[]}
for(const place of map.streets){
  const route=net.routeTo(start,place)
  const back=net.routeTo(place,map.places[0])
  report.streets.push({name:place.name,id:place.way.id,publicEntrance:place.access?.name,fromSouth:route&&Math.round(route.length),toCastle:back&&Math.round(back.length)})
}
let length=0,samples=0
for(const w of net.map.ways){
  if(w.private)continue
  length+=w.route.length
  let peak=0,grade=0,nearest=10,last=null,wet=0,miss=0,edge=0
  let issue=null
  for(let s=0;s<w.route.length;s+=.65){
    const p=w.route.at(s), q=net.sample(p.x,p.z,p.y)
    samples++
    if(q.wet)wet++
    const dh=Math.abs(q.y-p.y)
    const grad=last?Math.abs(q.y-last.y)/.65:0
    peak=Math.max(peak,dh)
    grade=Math.max(grade,grad)
    if(!q.road||q.road.edge>.05)miss++
    const [x0,z0,x1,z1]=net.map.bounds
    if(p.x<x0||p.z<z0||p.x>x1||p.z>z1)edge++
    for(const seg of net.walls.at(p.x,p.z)){
      if(seg.feature.top!=null&&(p.y>seg.feature.top||p.y+1.25<seg.feature.base))continue
      const t=project(seg,p.x,p.z)
      const d=Math.hypot(p.x-seg.x-seg.dx*t,p.z-seg.z-seg.dz*t)-(seg.feature.radius||0)
      if(d<nearest){
        nearest=d
        if(d<1.17)issue={id:seg.feature.id,s:+s.toFixed(1),pos:[+p.x.toFixed(1),+p.z.toFixed(1)]}
      }
    }
    last=q
  }
  if(nearest<1.17||peak>.22||wet||miss||grade>.235)report.problems.push({name:w.name,id:w.id,kind:w.kind,peak:+peak.toFixed(2),grade:+grade.toFixed(2),nearest:+nearest.toFixed(2),wet,miss,edge,issue})
}
for(const [x,z,y0,y1] of [[-390.73,-181.06,42,49],[1312.37,-161.67,40,44]]){
  const rows=[y0,y1].map(y=>net.sample(x,z,y))
  report.overpasses.push(rows.map(q=>[q.road?.way.name,+q.y.toFixed(3)]))
  if(rows[1].y-rows[0].y<3.2)throw Error('Missing vertical separation')
}
console.log('Public',length.toFixed(1),'samples',samples,'named entries',report.streets.length,'issues',report.problems.length)
console.log('No route',report.streets.filter(r=>!r.fromSouth||!r.toCastle))
console.log(report.overpasses)
console.log(report.problems.slice(0,20))
if(!process.env.SURVEY_ONLY){
  const place=id=>map.places.find(a=>a.id===id)
  const legs=[['south','chateau'],['chateau','motte'],['motte','chateau'],['chemin','gare'],['anne','mistrais'],['motte','lake'],['lake','rabelais'],['chateau','loire'],['hills','bridge']]
  for(const [a,b] of legs){
    const car=new Driver(net)
    const nav=new Exploration(net,car)
    nav.travel(place(a))
    const path=net.routeTo(car,place(b))
    const p=path.at(0)
    // Set initial heading before throttle. No position edits during the drive.
    car.place(p)
    const control=pilot(path,car,.73)
    let off=0,contacts=0,goal=false,resets=0,incident=null,pos,command
    car.event=(type,power)=>{
      if(type==='curb')contacts++
      if(type==='reset')resets++
      if((type==='impact'||type==='reset')&&!incident)incident={type,pos:[car.x,car.z,car.y].map(t=>+t.toFixed(1)),street:car.road?.way.name}
    }
    for(let i=0;i<120*(path.length*.32+60);i++){
      command=control(0)
      car.step(command)
      off=Math.max(off,command.off)
      if(command.s>path.length-4){goal=true;break}
      if(off>14||resets||!Number.isFinite(car.y+car.x+car.z+car.rpm))break
    }
    const row={from:a,to:b,length:Math.round(path.length),goal,off:+off.toFixed(2),reached:+command.s.toFixed(1),collisions:car.collisions,curbs:contacts,resets,incident,seconds:+car.elapsed.toFixed(1),end:[car.x,car.z,car.y].map(v=>+v.toFixed(1)),way:car.road?.way.name}
    console.log(JSON.stringify(row))
    report.drives.push(row)
  }
}
report.samples=samples;report.publicMetres=+length.toFixed(2)
fs.mkdirSync('artifacts',{recursive:true})
fs.writeFileSync('artifacts/streets.json',JSON.stringify(report,null,2))
