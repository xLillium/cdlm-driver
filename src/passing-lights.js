import * as T from 'three/webgpu'
import {Fn,If,Loop,uniform,uniformArray,renderGroup,positionWorld,normalWorldGeometry,cameraPosition,
  struct,texture,dot,mix,smoothstep,pow,reflect,vec2,vec3,float,int,abs} from 'three/tsl'
import {smooth} from './math.js'
import {BeamFan,SAMPLES,HEAD,TAIL} from './beam-visibility.js'

const CAPACITY=6
const Pavement=struct({diffuse:'vec3',reflection:'vec3'})

// Independent of the opaque draw list. All nearby emitters share a single
// constant buffer and one 160 x 6 dual-channel visibility texture. The loop
// is empty during a clear day. Only the wet street shader traces glints.
function incident(field,paved){
  const {count,table,depth,wetness}=field
  return Fn(()=>{
    const light=vec3(0).toVar()
    const glint=vec3(0).toVar()
    const p=positionWorld,n=normalWorldGeometry
    const toEye=cameraPosition.sub(p).normalize()
    const reflected=reflect(toEye.negate(),n)
    Loop({start:int(0),end:count,type:'int',condition:'<'},({i})=>{
      const first=i.mul(int(4))
      const origin=table.element(first)
      const delta=p.sub(origin.xyz)
      // Clip whole groups of fragments before fetching the lenses.
      If(dot(delta,delta).lessThan(42*42),()=>{
        const axis=table.element(first.add(int(1)))
        const along=dot(delta.xz,axis.xy)
        const front=along.greaterThan(0)
        const sign=front.select(1,-1)
        const lens=table.element(first.add(front.select(int(2),int(3))))
        const d=abs(along).sub(lens.x)
        const right=vec2(axis.y.negate(),axis.x)
        const x=dot(delta.xz,right)
        const y=delta.y.sub(lens.y)
        const rise=y.sub(d.mul(sign).mul(axis.z))
        const range=front.select(HEAD.range,TAIL.range)
        const reach=d.add(front.select(HEAD.setback,TAIL.setback))
        const w=reach.mul(front.select(HEAD.spread,TAIL.spread))
        const inCone=d.greaterThan(.025).and(d.lessThan(range)).and(abs(x).lessThan(w))
          .and(rise.lessThan(1.38)).and(rise.greaterThan(-3.2))
        If(inCone,()=>{
          const lateral=x.div(w)
          const uv=vec2(lateral.mul(sign).mul(.5).add(.5),float(i).add(.5).div(CAPACITY))
          const hit=texture(depth,uv).level(0)
          const wall=front.select(hit.r,hit.g).mul(range)
          // Leave a narrow band for stone relief at the blocking face.
          const visible=smoothstep(.15,.55,d.sub(wall)).oneMinus()
          const stop=smoothstep(.74,1,d.div(range)).oneMinus()
          const edge=smoothstep(.57,1,abs(lateral)).oneMinus()
          const amount=visible.mul(stop).mul(edge).mul(lens.w)
          const side=vec3(right.x,0,right.y)
          const pair=vec3(axis.x.mul(sign).mul(lens.x),lens.y,axis.y.mul(sign).mul(lens.x))
          const toward=pair.sub(delta)
          const cool=vec3(.69,.88,1),tungsten=vec3(1,.79,.48)
          const tint=front.select(mix(cool,tungsten,axis.w),vec3(1,.022,.005))
          // Dipped, asymmetric cut-off for right-hand traffic. Near the
          // bumper each reflector makes its own pool. They overlap ahead.
          const vertical=rise.div(reach)
          const kick=smoothstep(.015,.42,lateral).mul(.042)
          const cut=smoothstep(-.04,.018,vertical.sub(kick)).oneMinus()
          const low=smoothstep(-.42,-.104,vertical)
          const head=cut.mul(.976).add(.024).mul(low.mul(.89).add(.11))
          const gain=front.select(head,1)
          const diffuse=vec3(0).toVar()
          const streak=float(0).toVar()
          for(const s of [-1,1]){
            const from=toward.add(side.mul(lens.z.mul(s)))
            const r2=dot(from,from)
            const dir=from.mul(r2.max(.006).inverseSqrt())
            const facing=dot(dir,n).max(0)
            const spread=x.sub(lens.z.mul(s)).div(d.mul(.257).add(.39))
            const profile=spread.mul(spread).add(1).reciprocal()
            const power=front.select(profile.mul(8.7).add(1.24).div(r2.mul(.0128).add(1)),
              float(1.72).div(r2.mul(.89).add(1)))
            diffuse.addAssign(tint.mul(facing).mul(power))
            if(paved){
              // A long highlight stays on the wet road as the emitting
              // lens slips off the edge of the image. SSR adds the body.
              If(wetness.greaterThan(.0005),()=>{
                const cross=reflected.x.mul(dir.z).sub(reflected.z.mul(dir.x))
                const align=dot(reflected,dir).clamp(0,1)
                const lobe=pow(align,10).div(cross.mul(cross).mul(183).add(1))
                streak.addAssign(lobe.div(r2.mul(.166).add(1)))
              })
            }
          }
          light.addAssign(diffuse.mul(gain).mul(amount).mul(smoothstep(.025,.34,d)))
          if(paved)glint.addAssign(tint.mul(streak).mul(amount).mul(front.select(2.27,.68)))
        })
      })
    })
    return paved?Pavement(light,glint):light
  })()
}

// Translate each measured lens by the same yaw and pitch as the body.
// The pair's offset along the horizontal axis changes with the road grade.
export function lensPose(out,mount,s,c,gain){
  const z=mount[1]*s+mount[2]*c
  return out.set(Math.abs(z),mount[1]*c-mount[2]*s,mount[0],gain)
}

export class PassingLights {
  fan=new BeamFan()
  active=[]
  order=new Float64Array(CAPACITY+1)
  data=Array.from({length:CAPACITY*4},()=>new T.Vector4())
  bytes=new Uint8Array(SAMPLES*CAPACITY*2)
  enabled=true
  constructor(stage,net){
    this.stage=stage
    this.walls=net.walls
    this.wetness=stage.optics.wetness
    this.count=uniform(0,'int').setGroup(renderGroup)
    this.table=uniformArray(this.data,'vec4').setGroup(renderGroup)
    const depth=this.depth=new T.DataTexture(this.bytes,SAMPLES,CAPACITY,T.RGFormat)
    depth.name='Langeais · feux de croisement'
    depth.minFilter=depth.magFilter=T.LinearFilter
    depth.needsUpdate=true
    this.solid=incident(this,false)
    const street=incident(this,true).toVar()
    this.paving=street.get('diffuse')
    this.reflection=street.get('reflection')
  }
  update(cars){
    const {stage,order,active,data,fan}=this
    const cap=stage.quality==='performance'?2:stage.quality==='ultra'?CAPACITY:4
    let count=0
    const eye=stage.camera.position
    if(this.enabled)for(const [agent,model] of cars){
      if(!agent.lights&&!agent.brake)continue
      const p=model.root.position
      const d=(p.x-eye.x)**2+(p.y-eye.y)**2+(p.z-eye.z)**2
      if(d>=72*72)continue
      let i=count
      while(i>0&&order[i-1]>d){
        if(i<=cap){order[i]=order[i-1];active[i]=active[i-1]}
        i--
      }
      if(i<=cap){order[i]=d;active[i]=agent}
      count=Math.min(cap+1,count+1)
    }
    const limit=count>cap?Math.sqrt(order[cap]):72
    count=Math.min(count,cap)
    active.length=count
    this.count.value=count
    if(!count)return
    for(let i=0;i<count;i++){
      const target=active[i],model=cars.get(target)
      const {lamps,tails}=model.spec
      const {position,rotation}=model.root
      const a=i*4,s=Math.sin(rotation.x),c=Math.cos(rotation.x)
      const origin=data[a].set(position.x,position.y,position.z,1)
      const axis=data[a+1].set(-Math.sin(rotation.y),-Math.cos(rotation.y),s/c,target.id==='city'?1:0)
      const distance=Math.sqrt(order[i])
      const weight=(1-smooth(47,72,distance))*(1-smooth(Math.max(0,limit-5),limit,distance))
      const night=stage.hour
      const forward=target.lights?weight*(.27+.73*night):0
      const rear=weight*((target.lights?.29:0)+(target.brake||0)*1.48)
      lensPose(data[a+2],lamps,s,c,forward)
      lensPose(data[a+3],tails,s,c,rear)
      for(let j=0;j<2;j++){
        const lens=data[a+2+j]
        if(!lens.w)continue
        fan.begin(this.bytes,i,j===1,origin,axis,lens)
        fan.survey(this.walls)
        const player=stage.player
        if(player){
          const p=player.position
          fan.body(p.x,p.y,p.z,player.rotation.y,4.472,1.972)
        }
        for(const [agent,other] of cars){
          if(agent===target)continue
          const p=other.root.position,reach=fan.range+5
          if(Math.abs(p.x-fan.x)>reach||Math.abs(p.z-fan.z)>reach)continue
          fan.body(p.x,p.y,p.z,other.root.rotation.y,other.length,other.width)
        }
      }
    }
    this.depth.needsUpdate=true
    // Fixed façades can share an existing material binding. Upload once
    // before any mirror or street draw reads this frame’s visibility.
    stage.renderer.initTexture(this.depth)
  }
}
