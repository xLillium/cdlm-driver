import {RIVER_LEVEL,RIVER_SLOPE} from '../river-plane.js'
import {Grid,clamp,smooth} from '../math.js'

const directions = Array.from({length:12}, (_, i) => [Math.cos(i*Math.PI/6), Math.sin(i*Math.PI/6)])
const sq = x => x*x
const distanceSq = (a,b) => sq(a.x-b.x) + sq(a.z-b.z)
const soundSpeed = 343

// Segments in the physics grid are padded by at least 3.7 m. A 6 m step
// along the ray visits a bucket containing every crossing. Check height at
// the actual intersection, so the parapet below an ear doesn't muffle it.
export function firstWall(grid, ear, dx, dy, dz) {
  const horizontal = Math.sqrt(dx*dx+dz*dz)
  if(horizontal<1e-6)return 1
  const steps = Math.ceil(horizontal/6)
  let previous, nearest=1
  for (let i=0; i<=steps && (i-1)<nearest*steps; i++) {
    const t=i/steps
    const key=grid.key(ear.x+dx*t,ear.z+dz*t)
    if(key===previous) continue
    previous=key
    const bucket=grid.buckets.get(key)
    if(!bucket) continue
    for(let j=0; j<bucket.length; j++){
      const s=bucket[j]
      const den=dx*s.dz-dz*s.dx
      if(Math.abs(den)<1e-6) continue
      const x=s.x-ear.x, z=s.z-ear.z
      const at=(x*s.dz-z*s.dx)/den
      if(at<=.001||at>=nearest) continue
      const cross=(x*dz-z*dx)/den
      if(cross<0||cross>1)continue
      const w=s.feature, y=ear.y+dy*at
      if(w.id==='bridge'||w.id==='Clôture'||w.id==='parapet'||w.id==='Haie')continue
      if(y<w.base||y>(w.top??w.base+w.h))continue
      nearest=at
    }
  }
  return nearest
}

export function radialPitch(rx,ry,rz,listenerX,listenerY,listenerZ,sourceX,sourceZ){
  const inv=1/Math.max(1,Math.sqrt(rx*rx+ry*ry+rz*rz))
  const toward=(rx*listenerX+ry*listenerY+rz*listenerZ)*inv
  const away=(rx*sourceX+rz*sourceZ)*inv
  return clamp((soundSpeed+toward)/(soundSpeed+away),.78,1.31)
}

// Cover the visible surface of the main channel and only the mapped open
// reach of the Roumer. Integrating a patch keeps the apparent water source
// steady as the listener passes the boundary between two terrain cells.
export class RiverSound {
  constructor(net){
    this.stream=new Grid(32)
    const insert=(x,y,z,fast)=>{
      this.stream.rect(x,z,x,z,{x,y,z,fast})
    }
    const {ox,oz,width,depth,water,ground}=net
    for(let j=0;j<depth;j+=4){
      for(let i=0;i<width;i+=4){
        const p=j*width+i
        if(water[p]!==1)continue
        const x=ox+i*2, y=RIVER_LEVEL+RIVER_SLOPE*x
        if(ground[p]*.01 < y+.03)insert(x,y,oz+j*2,false)
      }
    }
    // The main stream uses variable water levels along the non-culverted
    // OSM lines. The surveyed Gambetta mill branch has its own level.
    const trace=(line,level)=>{
      for(let i=1;i<line.length;i++){
        const [x,z]=line[i-1],[u,v]=line[i]
        const n=Math.max(1,Math.ceil(Math.hypot(u-x,v-z)/2))
        for(let j=0;j<n;j++){
          const a=x+(u-x)*j/n,b=z+(v-z)*j/n
          insert(a,level??(net.groundAt(a,b)+.31),b,true)
        }
      }
    }
    for(const line of net.map.roumer??[])trace(line)
    for(const w of net.map.waters){
      if(w.openChannel)for(const line of w.openChannel)trace(line,w.h)
      if(w.name==='La Roumer')for(const [x,z] of w.outer)insert(x,w.h,z,true)
    }
  }
  locate(ear,out){
    const {stream}=this, k=stream.key(ear.x,ear.z)
    let weight=0,x=0,y=0,z=0,rapid=0,nearest=Infinity
    for(let v=-3;v<=3;v++)for(let u=-3;u<=3;u++){
      const points=stream.buckets.get(k+u+65536*v)
      if(!points)continue
      for(let i=0;i<points.length;i++){
        const point=points[i], d=distanceSq(ear,point)+sq(ear.y-point.y)
        if(d>7100||point.fast&&d>920)continue
        const w=sq(Math.max(0,1-d/(point.fast?920:7100))/(d+(point.fast?34:148)))
        x+=point.x*w;y+=point.y*w;z+=point.z*w;weight+=w
        if(point.fast)rapid+=w
        if(d<nearest)nearest=d
      }
    }
    if(weight<=0)return false
    out.x=x/weight; out.y=y/weight; out.z=z/weight
    out.stream=rapid/weight
    out.distance=Math.sqrt(nearest)
    return true
  }
}

export function enclosure(net,eye) {
  let total=0
  for(let i=0;i<directions.length;i++){
    const axis=directions[i]
    const distance=firstWall(net.walls,eye,axis[0]*29,1.05,axis[1]*29)*29
    total+=1-smooth(2,29,distance)
  }
  const ceiling=net.headroom(eye.x,eye.z,eye.y)
  return Math.max(total/directions.length,1-smooth(2.6,6.6,ceiling-eye.y))
}

// Give a moving source a little preference over its nearest competitors so
// engine notes don't swap ears on each frame in a line of moving cars.
export function trafficPair(vehicles,eye,pair){
  let a=null,b=null,da=3600,db=3600
  if(vehicles) for(let i=0;i<vehicles.length;i++){
    const v=vehicles[i]
    if(!v.active)continue
    const d=(distanceSq(v,eye)+sq(eye.y-v.y))*((pair[0]===v||pair[1]===v) ? .76 : 1)
    if(d<da){b=a;db=da;a=v;da=d}
    else if(d<db){b=v;db=d}
  }
  if(a && (a===pair[1]||b&&b===pair[0])){pair[0]=b;pair[1]=a}
  else {pair[0]=a;pair[1]=b}
}

export const spatialSources = ['train', 'crossing', 'river', 'trafficA', 'trafficB']
export function voiceFrame(){
  return {x:0, y:0, z:-1, gain:0, speed:0, pitch:1, cutoff:1, power:0, active:false, variant:0}
}

// Work in the camera basis with a fixed Web Audio listener. Only source
// positions are automated. The listener velocity follows the physical car or
// person, avoiding a pitch jump on a camera change, quick look or teleport.
export class Acoustics {
  constructor(net){
    this.net=net
    this.river=new RiverSound(net)
    this.voices=spatialSources.map(voiceFrame)
    this.pair=[null,null]
    this.water={x:0,y:0,z:0}
    this.sceneryTimer=0
    this.lastX=this.lastZ=Infinity
    this.vx=this.vz=this.reverb=this.canopy=0
  }
  source(i,x,y,z,near,range,sx=0,sz=0,radial=null){
    const {ear,basis:m,voices}=this, v=voices[i]
    const dx=x-ear.x, dy=y-ear.y, dz=z-ear.z
    const d=radial??Math.sqrt(dx*dx+dy*dy+dz*dz)
    if(d>=range)return null
    const blocked=firstWall(this.net.walls,ear,dx,dy,dz)<1
    const falloff=(1-smooth(range*.66,range,d))/Math.sqrt(1+sq(d/near))
    v.gain=falloff*(blocked?.235:1)*(this.cabin?.56:1)
    v.cutoff=1/(1+d*.014+(blocked?7.4:0)+(this.cabin?4.7:0))
    v.pitch=radialPitch(dx,dy,dz,this.vx,0,this.vz,sx,sz)
    v.x=dx*m[0]+dy*m[1]+dz*m[2]
    v.y=dx*m[4]+dy*m[5]+dz*m[6]
    v.z=dx*m[8]+dy*m[9]+dz*m[10]
    return v
  }
  update(game,frame,dt){
    const {stage,focus,rail,traffic,settings}=game
    const eye=this.ear=stage.camera.position
    this.basis=stage.camera.matrixWorld.elements
    this.cabin=frame.cabin
    const sin=Math.sin(focus.yaw),cos=Math.cos(focus.yaw),side=focus.v||0
    this.vx=-sin*focus.speed-cos*side
    this.vz=-cos*focus.speed+sin*side
    this.sceneryTimer-=dt
    if(this.sceneryTimer<=0||Math.abs(this.lastX-eye.x)+Math.abs(this.lastZ-eye.z)>3){
      this.lastX=eye.x;this.lastZ=eye.z
      this.sceneryTimer=.113
      this.reverb=enclosure(this.net,eye)
      this.hasWater=this.river.locate(eye,this.water)
      const lots=stage.woodland.lots,trees=this.net.map.trees
      let leaves=0
      for(let i=0;i<lots.length&&lots[i][0]<900;i++){
        const row=trees[lots[i][1]]
        const d=sq(row[0]-eye.x)+sq(row[1]-eye.z)
        leaves+=sq(row[4])/(24+d)
      }
      this.canopy=Math.min(1,leaves*.47)
    }
    frame.canopy=this.canopy
    frame.room=this.reverb*(this.cabin?.43:1)
    for(let i=0;i<this.voices.length;i++)this.voices[i].gain=0
    if(this.hasWater){
      const p=this.water
      const water=this.source(2,p.x,p.y,p.z,13,82-51*p.stream,0,0,p.distance)
      if(water)water.variant=p.stream
    }
    const {ride,point,crossing}=rail
    if(rail.onLine&&distanceSq(eye,point)<420*420){
      // Three 26 m cars. Project to the nearest coach, including a listener
      // alongside the trailing doors of the stationary train.
      const along=clamp(-(eye.x-point.x)*Math.sin(point.yaw)-(eye.z-point.z)*Math.cos(point.yaw),-36,36)
      const p=rail.track.at(ride.s+along), v=ride.speed*ride.direction
      const train=this.source(0,p.x,p.y+1.23,p.z,19,371,-Math.sin(p.yaw)*v,-Math.cos(p.yaw)*v)
      if(train){
        train.speed=ride.speed
        train.active=ride.doors
        const arriving=(ride.s-rail.source.stop)*ride.direction<0
        train.power=ride.speed>0&&ride.speed<31.9?(arriving?-1:1):0
      }
    }
    if(ride.warning){
      const bell=this.source(1,crossing.x,crossing.y+2,crossing.z,11,101)
      if(bell)bell.gain*=1-smooth(.83,1,ride.barrier)
    }
    trafficPair(settings.traffic?traffic.near:null,eye,this.pair)
    for(let i=0;i<2;i++){
      const c=this.pair[i]
      if(!c)continue
      const motor=this.source(i+3,c.x,c.y+.69,c.z,5.75,60,-Math.sin(c.yaw)*c.speed,-Math.cos(c.yaw)*c.speed)
      if(!motor)continue
      motor.speed=c.speed
      motor.power=clamp(c.accel*.36+.25,0,1)
      motor.variant=c.id==='van'?.84:c.id==='city'?1.16:c.id==='estate'?.95:1
    }
    frame.voices=this.voices
  }
}
