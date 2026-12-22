import {bearing,clamp,dist,lineSegment,smooth,track} from './math.js'
import {loadTrain} from './vehicle_train.js'
import {loadModel} from './assets.js'
import {STEP} from './driving.js'

// The clock is compressed for play. Stops and the meeting of the train and
// road are on the surveyed railway. Times here are not a public timetable.
const dwell=21,brake=.85,traction=.72,cruise=32,interval=217
export const servicePeriod=source=>interval+Math.max(0,Math.ceil((source.stop-2194)/cruise))*2
export function service(source,time,out={}){
  const period=servicePeriod(source),padding=(period-interval)*.5
  // The clock starts with the eastbound train already on the western sector.
  const cycle=Math.floor((time+padding)/period)
  const dir=cycle%2?-1:1
  const t=time-cycle*period-94
  const a=t<0?brake:traction,elapsed=t<0?-t:Math.max(0,t-dwell)
  const speed=Math.min(cruise,elapsed*a),displacement=speed*(elapsed-speed/(2*a))
  const s=source.stop+dir*(t<0?-1:1)*displacement
  const gap=(source.crossing-s)*dir
  const warning=gap<547&&gap>-163
  const barrier=Math.min(smooth(454,304,gap),smooth(-156,-60,gap))
  out.s=s;out.speed=speed;out.direction=dir;out.platformSide=-dir
  out.doors=t>1.3&&t<dwell-2.7
  out.destination=dir>0?'Tours':'Saumur';out.wireHeight=5.545
  out.gap=gap;out.warning=warning;out.barrier=barrier
  return out
}

export class RailTraffic {
  trainState={}
  constructor(net){
    this.net=net
    this.source=net.map.railway
    this.lines=this.source.axes.map(row=>track(row.map(([x,z,y])=>({x,y,z}))))
    this.crossing={x:-360.5,z:401.9,y:43.746}
    this.gates=[]
    // Each half-barrier closes the approaching lane. Its local hinge drives
    // both the rendered lisse and the projected contact segment.
    this.hinges=[1,-1].map(sign=>{
      const dx=.8192*sign,dz=.5735*sign
      const x=this.crossing.x-dx*8.15-dz*4.58
      const z=this.crossing.z-dz*8.15+dx*4.58
      const y=net.height(x,z)
      const yaw=bearing(dx,dz)
      const feature={id:'PN 196',base:1000,top:1001}
      const bar=lineSegment(x,z,x+dz*4.64,z-dx*4.64,feature)
      net.walls.segment(bar,3.8)
      return {x,z,y,dx,dz,yaw,bar,feature}
    })
    this.step(0)
    net.railTraffic=this
  }
  async init(scene){
    const [train,model]=await Promise.all([loadTrain(),loadModel('passage')])
    this.train=train
    scene.add(train.root)
    for(const h of this.hinges){
      const o=model.clone()
      o.position.set(h.x,h.y,h.z)
      o.rotation.y=h.yaw
      const arm=o.getObjectByName('CrossArm')
      const lamp=o.getObjectByName('CrossLight')
      const mat=lamp.material=lamp.material.clone()
      mat.emissive.setHex(0xff1802)
      this.gates.push({o,arm,mat})
      scene.add(o)
    }
  }
  step(time){
    const ride=this.ride=service(this.source,time,this.ride)
    const current=this.track=ride.direction===1?this.lines[0]:this.lines[1]
    this.point=current.at(ride.s,0,this.point)
    this.onLine=ride.s>=-39.6&&ride.s<=current.length+39.6
    this.time=time
    for(const h of this.hinges){
      h.feature.base=ride.barrier>.84?h.y+.69:1000
      h.feature.top=h.feature.base+1.12
    }
  }
  // Civilian braking takes account of the approaching lane and allows a
  // vehicle that was already on the crossing to complete its movement.
  limit(car,desired){
    if(!this.ride.warning||dist(car,this.crossing)>81)return desired
    for(const g of this.hinges){
      const dx=g.x-car.x,dz=g.z-car.z
      const d=dx*g.dx+dz*g.dz
      if(d<1.6||-Math.sin(car.yaw)*g.dx-Math.cos(car.yaw)*g.dz<.48||Math.abs(dx*g.dz-dz*g.dx)>11)continue
      if(d<car.speed*.53&&this.ride.gap>405)continue
      const gap=Math.max(0,d-4.9)
      return Math.min(desired,Math.sqrt(6.7*gap),gap*1.6)
    }
    return desired
  }
  check(driver){
    // If the player parked on the line, recover on the entry approach before
    // the front car reaches them. The 3 m test leaves the underpass roads open.
    const {ride,point}=this
    if(!this.onLine||Math.abs(driver.y-point.y)>2.25||dist(driver,point)>56)return
    const x=driver.x-point.x,z=driver.z-point.z
    if(Math.abs(x*Math.cos(point.yaw)-z*Math.sin(point.yaw))>3.64)return
    const here=this.net.nearest(driver.x,driver.z,{publicOnly:true})
    if(here&&here.d<9&&dist(driver,this.crossing)<15){
      const pose=here.way.route.at(Math.max(0,here.s-20))
      driver.reset(pose,'rail')
    }else{
      const lane=this.net.closestNode(driver.x,driver.z,n=>n.out.length&&dist(n,this.crossing)>35)
      const yaw=lane.out[0].yaw
      driver.reset({...lane,yaw},'rail')
    }
  }
  // acc is the frame's time still waiting for a step. Drawing runs that far
  // past the previous step, as the player's car does, and leaves the ride,
  // hinges and track used by the simulation alone.
  draw(focus,stage,dt,acc=STEP){
    const {train}=this
    let {ride,track:line,point,onLine,time}=this
    if(acc<STEP){
      time-=STEP-acc
      ride=this.shown=service(this.source,time,this.shown)
      line=ride.direction===1?this.lines[0]:this.lines[1]
      point=this.shownPoint=line.at(ride.s,0,this.shownPoint)
      onLine=ride.s>=-39.6&&ride.s<=line.length+39.6
    }
    train.root.visible=onLine&&dist(focus,point)<950
    if(train.root.visible){
      const state=Object.assign(this.trainState,ride)
      state.track=line;state.night=stage.hour
      train.update(state,dt)
    }
    for(const g of this.gates){
      g.o.visible=dist(focus,this.crossing)<380
      if(!g.o.visible)continue
      g.arm.rotation.z=-(1-ride.barrier)*1.519
      g.mat.emissiveIntensity=ride.warning&&Math.sin(time*9.24)>.04?8.2:.003
      g.mat.color.setScalar(g.mat.emissiveIntensity>.1?1:.104)
    }
  }
}
