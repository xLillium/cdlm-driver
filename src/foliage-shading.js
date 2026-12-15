import * as T from 'three/webgpu'
import {Fn,attribute,cameraPosition,diffuseColor,dot,faceDirection,float,materialNormal,mix,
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

// Preserve the renderer's shadow map, cloud attenuation, probe GI, lamps
// and GGX. Add only the difference from ordinary clamped Lambert diffuse.
const thinLeaf=Base=>class extends Base {
  direct(data,builder){
    const {lightNode,lightDirection:l,lightColor,reflectedLight}=data
    const {stage,shell}=this
    if(lightNode.light!==stage.sun)return super.direct(data,builder)
    // CloudLight.getShadow already multiplies lightColor by clouds.light.
    const beam=lightColor.mul(shell.mul(.58).add(.42))
    super.direct({...data,lightColor:beam},builder)
    const nl=dot(normalView,l)
    const wrap=nl.add(.44).div(1.44).clamp().sub(nl.clamp())
    const scatter=transmission(stage.optics,normalView,positionViewDirection,l)
    const extra=scatter.mul(shell).add(wrap)
    reflectedLight.directDiffuse.addAssign(diffuseColor.rgb.mul(beam).mul(extra).div(Math.PI))
  }
  indirect(builder){
    const sky=this.stage.skylight.sky
    super.indirect(builder)
    // A single trip through a leaf absorbs less than a reflected path.
    // Use the square root of the reflectance as its single-pass tint.
    const tint=diffuseColor.rgb.max(0).sqrt().mul(vec3(1.38,1.06,.68))
    const light=sky.mul(tint).mul(this.shell.mul(.108).add(.044))
    const {reflectedLight,ambientOcclusion}=builder.context
    reflectedLight.indirectDiffuse.addAssign(light.mul(ambientOcclusion))
  }
}
const LeafLight=thinLeaf(T.PhysicalLightingModel),BladeLight=thinLeaf(T.PhongLightingModel)

export function shadeLeaves(stage,mat,shell=attribute('leafShell','float')){
  // DoubleSide normally flips the shading normal. The envelope instead
  // points out of the volume on *both* faces, including normal-mapped shoots.
  mat.normalNode=mat.normalMap?materialNormal.mul(faceDirection):normalViewGeometry
  mat.aoNode=shell.mul(.48).add(.52)
  if(mat.isMeshStandardNodeMaterial){
    const fleck=diffuseColor.g.mul(2.8).clamp()
    mat.roughnessNode=float(.95).sub(fleck.mul(.16)).sub(stage.optics.wetness.mul(.14))
  }
  mat.setupLightingModel=()=>{
    const model=mat.isMeshStandardNodeMaterial?new LeafLight():new BladeLight(false)
    model.stage=stage;model.shell=shell
    return model
  }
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
    const n=vec3(axis.x.mul(q.x),y,axis.y.mul(q.x)).add(facing.mul(z)).normalize()
    const sky=n.y.mul(.5).add(.5)
    const exposure=smoothstep(-.96,.79,q.y).mul(.44).add(.56).mul(z.mul(-.2).add(1))
    // The survey probes include neighbouring crowns, buildings and slope.
    // Interpolate across the quad so this costs two lookups per corner.
    const field=stage.skylight.at(positionWorld)
    const open=field.r.add(dot(field.gb.sub(128/255),l.xz).mul(1.42)).clamp().toVarying()
    const bounce=mix(ground.mul(.88),stage.skylight.sky.mul(1.21),sky)
    const direct=dot(n,l).add(.31).div(1.31).clamp()
    const scattering=transmission(stage.optics,n,view,l)
    const beam=stage.skylight.sun.mul(atmosphere.clouds.light).mul(smoothstep(.22,.91,open).mul(.69).add(.31))
    const light=bounce.add(beam.mul(scattering.mul(.8).add(direct))).mul(exposure).div(Math.PI)
    const atlas=texture(map).bias(-.63)
    const base=atlas.rgb.mul(1.09).div(atlas.g.mul(.65).add(.89))
    const through=stage.skylight.sky.mul(base.sqrt()).mul(vec3(1.38,1.06,.68)).mul(brush ? .17 : .061)
    return vec4(base.mul(light).add(through.mul(exposure)),atlas.a)
  })()
  return mat
}
