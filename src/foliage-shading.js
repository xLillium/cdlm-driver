import * as T from 'three/webgpu'
import {Fn,attribute,cameraPosition,cameraViewMatrix,diffuseColor,dot,faceDirection,float,fwidth,materialNormal,mix,
  normalView,normalViewGeometry,positionViewDirection,positionWorld,
  smoothstep,texture,vec2,vec3,vec4} from 'three/tsl'

// Fit the light envelope once in nursery space. Instance normal matrices
// stretch it with the measured crown. Retain the small lobes in the authored
// normals, but never let a folded card invert a whole patch of the canopy.
export function canopyNormals(geometry,clipped=false,grove=false){
  geometry.computeBoundingBox()
  const box=geometry.boundingBox,center=box.getCenter(new T.Vector3())
  const radii=box.getSize(new T.Vector3()).multiplyScalar(.5)
  const {position,normal}=geometry.attributes
  const lobes=clipped?.13:geometry.attributes._pivot?.56:.24
  const shell=new Float32Array(position.count)
  const p=new T.Vector3(),n=new T.Vector3()
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).sub(center).divide(radii)
    if(clipped){
      // Only actual cut-face sprays point along the run. Give them sky
      // exposure without introducing a dark stripe on the long flanks.
      p.x=normal.getX(i)*clampEnd(position.getX(i))*Math.max(0,1-(position.getZ(i)/.45)**2)
      // Same 0.9 m nursery profile for core and shoots, independent of
      // the few longest twigs at either side of the bounding box.
      p.z=position.getZ(i)/.45
      p.y=Math.max(0,position.getY(i)-1.04)/.39
    }
    shell[i]=Math.min(1,p.length()*(clipped?1.14:1.04))
    // Grove replaces four folded sprays with a much broader leaf card.
    // Its exposed corners overestimate the interpolated shell, particularly
    // on the shaded underside, where no small branches cast a shadow.
    if(grove)shell[i]*=.64+.29*Math.max(0,Math.min(1,p.y*.65+.5))
    p.y=p.y*(clipped?1.5:.83)+.39
    n.fromBufferAttribute(normal,i).multiplyScalar(lobes).add(p).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
  }
  geometry.setAttribute('leafShell',new T.BufferAttribute(shell,1))
  return geometry
}

function clampEnd(x){return Math.min(1,Math.max(0,(Math.abs(x)-.93)*4.5))}

// Forward scattering through the thinner, outer leaves. All directions must
// be in the same space (view for the light loop, world for the impostors).
const clearSun=({sunDir,overcast,rain,night})=>smoothstep(.02,.23,sunDir.y).mul(night.oneMinus())
  .mul(smoothstep(.18,.94,overcast).oneMinus()).mul(rain.mul(-.75).add(1))
const behind=(n,l)=>n.mul(.32).sub(l)
// The range over which `transmission` is not zero.
const translucent=(optics,n,v,l)=>clearSun(optics).greaterThan(0).and(dot(v,behind(n,l)).greaterThan(0))
function transmission(optics,n,v,l){
  const {dusk}=optics
  const clear=clearSun(optics)
  const path=dot(v,behind(n,l).normalize()).clamp().pow2().pow2()
  const rim=dot(n,v).abs().oneMinus().clamp().pow2()
  const leaf=mix(vec3(1.31,1.24,.36),vec3(2.46,1.14,.29),dusk)
  return leaf.mul(path).mul(rim.mul(.86).add(.41)).mul(clear)
}

// Interior leaves lose more sky than the linear shell suggests. Shape the
// encoded visibility once so real sprays and the atlas share one crown.
export const crownDepth=ao=>ao.mul(ao.mul(.42).add(.58))

// Schlick reflection of the sky dome from the cuticle, on resolved outer
// leaves only. Unresolved normals fall back to the broad diffuse return.
function waxSky(sky,n,v,shell,up,wetness){
  const grazing=dot(n,v).abs().clamp().oneMinus().pow2().pow2()
  const resolved=fwidth(n).length().mul(2.4).add(1).reciprocal()
  return sky.mul(grazing.mul(.085).add(.003)).mul(resolved).mul(shell.pow2())
    .mul(up.mul(.5).add(.5).clamp()).mul(wetness.mul(.7).add(1))
}

// Short grass sees very little sky at the crown of the root. Keep the
// standard probe and GGX response, adding transmission only to the actual
// shadowed, cloud-attenuated solar beam.
export class GrassLight extends T.PhysicalLightingModel {
  constructor(stage,tip){
    super()
    this.stage=stage
    this.tip=tip
  }
  sunlit(lit,nl,l){
    return lit.or(this.tip.greaterThan(0).and(nl.greaterThan(-.28)
      .or(translucent(this.stage.optics,normalView,positionViewDirection,l))))
  }
  direct(data,builder){
    super.direct(data,builder)
    if(data.lightNode.light!==this.stage.sun)return
    const l=data.lightDirection,n=normalView
    const through=transmission(this.stage.optics,n,positionViewDirection,l)
    const wrap=dot(n,l).add(.28).div(1.28).clamp().sub(dot(n,l).clamp())
    const light=through.mul(.94).add(wrap).mul(this.tip).mul(data.lightColor)
    data.reflectedLight.directDiffuse.addAssign(diffuseColor.rgb.mul(light).div(Math.PI))
    // Blade tips lie over and catch a soft silver edge at low angles.
    const grazing=dot(n,positionViewDirection).abs().clamp().oneMinus().pow2().pow2()
    const resolved=fwidth(n).length().mul(2.4).add(1).reciprocal()
    data.reflectedLight.directSpecular.addAssign(data.lightColor.mul(grazing).mul(resolved)
      .mul(dot(n,l).clamp()).mul(this.tip.pow2()).mul(.011))
  }
}

// The same response in view space for real leaves and world space for
// the octahedral atlas. Diffuse and transmission share the cloud mask.
function solarLeaf(stage,n,v,l,nl,shell,base){
  const penetration=smoothstep(.15,.95,shell).mul(.83).add(.19)
    .mul(smoothstep(-.31,.61,nl).mul(.41).add(.59))
  const wrap=nl.add(.31).div(1.31).clamp().sub(nl.clamp())
  const path=transmission(stage.optics,n,v,l)
  const rim=smoothstep(.08,.58,dot(n,v).abs()).oneMinus()
  const thin=rim.mul(smoothstep(.58,.98,shell)).mul(smoothstep(-.38,.52,nl).oneMinus())
  const scatter=base.max(0).sqrt().mul(vec3(.39,.61,.22))
    .mul(path).mul(thin).mul(stage.optics.dusk.mul(.35).add(.82))
  return {penetration,wrap,scatter}
}

function skyLeaf(sky,base,shell){
  // Absorption on a single pass through the leaf.
  const tint=base.max(0).sqrt().mul(vec3(1.13,1.27,.55))
  return sky.mul(tint).mul(shell.pow2().mul(.178).add(.024))
}

// Preserve the cuticle highlight and roll off only the brightest glints.
function shoulder(light){
  const peak=light.r.max(light.g).max(light.b)
  return light.mul(peak.sub(1.02).max(0).mul(.68).add(1).reciprocal())
}

export class PlantLight extends T.PhysicalLightingModel {
  finish(builder){
    super.finish(builder)
    const light=builder.context.outgoingLight
    light.assign(shoulder(light))
  }
}

// Preserve the shadow map, cloud attenuation, probe GI, lamps and GGX.
class LeafLight extends PlantLight {
  sunlit(lit,nl,l){
    return nl.greaterThan(-.31).or(translucent(this.stage.optics,normalView,positionViewDirection,l))
  }
  direct(data,builder){
    const {lightNode,lightDirection:l,lightColor,reflectedLight}=data
    const {stage,shell}=this
    if(lightNode.light!==stage.sun)return super.direct(data,builder)
    // CloudLight.getShadow already multiplies lightColor by clouds.light.
    const n=normalView,v=positionViewDirection,nl=dot(n,l)
    const {penetration,wrap,scatter}=solarLeaf(stage,n,v,l,nl,shell,diffuseColor.rgb)
    const beam=lightColor.mul(penetration)
    super.direct({...data,lightColor:beam},builder)
    reflectedLight.directDiffuse.addAssign(diffuseColor.rgb.mul(wrap).mul(beam)
      .add(scatter.mul(lightColor)).div(Math.PI))

    // Broad grazing reflection from the wax layer. Suppress unresolved
    // changes of normal before they can turn into isolated hot pixels.
    const grazing=dot(n,v).abs().clamp().oneMinus().pow2().pow2()
    const resolved=fwidth(n).length().mul(2.4).add(1).reciprocal()
    const sheen=grazing.mul(resolved).mul(nl.clamp()).mul(stage.optics.wetness.mul(.027).add(.036))
    reflectedLight.directSpecular.addAssign(beam.mul(sheen))
  }
  indirect(builder){
    const {skylight:{sky},optics}=this.stage
    super.indirect(builder)
    const light=skyLeaf(sky,diffuseColor.rgb,this.shell).mul(optics.night.mul(-.69).add(1))
    const {reflectedLight,ambientOcclusion}=builder.context
    reflectedLight.indirectDiffuse.addAssign(light.mul(ambientOcclusion))
    const n=normalView,up=dot(n,cameraViewMatrix.mul(vec4(0,1,0,0)).xyz)
    reflectedLight.indirectSpecular.addAssign(waxSky(sky,n,positionViewDirection,this.shell,up,optics.wetness)
      .mul(ambientOcclusion))
  }
}

// Keep most shoot-level variation in brightness and blue. The survey
// and the nursery already vary the red/green balance independently.
export const standPigments={
  base:[1,1,1.03],grove:[.042,0,-.116],shoot:[.096,.082,-.149],
  groveAxis:[.051,-.027],shootAxis:[3.19,1.34]
}

// Broad swathes of olive and silver foliage, with individual dry leaders.
// Evaluate once per vertex at the surveyed root, independent of wind/LOD.
export function standTint(root){
  const {base,grove,shoot,groveAxis,shootAxis}=standPigments
  const stand=dot(root,vec2(...groveAxis)).sin()
  const tree=dot(root,vec2(...shootAxis)).cos()
  return vec3(...base).add(stand.mul(vec3(...grove))).add(tree.mul(vec3(...shoot)))
}

export function shadeLeaves(stage,mat,shell=attribute('leafShell','float'),wax=0,tree=false){
  // DoubleSide normally flips the shading normal. The envelope instead
  // points out of the volume on *both* faces, including normal-mapped shoots.
  mat.normalNode=mat.normalMap?materialNormal.mul(faceDirection):normalViewGeometry
  mat.aoNode=crownDepth(smoothstep(.13,1,shell).mul(.61).add(.39))
  const fleck=diffuseColor.g.mul(3.1).clamp()
  const aa=fwidth(normalViewGeometry).length().mul(.36).min(.2)
  mat.roughnessNode=float(.94).sub(fleck.mul(.13)).sub(shell.mul(tree?.255:.115))
    .sub(wax).sub(stage.optics.wetness.mul(.17)).add(aa).clamp(tree?.32:.48,.98)
  mat.setupLightingModel=()=>{
    const model=new LeafLight()
    model.stage=stage;model.shell=shell
    return model
  }
  const color=mat.colorNode??texture(mat.map).bias(-.46).mul(vec4(mat.color,1))
  // The shadow override multiplies map.a and colorNode.a together. Keep
  // the biased sample as the sole source of alpha for both passes.
  mat.map=null
  const pigment=tree?color.rgb.mul(standTint(attribute('plantRange','vec4').xy).toVarying()):color.rgb
  mat.colorNode=vec4(pigment.mul(stage.optics.wetness.mul(-.19).add(1)),color.a)
  return mat
}

// The directional light uses the full solar radiance. Skylight.sun has
// already integrated the solar altitude for its ground bounce estimate.
export function canopyLight(stage,n,ao,leaf){
  return Fn(()=>{
    const {sunDir:l,atmosphere,wetness}=stage.optics
    const {sky,sun}=stage.skylight
    const delta=cameraPosition.sub(positionWorld),view=delta.normalize()
    const aperture=stage.skylight.at(positionWorld).toVarying()
    const sunward=aperture.r.add(dot(aperture.gb.sub(128/255),l.xz).mul(1.7)).sub(aperture.a.mul(.19))
    const open=smoothstep(.22,.91,sunward).mul(.66).add(.34)
    const incident=sun.mul(atmosphere.clouds.light).mul(open).div(l.y.mul(.62).add(.38).max(.38))
    const nl=dot(n,l)
    const shell=ao.sub(.44).div(.56).clamp()
    const base=diffuseColor.rgb.mul(wetness.mul(leaf.mul(.13).sub(.32)).add(1))
    const {penetration,wrap,scatter}=solarLeaf(stage,n,view,l,nl,shell,base)
    const lambert=nl.clamp()
    const direct=mix(lambert,lambert.add(wrap).mul(penetration),leaf)
    const beam=base.mul(direct).add(scatter.mul(leaf)).mul(incident).div(Math.PI)
    // Low-frequency hemisphere and environmental return. The probe already
    // includes neighbouring crowns, façades and the slope of the coteau.
    const diffuse=stage.skyIBL.diffuse(n)
    const through=skyLeaf(sky,base,shell).mul(leaf).mul(stage.optics.night.mul(-.69).add(1))
    const indirect=diffuse.mul(base).add(through)
    // Let the existing valley fog provide the air colour. Relax local
    // probe contrast only once individual branch shadows go subpixel.
    const ridge=smoothstep(230,980,delta.length()).mul(.29)
    const visibility=mix(aperture.x.mul(.68).add(.32),.84,ridge).mul(mix(ao,crownDepth(ao),leaf))
    const wax=waxSky(sky,n,view,shell,n.y,wetness).mul(leaf)
    return shoulder(beam.add(indirect.add(wax).mul(visibility)))
  })()
}
