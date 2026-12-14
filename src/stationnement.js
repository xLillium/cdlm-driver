import {lineSegment} from './math.js'

// Place stationary traffic in the same frame and on the same triangles as
// the player. A positive yaw rotates local -Z towards the west. Positive pitch
// raises the front and positive roll raises the passenger side.
export function parkOnMap(net, positions, types){
  return positions.map(r=>{
    const car=types[r.id]
    const c=Math.cos(r.yaw),s=Math.sin(r.yaw)
    const at=(u,v)=>[r.x+u*c-v*s,r.z-u*s-v*c]
    const height=(u,v)=>net.sample(...at(u,v)).y+(r.lift??0)
    const side=car.width*.433,axle=car.wheelbase*.5
    const a=height(-side,axle),b=height(side,axle),d=height(-side,-axle),e=height(side,-axle)
    const y=(a+b+d+e)*.25
    const pitch=Math.atan((a+b-d-e)*.25/axle)
    const roll=Math.atan((b+e-a-d)*.25/side)
    // The footprint includes the bumpers with cut corners, but not the
    // projecting mirrors. Use the same walls for the pedestrian and the RIVE.
    const u=car.width*.5-.025,v=car.length*.5-.034
    const ring=[[-u,v-.263],[-u+.17,v],[u-.17,v],[u,v-.263],
      [u,-v+.224],[u-.148,-v],[-u+.148,-v],[-u,-v+.224]].map(([x,z])=>at(x,z))
    const obj={id:'Stationnement',ring,base:y-.16,top:y+(r.id==='van'?1.956:1.518)}
    ring.forEach((p,i)=>net.walls.segment(lineSegment(...p,...ring[(i+1)%ring.length],obj),3.8))
    return {...r,y,pitch,roll}
  })
}
