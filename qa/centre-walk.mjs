// Walk the landmark routes using the game's own contacts, ground query and gait.
import {Driver,STEP} from '../src/driving.js'
import {Walk} from '../src/walk.js'
import {angle,bearing,dist} from '../src/math.js'
import assert from 'node:assert/strict'
const cinema=[189.5,-263.55,12.58],place=[268.933,44.755,-53.28]
const gare=[354.5,62.3,Math.atan2(11.7,26.5)*180/Math.PI]
const mairie=[188.2,-.5,Math.atan2(11.7,-8.9)*180/Math.PI]
const routes=[
  ['Cinéma',cinema,[[0,19],[0,16],[0,14.4],[0,12.6,45.702]]],
  ['École',place,[[-80.424,-8.73],[-80.453,-12.067,41.838]]],
  ['Rampe ouest',place,[[-77.455,-11.717],[-75.2,-11.81],[-65.39,-11.947],[-63.47,-11.939,41.947]]],
  ['Rampe est',place,[[-23.127,-12.717],[-21.74,-12.654],[-15.82,-12.786],[-14.14,-12.805,42.61]]],
  ['Kiosque',place,[[-9.221,0],[-7.316,0],[-4.023,0],[-.186,0,43.897]]],
  ['Mairie',mairie,[[.961,12.382],[.961,9.221],[.961,6.712,43.366]]],
  ['Gare',gare,[[0,-9.438],[0,-6.754],[0,-4.999,44.199]]],
  ['Gare accessible',gare,[[-17.732,-5.431],[-15.798,-5.431],[-7.124,-5.431],[-4.119,-5.296,44.199]]],
  ['Abri vélos',gare,[[16.961,-16.263],[16.321,-11.111],[16.16,-7.489],[20.301,-6.41]]],
  ['Arrêt Kiosque',gare,[[-51.906,-22.085],[-53.672,-28.233],[-53.563,-29.427]]]
]
export function checkWalking(net){
  const failed=[]
  let total=0,maxRise=0
  for(const [name,[X,Z,deg],pts] of routes){
    const c=Math.cos(deg*Math.PI/180),s=Math.sin(deg*Math.PI/180)
    const points=pts.map(([u,v,y])=>({x:X+u*c+v*s,z:Z-u*s+v*c,y}))
    const car=new Driver(net)
    const walk=new Walk({scene:{add(){}}},net,{root:{}},car,{reset(){}},()=>{})
    const {x,z}=points[0],y=net.height(x,z)
    const head=bearing(points[1].x-x,points[1].z-z)
    Object.assign(walk,{x,z,y,yaw:head,heading:head,speed:0,turn:0,viewY:y,active:true})
    let peak=0
    for(const p of [...points.slice(1),...points.slice(0,-1).reverse()]){
      const budget=Math.ceil((dist(walk,p)/1.24+5)/STEP)
      for(let j=0;j<budget&&dist(walk,p)>.103;j++){
        walk.heading=bearing(p.x-walk.x,p.z-walk.z)
        const {x,z,y}=walk
        const gas=Math.min(1,2*dist(walk,p))*Math.max(0,Math.cos(angle(walk.yaw-walk.heading)))
        walk.step({gas,steer:0,brake:0,lookX:0,lookY:0,moveZ:0,analog:false,run:false},[])
        peak=Math.max(peak,Math.abs(walk.y-y))
        total+=Math.hypot(walk.x-x,walk.z-z)
      }
      if(!(dist(walk,p)<.12&&peak<.227&&(p.y==null||Math.abs(walk.y-p.y)<.058))){
        failed.push({name,peak,at:[walk.x,walk.z,walk.y],target:p})
        break
      }
    }
    maxRise=Math.max(maxRise,peak)
  }
  console.log('Walked',routes.length,'return trips',total.toFixed(1),'m. Maximum single step',maxRise.toFixed(3))
  assert.deepEqual(failed,[])
}
