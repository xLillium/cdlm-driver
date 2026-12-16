import * as T from 'three/webgpu'
import {Fn,If,uniform,varying,vec2,vec3,vec4,dot,attribute,uv,screenUV,
  sin,cos,texture,mix,smoothstep,positionGeometry,positionView,cameraWorldMatrix,
  cameraNear,cameraFar,perspectiveDepthToViewZ,logarithmicDepthToViewZ} from 'three/tsl'
import {random,clamp,smooth,mix as lerp} from './math.js'
import {STREET_LAYER} from './survey.js'
import {Spray} from './spray.js'
import {TyrePlumes,maxPuffs} from './tyre-plumes.js'
import {plumeAtlas,plumeMaterial,resolvePlumes} from './vfx-craft.js'

// Original flow and opacity tile. Low frequencies roll out of each wheel
// arch, while the finer band breaks the thinning edge into spray.
function densityMap(){
  const size=192
  const pixels=new Uint8Array(size*size*2)
  const rnd=random(7301),grid=new Float32Array(128*128)
  for(let i=0;i<grid.length;i++)grid[i]=rnd()
  const at=(x,y)=>grid[(x&127)+128*(y&127)]
  function noise(x,y){
    const u=Math.floor(x),v=Math.floor(y),a=smooth(0,1,x-u),b=smooth(0,1,y-v)
    return lerp(lerp(at(u,v),at(u+1,v),a),lerp(at(u,v+1),at(u+1,v+1),a),b)
  }
  for(let i=0;i<size*size;i++){
    const u=(i%size+.5)/size,v=(Math.floor(i/size)+.5)/size
    const a=2*u-1,b=2*v-1
    const x=u*5+noise(v*3,u*7)*.79,y=v*5+noise(u*3,v*5)*.81
    let body=0,weight=.47
    for(let k=1;k<=32;k*=2){
      body+=noise(x*k,y*k)*weight
      weight*=.53
    }
    const edge=1-smooth(.39,.99,Math.hypot(a,b))
    const falloff=clamp(.65-(a*a+b*b)*.54+(body-.5)*1.48,0,1)*edge
    const spray=clamp(falloff*(.54+noise(x*32,y*18)*.94)+rnd()**14*edge*.54,0,1)
    pixels[2*i]=Math.round(255*falloff)
    pixels[2*i+1]=Math.round(255*spray)
  }
  const map=new T.DataTexture(pixels,size,size,T.RGFormat)
  map.name='Roues · brouillard'
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

function material(stage,map,depth,viewport){
  const mat=new T.MeshBasicNodeMaterial({name:'RIVE · sillages',transparent:true,
    depthTest:!depth,depthWrite:false,forceSinglePass:true,fog:false,
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor})
  if(stage.backend==='WebGPU')return plumeMaterial(mat,stage,map,depth,viewport)
  const point=attribute('mistCentre','vec4'),props=attribute('mistSpin','vec4')
  const {night,dusk,rain}=stage.optics
  const wet=stage.wetStreet
  const isWater=props.z.lessThan(.5),dust=props.z.greaterThan(1.5)
  mat.positionNode=Fn(()=>{
    const a=props.x
    const p=positionGeometry.xy.mul(point.w)
    const s=sin(a),c=cos(a)
    const rotated=vec2(p.x.mul(c).sub(p.y.mul(s)),p.x.mul(s).add(p.y.mul(c)))
    const size=isWater.select(vec2(1.38,1.12),vec2(1.21,1.14))
    return point.xyz.add(cameraWorldMatrix.mul(vec4(rotated.mul(size),0,0)).xyz)
  })()
  const tint=varying(Fn(()=>{
    const sky=mix(vec3(.64,.686,.739),vec3(.045,.064,.091),night)
      .add(vec3(.193,.028,-.076).mul(dusk)).mul(rain.mul(-.17).add(1))
    const incident=stage.lamps.at(point.xyz).w.min(2.4)
    const light=sky.add(vec3(.556,.366,.197).mul(incident))
      .add(stage.passing.scattering(point.xyz).mul(.89))
    const tail=point.xyz.sub(wet.tails.xyz)
    const dist=dot(tail,tail)
    const reflection=wet.gain.y.mul(.57).div(dist.mul(2.75).add(1))
    const glow=vec3(1,.044,.008).mul(reflection)
    const pigment=dust.select(vec3(.61,.437,.278),isWater.select(vec3(.94,.978,1),vec3(.785,.794,.82)))
    return vec4(light.mul(pigment).add(glow),props.y)
  })())
  const toZ=stage.renderer.logarithmicDepthBuffer?logarithmicDepthToViewZ:perspectiveDepthToViewZ
  mat.fragmentNode=Fn(()=>{
    const field=texture(map,uv())
    const density=isWater.select(field.g,field.r)
    const d=positionView.z.negate()
    const near=smoothstep(.72,2.4,d)
    const power=density.mul(tint.a).mul(near)
    if(!depth)return vec4(tint.rgb,power)
    // Resolve from the opaque scene in a separate target. Depth is
    // negative view Z after conversion on both backends. Fade over a
    // fraction of the puff's current radius at vehicle and road contact.
    const z=toZ(texture(depth,viewport.map(screenUV)).r,cameraNear,cameraFar)
    const clearance=positionView.z.sub(z)
    const soft=smoothstep(0,point.w.mul(.37).add(.062),clearance)
    return vec4(tint.rgb,power.mul(soft))
  })()
  return mat
}

export class Mist {
  pool=new TyrePlumes()
  scene=new T.Scene()
  clearColor=new T.Color()
  opacity=uniform(0)
  first=true
  constructor(stage){
    this.stage=stage
    // A manual layer exposure between simulation ticks must discard the
    // previous composite. Otherwise the soft wake bleeds into the next
    // exposure and the sharp spray sits on a different jitter phase.
    // Normal driving and the locked photographic lens keep their history.
    const opacity=this.opacity
    this.alpha={
      get value(){return opacity.value},
      set value(value){
        opacity.value=value
        if(!stage.optics.lens.active)stage.optics.taa?.reset()
      }
    }
    this.spray=new Spray(stage)
    const geometry=this.geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
    const channel=name=>{
      const data=new T.InstancedBufferAttribute(new Float32Array(maxPuffs*4),4)
      geometry.setAttribute(name,data)
      return data
    }
    this.points=channel('mistCentre')
    this.props=channel('mistSpin')
    geometry.instanceCount=1
    if(stage.backend==='WebGPU')this.wakes=channel('mistWake')
    this.channels=Object.values(geometry.attributes).filter(a=>a.isInstancedBufferAttribute)
    this.map=this.wakes?plumeAtlas(stage):densityMap()
    this.preview=this.create(material(stage,this.map,null))
    this.preview.visible=false
    this.preview.layers.set(STREET_LAYER)
    this.preview.renderOrder=3
    stage.scene.add(this.preview)
  }
  create(mat,geometry=this.geometry){
    const mesh=new T.Mesh(geometry,mat)
    mesh.name='RIVE · fumée et embruns'
    mesh.frustumCulled=false
    mesh.matrixAutoUpdate=false
    return mesh
  }
  connect(image,viewport){
    if(this.stage.optics.shutter)this.spray.connect(this.stage.optics.shutter)
    const target=this.target=new T.RenderTarget(4,4,{type:T.HalfFloatType,depthBuffer:false})
    target.texture.name='Roues · diffusion'
    this.cloud=this.create(material(this.stage,this.map,image.renderTarget.depthTexture,viewport))
    this.scene.add(this.cloud)
    this.hearths?.connect(this,image.renderTarget.depthTexture,viewport)
    const before=image.updateBefore.bind(image)
    // Submit after the multisample resolve and before the colour grade.
    // The soft particles read depth without attaching it to their target.
    image.updateBefore=frame=>{
      before(frame)
      this.render()
    }
  }
  update(dt,model,driver,traffic){
    const {stage,pool,points,props,geometry}=this
    pool.step(dt,driver,model.wheels,stage.wetness,traffic)
    const direct=stage.quality==='performance'||!stage.optics.fx
    this.preview.visible=pool.count>0&&direct
    const smoke=!direct&&this.hearths?.update(stage,model,driver)
    if(this.hearths?.mesh)this.hearths.mesh.visible=!!smoke
    if(this.cloud&&this.hearths)this.cloud.visible=pool.count>0
    this.opacity.value=(pool.count||smoke)&&!direct?1:0
    if(!dt&&this.quality===stage.quality)return
    this.quality=stage.quality
    this.spray.update(pool)
    if(!pool.count)return
    const wind=stage.shower.wind.value
    const count=geometry.instanceCount=pool.pack(points.array,props.array,wind.x,wind.y,this.wakes?.array)
    for(const a of this.channels){
      a.clearUpdateRanges()
      a.addUpdateRange(0,count*4)
      a.needsUpdate=true
    }
  }
  render(){
    const {stage,target}=this
    if(!this.first&&!this.opacity.value)return
    const {renderer,canvas,camera}=stage
    const scale=stage.quality==='ultra'?.77:.52
    target.setSize(Math.ceil(canvas.width*scale),Math.ceil(canvas.height*scale))
    const previous=renderer.getRenderTarget()
    const oldAlpha=renderer.getClearAlpha()
    renderer.getClearColor(this.clearColor)
    try{
      renderer.setRenderTarget(target)
      renderer.setClearColor(0,0)
      renderer.render(this.scene,camera)
      this.first=false
    }finally{
      renderer.setRenderTarget(previous)
      renderer.setClearColor(this.clearColor,oldAlpha)
    }
  }
  compose(base,at,z,depthAt){
    const output=base.toVar()
    If(this.opacity.greaterThan(.5),()=>{
      const p=this.wakes?resolvePlumes(this.target.texture,at,z,depthAt):texture(this.target.texture,at).level(0)
      output.assign(output.mul(p.a.oneMinus()).add(p.rgb))
    })
    return output
  }
  reset(){
    this.pool.reset()
    this.spray.reset()
    this.opacity.value=0
    this.preview.visible=false
  }
  dispose(){
    this.hearths?.dispose()
    this.spray.dispose()
    this.cloud?.material.dispose()
    this.preview.removeFromParent()
    this.preview.material.dispose()
    this.target?.dispose()
    this.geometry.dispose()
    this.map.dispose()
  }
}
