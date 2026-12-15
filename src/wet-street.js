import * as T from 'three/webgpu'
import {Fn,If,Loop,Break,uniform,renderGroup,materialReference,vec2,vec3,vec4,float,int,positionWorld,cameraPosition,
  normalWorldGeometry,texture,texture3DLevel,screenSize,dFdx,dFdy,reflect,cross,
  mix,dot,smoothstep,pow,abs} from 'three/tsl'
import {paintFill} from './vernis.js'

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
      return asphalt.mul(width).mul(far)
    })()
    const body=paintFill(stage,true),livery=paintFill(stage,false)
    stage.renderer.contextNode.value.getOutput=(color,builder)=>{
      if(builder.material.userData.polishedPaint){
        const lit=color.rgb.add(stage.passing.gloss)
        if(stage.reflections.bare)return vec4(lit,color.a)
        return vec4(lit.add(builder.material.userData.primaryPaint?body:livery),color.a)
      }
      if(!builder.material.userData.surfaceFilm)return color
      const polish=builder.material.roadPolish
      return Fn(()=>{
        const result=color.toVar()
        // Keep the rubber dark nearby. The tighter sky reflection only
        // emerges up the lane, then yields to the wet film.
        result.rgb.addAssign(polish?dryRoad.mul(polish.mul(glancing.pow2()).mul(3.2).add(1)):dryRoad)
        If(stage.optics.wetness.greaterThan(.0005),()=>{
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

  compose(color,at,z,sceneAt,lost=null){
    const {focal,viewToWorld,eye,up,stage}=this
    const {rain,wetness}=stage.optics
    const {chop,rings}=stage.water.kit
    const pixel=stage.optics.viewport.surface(color,at)
    if(lost)pixel.rgb.assign(pixel.rgb.sub(lost).max(0))
    // Screen UV starts at the top on both backends. Compute the local
    // carriageway plane in view space, including sloping streets and ramps.
    const ray=vec3(at.sub(.5).mul(vec2(2,-2)).div(focal),-1)
    const p=ray.mul(z).toVar()
    const face=cross(dFdx(p),dFdy(p))
    const n=face.div(dot(face,face).max(1e-20).sqrt()).toVar()
    If(pixel.a.lessThan(-.035).and(z.lessThan(115)).and(wetness.greaterThan(.0005)),()=>{
      const point=viewToWorld.mul(p).add(eye).toVar()
      const xy=point.xz
      const range=smoothstep(9,53,z).oneMinus()
      const t=stage.water.time
      // Two skewed metres-based bands keep the hollows fixed to the world
      // through corners. Small impacts move only the thin layer above them.
      const level=z.mul(.11).max(1).log2()
      const wide=texture(chop,xy.div(22.7)).level(level)
      const fine=texture(chop,vec2(xy.x.add(xy.y.mul(.54)),xy.y.sub(xy.x.mul(.54))).div(4.44)).level(level.add(1.43))
      const ripple=texture3DLevel(rings,vec3(xy.mul(.735),t.mul(1.24)),0).rg.sub(.502)
      const pit=wide.b.mul(.68).add(fine.b.mul(.32))
      const pool=smoothstep(.439,.595,pit.add(wetness.sub(1).mul(.25)))
      const film=pool.mul(.645).add(.295).mul(pixel.a.negate()).mul(wetness).mul(smoothstep(71,115,z).oneMinus())
      const wave=wide.rg.sub(.5).mul(.005).add(fine.rg.sub(.5).mul(.055))
        .add(ripple.mul(.057).mul(range).mul(rain))
      const alignment=dot(up,n)
      const local=mix(up,n.mul(alignment.sign()),smoothstep(.927,.995,abs(alignment))).normalize()
      const normal=local.add(vec3(wave.mul(pool.mul(-.53).add(1.34)),0)).normalize().toVar()
      const incoming=ray.normalize()
      const bounce=reflect(incoming,normal).toVar()
      const facing=dot(incoming.negate(),normal).clamp(0,1)
      const fresnel=pow(facing.oneMinus(),4.3).mul(.74).add(.157)
      const reflected=this.trace(at,z,p,bounce,color,sceneAt,pool)
      const weight=reflected.a.mul(film).mul(fresnel)
      pixel.rgb.assign(mix(pixel.rgb,reflected.rgb,weight))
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
        pixel.rgb.addAssign(tint.mul(streak).mul(film).mul(smoothstep(.015,.39,out)))
      })
    })
    return pixel.rgb
  }

  trace(at,z,p,ray,color,sceneAt,pool){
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
    if(this.hierarchy)this.hierarchy.march(at,z,delta,depthAt,sceneAt,low,high)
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
      Loop(this.stage.transport.dense?6:4,()=>{
        const mid=low.add(high).mul(.5).toVar()
        const dist=sceneAt(at.add(delta.mul(mid)))
        If(depthAt(mid).greaterThan(dist),()=>{high.assign(mid)}).Else(()=>{low.assign(mid)})
      })
      const hit=at.add(delta.mul(high)).toVar()
      const dist=sceneAt(hit)
      const error=depthAt(high).sub(dist)
      const tolerance=dist.mul(.039).add(.23)
      const weight=smoothstep(tolerance,tolerance.mul(4),abs(error)).oneMinus()
      const edge=smoothstep(.46,.5,abs(hit.x.sub(.5)).max(abs(hit.y.sub(.5)))).oneMinus()
      const sample=color.sample(hit).level(0).toVar()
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
