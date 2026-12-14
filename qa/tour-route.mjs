import {PerspectiveCamera,Vector3} from 'three'
import {loadMap} from './map.mjs'
import {Promenade,shots} from '../src/promenade.js'
import {Driver,STEP} from '../src/driving.js'
import {CameraRig} from '../src/camera.js'
import {Traffic} from '../src/traffic.js'
import {firstWall} from '../src/sound/acoustics.js'
import assert from 'node:assert/strict'

// Fixed-step road fidelity and camera collision checks are independent of
// the render rate. Project all four tyres and the centre of the helmet.
const net=loadMap(),road=net.getIntro(true)
const car=new Driver(net),camera=new PerspectiveCamera(45,16/9,.06,3100)
const rig=new CameraRig(camera,net)
const ride=new Promenade(road,car)
const shotsSeen=new Set()
const p=new Vector3()
for(const [seed,rain,offset] of [[37130,0,0],[37130,1,0],[37130,.3,32],[17,0,19],[91,1,56],[17,1,170]]){
  const traffic=new Traffic(net,seed)
  car.place(net.getStart())
  for(let i=0;i<offset/STEP;i++)traffic.step(car,rain)
  ride.begin()
  traffic.makeSpace(car,55)
  let off=0,nearest=Infinity,peak=0,total=0
  const streets=new Set(),occlusion={},framing={},issues=[]
  const fault=(group,s)=>{
    const row=group[ride.cut]??={lo:s,hi:s,n:0}
    row.hi=s;row.n++
  }
  for(let i=0;i<230/STEP&&!ride.over;i++){
    traffic.step(car,rain)
    const input=ride.drive(rain,traffic.near)
    car.step(input,rain,traffic.near)
    off=Math.max(off,input.off)
    if(i%4!==0)continue
    const pose=car.interpolate(0)
    ride.select(pose,traffic.near,rig)
    ride.frame(camera,pose,4*STEP)
    shotsSeen.add(ride.cut)
    streets.add(car.road.way.name)
    if(ride.onboard)continue
    camera.updateMatrixWorld()
    const {position:eye}=camera
    const x=pose.x-eye.x,y=pose.y+.74-eye.y,z=pose.z-eye.z
    const s=Math.floor(ride.s)
    nearest=Math.min(nearest,Math.hypot(x,y,z))
    if(firstWall(net.walls,eye,x,y,z)<1)fault(occlusion,s)
    if(net.height(eye.x,eye.z,eye.y)>eye.y-.15||net.headroom(eye.x,eye.z,pose.y)<eye.y)
      issues.push(['terrain',s])
    const c=Math.cos(pose.yaw),t=Math.sin(pose.yaw)
    let atEdge=0
    for(const side of [-.86,.86])for(const forward of [-1.47,1.47]){
      p.set(pose.x+side*c-forward*t,pose.y+.025+forward*car.roadPitch,pose.z-side*t-forward*c)
      p.project(camera)
      atEdge=Math.max(atEdge,Math.abs(p.x),Math.abs(p.y))
    }
    p.set(pose.x,pose.y+1.23,pose.z).project(camera)
    atEdge=Math.max(atEdge,Math.abs(p.x),Math.abs(p.y))
    if(atEdge>.963)fault(framing,s)
    peak=Math.max(peak,atEdge)
    total++
  }
  const problem=Object.keys(framing).length||Object.keys(occlusion).length||issues.length
  console.log('Route',seed,rain,Math.round(ride.time)+'s',car.collisions,'hits,',off.toFixed(2)+' m off,',
    nearest.toFixed(2)+' m eye,',peak.toFixed(3),'max frame extent in',total,'poses')
  if(problem){
    console.log({framing,occlusion,issues:issues.slice(0,3)})
    process.exitCode=1
  }
  assert.ok(ride.over&&ride.s>road.length-3)
  assert.ok(Math.abs(car.speed)<.13&&off<1.46)
  assert.equal(car.collisions,0)
  assert.ok(streets.has('Pont suspendu de Langeais')&&streets.has('Place Pierre de Brosse'))
}
assert.equal(shotsSeen.size,shots.length)
