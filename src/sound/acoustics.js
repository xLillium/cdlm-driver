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
  locate(ear,out,rightX=1,rightZ=0){
    const {stream}=this, k=stream.key(ear.x,ear.z)
    let weight=0,x=0,y=0,z=0,rapid=0,nearest=Infinity
    let side=0,wx=0,wz=0
    for(let v=-3;v<=3;v++)for(let u=-3;u<=3;u++){
      const points=stream.buckets.get(k+u+65536*v)
      if(!points)continue
      for(let i=0;i<points.length;i++){
        const point=points[i], d=distanceSq(ear,point)+sq(ear.y-point.y)
        if(d>7100||point.fast&&d>920)continue
        const w=sq(Math.max(0,1-d/(point.fast?920:7100))/(d+(point.fast?34:148)))
        x+=point.x*w;y+=point.y*w;z+=point.z*w;weight+=w
        // Two overlapping patches of the actual channel, weighted toward
        // opposite ears. A narrow reach naturally collapses toward mono.
        const lateral=(point.x-ear.x)*rightX+(point.z-ear.z)*rightZ
        const bias=w*clamp(lateral/(point.fast?5:12),-.82,.82)
        side+=bias; wx+=point.x*bias; wz+=point.z*bias
        if(point.fast)rapid+=w
        if(d<nearest)nearest=d
      }
    }
    if(weight<=0)return false
    out.x=(x-wx)/(weight-side); out.y=y/weight; out.z=(z-wz)/(weight-side)
    out.x2=(x+wx)/(weight+side); out.z2=(z+wz)/(weight+side)
    out.stream=rapid/weight
    out.distance=Math.sqrt(nearest)
    return true
  }
}

function masonry(net,eye) {
  let total=0
  for(let i=0;i<directions.length;i++){
    const axis=directions[i]
    const distance=firstWall(net.walls,eye,axis[0]*29,1.05,axis[1]*29)*29
    total+=1-smooth(2,29,distance)
  }
  return total/directions.length
}

function clearance(net,p) {
  return net.headroom(p.x,p.z,p.y)-p.y
}

export function enclosure(net,eye,focus=eye) {
  const gap=Math.min(clearance(net,eye),clearance(net,focus))
  return Math.max(masonry(net,eye),1-smooth(4.3,8.5,gap))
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

export const spatialSources = ['train', 'crossing', 'river', 'trafficA', 'trafficB', 'cafe', 'belfry', 'bank']
export function voiceFrame(){
  return {x:0, y:0, z:-1, gain:0, speed:0, pitch:1, cutoff:1, power:0, active:false, variant:0}
}

// Work in the camera basis with a fixed Web Audio listener. Only source
// positions are automated. The listener velocity follows the physical car or
// person, avoiding a pitch jump on a camera change, quick look or teleport.
export class Acoustics {
  treeRow=[]
  canopyCover(lots,eye){
    const trees=this.net.map.trees
    let leaves=0
    for(let i=0;i<lots.length&&lots[i].d<900;i++){
      const row=trees.at(lots[i].id,this.treeRow)
      const d=sq(row[0]-eye.x)+sq(row[1]-eye.z)
      leaves+=sq(row[4])/(24+d)
    }
    return Math.min(1,leaves*.47)
  }
  constructor(net){
    this.net=net
    this.river=new RiverSound(net)
    this.voices=spatialSources.map(voiceFrame)
    // Keep the five original mono stems addressable by offline film mixes.
    this.stems=this.voices.slice(0,5)
    this.places=this.voices.slice(5)
    this.pair=[null,null]
    this.flank={x:0,y:0,z:0}
    this.sill={x:0,y:0,z:0}
    this.coach={}
    this.water={x:0,y:0,z:0,x2:0,z2:0,stream:0,distance:0}
    // Place Pierre de Brosse, Le Reinitas on Rue Thiers and the mapped
    // terrace seats between them. Place the voices at seated head height.
    this.terraces=[{x:45,y:43,z:-25},{x:199.7,y:42.55,z:-112.2}]
    for(const seat of net.map.terraces?.seats??[])
      this.terraces.push({x:seat.x,y:seat.y+1.24,z:seat.z})
    this.vx=this.vz=this.reverb=this.canopy=this.street=this.cabin=0
    this.reset()
  }
  reset(){
    this.sceneryTimer=this.tunnel=0
    this.lastX=this.lastZ=Infinity
  }
  // The exhaust reaches the portal before the chase mic. Follow both every
  // render frame, independently of the slower wall and river survey.
  overhead(focus,eye,dt){
    const gap=Math.min(clearance(this.net,focus),clearance(this.net,eye))
    const target=1-smooth(4.3,8.5,gap)
    if(Math.abs(this.lastX-eye.x)+Math.abs(this.lastZ-eye.z)>45)this.tunnel=target
    const tau=target>this.tunnel ? .016 : .31
    this.tunnel+=(target-this.tunnel)*(1-Math.exp(-dt/tau))
    if(this.tunnel<.0001)this.tunnel=0
  }
  obstruction(dx,dy,dz){
    const {ear,flank,net}=this
    const scale=Math.min(.5,1.6/Math.max(.001,Math.hypot(dx,dz)))
    const x=-dz*scale,z=dx*scale
    let amount=firstWall(net.walls,ear,dx,dy,dz)<1 ? .44 : 0
    flank.y=ear.y
    for(let sign=-1;sign<=1;sign+=2){
      flank.x=ear.x+sign*x;flank.z=ear.z+sign*z
      if(firstWall(net.walls,flank,dx,dy,dz)<1)amount+=.28
    }
    return amount
  }
  source(i,x,y,z,near,range,sx=0,sz=0,radial=null){
    const {ear,basis:m,voices}=this, v=voices[i]
    const dx=x-ear.x, dy=y-ear.y, dz=z-ear.z
    const d=radial??Math.sqrt(dx*dx+dy*dy+dz*dz)
    if(d>=range)return null
    const blocked=this.obstruction(dx,dy,dz)
    const falloff=(1-smooth(range*.66,range,d))/Math.sqrt(1+sq(d/near))
    v.gain=falloff*(1-.63*blocked)*(this.indoor?this.sill.gain:1-.52*this.cabin)
    v.cutoff=1/(1+d*.014+9.4*blocked*blocked+(this.indoor?12:5.3*this.cabin))
    v.pitch=radialPitch(dx,dy,dz,this.vx,0,this.vz,sx,sz)
    if(this.indoor){
      v.x=this.sill.x;v.y=this.sill.y;v.z=this.sill.z
    }else{
      v.x=dx*m[0]+dy*m[1]+dz*m[2]
      v.y=dx*m[4]+dy*m[5]+dz*m[6]
      v.z=dx*m[8]+dy*m[9]+dz*m[10]
    }
    return v
  }
  // Project a one-shot world life cue into camera space with distance rolloff,
  // wall occlusion, cabin attenuation and rear-hemisphere shading. Zero allocations.
  cue(camera,x,y,z,near,range,cabin,out){
    const ear=camera.position, m=camera.matrixWorld.elements
    const dx=x-ear.x, dy=y-ear.y, dz=z-ear.z
    const d=Math.sqrt(dx*dx+dy*dy+dz*dz)
    if(d>=range){out.gain=0;return false}
    this.ear=ear
    const blocked=this.obstruction(dx,dy,dz)
    const falloff=(1-smooth(range*.66,range,d))/Math.sqrt(1+sq(d/near))
    const gain=falloff*(1-.63*blocked)*(1-.56*cabin)
    if(gain<=.001){out.gain=0;return false}
    const lx=dx*m[0]+dy*m[1]+dz*m[2]
    const lz=dx*m[8]+dy*m[9]+dz*m[10]
    const inv=1/Math.max(.35,d)
    const behind=clamp(lz*inv,0,1)
    out.gain=gain
    out.pan=clamp(lx*inv,-.88,.88)
    out.cutoff=1/(1+d*.016+9.4*blocked*blocked+5.3*cabin+behind*.42)
    return true
  }
  update(game,frame,dt,frameTime=dt){
    const {stage,focus,rail,traffic,settings}=game
    const eye=this.ear=stage.camera.position
    this.basis=stage.camera.matrixWorld.elements
    this.cabin=frame.cabin ?? 0
    this.indoor=frame.indoor
    this.overhead(focus,eye,frameTime)
    const sin=Math.sin(focus.yaw),cos=Math.cos(focus.yaw),side=focus.v||0
    this.vx=this.indoor?0:-sin*focus.speed-cos*side
    this.vz=this.indoor?0:-cos*focus.speed+sin*side
    this.sceneryTimer-=dt
    if(this.sceneryTimer<=0||Math.abs(this.lastX-eye.x)+Math.abs(this.lastZ-eye.z)>3){
      this.lastX=eye.x;this.lastZ=eye.z
      this.sceneryTimer=.113
      this.street=smooth(.04,.89,masonry(this.net,eye))
      this.hasWater=this.river.locate(eye,this.water,this.basis[0],this.basis[2])
      this.canopy=this.canopyCover(stage.woodland.lots,eye)
    }
    frame.canopy=this.canopy
    frame.tunnel=this.tunnel
    frame.street=(1-this.tunnel)*this.street
    frame.valley=(1-this.tunnel)*(1-this.street)
    this.reverb=frame.tunnel+frame.street
    frame.room=this.reverb*(1-.57*this.cabin)
    if(this.indoor){
      // Reuse the short masonry taps for close indoor contacts. Only the
      // vaulted stone room sustains a noticeable low-frequency tail.
      frame.valley=0
      const {room,camera}=game.visits
      frame.street=room.id==='gare'?.91:.58
      frame.tunnel=room.id==='chateau'?.46:0
      // Keep surveying sources in town coordinates. In the furnished room
      // their muffled sound now comes from its door, even when looking back.
      const {sill}=this,m=camera.matrixWorld.elements
      const x=-camera.position.x,y=1.28-camera.position.y,z=room.depth*.5-camera.position.z
      sill.gain=.28/Math.sqrt(1+.12*(x*x+z*z))
      sill.x=x*m[0]+y*m[1]+z*m[2]
      sill.y=x*m[4]+y*m[5]+z*m[6]
      sill.z=x*m[8]+y*m[9]+z*m[10]
    }
    for(let i=0;i<this.voices.length;i++)this.voices[i].gain=0
    if(this.hasWater){
      const p=this.water
      const water=this.source(2,p.x,p.y,p.z,14,82-51*p.stream,0,0,p.distance)
      const bank=this.source(7,p.x2,p.y,p.z2,14,82-51*p.stream,0,0,p.distance)
      if(water)water.variant=p.stream
      if(bank)bank.variant=p.stream
    }
    const dry=(1-smooth(.06,.25,frame.rain))*(1-smooth(.08,.25,frame.night))
    const patrons=game.residents?.patrons
    if(patrons?.length){
      // Follow the people still at their tables as evening falls, including
      // the riverside seats that don't exist in the static street survey.
      let x=0,y=0,z=0
      for(let i=0;i<patrons.length;i++){
        const seat=patrons[i].seat
        x+=seat.x;y+=seat.y+1.24;z+=seat.z
      }
      const n=patrons.length
      const cafe=this.source(5,x/n,y/n,z/n,8,43)
      if(cafe)cafe.gain*=Math.min(.86,.18*n)
    }else if(dry>0){
      // Pan toward the cluster, attenuate by the nearest actual table.
      // Otherwise two distant groups can sound close in the gap between.
      let weight=0,x=0,y=0,z=0,nearest=Infinity
      for(let i=0;i<this.terraces.length;i++){
        const seat=this.terraces[i],d=distanceSq(seat,eye)+sq(eye.y-seat.y)
        const w=1/sq(100+d)
        weight+=w;x+=seat.x*w;y+=seat.y*w;z+=seat.z*w
        nearest=Math.min(nearest,d)
      }
      const cafe=this.source(5,x/weight,y/weight,z/weight,13,72,0,0,Math.sqrt(nearest))
      if(cafe)cafe.gain*=dry*(1-.82*frame.cover)
    }
    this.source(6,13,56,-167,62,342)
    const {ride,point,crossing}=rail
    if(rail.onLine&&distanceSq(eye,point)<420*420){
      // Three 26 m cars. Project to the nearest coach, including a listener
      // alongside the trailing doors of the stationary train.
      const along=clamp(-(eye.x-point.x)*Math.sin(point.yaw)-(eye.z-point.z)*Math.cos(point.yaw),-36,36)
      const p=rail.track.at(ride.s+along,0,this.coach), v=ride.speed*ride.direction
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
    frame.voices=this.stems
    frame.places=this.places
  }
}
