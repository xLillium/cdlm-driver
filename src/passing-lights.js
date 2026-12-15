import * as T from 'three/webgpu'
import {Fn,If,Loop,uniform,uniformArray,renderGroup,sharedUniformGroup,positionWorld,normalWorldGeometry,cameraPosition,
  normalWorld,cameraViewMatrix,clearcoatNormalView,clearcoatRoughness,clearcoat,
  roughness,struct,texture,dot,mix,smoothstep,pow,reflect,vec2,vec3,float,int,abs} from 'three/tsl'
import {smooth} from './math.js'
import {BeamFan,SAMPLES,HEAD,TAIL,RIVE} from './beam-visibility.js'

const CAPACITY=6,ROWS=CAPACITY+1
const Surface=struct({diffuse:'vec3',reflection:'vec3'})

// Independent of the opaque draw list. All nearby emitters share a single
// constant buffer and one 160 x 7 dual-channel visibility texture. The loop
// evaluates only braking vehicles on a clear day. Paving, the RIVE finish
// and airborne water each use a separate response to the same beam.
function incident(field,mode,p=positionWorld){
  const paved=mode==='paving',body=mode==='enamel',air=mode==='water'
  const {count,depth,wetness}=field
  const table=air?field.airTable:field.table
  return Fn(()=>{
    const light=vec3(0).toVar()
    const glint=vec3(0).toVar()
    const n=normalWorldGeometry
    const toEye=cameraPosition.sub(p).normalize()
    let reflected
    if(paved||body){
      // Evaluate the derivatives of the normal and roughness maps before
      // any per-light branch. Reuse the same filtered drops as the paint.
      const surface=body?clearcoatNormalView.transformNormalByInverseViewMatrix(cameraViewMatrix)
        :mix(n,normalWorld,.53).normalize()
      reflected=reflect(toEye.negate(),surface).toVar()
    }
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
          const uv=vec2(lateral.mul(sign).mul(.5).add(.5),float(i).add(.5).div(ROWS))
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
          if(air){
            // Evaluate per drop or spray puff. Back-lit water scatters most
            // towards an observer looking into the approaching beam.
            const eye=dot(toEye.xz,axis.xy).mul(sign).max(0)
            const phase=eye.mul(eye).mul(1.09).add(.53)
            const scatter=front.select(head.mul(.99).add(.089),.81)
              .mul(phase).div(d.mul(d).mul(.014).add(1))
            light.addAssign(tint.mul(amount).mul(scatter))
            return
          }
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
            // The broad lamp aperture falls off more gently at grazing
            // angles. Limit direct return from an almost vertical panel.
            const intensity=power.mul(facing)
            diffuse.addAssign(tint.mul(intensity.div(intensity.mul(.174).add(1))))
            if(paved){
              // A long highlight stays on the wet road as the emitting
              // lens slips off the edge of the image. SSR adds the body.
              If(wetness.greaterThan(.0005),()=>{
                const cross=reflected.x.mul(dir.z).sub(reflected.z.mul(dir.x))
                const align=dot(reflected,dir).clamp(0,1)
                const clarity=smoothstep(.15,.55,roughness).oneMinus()
                const lobe=pow(align,11).div(cross.mul(cross).mul(clarity.mul(164).add(94)).add(1))
                  .mul(clarity.mul(.56).add(.57))
                streak.addAssign(lobe.div(r2.mul(.166).add(1)))
              })
            }
            if(body){
              // A finite source size softens subpixel flashes on the
              // bonnet. Use clearcoat roughness including bead variance.
              const align=dot(reflected,dir).clamp(0,1)
              const a2=clearcoatRoughness.mul(clearcoatRoughness).add(.007)
              const lobe=a2.div(align.oneMinus().mul(2).add(a2))
              streak.addAssign(lobe.mul(lobe).mul(facing).div(a2.mul(23).add(.24))
                .div(r2.mul(.055).add(1)))
            }
          }
          light.addAssign(diffuse.mul(gain).mul(amount).mul(smoothstep(.025,.34,d)))
          if(paved)glint.addAssign(tint.mul(streak).mul(amount).mul(front.select(2.15,.68)))
          if(body)glint.addAssign(tint.mul(streak).mul(amount).mul(clearcoat)
            .mul(front.select(gain.mul(3.21).add(1.18),.7)))
        })
      })
    })
    return paved||body?Surface(light,glint):light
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
  bytes=new Uint8Array(SAMPLES*ROWS*2)
  enabled=true
  constructor(stage,net){
    this.stage=stage
    this.walls=net.walls
    this.wetness=stage.optics.wetness
    this.count=uniform(0,'int').setGroup(renderGroup)
    // A render group also contains camera, fog and material-specific
    // uniforms. Its layout varies with each shader. The lights have one
    // layout across all fragment receivers. Rain and spray read the same
    // data in the vertex stage, which needs its own visibility mask.
    const lamps=sharedUniformGroup('passingLamps',-1,'render')
    this.table=uniformArray(this.data,'vec4').setGroup(lamps)
    this.airTable=uniformArray(this.data,'vec4').setGroup(renderGroup)
    if(stage.backend==='WebGPU'){
      // Row zero is the sprung player rig. The rest reference the live
      // traffic records directly. Fan indices still use the original rows.
      this.rig=Array.from({length:4},()=>new T.Vector4(0,0,0,0))
      this.beams=uniformArray([...this.rig,...this.data],'vec4').setGroup(renderGroup)
      this.rear=new T.Vector3()
    }
    const depth=this.depth=new T.DataTexture(this.bytes,SAMPLES,ROWS,T.RGFormat)
    depth.name='Langeais · feux de croisement'
    depth.minFilter=depth.magFilter=T.LinearFilter
    depth.needsUpdate=true
    this.solid=incident(this,'stone')
    const enamel=incident(this,'enamel').toVar()
    this.body=enamel.get('diffuse')
    this.gloss=enamel.get('reflection')
    const street=incident(this,'paving').toVar()
    this.paving=street.get('diffuse')
    this.reflection=street.get('reflection')
  }
  // Keep the RIVE's existing spot (including its physical speculars).
  // Its own shadow fan occupies the last row, outside the traffic budget.
  attach(car){
    const spot=car.headlights,project=spot.colorNode
    const lens=this.emitter=uniform(new T.Vector3()).setGroup(renderGroup)
    const forward=this.direction=uniform(new T.Vector4()).setGroup(renderGroup)
    this.car=car
    this.zero=new T.Vector2()
    const {spread,setback,range}=RIVE
    spot.colorNode=Fn(([uv])=>{
      const amount=float(1).toVar()
      const delta=positionWorld.sub(lens)
      const d=dot(delta.xz,forward.xy)
      const x=delta.z.mul(forward.x).sub(delta.x.mul(forward.y))
      const halfWidth=d.add(setback).mul(spread)
      If(forward.w.greaterThan(0).and(d.greaterThan(.03)).and(abs(x).lessThan(halfWidth)),()=>{
        const u=x.mul(.5).div(halfWidth).add(.5)
        const hit=texture(this.depth,vec2(u,(CAPACITY+.5)/ROWS)).level(0).r
        const occupied=smoothstep(.991,1,hit).oneMinus()
        const hidden=smoothstep(.22,.85,d.sub(hit.mul(range))).mul(occupied)
        // The beam cuts off below a level rear window. Retain the upward
        // kick to the right for the kerb and the façades at a bend.
        const altitude=delta.y.sub(d.mul(forward.z)).div(d.add(.62))
        const rise=smoothstep(.51,.73,u).mul(.036)
        const above=smoothstep(-.044,.015,altitude.sub(rise))
        const centre=smoothstep(0,.15,u.sub(.5).abs()).oneMinus()
        const hot=above.mul(.3).add(.67).mul(centre)
        amount.assign(hidden.mul(-.974).add(1).mul(above.mul(-.57).add(1))
          .mul(hot.mul(-.51).add(1)))
      })
      if(this.stage.backend==='WebGPU'){
        // The inverse-square spot is already aperture limited. Add a
        // longer shoulder on upright receivers, where both lamps return
        // almost straight into the eye. Keep the road cutoff unchanged.
        const upright=smoothstep(.18,.75,normalWorldGeometry.y.abs()).oneMinus()
        const close=smoothstep(5,24,d).oneMinus()
        const shoulder=close.mul(upright).mul(this.stage.optics.night)
        amount.mulAssign(shoulder.mul(-.81).add(1))
      }
      return project(uv).mul(amount)
    })
  }
  block(cars,skip){
    const {fan}=this,reach=fan.range+5
    fan.survey(this.walls)
    for(const [agent,other] of cars){
      if(agent===skip)continue
      const p=other.root.position
      if(Math.abs(p.x-fan.x)>reach||Math.abs(p.z-fan.z)>reach)continue
      fan.body(p.x,p.y,p.z,other.root.rotation.y,other.length,other.width)
    }
  }
  illuminate(cars){
    const {car,direction,emitter,fan}=this
    if(!car)return false
    const axis=direction.value
    if(this.rig)this.rig[2].w=this.rig[3].w=0
    if(!this.enabled||!car.headlights.intensity){axis.w=0;return false}
    car.body.updateWorldMatrix(true,false)
    const basis=car.body.matrixWorld
    const origin=emitter.value.copy(car.headlights.position).applyMatrix4(basis)
    const m=basis.elements,scale=1/Math.hypot(m[8],m[10])
    axis.set(-m[8]*scale,-m[10]*scale,-m[9]*scale,1)
    fan.begin(this.bytes,CAPACITY,false,origin,axis,this.zero,RIVE)
    this.block(cars,null)
    if(this.rig&&this.stage.hour>0){
      const {lamps,tails}=car.spec
      const [base,forward,head,tail]=this.rig
      base.set(m[12],m[13],m[14],1)
      forward.copy(axis).w=.57
      head.set(Math.hypot(origin.x-base.x,origin.z-base.z),origin.y-base.y,lamps[0],1)
      const back=this.rear.set(0,tails[1],tails[2]).applyMatrix4(basis)
      tail.set(Math.hypot(back.x-base.x,back.z-base.z),back.y-base.y,tails[0],.58)
      fan.begin(this.bytes,CAPACITY,true,back,axis,this.zero)
      this.block(cars,null)
    }
    return true
  }
  scattering(point){
    return incident(this,'water',point)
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
    if(!this.illuminate(cars)&&!count)return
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
        this.block(cars,target)
        const player=stage.player
        if(player){
          const p=player.position
          fan.body(p.x,p.y,p.z,player.rotation.y,this.car?.length??4.472,this.car?.width??1.972)
        }
      }
    }
    this.depth.needsUpdate=true
    // Fixed façades can share an existing material binding. Upload once
    // before any mirror or street draw reads this frame’s visibility.
    stage.renderer.initTexture(this.depth)
  }
}
