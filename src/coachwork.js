import {PAINT} from './frame-budget.js'
import * as T from 'three/webgpu'
import {Fn,If,uniform,vec2,vec3,vec4,dot,cross,attribute,cameraPosition,positionWorld,
  positionGeometry,normalWorldGeometry,texture,uv,pmremTexture,cubeTexture,mix,smoothstep,dFdx,dFdy,Discard} from 'three/tsl'
import {lampIncident} from './lamplight.js'
import {shellHit} from './vehicle-reflections.js'
import {solarGlass} from './solar-glass.js'
import {ReflectionMesh,captureDistance} from './reflection-geometry.js'

// Sample an already-rendered shadow camera. This avoids drawing the sun
// six more times inside the reflection capture. Shadow matrix and depth
// both belong to the last completed main frame.
function sunAt(light,point,n,reversed,outside){
  const s=light.shadow
  const proj=uniform(s.matrix).mul(vec4(point.add(n.mul(s.normalBias)),1))
  const coords=proj.xyz.div(proj.w).toVar()
  const at=vec2(coords.x,coords.y.oneMinus())
  const z=reversed?coords.z.sub(s.bias):coords.z.add(s.bias)
  const lit=texture(s.map.depthTexture,at).compare(z)
  const edge=at.sub(.5).abs().max(at.sub(.5).abs().yx)
  return mix(lit,outside,smoothstep(.43,.49,edge.x))
}

function townMaterial(stage,light,ambient,shadowed=false){
  const mat=new T.MeshBasicNodeMaterial({name:'RIVE · silhouette urbaine',side:T.DoubleSide,fog:false})
  const {sunDir}=stage.optics
  mat.fragmentNode=Fn(()=>{
    const p=positionWorld
    const toEye=cameraPosition.sub(p)
    const range=toEye.length()
    const plane=cross(dFdx(p),dFdy(p))
    const n=plane.mul(dot(plane,toEye).sign()).div(dot(plane,plane).max(1e-20).sqrt())
    const dye=attribute('pigment','vec4')
    const albedo=dye.rgb.mul(dye.rgb)
    const offset=p.add(n.mul(.57))
    const sky=stage.skylight.at(offset)
    const facing=dot(sky.gb.sub(128/255),sunDir.xz)
    const access=smoothstep(.205,.67,sky.r.add(facing.mul(1.71)))
    let transmission=access.mul(.88).add(.12)
    if(shadowed){
      const backwards=stage.renderer.reversedDepthBuffer
      if(stage.splits)transmission=sunAt(stage.splits.far,p,n,backwards,transmission)
      transmission=sunAt(stage.sun,p,n,backwards,transmission)
    }
    const lit=dot(n,sunDir).max(0).mul(transmission)
    const lamps=stage.lamps.at(offset)
    const radiance=lamps.w.mul(dot(lamps.xyz,n).max(0).mul(.87).add(.21))
    // The volume stores incident flux. The main material applies
    // Lambert's 1/pi, so the proxy must do that exactly once as well.
    const practical=stage.reflections.flux?lampIncident(lamps,n).diffuse.div(Math.PI)
      :vec3(1,.551,.247).mul(radiance)
    const water=dye.a.greaterThan(.16).and(dye.a.lessThan(.22))
    const glow=dye.a.mul(dye.a).mul(stage.lamps.strength).mul(vec3(5,2.77,1.19)).mul(water.select(0,1))
    const fill=stage.skyIBL?stage.skyIBL.diffuse(n):ambient.mul(n.y.mul(.35).add(.75))
    const soft=fill.mul(sky.r.mul(.55).add(.45))
    const incident=light.mul(lit).mul(stage.optics.atmosphere.clouds.light).add(soft).add(practical)
    const river=ambient.mul(vec3(.44,.62,.75)).add(light.mul(.054))
    const surface=water.select(river,albedo.mul(incident).add(glow))
    const haze=smoothstep(captureDistance*.71,captureDistance,range)
    const horizon=ambient.mul(vec3(.71,.81,1))
    return vec4(mix(surface,horizon,haze),range.div(256).min(.999))
  })()
  return mat
}

// Reuse the same surveyed crowns, ground heights and species atlas as the
// long-distance landscape, this time always facing the reflection centre.
class ReflectedTrees extends T.Mesh {
  treeRow=[]
  constructor(stage,ambient,light){
    const material=new T.MeshBasicNodeMaterial({side:T.DoubleSide,name:'RIVE · frondaisons',fog:false})
    const start=attribute('stem','vec4'),form=attribute('form','vec4')
    material.positionNode=Fn(()=>{
      const toward=cameraPosition.xz.sub(start.xz)
      const side=vec2(toward.y,toward.x.negate()).div(dot(toward,toward).max(.001).sqrt())
      const off=side.mul(positionGeometry.x.mul(form.x))
      return start.xyz.add(vec3(off.x,positionGeometry.y.mul(start.w),off.y))
    })()
    material.fragmentNode=Fn(()=>{
      const st=uv().mul(vec2(.243,.494)).add(form.yz)
      const leaf=texture(stage.woodland.imp.map,st).level(1)
      If(leaf.a.lessThan(.32),()=>{Discard()})
      const tint=leaf.rgb.mul(form.w).mul(light.mul(.45).mul(stage.optics.atmosphere.clouds.light).add(ambient))
      const range=positionWorld.sub(cameraPosition).length()
      return vec4(tint,range.div(256).min(.999))
    })()
    const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,1).translate(0,.5,0))
    super(geo,material)
    this.name='RIVE · peupleraie'
    this.matrixAutoUpdate=this.frustumCulled=false
    this.stage=stage
    const limit=4096
    geo.setAttribute('stem',new T.InstancedBufferAttribute(new Float32Array(limit*4),4))
    geo.setAttribute('form',new T.InstancedBufferAttribute(new Float32Array(limit*4),4))
    geo.instanceCount=0
  }
  select(centre){
    const {cells,net}=this.stage.woodland
    const {stem,form}=this.geometry.attributes
    let count=0
    const u=Math.floor(centre.x/48),v=Math.floor(centre.z/48)
    outer:for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
      const rows=cells.get(u+i+512*(v+j))
      if(!rows)continue
      for(const id of rows){
        const [x,z,y,h,r,kind]=net.map.trees.at(id,this.treeRow)
        if((x-centre.x)**2+(z-centre.z)**2>(captureDistance+(this.stage.streaming?16:6)+r)**2)continue
        const style=kind===5?3:kind
        stem.setXYZW(count,x,y-.05,z,h)
        form.setXYZW(count,r*(style===4?1.18:1.04),style%4*.25+.003,style===4?.003:.503,
          .649+.204*Math.sin(13.13*x+z*28.69))
        if(++count===stem.count)break outer
      }
    }
    this.visible=count>0
    this.geometry.instanceCount=count
    if(count)for(const a of [stem,form]){
      a.clearUpdateRanges()
      a.addUpdateRange(0,count*4)
      a.needsUpdate=true
    }
  }
}

// The colour attachment also carries radial distance. Start with the
// uncorrected hit and intersect the reflected ray with that distance shell.
// Reproject from the actual position on the bonnet, roof or rear glass.
function environment(stage,probe){
  const distant=stage.skyIBL?.environment??pmremTexture(stage.scene.environment)
  const {origins,gain,maps,phase}=probe
  return Fn(builder=>{
    const dir=builder.context.getUV()
    const lobe=builder.context.getTextureLevel()
    // The diffuse term sees the same SH irradiance as the street.
    if(lobe.isConstNode)return distant
    const result=distant.toVar()
    If(gain.greaterThan(.0001).and(lobe.lessThan(.49)),()=>{
      const width=lobe.mul(lobe).mul(.326).add(.0016)
      const lookup=i=>{
        const delta=positionWorld.sub(origins[i])
        const sample=q=>cubeTexture(maps[i].texture,q).level(0)
        const depth=ray=>sample(ray).a.mul(256).toVar()
        const solve=d=>shellHit(dir,delta,d)
        const radius=depth(dir)
        let q=solve(radius)
        // The first hit can cross a wall or kerb at an oblique angle.
        // Re-read depth along the corrected direction. A midpoint damps
        // oscillation between two surfaces near a silhouette.
        if(stage.reflections.stable){
          // A difference larger than the car usually indicates a
          // disocclusion. Keep the first hit across these depth breaks.
          const second=depth(q)
          const trust=smoothstep(2,5,second.sub(radius).abs()).oneMinus().mul(.5)
          q=mix(q,solve(second),trust).normalize().toVar()
        }else if(stage.reflections.mid)q=q.add(solve(depth(q))).normalize().toVar()
        else if(stage.reflections.refine)q=solve(depth(q))
        // Symmetric cone over the reflection keeps slim details legible
        // without sharp shimmer or a full cubemap mip chain on every update.
        const tap=offset=>{
          const hit=sample(q.add(offset.mul(width)))
          // A sky miss has unit range. Hand it back to the current GGX
          // lobe, even if the staggered local capture is several ticks old.
          return stage.skyIBL?mix(hit.rgb,result,smoothstep(captureDistance/256,.99,hit.a)):hit.rgb
        }
        const aa=tap(vec3(1,1,1))
        const bb=tap(vec3(1,-1,-1))
        const cc=tap(vec3(-1,1,-1))
        const dd=tap(vec3(-1,-1,1))
        return aa.add(bb).add(cc).add(dd).mul(.25)
      }
      const local=vec3(0).toVar()
      If(phase.lessThan(1),()=>{local.assign(lookup(0))})
      If(phase.greaterThan(0),()=>{local.assign(mix(local,lookup(1),phase))})
      // Lacquer separates the bright horizon from the dark street below it.
      // Scale by luminance alone to keep the hue, tapering on broad lobes.
      const light=dot(local,vec3(.213,.715,.072)).max(0)
      const contrast=light.div(light.add(.21)).mul(.92).add(.52)
      // Rays under the horizon meet the shaded road around the car. Drop
      // them behind a crisp line, as a photographer would with a black flag.
      const flag=smoothstep(-.10,.035,dir.y).mul(.42).add(.58)
      local.mulAssign(mix(contrast.mul(flag),1,smoothstep(.10,.34,lobe)))
      const amount=smoothstep(.04,.44,lobe).oneMinus().mul(.97)
      result.assign(mix(result,stage.skyIBL?local:local.mul(gain),amount))
    })
    // A polariser takes the deep blue out of the returned sky while the
    // luminance pattern stays. The lacquer then carries its own colour.
    const grey=dot(result.rgb,vec3(.213,.715,.072))
    return mix(result.rgb,vec3(.80,1.04,1.02).mul(grey),.42)
  })()
}

export class Coachwork {
  origins=[uniform(new T.Vector3()),uniform(new T.Vector3())]
  phase=uniform(0)
  current=0
  fade=0
  get target(){return this.maps[this.current]}
  get origin(){return this.origins[this.current]}
  gain=uniform(0)
  light=uniform(new T.Vector3())
  ambient=uniform(new T.Vector3())
  centre=new T.Vector3()
  treeCentre=new T.Vector3(Infinity,Infinity,Infinity)
  scene=new T.Scene()
  last=-Infinity
  enabled=true
  captures=0
  constructor(stage,data){
    this.stage=stage
    this.enabled=!stage.reflections.static
    const size=stage.quality==='performance'?128:256
    this.maps=[0,1].map(i=>{
      const target=new T.CubeRenderTarget(size,{type:T.HalfFloatType,depthBuffer:true,
        generateMipmaps:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
      target.texture.name='RIVE · environnement local '+i
      return target
    })
    this.camera=new T.CubeCamera(.11,captureDistance,this.target)
    this.town=new ReflectionMesh(data,townMaterial(stage,this.light,this.ambient))
    this.trees=new ReflectedTrees(stage,this.ambient,this.light)
    this.scene.add(this.town,this.trees)
    // Close gaps below the horizon outside the captured pavement, e.g.
    // under grass, with a ground estimate instead of a second blue sky.
    const d=normalWorldGeometry.normalize()
    const mask=smoothstep(-.105,.002,d.y)
    const floor=this.ambient.mul(vec3(.145,.147,.105)).add(this.light.mul(.047))
    const distance=d.y.negate().max(.0042).reciprocal()
    const ground=vec4(floor,distance.div(256))
    const sky=stage.skyIBL?stage.skyIBL.specular(d,0):stage.scene.backgroundNode.min(3.35)
    this.scene.backgroundNode=mix(ground,vec4(sky,1),mask)
    const probe=environment(stage,this)
    const env=stage.skyIBL?probe:probe.mul(stage.ambientGain)
    const converted=new Map()
    stage.player.traverse(mesh=>{
      if(!mesh.isMesh)return
      const original=mesh.material
      const glass=original.name==='Glass'||original.name.startsWith('13 ')
      if(!glass&&original.name!=='Paint'&&!original.name.startsWith('01 ')&&!original.name.startsWith('RIVE · metal'))return
      let node=converted.get(original)
      if(!node){
        node=stage.renderer.library.fromMaterial(original)
        if(!node)return
        node.envNode=env
        if(stage.reflections.glass&&glass)solarGlass(node,stage.optics)
        converted.set(original,node)
      }
      mesh.material=node
    })
    this.materials=converted
  }
  update(){
    const {stage,camera,centre,light,ambient}=this
    const {player,renderer,sun,hemisphere,time,overcast,hour,dusk}=stage
    if(!this.enabled||stage.quality==='performance'||player.position.distanceToSquared(stage.camera.position)>42**2){
      this.gain.value=0;this.last=-Infinity
      return
    }
    centre.copy(player.position)
    centre.y+=1.04
    if(stage.reflections.shade&&!this.shadowed&&sun.shadow.map?.depthTexture&&
        (!stage.splits||stage.splits.far.shadow.map?.depthTexture)){
      const old=this.town.material
      this.town.material=townMaterial(stage,light,ambient,true)
      this.shadowed=true
      this.last=-Infinity
      old.dispose()
    }
    this.gain.value=1/Math.max(.09,stage.ambientGain.value)
    const utc=stage.daylight.utc
    const changed=Math.max(Math.abs(this.hour-hour),Math.abs(this.dusk-dusk),
      Math.abs(this.overcast-overcast),Math.abs(this.utc-utc)*.38)
    const elapsed=time-this.last
    const distance=this.origin.value.distanceTo(centre)
    const {budget}=stage
    const stride=stage.quality==='ultra'?.18:.34
    // A teleport can precede this frame's main shadow render. Replace
    // that first estimate once both depth maps cover the new position.
    const settle=this.resample
    // A mirror refresh already rendered the streets on this tick. Reuse
    // both parallax-corrected views for at most one extra frame, and only
    // after a recent capture. Never suppress a camera cut or weather jump.
    const share=stage.reflections.split&&stage.mirrorFrame===stage.frame&&
      elapsed<.041&&distance<stride*1.65&&stage.frame!==this.deferred+1
    // Let the two parallax-corrected samples finish their travelling
    // blend before overwriting either face set on a high-refresh display.
    // Fast motion still refreshes at the same displacement as a mirror cut.
    const blending=budget.live&&elapsed<.031&&this.fade>0&&this.lead+elapsed/this.fade<1&&distance<stride*1.65
    const reuse=!budget.cut&&!settle&&elapsed>=0&&elapsed<.41&&changed<.033&&(distance<stride||share||blending)
    if(reuse||!budget.claim(PAINT)){
      if(distance>=stride)this.deferred=stage.frame
      if(this.fade>0){
        const weight=Math.min(1,this.lead+elapsed/this.fade)
        this.phase.value=this.current?weight:1-weight
      }
      return
    }
    // Both samples are corrected for parallax in the shader. Blend across
    // short movements but never carry another street or time of day along
    // after a cut. Each shader binding stays fixed, including in photo mode.
    this.resample=this.shadowed&&(distance>1.38||changed>.16)
    const blend=!budget.cut&&!settle&&elapsed>=0&&elapsed<.53&&distance<1.38&&changed<.16
    this.current=1-this.current
    this.lead=blend?(distance>.05?.34:0):1
    this.fade=blend?(distance>.05?.031:.18):0
    this.phase.value=this.current?this.lead:1-this.lead
    this.last=time;this.overcast=overcast;this.dusk=dusk;this.hour=hour;this.utc=utc
    camera.position.copy(centre);this.origin.value.copy(centre)
    light.value.set(sun.color.r,sun.color.g,sun.color.b).multiplyScalar(sun.intensity*(stage.reflections.flux?1/Math.PI:.39))
    ambient.value.set(hemisphere.color.r,hemisphere.color.g,hemisphere.color.b)
      .multiplyScalar(hemisphere.intensity*.43+stage.ambientGain.value*.37)
    const moved=this.town.select(centre)
    if(budget.cut||(budget.live?this.treeCentre.distanceToSquared(centre)>=100:moved)){
      this.treeCentre.copy(centre)
      this.trees.select(centre)
    }
    // Prepare both attachment sets before the first public frame.
    if(!this.captures){
      camera.renderTarget=this.maps[1-this.current]
      camera.update(renderer,this.scene)
    }
    camera.renderTarget=this.target
    camera.update(renderer,this.scene)
    this.captureFrame=stage.frame
    this.captures++
  }
}
