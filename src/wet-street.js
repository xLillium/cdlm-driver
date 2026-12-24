import * as T from 'three/webgpu'
import {Fn,If,Loop,Break,uniform,renderGroup,materialReference,vec2,vec3,vec4,float,int,positionWorld,cameraPosition,
  normalWorldGeometry,texture,texture3DLevel,screenSize,dFdx,dFdy,reflect,cross,
  mix,dot,smoothstep,pow,abs,transpose,diffuseColor} from 'three/tsl'
import {paintFill} from './vernis.js'
import {impacts} from './shower.js'

// Relative amount of standing water captured by each finish. Use the existing
// half-float scene alpha to carry a negative return for wetted paving. All
// other surfaces, including blended sprites, have non-negative coverage.
// No extra colour attachment and no second rendering of the street.
const finishes={
  road:1,ruban:1,calade:.58,fonte:.68,repair:.9,stripe:.85,parking:.89,paving:.55,cobbles:.64,
  oldPaving:.62,sidewalk:.43,island:.39,cycle:.62
}

function lampGlint(lamps){
  // The sparse light field also keeps elongated speculars under practical
  // lights when the lamp itself is outside the camera frustum.
  const source=lamps.sample.xyz
  const toEye=cameraPosition.sub(positionWorld).normalize()
  const reflected=reflect(toEye.negate(),normalWorldGeometry)
  const half=source.add(toEye)
  const across=dot(half,vec3(toEye.z,0,toEye.x.negate()))
  const along=dot(reflected,source).clamp(0,1)
  const gloss=pow(along,6).div(across.mul(across).mul(114).add(1))
  return lamps.color.mul(lamps.sample.w).mul(gloss).mul(.51)
}

// Compress by peak rather than by channel so very hot lamps keep their
// colour. Preserve the enamel roll-off, but let reflections carry
// scene-linear values through bloom with a soft shoulder up to 3.2.
function limitLight(rgb,knee=1.2,span=2){
  const peak=rgb.r.max(rgb.g).max(rgb.b).max(knee)
  const excess=peak.sub(knee)
  return rgb.mul(excess.mul(span).div(excess.add(span)).add(knee).div(peak))
}

export class WetStreet {
  constructor(stage){
    this.stage=stage
    this.focal=uniform(new T.Vector2())
    this.eye=uniform(new T.Vector3())
    this.viewToWorld=uniform(new T.Matrix3())
    this.up=uniform(new T.Vector3())
    this.side=uniform(new T.Vector3())
    this.back=uniform(new T.Vector3())
    this.lamps=uniform(new T.Vector4())
    this.tails=uniform(new T.Vector4())
    this.gain=uniform(new T.Vector2())
    // The alpha encoding is a pass setting, including when a photograph
    // uses the HDR camera while the driver selected Performance mode.
    this.enabled=uniform(0).setGroup(renderGroup)
    const glint=lampGlint(stage.lamps).add(stage.passing.reflection)
    // The program cache normally shares this PBR layout with slate roofs.
    // Separate the shader but keep weights as per-material uniforms.
    for(const [key,weight] of Object.entries(finishes)){
      const material=stage.mats[key]
      material.userData.surfaceFilm=weight
      material.customProgramCacheKey=()=>'wet-street'
    }
    const factor=materialReference('userData.surfaceFilm','float')
    // A long, dry grazing lobe draws the eye up the street. Use the
    // calibrated surface weights to exclude stone, paint and pavements.
    // Fade back into the usual film as the road gets wet.
    const asphalt=uniform(stage.colour.asphalt).setGroup(renderGroup)
    const view=cameraPosition.sub(positionWorld)
    const glancing=dot(view.normalize(),normalWorldGeometry).abs().oneMinus().max(0)
    const dryRoad=Fn(()=>{
      const open=stage.skylight.openness.mul(.86).add(.14)
      const dry=stage.optics.wetness.oneMinus()
      const width=smoothstep(.86,.99,factor).mul(dry).mul(open).mul(glancing.pow2())
      const far=smoothstep(52*52,142*142,dot(view,view)).oneMinus()
      if(!stage.skyIBL)return asphalt.mul(width).mul(far)
      // Only dry asphalt receives this grazing return from the upper sky.
      const {night,dusk,overcast}=stage.optics
      const twilight=dusk.add(night.mul(.6)).mul(overcast.oneMinus())
      const sheen=stage.skylight.sky.mul(vec3(.005,.011,.029)).mul(twilight)
      return asphalt.add(sheen).mul(width).mul(far)
    })()
    const body=paintFill(stage,true),livery=paintFill(stage,false)
    stage.renderer.contextNode.value.getOutput=(color,builder)=>{
      const finish=builder.material.userData
      if(finish.polishedPaint){
        const lit=color.rgb.add(stage.passing.gloss)
        const paint=stage.reflections.bare?lit:lit.add(finish.primaryPaint?body:livery)
        // RIVE has its own highlight roll-off in dressRive. Keep the red
        // enamel's hue under a hot sky or headlamp before the HDR resolve.
        return vec4(finish.solidPaint?limitLight(paint,.78,.31):paint,color.a)
      }
      const street=finish.surfaceFilm
      const water=builder.material.rainFilm
      if(!street&&!water)return color
      const polish=builder.material.roadPolish
      return Fn(()=>{
        const result=color.toVar()
        // Keep the rubber dark nearby. The tighter sky reflection only
        // emerges up the lane, then yields to the wet film.
        // Pale, traffic-polished stones carry the lobe and the binder breaks
        // it. The mip-filtered pigment settles to its mean down the lane.
        if(street){
          const stones=smoothstep(.028,.135,diffuseColor.g).mul(.83).add(.63)
          const lobe=dryRoad.mul(stones)
          result.rgb.addAssign(polish?lobe.mul(polish.mul(glancing.pow2()).mul(3.2).add(1)):lobe)
        }
        If(stage.optics.wetness.greaterThan(.0005),()=>{
          if(stage.backend==='WebGPU'){
            // Secondary finishes (utility covers, patch repairs) retain
            // a damp lobe without claiming a full depth of standing water.
            const film=water??factor.mul(stage.skylight.openness).mul(.30).add(.04)
            const wet=stage.optics.wetness
            const light=glint.mul(wet).mul(film.mul(1.14).add(.29))
            result.rgb.assign(limitLight(result.rgb.add(light)))
            result.a.assign(this.enabled.greaterThan(.5).select(film.negate(),1))
            return
          }
          result.rgb.addAssign(glint.mul(stage.optics.wetness).mul(factor))
          const film=polish?factor.mul(polish.mul(.13).add(1)):factor
          result.a.assign(this.enabled.greaterThan(.5).select(film.negate(),1))
        })
        return result
      })()
    }
  }
  update(model,car){
    const {stage}=this
    this.enabled.value=stage.optics.fx&&stage.quality!=='performance'?1:0
    // The driving shutter also needs the current view in dry weather.
    const {camera}=stage
    camera.updateMatrixWorld()
    const projection=camera.projectionMatrix.elements
    this.focal.value.set(projection[0],projection[5])
    this.viewToWorld.value.setFromMatrix4(camera.matrixWorld)
    this.eye.value.setFromMatrixPosition(camera.matrixWorld)
    if(stage.wetness<.0005&&!stage.mist.pool.count)return
    this.up.value.set(0,1,0).transformDirection(camera.matrixWorldInverse)
    model.body.updateWorldMatrix(true,false)
    const basis=model.body.matrixWorld
    this.side.value.setFromMatrixColumn(basis,0)
    this.back.value.setFromMatrixColumn(basis,2)
    const {lamps,tails}=model.spec
    this.lamps.value.set(0,lamps[1],lamps[2],1).applyMatrix4(basis).w=lamps[0]
    this.tails.value.set(0,tails[1],tails[2],1).applyMatrix4(basis).w=tails[0]
    const braking=Math.min(1,Math.max((car.brake||0)*2.9,(car.hand||0)*.82))
    this.gain.value.set(car.lights?.56:0,(car.lights?.34:.019)+braking*1.12)
  }

  surface(point,z,alpha,local,footprint){
    const {stage}=this
    const {wetness,rain}=stage.optics
    const {chop,rings}=stage.water.kit
    const t=stage.water.time,xy=point.xz
    const coverage=alpha.negate().sub(.04).max(0)
    const damp=coverage.div(.30).clamp()
    // Pull the meniscus into a definite shoreline. Its width still follows
    // the filtered coverage, so distant pools do not acquire a hard edge.
    const pool=smoothstep(.05,.87,coverage.sub(.30).div(.65)).toVar()
    const present=wetness.mul(smoothstep(71,115,z).oneMinus())
    const film=damp.mul(.225).add(pool.mul(.775)).mul(present)
    // Saturated pores around the free water trap the light they receive.
    const soak=damp.mul(pool.oneMinus()).mul(present)
    const level=z.mul(.16).max(1).log2()
    const wide=texture(chop,xy.div(19.3)).level(level).rg.sub(.5)
    const fine=texture(chop,xy.div(3.78)).level(level.add(1.38)).rg.sub(.5)
    // Break the wavefront by a few millimetres using the same filtered
    // surface slopes. A thin film cannot sustain the expanding waves.
    const active=smoothstep(.08,.81,pool).mul(rain).mul(smoothstep(6,23,z).oneMinus()).toVar()
    const ripple=vec2(0).toVar(),glint=float(0).toVar()
    If(active.greaterThan(0).and(footprint.lessThan(.021)),()=>{
      const small=texture3DLevel(rings,vec3(xy.mul(.53),t.mul(1.11)),0).rg.sub(128/255)
      const hit=impacts(xy.add(fine.mul(.012)),t,footprint,this.eye.sub(point).normalize())
      const resolved=smoothstep(.005,.019,footprint).oneMinus()
      ripple.assign(small.mul(.038).mul(resolved).add(hit.normal.mul(.031)).mul(active))
      // The far slope of each ring tilts a thin arc of sky to the eye.
      const eye=this.eye.sub(point).normalize()
      const ring=dot(hit.normal,eye.xz).negate().max(0).mul(resolved).mul(.23)
      glint.assign(hit.crown.mul(.76).add(ring).mul(active))
    })
    const wave=wide.mul(pool.mul(-.004).add(.014)).add(fine.mul(pool.mul(-.081).add(.099))).add(ripple)
    const slope=transpose(this.viewToWorld).mul(vec3(wave.x,0,wave.y))
    const normal=mix(local,this.up,pool.mul(.79)).add(slope).normalize().toVar()
    return {normal,pool,film,glint,soak}
  }

  fallbackSurface(xy,z,alpha,local){
    const {rain,wetness}=this.stage.optics
    const {chop,rings}=this.stage.water.kit
    const range=smoothstep(9,53,z).oneMinus(),t=this.stage.water.time
    const level=z.mul(.11).max(1).log2()
    const wide=texture(chop,xy.div(22.7)).level(level)
    const fine=texture(chop,vec2(xy.x.add(xy.y.mul(.54)),xy.y.sub(xy.x.mul(.54))).div(4.44)).level(level.add(1.43))
    const ripple=texture3DLevel(rings,vec3(xy.mul(.735),t.mul(1.24)),0).rg.sub(.502)
    const pit=wide.b.mul(.68).add(fine.b.mul(.32))
    const pool=smoothstep(.439,.595,pit.add(wetness.sub(1).mul(.25)))
    const film=pool.mul(.645).add(.295).mul(alpha.negate()).mul(wetness).mul(smoothstep(71,115,z).oneMinus())
    const wave=wide.rg.sub(.5).mul(.005).add(fine.rg.sub(.5).mul(.055))
      .add(ripple.mul(.057).mul(range).mul(rain))
    const normal=local.add(vec3(wave.mul(pool.mul(-.53).add(1.34)),0)).normalize().toVar()
    return {normal,pool,film}
  }

  compose(pixel,color,at,z,sceneAt,lost=null,sheen=null,data=null){
    const {focal,viewToWorld,eye,up,stage}=this
    const {wetness}=stage.optics
    if(lost)pixel.rgb.assign(pixel.rgb.sub(lost).max(0))
    // Screen UV starts at the top on both backends. Compute the local
    // carriageway plane in view space, including sloping streets and ramps.
    const ray=vec3(at.sub(.5).mul(vec2(2,-2)).div(focal),-1)
    const p=ray.mul(z).toVar()
    const face=cross(dFdx(p),dFdy(p))
    const n=face.div(dot(face,face).max(1e-20).sqrt()).toVar()
    const gpu=stage.backend==='WebGPU'
    const footprint=gpu?dFdx(p).length().max(dFdy(p).length()).toVar():null
    If(pixel.a.lessThan(-.035).and(z.lessThan(115)).and(wetness.greaterThan(.0005)),()=>{
      const point=viewToWorld.mul(p).add(eye).toVar()
      const alignment=dot(up,n)
      const local=mix(up,n.mul(alignment.sign()),smoothstep(.927,.995,abs(alignment))).normalize()
      const {normal,pool,film,glint,soak}=gpu?this.surface(point,z,pixel.a,local,footprint):
        this.fallbackSurface(point.xz,z,pixel.a,local)
      const incoming=ray.normalize()
      const bounce=reflect(incoming,normal).toVar()
      const facing=dot(incoming.negate(),normal).clamp(0,1)
      const fresnel=gpu?pow(facing.oneMinus(),4.5).mul(.79).add(mix(.116,.168,pool)):
        pow(facing.oneMinus(),4.3).mul(.74).add(.157)
      if(gpu)pixel.rgb.mulAssign(soak.mul(-.135).add(1))
      const reflected=this.trace(at,z,p,bounce,color,sceneAt,pool,point,facing,data)
      if(gpu){
        // Off-screen rays continue in world space. Micro-rippled paving
        // sees a broader sky lobe than a pool between the same stones.
        const rough=pool.mul(-.285).add(.40)
        const storm=stage.optics.overcast.mul(stage.optics.night.oneMinus())
        const sky=stage.skyIBL.specular(viewToWorld.mul(bounce),rough)
          .mul(mix(float(.34),float(.14),stage.optics.night).add(storm.mul(.18)))
        const q=bounce.xy.mul(focal).mul(vec2(.5,-.5)).div(bounce.z.negate().max(.1)).add(.5)
        const edge=smoothstep(.41,.5,abs(q.x.sub(.5)).max(abs(q.y.sub(.5)))).oneMinus()
        const distant=smoothstep(160,610,sceneAt(q)).mul(edge).mul(pool)
        const skyFill=sheen?sheen(sky,facing,rough,pool):sky
        const ambient=mix(mix(pixel.rgb,skyFill,.58),color.sample(q).level(0).rgb.min(3.2),distant.mul(.68))
        const reflection=mix(ambient,reflected.rgb,reflected.a.mul(.95))
        const weight=film.mul(fresnel.add(pool.mul(.135))).mul(storm.mul(.12).add(1)).min(.89)
        // Before glare and spray, record the same jittered observation
        // used for this pixel. Ordinary passes have no second output.
        if(data)data.xyz.assign(vec3(reflected.a,rough,weight))
        pixel.rgb.assign(mix(pixel.rgb,reflection,weight))
        const catchLight=sky.mul(stage.optics.night.mul(3.2).add(1)).add(reflection.mul(.69)).add(pixel.rgb.mul(.31))
        pixel.rgb.addAssign(catchLight.mul(glint).mul(wetness))
      }else{
        const weight=reflected.a.mul(film).mul(fresnel)
        pixel.rgb.assign(mix(pixel.rgb,reflected.rgb,weight))
      }
      // Analytic light lobes avoid holes when the low tail lights are
      // hidden by the boot in chase view. Mounts follow the sprung body.
      const toTail=this.tails.xyz.sub(point)
      If(dot(toTail,toTail).lessThan(166),()=>{
        const front=dot(toTail,this.back).greaterThan(2)
        const pair=front.select(this.lamps,this.tails)
        const origin=pair.xyz.sub(point)
        const out=dot(origin,this.back).mul(front.select(1,-1))
        const tint=front.select(vec3(1,.825,.6).mul(this.gain.x),vec3(1,.026,.004).mul(this.gain.y))
        const worldRay=viewToWorld.mul(bounce)
        const streak=float(0).toVar()
        for(const sign of [-1,1]){
          const d=origin.add(this.side.mul(pair.w.mul(sign)))
          const axis=d.normalize()
          const off=dot(worldRay.xz,vec2(axis.z,axis.x.negate()))
          const align=dot(axis,worldRay).clamp(0,1)
          const lobe=pow(align,7).div(off.mul(off).mul(86).add(1))
          streak.addAssign(lobe.div(dot(d,d).mul(.56).add(.52)))
        }
        const lobe=gpu?film.mul(.88).add(wetness.mul(.24)).mul(glint.mul(2.2).add(1)):film
        pixel.rgb.addAssign(tint.mul(streak).mul(lobe).mul(smoothstep(.015,.39,out)))
      })
      if(gpu)pixel.rgb.assign(limitLight(pixel.rgb))
    })
    return pixel.rgb
  }

  trace(at,z,p,ray,color,sceneAt,pool,point,facing,data){
    // Step along the projected segment. Reciprocal depth is linear here.
    // Decode camera depth before comparison. Reject foreground occluders,
    // discontinuities and hits on the road itself.
    const end=p.add(ray.mul(95))
    const endZ=end.z.negate().max(.1)
    const finish=end.xy.mul(this.focal).mul(vec2(.5,-.5)).div(endZ).add(.5)
    const delta=finish.sub(at).toVar()
    const depthAt=t=>mix(z.reciprocal(),endZ.reciprocal(),t).reciprocal()
    const result=vec4(0).toVar()
    const low=float(0).toVar()
    const high=float(0).toVar()
    const steps=this.stage.transport.dense?192:this.stage.transport.march?40:14
    // Every accepted hit lies behind z+.036. Rays directed back at the
    // eye can never reach that plane, but keep their environment return.
    if(this.hierarchy)If(endZ.greaterThan(z),()=>{
      this.hierarchy.march(at,z,delta,depthAt,sceneAt,low,high,facing)
    })
    else Loop({start:int(1),end:int(steps+1),type:'int',condition:'<'},({i})=>{
      const t=float(i).div(steps)
      const q=at.add(delta.mul(t))
      If(abs(q.x.sub(.5)).max(abs(q.y.sub(.5))).greaterThan(.5),()=>{Break()})
      const dist=sceneAt(q).toVar()
      If(depthAt(t).greaterThan(dist).and(dist.greaterThan(z.add(.036))),()=>{
        high.assign(t)
        Break()
      })
      low.assign(t)
    })
    If(high.greaterThan(0),()=>{
      Loop(this.hierarchy?5:this.stage.transport.dense?6:4,()=>{
        const mid=low.add(high).mul(.5).toVar()
        const dist=sceneAt(at.add(delta.mul(mid)))
        const behind=depthAt(mid).greaterThan(dist)
        If(this.hierarchy?behind.and(dist.greaterThan(z.add(.036))):behind,()=>{high.assign(mid)}).Else(()=>{low.assign(mid)})
      })
      const hit=at.add(delta.mul(high)).toVar()
      const dist=sceneAt(hit)
      const error=depthAt(high).sub(dist)
      const tolerance=dist.mul(.039).add(.23)
      const weight=smoothstep(tolerance,tolerance.mul(4),abs(error)).oneMinus()
      const edge=smoothstep(.46,.5,abs(hit.x.sub(.5)).max(abs(hit.y.sub(.5)))).oneMinus()
      const sample=color.sample(hit).level(0).toVar()
      if(this.hierarchy){
        // Grow an anisotropic cone with projected ray travel. Very short
        // paths below the car still see a disturbed film, not a second
        // perfectly legible number plate.
        const nearBody=smoothstep(.94,2.88,this.tails.xyz.sub(point).length()).oneMinus()
        const travel=delta.mul(high).mul(screenSize).length()
        const rough=pool.oneMinus().pow2()
        const radius=travel.mul(.049).add(2).min(16).mul(rough).add(nearBody.mul(4.6)).add(.54)
        const cone=vec2(.55,1).mul(radius).div(screenSize)
        const sum=sample.rgb.min(3.2).mul(2).toVar()
        for(const [x,y] of [[.28,.94],[.88,-.32],[.43,.31]]){
          const offset=cone.mul(vec2(x,y))
          sum.addAssign(color.sample(hit.add(offset)).level(0).rgb.min(3.2))
          sum.addAssign(color.sample(hit.sub(offset)).level(0).rgb.min(3.2))
        }
        const eligibility=smoothstep(-.04,.46,sample.a)
        const confidence=weight.mul(edge).mul(eligibility)
        if(data)this.stage.optics.inspector.classify(data,weight,edge,eligibility)
        result.assign(vec4(sum.mul(.125),confidence))
        return
      }
      const aperture=vec2(1.54,4.27).div(screenSize).mul(pool.mul(-.69).add(1))
      const a=color.sample(hit.add(aperture)).level(0)
      const b=color.sample(hit.sub(aperture)).level(0)
      const rgb=sample.rgb.mul(.42).add(a.rgb.add(b.rgb).mul(.29))
      const confidence=weight.mul(edge).mul(smoothstep(-.64,.1,sample.a))
      result.assign(vec4(rgb.min(4),confidence))
    })
    return result
  }
}
