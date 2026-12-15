import * as T from 'three/webgpu'
import {Fn,attribute,cameraPosition,diffuseColor,dot,faceDirection,float,fwidth,materialNormal,mix,
  normalView,normalViewGeometry,positionViewDirection,positionWorld,
  renderGroup,smoothstep,texture,uniform,vec3,vec4} from 'three/tsl'

// Fit the light envelope once in nursery space. Instance normal matrices
// stretch it with the measured crown. Retain the small lobes in the authored
// normals, but never let a folded card invert a whole patch of the canopy.
export function canopyNormals(geometry,clipped=false){
  geometry.computeBoundingBox()
  const box=geometry.boundingBox,center=box.getCenter(new T.Vector3())
  const radii=box.getSize(new T.Vector3()).multiplyScalar(.5)
  const {position,normal}=geometry.attributes
  const shell=new Float32Array(position.count)
  const p=new T.Vector3(),n=new T.Vector3()
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).sub(center).divide(radii)
    if(clipped){
      // The hedge modules join end to end. Only bend their top shoulder,
      // never darken each module at the joint.
      p.x=0
      // Same 0.9 m nursery profile for core and shoots, independent of
      // the few longest twigs at either side of the bounding box.
      p.z=position.getZ(i)/.45
      p.y=Math.max(0,position.getY(i)-1.04)/.39
    }
    shell[i]=Math.min(1,p.length()*(clipped?1.14:1.04))
    p.y=p.y*(clipped?1.5:.83)+.39
    n.fromBufferAttribute(normal,i).multiplyScalar(clipped ? .13 : .24).add(p).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
  }
  geometry.setAttribute('leafShell',new T.BufferAttribute(shell,1))
  return geometry
}

// Forward scattering through the thinner, outer leaves. All directions must
// be in the same space (view for the light loop, world for the impostors).
function transmission(optics,n,v,l){
  const {sunDir,overcast,rain,night,dusk}=optics
  const clear=smoothstep(.02,.23,sunDir.y).mul(night.oneMinus())
    .mul(smoothstep(.18,.94,overcast).oneMinus()).mul(rain.mul(-.75).add(1))
  const path=dot(v,n.mul(.32).sub(l).normalize()).clamp().pow2().pow2()
  const rim=dot(n,v).abs().oneMinus().clamp().pow2()
  const leaf=mix(vec3(1.37,1.08,.41),vec3(2.18,1.03,.32),dusk)
  return leaf.mul(path).mul(rim.mul(.74).add(.39)).mul(clear)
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
  direct(data,builder){
    super.direct(data,builder)
    if(data.lightNode.light!==this.stage.sun)return
    const l=data.lightDirection,n=normalView
    const through=transmission(this.stage.optics,n,positionViewDirection,l)
    const wrap=dot(n,l).add(.28).div(1.28).clamp().sub(dot(n,l).clamp())
    const light=through.mul(.76).add(wrap).mul(this.tip).mul(data.lightColor)
    data.reflectedLight.directDiffuse.addAssign(diffuseColor.rgb.mul(light).div(Math.PI))
  }
}

// Preserve the shadow map, cloud attenuation, probe GI, lamps and GGX.
class LeafLight extends T.PhysicalLightingModel {
  direct(data,builder){
    const {lightNode,lightDirection:l,lightColor,reflectedLight}=data
    const {stage,shell}=this
    if(lightNode.light!==stage.sun)return super.direct(data,builder)
    // CloudLight.getShadow already multiplies lightColor by clouds.light.
    const n=normalView,v=positionViewDirection,nl=dot(n,l)
    const penetration=smoothstep(.15,.95,shell).mul(.78).add(.22)
    const rake=smoothstep(-.31,.61,nl).mul(.41).add(.59)
    const beam=lightColor.mul(penetration).mul(rake)
    super.direct({...data,lightColor:beam},builder)
    const wrap=nl.add(.31).div(1.31).clamp().sub(nl.clamp())
    const path=transmission(stage.optics,n,v,l)
    const thin=shell.pow2().mul(smoothstep(-.38,.66,nl).mul(-.61).add(1))
    const scatter=diffuseColor.rgb.max(0).sqrt().mul(vec3(.43,.51,.21))
      .mul(path).mul(thin).mul(stage.optics.dusk.mul(.32).add(.77))
    reflectedLight.directDiffuse.addAssign(diffuseColor.rgb.mul(wrap).mul(beam)
      .add(scatter.mul(lightColor)).div(Math.PI))

    // Broad grazing reflection from the wax layer. Suppress unresolved
    // changes of normal before they can turn into isolated hot pixels.
    const grazing=dot(n,v).abs().clamp().oneMinus().pow2().pow2()
    const resolved=fwidth(n).length().mul(2.4).add(1).reciprocal()
    const sheen=grazing.mul(resolved).mul(nl.clamp()).mul(stage.optics.wetness.mul(.021).add(.012))
    reflectedLight.directSpecular.addAssign(beam.mul(sheen))
  }
  indirect(builder){
    const sky=this.stage.skylight.sky
    super.indirect(builder)
    // A single trip through a leaf absorbs less than a reflected path.
    // Use the square root of the reflectance as its single-pass tint.
    const tint=diffuseColor.rgb.max(0).sqrt().mul(vec3(1.38,1.06,.68))
    const light=sky.mul(tint).mul(this.shell.mul(.105).add(.029))
    const {reflectedLight,ambientOcclusion}=builder.context
    reflectedLight.indirectDiffuse.addAssign(light.mul(ambientOcclusion))
  }
  finish(builder){
    super.finish(builder)
    const light=builder.context.outgoingLight
    // Hue-preserving shoulder below the optics bloom threshold (1.10).
    const peak=light.r.max(light.g).max(light.b)
    light.mulAssign(peak.sub(.82).max(0).mul(.94).add(1).reciprocal())
  }
}

export function shadeLeaves(stage,mat,shell=attribute('leafShell','float'),wax=0){
  // DoubleSide normally flips the shading normal. The envelope instead
  // points out of the volume on *both* faces, including normal-mapped shoots.
  mat.normalNode=mat.normalMap?materialNormal.mul(faceDirection):normalViewGeometry
  mat.aoNode=smoothstep(.13,1,shell).mul(.61).add(.39)
  const fleck=diffuseColor.g.mul(3.1).clamp()
  const aa=fwidth(normalViewGeometry).length().mul(.36).min(.2)
  mat.roughnessNode=float(.94).sub(fleck.mul(.13)).sub(shell.mul(.115))
    .sub(wax).sub(stage.optics.wetness.mul(.17)).add(aa).clamp(.48,.98)
  mat.setupLightingModel=()=>{
    const model=new LeafLight()
    model.stage=stage;model.shell=shell
    return model
  }
  const color=mat.colorNode??texture(mat.map).bias(-.46).mul(vec4(mat.color,1))
  // The shadow override multiplies map.a and colorNode.a together. Keep
  // the biased sample as the sole source of alpha for both passes.
  mat.map=null
  mat.colorNode=vec4(color.rgb.mul(stage.optics.wetness.mul(-.19).add(1)),color.a)
  return mat
}

// The atlas contains twig-scale occlusion and baked tuft contrast. Compress
// its highlights before relighting in linear space. Leave all aerial
// perspective to NodeMaterial.setupOutput and the scene's valleyFog.
export function canopyImpostor(stage,map,right,brush=false){
  const mat=new T.NodeMaterial()
  Object.assign(mat,{map,side:T.DoubleSide,vertexColors:true,alphaToCoverage:true,alphaTest:brush ? .30 : .315})
  const ground=uniform(new T.Vector3()).setGroup(renderGroup).onRenderUpdate((_,u)=>{
    const h=stage.hemisphere
    u.value.set(h.groundColor.r,h.groundColor.g,h.groundColor.b).multiplyScalar(h.intensity)
  })
  mat.colorNode=Fn(()=>{
    const {sunDir:l,atmosphere}=stage.optics
    const view=cameraPosition.sub(positionWorld).normalize()
    const q=attribute('crownCoord','vec2')
    const axis=right.toVarying()
    const facing=vec3(axis.y.negate(),0,axis.x)
    const y=brush?q.y:q.y.sub(.16).mul(1.23)
    const z=float(1).sub(q.x.pow2().add(y.pow2())).max(.025).sqrt()
    const atlas=texture(map).bias(-.72)
    const pigment=dot(atlas.rgb,vec3(.24,.68,.08))
    const pocket=smoothstep(.058,.326,pigment)
    // Interlock smaller tufts with the large ellipsoid in billboard space.
    // The local atlas pattern follows the crown through camera rotations.
    const a=q.x.mul(12).add(y.mul(5)).add(pigment.mul(9))
    const b=y.mul(16).sub(q.x.mul(7)).add(a.sin())
    const relief=fwidth(q).length().mul(-3).add(1).clamp()
    const dx=a.sin().add(b.mul(1.72).cos().mul(.47)).mul(relief).mul(.42).add(q.x)
    const dy=b.sin().mul(.43).add(pocket.sub(.5).mul(.61)).mul(relief).add(y)
    const n=vec3(axis.x.mul(dx),dy,axis.y.mul(dx)).add(facing.mul(z)).normalize()
    const sky=n.y.mul(.5).add(.5)
    const exposure=smoothstep(-.96,.79,q.y).mul(.51).add(.49)
      .mul(z.mul(-.18).add(1)).mul(pocket.mul(.55).add(.45))
    // The survey probes include neighbouring crowns, buildings and slope.
    // Interpolate across the quad so this costs two lookups per corner.
    const field=stage.skylight.at(positionWorld)
    const open=field.r.add(dot(field.gb.sub(128/255),l.xz).mul(1.42)).clamp().toVarying()
    const bounce=mix(ground.mul(.73),stage.skylight.sky.mul(1.06),sky)
    const direct=dot(n,l).add(.16).div(1.16).clamp()
    const scattering=transmission(stage.optics,n,view,l)
    const beam=stage.skylight.sun.mul(atmosphere.clouds.light).mul(smoothstep(.22,.91,open).mul(.69).add(.31))
    const light=bounce.add(beam.mul(scattering.mul(.8).add(direct))).mul(exposure).div(Math.PI)
    const base=atlas.rgb.mul(vec3(.78,.9,.86)).div(atlas.g.mul(.68).add(.89))
      .mul(stage.optics.wetness.mul(-.19).add(1))
    const through=stage.skylight.sky.mul(base.sqrt()).mul(vec3(1.28,1.06,.68)).mul(brush ? .18 : .051)
    return vec4(base.mul(light).add(through.mul(exposure)),atlas.a)
  })()
  return mat
}
