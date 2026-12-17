import {Vector2,Vector3} from 'three/webgpu'
import {Fn,If,Loop,Break,uniform,renderGroup,positionWorld,vec2,vec4,int,fwidth,dot,mix,smoothstep} from 'three/tsl'
import {clamp,damp,smooth} from './math.js'

// Each metre square links to recent sweeps, newest first. The grid wraps,
// the coordinates do not. Overpasses and the towpath share XZ but not Y.
const side=64,cells=side*side,capacity=8192
const waterLife=3.8,rubberLife=36
export const trackWords=cells+capacity*12

function field(lines,start,clock){
  return Fn(()=>{
    const p=positionWorld
    const span=fwidth(p.xz).toVar()
    const pixel=span.x.max(span.y).toVar()
    const marks=vec2(0).toVar()
    If(clock.x.greaterThanEqual(0).and(pixel.lessThan(.32)),()=>{
      const x=int(p.x.floor()).bitAnd(int(side-1)),z=int(p.z.floor()).bitAnd(int(side-1))
      const cell=z.mul(int(side)).add(x).toVar()
      const row=lines.element(cell.shiftRight(2).add(int(start)))
      const head=int(row.element(cell.bitAnd(int(3)))).toVar()
      // Repeated passes cannot make the loop unbounded or turn the
      // asphalt black. Keep the strongest surviving deposit of each kind.
      Loop(16,()=>{
        If(head.lessThan(int(clock.y)),()=>{Break()})
        const index=head.sub(int(1)).bitAnd(int(capacity-1)).mul(int(3)).add(int(start+cells/4)).toVar()
        const stroke=lines.element(index).toVar()
        const profile=lines.element(index.add(1)).toVar()
        const history=lines.element(index.add(2)).toVar()
        head.assign(int(history.w))
        const q=p.xz.sub(stroke.xy),along=dot(q,stroke.zw).div(dot(stroke.zw,stroke.zw)).clamp().toVar()
        const delta=q.sub(stroke.zw.mul(along))
        const distance=dot(delta,delta).toVar()
        const height=p.y.sub(profile.x.add(profile.y.mul(along))).abs().toVar()
        If(distance.lessThan(.18**2).and(height.lessThan(.075)),()=>{
          const life=profile.z.lessThan(0).select(vec4(0,1,0,waterLife),vec4(1,0,8,rubberLife)).toVar()
          const radius=profile.z.abs()
          const age=clock.x.sub(mix(profile.w,history.z,along))
          const fade=smoothstep(life.z,life.w,age).oneMinus()
          const width=pixel.mul(.32).clamp(.004,.045)
          const d=distance.sqrt().toVar()
          const edge=smoothstep(radius.mul(.71).sub(width),radius.add(width),d).oneMinus()
          // Two channels retain a sliver of water between the ribs.
          // Filter them out before they become subpixel dashes.
          const across=dot(q,vec2(stroke.w,stroke.z.negate())).abs().div(stroke.zw.length())
          const rib=smoothstep(.002,.014,across.sub(radius.mul(.43)).abs()).oneMinus()
            .mul(smoothstep(.006,.036,pixel).oneMinus())
          const strength=mix(history.x,history.y,along).mul(fade).mul(edge)
            .mul(smoothstep(.033,.075,height).oneMinus()).mul(rib.mul(-.32).add(1))
          marks.assign(marks.max(life.xy.mul(strength)))
        })
      })
    })
    return marks.mul(smoothstep(.08,.32,pixel).oneMinus())
  })().toVar()
}

export class TyreTracks {
  clock=uniform(new Vector2(-1,1)).setGroup(renderGroup)
  centre=new Vector3()
  wheels=Array.from({length:4},()=>({point:new Vector3(),last:new Vector3(),ready:false}))
  serial=0
  constructor(stage){
    this.stage=stage
    this.backend=stage.renderer.backend
    this.reset()
  }
  // The street already occupies the portable WebGPU storage budget.
  // Append to its static line buffer and keep the original offsets intact.
  bind(attribute,lines){
    this.attribute=attribute
    this.offset=attribute.array.length-trackWords
    this.heads=attribute.array.subarray(this.offset,this.offset+cells)
    this.records=attribute.array.subarray(this.offset+cells)
    this.marks=field(lines,this.offset/4,this.clock)
  }
  dress(m,wet,grit,up,steel,joint){
    const grain=grit.a.mul(.47).add(grit.r.mul(.38)).add(.58)
    let receiver=grain.mul(up).mul(steel.oneMinus())
    if(joint)receiver=receiver.mul(joint.mul(-.78).add(1))
    const rubber=this.marks.x.mul(receiver).mul(wet.mul(-.48).add(1))
    const swept=this.marks.y.mul(receiver).mul(wet)
    m.colorNode=m.colorNode.mul(rubber.mul(-.49).sub(swept.mul(.16)).add(1))
    m.roughnessNode=m.roughnessNode.add(swept.mul(.16)).sub(rubber.mul(.064))
    m.rainFilm=m.rainFilm.mul(swept.mul(-.42).add(1))
  }
  reset(){
    this.time=0
    this.first=this.serial+1
    this.clock.value.set(-1,this.first)
    for(const w of this.wheels)w.ready=false
  }
  stamp(w,end,radius){
    const a=w.point,r=this.records
    const x0=Math.floor(Math.min(a.x,end.x)-.18),x1=Math.floor(Math.max(a.x,end.x)+.18)
    const z0=Math.floor(Math.min(a.z,end.z)-.18),z1=Math.floor(Math.max(a.z,end.z)+.18)
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      const cell=(z&(side-1))*side+(x&(side-1))
      const k=(this.serial&(capacity-1))*12
      r[k]=a.x;r[k+1]=a.z;r[k+2]=end.x-a.x;r[k+3]=end.z-a.z
      r[k+4]=a.y;r[k+5]=end.y-a.y;r[k+6]=radius;r[k+7]=w.start
      r[k+8]=w.pressure;r[k+9]=w.amount;r[k+10]=this.time;r[k+11]=this.heads[cell]
      this.heads[cell]=++this.serial
      this.low=Math.min(this.low,cell);this.high=Math.max(this.high,cell)
    }
    a.copy(end);w.pressure=w.amount;w.start=this.time
  }
  upload(before){
    const a=this.attribute
    // Keep every link exactly representable even across hours of rain.
    // Rebasing by a whole number of laps preserves the physical slots.
    if(this.serial>=2**23){
      const shift=2**23-capacity
      this.serial-=shift
      this.first=Math.max(1,this.first-shift)
      for(let i=0;i<cells;i++)this.heads[i]=Math.max(0,this.heads[i]-shift)
      for(let i=11;i<this.records.length;i+=12)this.records[i]=Math.max(0,this.records[i]-shift)
      if(this.backend.get(a).buffer){
        a.addUpdateRange(this.offset,trackWords)
        this.backend.updateAttribute(a)
      }
      return
    }
    // On first use Three uploads the complete array. Later the survey may
    // use SHARED refreshes, which skip ordinary per-object storage updates.
    if(!this.backend.get(a).buffer)return
    a.addUpdateRange(this.offset+this.low,this.high-this.low+1)
    const k=before&(capacity-1),count=this.serial-before,n=Math.min(capacity-k,count)
    a.addUpdateRange(this.offset+cells+k*12,n*12)
    if(count>n)a.addUpdateRange(this.offset+cells,(count-n)*12)
    this.backend.updateAttribute(a)
  }
  update(dt,driver,wheels,wetness){
    if(this.stage.quality==='performance'){
      if(this.time)this.reset()
      return
    }
    if(dt<=0)return
    // Driver.place replaces the four tyre samples, even if a recovery
    // happens to land very close to the previous contact patch.
    if(this.source!==driver.wheels){this.source=driver.wheels;this.reset()}
    this.time+=dt
    const before=this.serial,speed=Math.hypot(driver.speed,driver.v),reverse=driver.speed<0
    const water=smooth(.08,.67,wetness)*smooth(.55,5,speed)
    const dry=(1-smooth(.03,.38,wetness))*smooth(2.6,8,speed)
    const c=Math.cos(driver.steer),s=Math.sin(driver.steer)
    const reach=Math.min(4,Math.max(.38,(speed+Math.abs(driver.omega)*2)*dt*1.65))
    this.low=cells;this.high=-1
    for(let i=0;i<4;i++){
      const wheel=wheels[i],road=driver.wheels[i],w=this.wheels[i]
      if(driver.parked||!road?.asphalt||road.curb||road.wet||Math.abs(wheel.gap)>.024||
        Math.abs(wheel.contact.y-road.y)>.11||speed<.55){
        w.ready=false
        continue
      }
      const u=driver.speed+driver.omega*wheel.right,v=driver.v+driver.omega*wheel.forward
      const along=i<2?u*c+v*s:u,sideways=i<2?v*c-u*s:v
      const scale=Math.max(3,Math.abs(along))
      const lock=smooth(.14,.79,Math.abs(along-wheel.omega*wheel.radius)/scale)
      const slide=smooth(.13,.49,Math.abs(sideways)/scale)*smooth(.12,.75,driver.skid)
      const rubber=dry*Math.max(lock,slide)
      const wet=water>rubber
      const power=wet?water*(i<2?.74:1):rubber
      if(power<.01&&(!w.ready||w.amount<.022)){w.ready=false;continue}
      // The ground solver may touch either shoulder on a slight crossfall.
      // Use the unsprung hub for the centreline so this never moves the
      // whole footprint sideways. Keep the solved contact height.
      const p=this.centre.copy(wheel.link.position)
      p.y-=wheel.radius
      p.applyMatrix4(wheel.link.parent.matrixWorld)
      p.y=wheel.contact.y-wheel.gap
      if(!w.ready||w.wet!==wet||w.reverse!==reverse||p.distanceToSquared(w.last)>reach*reach||
        Math.abs(p.y-w.last.y)>.045+.26*Math.hypot(p.x-w.last.x,p.z-w.last.z)){
        w.point.copy(p);w.ready=true;w.wet=wet;w.reverse=reverse;w.start=this.time
        w.amount=w.pressure=0
      }else{
        w.amount=damp(w.amount,power,wet?19:11,dt)
        if((p.x-w.point.x)**2+(p.z-w.point.z)**2>=.36**2){
          const width=clamp(wheel.tread*1.14,.085,.124)
          this.stamp(w,p,wet?-width:width)
        }
      }
      w.last.copy(p)
    }
    if(before!==this.serial)this.upload(before)
    this.first=Math.max(this.first,this.serial-capacity+1)
    while(this.first<=this.serial){
      const k=((this.first-1)&(capacity-1))*12
      if(this.time-this.records[k+10]<(this.records[k+6]<0?waterLife:rubberLife))break
      this.first++
    }
    this.clock.value.set(this.first<=this.serial?this.time:-1,this.first)
  }
}
