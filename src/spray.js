import * as T from 'three/webgpu'
import {Fn,varying,vec3,vec4,dot,cross,attribute,cameraPosition,screenUV,texture,positionView,outputStruct,
  cameraNear,cameraFar,perspectiveDepthToViewZ,logarithmicDepthToViewZ,
  uv,positionGeometry,positionWorld,dFdx,dFdy,mix,smoothstep,abs,sin,cos} from 'three/tsl'
import {random} from './math.js'
import {STREET_LAYER} from './survey.js'
import {tailFlux} from './vfx-craft.js'
import {maxPuffs,SPRAY,DUST} from './tyre-plumes.js'

// A whole fan shares a single emission point, time and speed. Only these
// eight floats travel across the bus, irrespective of how many droplets
// are resolved in a fan. Each quad has its own seeded ballistic path.
function fans(gpu){
  const strands=gpu?68:44
  const g=new T.InstancedBufferGeometry()
  const positions=[],indices=[],tex=[],seeds=[],tiers=[]
  const rnd=random(3737)
  for(let i=0;i<strands;i++){
    const seed=[rnd(),rnd(),rnd(),rnd()]
    const j=i*4
    for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
      positions.push(x-.5,y-.5,0)
      seeds.push(...seed)
      tex.push(x,y)
      if(gpu)tiers.push(i<9?0:i<29?1:2)
    }
    indices.push(j,j+1,j+2,j,j+2,j+3)
  }
  g.setIndex(indices)
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
  g.setAttribute('scatter',new T.Float32BufferAttribute(seeds,4))
  if(gpu)g.setAttribute('tier',new T.Float32BufferAttribute(tiers,1))
  emitterAttributes(g)
  return g
}

function droplets(stage){
  const mat=new T.MeshBasicNodeMaterial({name:'RIVE · gouttelettes',transparent:true,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,fog:false,
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  const base=attribute('originTime','vec4'),jet=attribute('nozzle','vec4')
  const roll=attribute('scatter','vec4').add(jet.w.mul(vec4(.91,2.1,3.8,1.31))).fract()
  const sn=sin(jet.x),cs=cos(jet.x)
  const speed=jet.y,side=jet.z.sign()
  const forward=vec3(sn.negate(),0,cs.negate()),out=vec3(cs,0,sn.negate()).mul(side)
  const force=abs(speed).mul(.0375).min(1.34)
  if(stage.backend==='WebGPU')return curtain(stage,mat,base,jet,roll,forward,out,force)
  const delay=roll.w.mul(.021),t=base.w.sub(delay).max(0)
  const vy=roll.x.mul(force.mul(2.07).add(.53)).add(.44)
  const vz=roll.z.mul(.69).sub(.36).mul(speed)
  const vx=roll.y.mul(force.mul(3.13).add(.54)).add(.11)
  const launch=forward.mul(vz).add(out.mul(vx)).add(vec3(0,vy,0))
  const height=t.mul(t).mul(4.905)
  const p=base.xyz.add(forward.mul(speed.mul(delay))).add(launch.mul(t)).sub(vec3(0,height,0))
  const eye=cameraPosition.sub(p)
  const distance=dot(eye,eye).max(.001).sqrt()
  const motion=launch.sub(vec3(0,t.mul(9.81),0)).sub(stage.shower.velocity)
  const axis=cross(motion,eye)
  const width=distance.mul(.00091).add(.0023).mul(roll.y.mul(.69).add(.75))
  const shutter=roll.z.mul(.004).add(.0036)
  mat.positionNode=Fn(()=>{
    const right=axis.div(dot(axis,axis).max(.00001).sqrt())
    return p.add(right.mul(positionGeometry.x.mul(width))).add(motion.mul(positionGeometry.y.mul(shutter)))
  })()
  const shade=varying(Fn(()=>{
    const sky=mix(vec3(.71,.81,1),vec3(.061,.099,.156),stage.optics.night)
    const lights=stage.wetStreet
    const toTail=lights.tails.xyz.sub(p)
    const distance2=dot(toTail,toTail)
    const red=vec3(1,.062,.013).mul(lights.gain.y.mul(1.6).div(distance2.add(1)))
    const amber=vec3(.94,.673,.34).mul(stage.lamps.at(p).w.min(2.5))
    const tint=sky.add(red).add(amber)
    const fade=smoothstep(.002,.047,t).mul(smoothstep(.27,.44,t).oneMinus())
      .mul(smoothstep(-.046,.043,vy.mul(t).sub(height))).mul(smoothstep(1,2.5,distance))
      .mul(smoothstep(8,29,distance).oneMinus())
    return vec4(tint,fade.mul(abs(jet.z)).mul(roll.w.mul(1.39).add(1.23)))
  })())
  mat.fragmentNode=Fn(()=>{
    const q=uv().sub(.5).mul(2)
    const a=dot(q,q).oneMinus().max(0)
    return vec4(shade.rgb,shade.a.mul(a))
  })()
  return mat
}

// Three water scales share a draw. The broad torn ribbons leave the
// tread first, then break into heavy beads and slower entrained mist.
function curtain(stage,mat,base,jet,roll,forward,out,force){
  const tier=attribute('tier','float')
  const film=tier.lessThan(.5),fine=tier.greaterThan(1.5)
  const speed=jet.y
  const delay=roll.w.mul(.017),t=base.w.sub(delay).max(0)
  const drag=fine.select(3.2,film.select(.63,1.31))
  const decay=t.mul(drag).negate().exp()
  const travel=decay.oneMinus().div(drag)
  // Neighbouring launch angles share a gust. Anchor the lobes to the
  // emission seed and advect them over the flight instead of re-rolling.
  const gust=sin(jet.w.mul(3).add(roll.y.mul(8)).add(t.mul(9)))
    .add(sin(jet.w.mul(7).sub(roll.x.mul(5)).sub(t.mul(13))).mul(.63))
  const cluster=smoothstep(-.86,.79,gust)
  const burst=roll.w.mul(17.31).add(roll.x.mul(4.7)).fract()
  const vy=roll.x.mul(force.mul(2.84).add(.66)).add(.55).mul(fine.select(1.42,1))
    .add(gust.mul(.37).mul(force))
  const vx=roll.y.mul(force.mul(3.81).add(.42)).add(.25).add(gust.mul(.82).mul(force))
  const vz=roll.z.mul(.69).sub(.39).add(gust.mul(.066)).mul(speed)
  const launch=forward.mul(vz).add(out.mul(vx)).add(vec3(0,vy,0))
  const gravity=vec3(0,9.81,0)
  // Rotate the fine fraction around the trailing core. Use the analytic
  // derivative for camera-relative exposure, including the falling arc.
  // Give each shear layer its own phase and radius. Subtract the initial
  // displacement so even the fastest vortex starts at the contact patch.
  const initial=burst.mul(2*Math.PI)
  const rollRate=roll.y.mul(18).add(fine.select(17,9)),phase=t.mul(rollRate).add(initial)
  const radius=fine.select(.171,film.select(.034,.096)).mul(force).mul(roll.z.mul(.77).add(.57))
  const eddy=out.mul(sin(phase).sub(sin(initial))).add(vec3(0,cos(initial).sub(cos(phase)),0)).mul(radius)
  const spin=out.mul(cos(phase)).add(vec3(0,sin(phase),0)).mul(radius.mul(rollRate))
  const shift=launch.mul(travel).sub(gravity.mul(t.sub(travel).div(drag))).add(eddy)
  const p=base.xyz.add(forward.mul(speed.mul(delay))).add(shift)
  const eye=cameraPosition.sub(p),distance=dot(eye,eye).max(.001).sqrt()
  const motion=launch.mul(decay).sub(gravity.mul(travel)).add(spin).sub(stage.shower.velocity)
  const axis=cross(motion,eye)
  const width=distance.mul(.00102).add(fine.select(.0021,film.select(.029,.0065)))
    .mul(roll.w.pow2().mul(1.26).add(.64))
  const stretch=burst.pow2().mul(film.select(2.8,fine.select(2.1,4.6))).add(.91)
  mat.positionNode=Fn(()=>{
    // Expose only the velocity across the line of sight. A near bead
    // cannot stretch into a long needle as it passes the chase camera.
    const inverse=dot(axis,axis).max(.00001).inverseSqrt()
    const right=axis.mul(inverse)
    const along=cross(eye,right).div(distance)
    const travel=distance.mul(inverse).max(.0001).reciprocal()
    const length=travel.mul(film.select(.0064,.0039)).min(width.mul(stretch)).max(width.mul(.86))
    const across=positionGeometry.x.mul(width).mul(film.select(uv().y.mul(.82).add(.59),1))
    return p.add(right.mul(across)).add(along.mul(positionGeometry.y.mul(length)))
  })()
  const shade=varying(Fn(()=>{
    const {night,sunDir}=stage.optics
    const back=dot(eye,sunDir).negate().div(distance).clamp()
    const pulse=sin(roll.w.mul(38).add(t.mul(27))).max(0).pow2().pow2()
    const glint=pulse.mul(back.mul(.89).add(.58))
    const sky=mix(vec3(.59,.72,.87),vec3(.041,.077,.139),night)
      .mul(glint.mul(.52).add(.99))
    const amber=vec3(.94,.508,.182).mul(stage.lamps.at(p).w.min(2.1))
    const tail=tailFlux(stage.wetStreet,p,true)
    const red=vec3(1,.009,.003).mul(tail).mul(night.mul(.136).add(.19))
    const ambient=sky.mul(night.mul(smoothstep(.03,1,tail)).mul(-.94).add(1))
    const tint=ambient.add(amber.add(stage.passing.scattering(p)).mul(pulse.mul(.56).add(1))).add(red)
    const cap=night.mul(.88).add(1.09)
    const rgb=tint.mul(cap.div(tint.r.max(tint.g).max(tint.b).max(cap)))
    const fade=smoothstep(.001,.028,t).mul(smoothstep(film.select(.068,.27),film.select(.17,.45),t).oneMinus())
      .mul(smoothstep(-.046,.043,shift.y)).mul(smoothstep(1.72,3.2,distance))
      .mul(smoothstep(13,36,distance).oneMinus())
    const opacity=abs(jet.z).mul(film.select(1.91,fine.select(5.62,3.8))).mul(glint.mul(.65).add(.91))
      .mul(cluster.mul(.94).add(.13))
    return vec4(rgb,fade.mul(opacity).min(.86))
  })())
  mat.fragmentNode=Fn(()=>{
    const q=uv().mul(2).sub(1)
    // Pinch longer strands into a chain of off-axis beads. Keep the fine
    // fraction round where individual necks would fall below a pixel.
    const phase=q.y.mul(roll.y.mul(4).add(6)).add(roll.x.mul(42))
    const neck=smoothstep(.19,.87,burst).mul(fine.select(.26,1))
    const x=q.x.add(sin(phase.mul(.68)).mul(neck).mul(.29))
    const bead=sin(phase).mul(.5).add(.5)
    const a=x.pow2().mul(bead.mul(neck).mul(2.4).add(1)).add(q.y.pow2()).oneMinus().max(0)
    const tear=sin(q.x.mul(12).add(phase.mul(.41))).mul(.37).add(.63)
    let opacity=shade.a.mul(a).mul(bead.mul(neck).mul(-.91).add(1)).mul(film.select(tear,1))
    if(!mat.depthTest){
      const {viewport,image}=stage.optics
      const at=viewport.map(screenUV.sub(viewport.jitter.xy))
      const z=texture(image.renderTarget.depthTexture,at).r
      const toZ=stage.renderer.logarithmicDepthBuffer?logarithmicDepthToViewZ:perspectiveDepthToViewZ
      opacity=opacity.mul(smoothstep(0,.068,positionView.z.sub(toZ(z,cameraNear,cameraFar))))
    }
    // A fast bead close to the chase lens occupies more than one pixel
    // over the shutter. Feather its edges without dimming the central jet.
    const corner=smoothstep(.24,.47,screenUV.x.sub(.5).abs()).mul(smoothstep(.67,.97,screenUV.y))
    const soften=corner.mul(smoothstep(7,25,abs(speed))).mul(film.select(0,.42))
    return vec4(shade.rgb,opacity.mul(a.oneMinus().mul(soften).oneMinus()))
  })()
  return mat
}

// Uneven octahedra catch light on discrete faces as they tumble.
// Keep gravel in its own draw so it never submits a water fan.
function chips(stage){
  const g=new T.InstancedBufferGeometry()
  const positions=[],indices=[],seeds=[]
  const rnd=random(479)
  for(let i=0;i<6;i++){
    const seed=[rnd(),rnd(),rnd(),rnd()],j=i*6
    for(const [x,y,z] of [[1,0,0],[0,0,-1],[-1,0,0],[0,0,1],[.12,.68,.2],[-.16,-.51,0]]){
      positions.push(x*(.73+rnd()*.52),y,z*(.5+rnd()*.42))
      seeds.push(...seed)
    }
    for(let k=0;k<4;k++){
      const a=j+k,b=j+(k+1)%4
      indices.push(a,b,j+4,b,a,j+5)
    }
  }
  g.setIndex(indices)
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('scatter',new T.Float32BufferAttribute(seeds,4))
  emitterAttributes(g)
  const mat=new T.MeshBasicNodeMaterial({name:'RIVE · grave calcaire',transparent:true,
    depthWrite:false,fog:false,blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,
    blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  const base=attribute('originTime','vec4'),jet=attribute('nozzle','vec4')
  const roll=attribute('scatter','vec4').add(jet.w.mul(vec4(.91,2.1,3.8,1.31))).fract()
  const t=base.w,force=abs(jet.y).mul(.052).min(1.19)
  const sn=sin(jet.x),cs=cos(jet.x)
  const out=jet.z.sign().mul(roll.y.mul(2.47).add(.52)).mul(force)
  const along=jet.y.mul(roll.x.mul(.47).sub(.21))
  const vy=roll.z.mul(2.15).add(.68).mul(force)
  const h=t.mul(vy.sub(t.mul(4.905)))
  const p=base.xyz.add(vec3(cs.mul(out).add(sn.mul(along)).mul(t),h,
    cs.mul(along).sub(sn.mul(out)).mul(t)))
  mat.positionNode=Fn(()=>{
    const a=roll.y.mul(6).add(t.mul(roll.x.mul(41).add(9)))
    const b=a.mul(.71)
    const v=positionGeometry.mul(roll.w.pow2().mul(.016).add(.005))
    const x=v.x.mul(cos(a)).sub(v.y.mul(sin(a)))
    const y=v.x.mul(sin(a)).add(v.y.mul(cos(a)))
    return p.add(vec3(x.mul(cos(b)).sub(v.z.mul(sin(b))),y,x.mul(sin(b)).add(v.z.mul(cos(b)))))
  })()
  const light=varying(Fn(()=>{
    const eye=cameraPosition.sub(p)
    const alpha=smoothstep(-.05,.014,h).mul(smoothstep(3,10,dot(eye,eye)))
      .mul(smoothstep(.42,.56,t).oneMinus()).mul(abs(jet.z).mul(8).min(.98))
    const stone=mix(vec3(.21,.152,.091),vec3(.85,.73,.53),roll.w)
    const sun=stage.optics.night.mul(-.91).add(1)
    return vec4(stone.mul(sun.add(stage.lamps.at(p).w.min(1))),alpha)
  })())
  mat.fragmentNode=Fn(()=>{
    const face=cross(dFdx(positionWorld),dFdy(positionWorld))
    const n=face.mul(dot(face,face).max(1e-14).inverseSqrt())
    const key=dot(n,stage.optics.sunDir).max(0).mul(.92).add(.29)
    return vec4(light.rgb.mul(key).min(1.08),light.a)
  })()
  return new T.Mesh(g,mat)
}

function emitterAttributes(g){
  for(const key of ['originTime','nozzle']){
    g.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(maxPuffs*4),4))
  }
  g.instanceCount=0
}

function prepare(stage,mesh){
  mesh.name=mesh.material.name
  mesh.frustumCulled=mesh.matrixAutoUpdate=mesh.visible=false
  mesh.layers.set(STREET_LAYER)
  mesh.renderOrder=4
  stage.scene.add(mesh)
  return mesh
}

function emit(mesh,p){
  const {geometry}=mesh,{originTime,nozzle}=geometry.attributes
  const i=geometry.instanceCount++
  originTime.setXYZW(i,p.x,p.y,p.z,p.age)
  nozzle.setXYZW(i,p.yaw,p.speed,p.amount*p.side,p.theta)
}

export class Spray {
  constructor(stage){
    this.stage=stage
    const gpu=stage.backend==='WebGPU'
    this.mesh=prepare(stage,new T.Mesh(fans(gpu),droplets(stage)))
    this.meshes=[this.mesh]
    if(gpu){
      this.debris=prepare(stage,chips(stage))
      this.meshes.push(this.debris)
    }
  }
  // The airborne beads already integrate their own relative velocities.
  // Expose them after the road so they don't inherit a second, pavement-
  // aligned streak. Reuse the spent HDR resolve without writing into TAA
  // history. Mist and the wet surface still travel through the street pass.
  connect(shutter){
    const {mesh,stage}=this,{renderer,camera}=stage
    const scene=new T.Scene(),state={}
    // This transparent pass reuses the camera target. Zero source alpha
    // preserves the inspector's second attachment under airborne droplets.
    if(stage.optics.inspector)mesh.material.fragmentNode=outputStruct(mesh.material.fragmentNode,vec4(0))
    mesh.material.depthTest=false
    mesh.material.needsUpdate=true
    scene.add(mesh)
    const connect=shutter.connect
    shutter.connect=(stage,image,hdr)=>{
      shutter.connect=connect
      const expose=shutter.connect(stage,image,hdr),prepare=shutter.prepare
      shutter.prepare=async()=>{
        await prepare()
        T.RendererUtils.resetRendererState(renderer,state)
        const visible=mesh.visible,count=mesh.geometry.instanceCount
        try{
          mesh.visible=true
          mesh.geometry.instanceCount=1
          renderer.setRenderTarget(hdr.renderTarget)
          // Exercise the real depthless HDR attachment. compileAsync in
          // r187 assumes the renderer default depth/stencil state here.
          renderer.autoClear=false
          renderer.render(scene,camera)
        }finally{
          mesh.visible=visible
          mesh.geometry.instanceCount=count
          T.RendererUtils.restoreRendererState(renderer,state)
        }
      }
      return source=>{
        const street=expose(source)
        if(!mesh.visible)return street
        T.RendererUtils.resetRendererState(renderer,state)
        try{
          renderer.copyTextureToTexture(street,hdr.value)
          renderer.setRenderTarget(hdr.renderTarget)
          renderer.autoClear=false
          renderer.render(scene,camera)
        }finally{T.RendererUtils.restoreRendererState(renderer,state)}
        return hdr.value
      }
    }
  }
  reset(){
    for(const mesh of this.meshes){
      mesh.visible=false
      mesh.geometry.instanceCount=0
    }
  }
  update(pool){
    this.reset()
    if(!pool.count||this.stage.quality==='performance')return
    for(const p of pool.particles){
      if(p.age>=p.life)continue
      if(p.kind===SPRAY&&p.age<.46)emit(this.mesh,p)
      if(this.debris&&p.kind===DUST&&p.age<.56)emit(this.debris,p)
    }
    for(const mesh of this.meshes){
      const {instanceCount,attributes}=mesh.geometry
      if(!instanceCount)continue
      mesh.visible=true
      for(const a of [attributes.originTime,attributes.nozzle]){
        a.clearUpdateRanges()
        a.addUpdateRange(0,instanceCount*4)
        a.needsUpdate=true
      }
    }
  }
  dispose(){
    for(const mesh of this.meshes){
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}
