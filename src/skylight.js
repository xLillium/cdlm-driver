import * as T from 'three/webgpu'
import {Fn,If,uniform,renderGroup,texture,texture3DLevel,vec2,vec3,positionWorld,cameraPosition,normalWorldGeometry,diffuseColor,diffuseContribution,
  dot,mix,log2,smoothstep} from 'three/tsl'
import {compressed} from './assets.js'
import {SkyAccess} from './sky-access.js'
import {smooth} from './math.js'

// Horizontal displacement of the shadow of a point on the crown.
// Bound the cotangent at the horizon, retiring the extension at noon.
export function crownShadow(sun,height,out=new T.Vector3()){
  const horizontal=Math.hypot(sun.x,sun.z)
  const reach=height/Math.max(sun.y,horizontal/3.6,.001)
  const weight=smooth(.025,.12,sun.y)*(1-smooth(.22,.53,sun.y))
  return out.set(-sun.x*reach,weight,-sun.z*reach)
}

function linear(image,name){
  image.name=name
  image.minFilter=image.magFilter=T.LinearFilter
  image.generateMipmaps=false
  image.needsUpdate=true
  return image
}

// Terrain-relative probes fit both the river plain and the steep ascent.
// Slice spacing increases with height to keep the pavement and first storey
// detailed. The terrain is the same centimetre grid read by RoadNetwork.
export async function lightField(net,archive=compressed('skyfield.bin',false,'map/')){
  const bytes=await archive
  const [signature,w,h,d]=new Uint32Array(bytes,0,4)
  const [x,z,spacing,first,base,ratio]=new Float32Array(bytes,16,6)
  if(signature!==0x3152504c||bytes.byteLength!==40+w*h*d*4)throw Error('Unsupported skylight volume')
  const volume=linear(new T.Data3DTexture(new Uint8Array(bytes,40),w,h,d),'Langeais · open sky')
  const cm=new Uint8Array(net.ground.buffer,net.ground.byteOffset,net.ground.byteLength)
  const elevation=linear(new T.DataTexture(cm,net.width,net.depth,T.RGFormat),'Langeais · elevation')
  const sample=Fn(([p])=>{
    const uv=p.xz.sub(vec2(net.ox-1,net.oz-1)).div(vec2(2*net.width,2*net.depth))
    const ground=dot(texture(elevation,uv).level(0).rg,vec2(2.55,652.8))
    const level=log2(p.y.sub(ground).sub(first).max(0).div(base).add(1)).div(Math.log2(ratio))
    const at=p.xz.sub(vec2(x-spacing*.5,z-spacing*.5)).div(vec2(spacing*w,spacing*h))
    return texture3DLevel(volume,vec3(at,level.add(.5).div(d)),0)
  })
  // The volume is already ground-relative. Trace the solar ray through
  // the measured leaf fraction at successively higher crown sections.
  const leaves=(p,height)=>{
    const at=p.sub(vec2(x-spacing*.5,z-spacing*.5)).div(vec2(spacing*w,spacing*h))
    const slice=Math.log(1+(height-first)/base)/Math.log(ratio)
    return texture3DLevel(volume,vec3(at,(slice+.5)/d),0).a
  }
  return {sample,leaves,access:new SkyAccess(net,bytes)}
}

export class Skylight {
  constructor(stage,{sample,leaves,access}){
    this.access=access
    // Offset out of the wall, then interpolate eight surrounding probes.
    this.at=sample
    const field=sample(positionWorld.add(normalWorldGeometry.mul(.68))).toVar()
    this.stage=stage
    // These are common to every receiver in the view. Sharing the render
    // uniforms keeps changing daylight out of the per-mesh property buffer.
    const sun=this.sun=uniform(new T.Vector3()).setGroup(renderGroup)
    const sky=this.sky=stage.skyIBL?stage.skyIBL.diffuse(vec3(0,1,0)).mul(1.16):
      uniform(new T.Vector3()).setGroup(renderGroup)
    const amount=this.amount=uniform(1).setGroup(renderGroup)
    const shadow=this.shadow=uniform(new T.Vector3()).setGroup(renderGroup)
    const bent=field.gb.sub(128/255).mul(2/1.28)
    const skyFraction=field.r.add(dot(bent,normalWorldGeometry.xz).mul(.47)).clamp(0,1)
    this.openness=skyFraction
    const obstruction=skyFraction.oneMinus()
    // Ambient occlusion affects both diffuse sky and grazing reflections.
    // It never reduces the direct beam already tested by the sun depth map.
    const visibility=obstruction.mul(amount).mul(-.76).add(1).toVar()
    const bounce=Fn(builder=>{
      const towardSun=dot(bent,stage.optics.sunDir.xz)
      const openSide=smoothstep(-.27,.39,towardSun)
      const green=field.a.mul(.54).div(field.r.oneMinus().max(.012)).clamp(0,1)
      // Approximate diffuse albedos for local limestone and green cover.
      const albedo=mix(vec3(.59,.456,.303),vec3(.125,.196,.068),green)
      const factor=obstruction.mul(.87).mul(albedo)
      const share=openSide.mul(.44).add(.095).mul(stage.optics.atmosphere.clouds.light)
      const reflected=(light,beam=1)=>{
        if(stage.canopy&&!builder.material.alphaTest&&!builder.material.alphaToCoverage)
          light=light.add(stage.canopy.bounce(field,sun).mul(beam))
        return light.mul(amount).div(visibility)
      }
      if(stage.transport.field){
        // A wall sees both the ground and the opposite frontage. Evaluate a
        // second horizon out in the facing hemisphere so that the light at
        // the receiving wall is not mistaken for light on the other side.
        const n=normalWorldGeometry,s=stage.optics.sunDir
        const remote=sample(positionWorld.add(vec3(n.x,.13,n.z).mul(3.2))).toVar()
        const slopes=remote.gb.sub(128/255).mul(2/1.28)
        const beam=smoothstep(.19,.79,remote.r.add(dot(slopes,s.xz).mul(1.48)))
        const floor=n.y.oneMinus().mul(.5)
        const faceSun=dot(n.xz,s.xz).negate().max(0)
        const visibleSky=remote.r.clamp(.04,1)
        const ground=mix(vec3(.156,.148,.135),vec3(.11,.164,.053),green)
        const below=sky.mul(visibleSky).add(sun.mul(beam).mul(s.y.max(0)).mul(stage.optics.atmosphere.clouds.light))
        const wall=sky.mul(visibleSky.mul(.55).add(.45))
          .add(sun.mul(share.mul(.54).add(faceSun.mul(beam).mul(.69).mul(stage.optics.atmosphere.clouds.light))))
        const one=wall.mul(factor).add(below.mul(ground).mul(floor))
        return reflected(one.mul(factor.mul(.52).add(1)),beam)
      }
      const first=sky.add(sun.mul(share)).mul(factor)
      const second=first.mul(factor).mul(.57)
      // The room factor above already masks the bounce. Three applies
      // material AO to the resulting incident irradiance once more.
      return reflected(first.add(second))
    })()
    const applies=builder=>{
      const m=builder.material
      return (m.isMeshStandardMaterial||m.isMeshStandardNodeMaterial||
        m.isMeshPhysicalNodeMaterial||m.isMeshLambertMaterial)&&m!==stage.mats.river
    }
    const bank=builder=>stage.backend==='WebGPU'&&
      [stage.mats.ground,stage.mats.vista,stage.mats.valley].includes(builder.material)
    const tap=h=>leaves(positionWorld.xz.sub(shadow.xz.mul(h)),h)
    // The survey integrated sin²(horizon elevation) over 24 bearings.
    // Leaves occlude 54% of that integral. Alpha retains their unscaled
    // contribution. Subtract the first open-sky harmonic on the solar
    // bearing to extend shade down-sun and release the illuminated edge.
    // Share the exact field node with AO and GI, including the wall offset.
    this.horizon=Fn(builder=>{
      if(!applies(builder))return 1
      const s=stage.optics.sunDir
      const altitude=s.y.max(0).pow2()
      const threshold=altitude.mul(.58).add(.105)
      const toward=dot(bent,s.xz)
      const canopy=field.a.sub(toward.mul(2.15))
      let trees=smoothstep(threshold.sub(.09),threshold.add(.28),canopy)
        .mul(smoothstep(.035,.19,field.a)).mul(.78)
      if(bank(builder)){
        const shade=trees.toVar()
        If(shadow.y.greaterThan(0),()=>{
          const plume=tap(2).max(tap(4.5)).max(tap(7)).max(tap(10))
          const projected=smoothstep(.18,.56,plume).mul(.96)
          shade.assign(mix(shade,shade.mul(.48).max(projected),shadow.y))
        })
        trees=shade
      }
      const solid=field.r.oneMinus().sub(field.a.mul(.54))
      const streets=smoothstep(threshold,threshold.add(.42),solid.sub(toward))
        .mul(smoothstep(.09,.33,solid)).mul(.57)
      // Roofs seeing open sky and upright façades retain their key light.
      const ground=smoothstep(.38,.87,normalWorldGeometry.y)
      return trees.max(streets).mul(ground).mul(amount).oneMinus()
    })()
    const pipeline=stage.renderer.contextNode.value
    // At sunset the warm sky is a directional source too. Shift part of
    // the canopy occlusion out from under the trunk beyond the depth maps.
    const bankSky=Fn(()=>{
      const delta=positionWorld.sub(cameraPosition),r2=dot(delta,delta)
      const access=visibility.add(0).toVar()
      If(shadow.y.greaterThan(0).and(r2.greaterThan(113*113)),()=>{
        const crown=smoothstep(.16,.54,tap(3.25).max(tap(8.75)))
        const shift=field.a.mul(.28).sub(crown.mul(.56))
        const fade=smoothstep(113*113,139*139,r2).mul(shadow.y).mul(amount)
        access.mulAssign(shift.mul(fade).add(1))
      })
      return access
    })()
    pipeline.getAO=(ao,builder)=>{
      if(!applies(builder))return ao
      const light=bank(builder)?bankSky:visibility
      return ao?ao.mul(light):light
    }
    const illumination=moving=>stage.lamps.diffuse.add(moving).div(visibility)
    const fixed=illumination(stage.passing.solid)
    const street=illumination(stage.passing.paving)
    const body=illumination(stage.passing.body)
    pipeline.getGI=(_,builder)=>{
      if(!applies(builder))return null
      const data=builder.material.userData
      const lamps=data.surfaceFilm?street:data.polishedPaint?body:fixed
      // These lights share the probe lookup but are direct sources. On
      // the StreetGI MRT put their Lambert return in the direct accumulator
      // before the ambient tap, retaining material AO and dielectric loss.
      const local=this.streetMRT&&builder.renderer.getMRT()===this.streetMRT?
        Fn(({context})=>{
          const {lightingModel:model,reflectedLight,ambientOcclusion}=context
          const brdf=model.singleScatteringDielectric?
            diffuseContribution.mul(model.singleScatteringDielectric.add(model.multiScatteringDielectric).oneMinus()):
            diffuseColor.rgb
          reflectedLight.directDiffuse.addAssign(lamps.mul(brdf).mul(ambientOcclusion).div(Math.PI))
          return bounce
        })():bounce.add(lamps)
      // Three's Lambert material does not evaluate the PBR environment.
      if(stage.skyIBL&&builder.material.isMeshLambertMaterial)
        return local.add(stage.skyIBL.diffuse(normalWorldGeometry).mul(Math.PI))
      return local
    }
    this.update()
  }
  update(){
    const {sun,hemisphere}=this.stage
    crownShadow(this.stage.daylight.sun,1,this.shadow.value)
    const direct=sun.intensity*(.38+.62*this.stage.sunVector.y)
    this.sun.value.set(sun.color.r,sun.color.g,sun.color.b).multiplyScalar(direct)
    if(!this.stage.skyIBL)this.sky.value.copy(this.stage.colour.vault).multiplyScalar(hemisphere.intensity)
  }
}
