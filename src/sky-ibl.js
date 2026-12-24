import {SKY} from './frame-budget.js'
import {StorageTexture,StorageBufferAttribute,HalfFloatType,LinearFilter,Vector3} from 'three/webgpu'
import {Fn,If,Loop,Return,wgslFn,globalId,localId,workgroupId,invocationLocalIndex,
  workgroupArray,workgroupBarrier,storage,texture,textureLoad,textureStore,uniform,uniformArray,
  float,vec2,vec3,vec4,ivec2,dot,cross,mix,smoothstep} from 'three/tsl'

// World-space octahedron, Y up. Keep a real one-texel gutter on EVERY
// level so a bilinear footprint crossing an edge sees the opposite fold.
// The tail retains angular resolution even for a very broad reflection.
const size=192,levels=8,tail=size/16
export const skyLevels=[0,12,24,48,80,96,112,128,144].map((samples,i)=>{
  const width=Math.max(size>>i,tail)
  const top=2*(size-width)+2*i+Math.max(0,i-4)*tail
  return {width,top,roughness:i/levels,samples}
})
const extent=[size+2,skyLevels.at(-1).top+tail+2]

const octVector=wgslFn(`
fn skyOctVector(pixel: vec2f, width: f32) -> vec3f {
  // Reflect whole texel centres before dividing. Rounding on the fold
  // could otherwise put two copies of a horizon texel on opposite sides.
  var p=pixel*2.+1.-width;
  if (abs(p.x)>width) { p=vec2f(2.*width*sign(p.x)-p.x,-p.y); }
  if (abs(p.y)>width) { p=vec2f(-p.x,2.*width*sign(p.y)-p.y); }
  let h=width-abs(p.x)-abs(p.y);
  p-=sign(p)*max(-h,0.);
  return vec3f(p.x,h,p.y)/width;
}`)
const octUV=wgslFn(`
fn skyOctUV(d: vec3f) -> vec2f {
  let p=d.xz/max(dot(abs(d),vec3f(1.)),1e-8);
  let lower=(1.-abs(p.yx))*select(vec2f(-1),vec2f(1),p>=vec2f(0));
  return .5+.5*select(p,lower,d.y<0.);
}`)

function target(height,name){
  const t=new StorageTexture(extent[0],height)
  t.generateMipmaps=false
  t.name=name
  t.type=HalfFloatType
  t.minFilter=t.magFilter=LinearFilter
  return t
}

// The atlas stores exposed scene radiance. Bound the solar aureole before
// any convolution so all normalized GGX averages inherit the same ceiling.
// Chrome, clearcoat and water keep the full highlight. Masonry and the SH
// irradiance stay on the tighter bound, where a few hot texels could only
// alias the sparse quadrature and lift every shaded wall.
export const SPECULAR_PEAK=4.2,DIFFUSE_PEAK=1.08,OPEN_SHADE=.62
export const lobePeak=roughness=>{
  const t=Math.max(0,Math.min((roughness-.125)/.5,1))
  return SPECULAR_PEAK+(DIFFUSE_PEAK-SPECULAR_PEAK)*t*t*(3-2*t)
}
function limit(rgb,ceiling){
  const room=float(ceiling).sub(.74)
  const peak=rgb.r.max(rgb.g).max(rgb.b).max(.74)
  const x=peak.sub(.74)
  return rgb.mul(x.mul(room).div(x.add(room)).add(.74).div(peak))
}

// Clear daylight, zero under cloud and at night, about half at golden hour.
const openAir=({dusk,night,overcast})=>overcast.max(night).max(dusk.mul(.55)).clamp().oneMinus()

// Open shade is lit by blue sky, so it stays cooler than the sunlit stone
// beside it. Only the vertical gradient, which singles out floors that face
// the zenith, gives up part of its dye, or dull asphalt would turn navy.
// Linear, so it applies to the SH coefficients one by one.
export const SHADE_DYE=.1,ZENITH_DYE=.42
function openShade(rgb,amount){
  return mix(rgb,vec3(.98,1,1.03).mul(dot(rgb,vec3(.2126,.7152,.0722))),amount)
}

// Keep contrast in the narrow reflected lobe. The ungraded source still
// feeds SH and the broad roughness bands, especially on cloth and masonry.
function gloss(stage,rgb,d,roughness){
  const {night,overcast,dusk}=stage.optics
  const upper=smoothstep(-.02,.16,d.y)
  const weight=smoothstep(.095,.49,roughness).oneMinus().mul(upper)
  const luma=dot(rgb,vec3(.2126,.7152,.0722))
  const breaks=luma.sub(.42).mul(1.82).add(.46).clamp(.065,1.45)
  const silver=mix(vec3(breaks),rgb,night)
  const moon=rgb.sub(.066).mul(vec3(1.86,1.85,1.9)).add(vec3(.103,.111,.134))
  const cobalt=vec3(.012,.036,.105).mul(dusk).mul(smoothstep(.09,.48,d.y))
  const clear=mix(rgb.add(cobalt),moon.max(.008),night).min(mix(float(SPECULAR_PEAK),DIFFUSE_PEAK,night))
  const broad=openShade(rgb,openAir(stage.optics).mul(smoothstep(.2,.6,roughness)).mul(.25))
  return mix(broad,mix(clear,silver,overcast),weight)
}

function capture(stage,source,atlas,fill,beam){
  const {atmosphere:air,dusk,night,overcast,rain}=stage.optics
  return Fn(()=>{
    const p=globalId.xy
    If(p.x.max(p.y).greaterThanEqual(size+2),()=>{Return()})
    const d=octVector(vec2(p).sub(1),float(size)).normalize().toVar()
    const rgb=vec3(0).toVar()
    const clear=overcast.oneMinus()
    const golden=dusk.mul(clear)
    const bearing=dot(d.xz,air.celestial.sun.xz)
    const sunward=bearing.max(0).pow2()
    const ridge=d.y.abs().mul(-8).exp()
    If(d.y.greaterThan(-.045),()=>{
      // Match the dome in linear space, before display exposure or ACES.
      // Under a front, multiple scattering flattens the blue sky spectrum.
      const sky=air.capture(d).max(0).toVar()
      const silver=mix(sky,vec3(dot(sky,vec3(.2126,.7152,.0722))),overcast.mul(.46))
      // Broad multiple scattering keeps the shaded face of a white wall
      // on the colour script's diffuse scale after removing the hemisphere.
      const neutral=mix(vec3(.117,.178,.142),vec3(.143,.213,.269),overcast)
      const scattering=mix(neutral,vec3(.082,.198,.368),golden)
      const diffusion=scattering.mul(fill).mul(night.oneMinus()).add(vec3(.031,.053,.081).mul(night))
      const aureole=vec3(.53,.246,.048).mul(sunward).mul(d.y.mul(-3.3).exp())
      // Short wavelengths dominate the zenith and the hemisphere facing
      // away from the sun. Leave the low western aureole and ground warm.
      const opposite=vec3(-.075,.088,.29).mul(bearing.negate().max(0).pow2())
      const zenith=smoothstep(.14,.79,d.y)
      const high=vec3(-.034,.012,.134).mul(zenith).mul(sunward.oneMinus())
      const lunar=dot(d,air.celestial.moon).saturate().pow(14)
      const moon=vec3(-.005,.002,.033).mul(zenith.mul(.5).add(.5))
        .add(vec3(.031,.044,.081).mul(lunar)).mul(night).mul(clear)
      const exposure=mix(vec3(.85,.85,.77),vec3(.76,.83,.88),golden)
      rgb.assign(silver.mul(exposure).add(diffusion).add(aureole.add(opposite).add(high).mul(golden)).add(moon).max(0))
    })
    If(d.y.lessThan(0),()=>{
      // Open meadow at nadir grades into tuffeau and warm town walls
      // towards the skyline. Flux is incident on a diffuse reflector.
      const stone=smoothstep(-.86,-.04,d.y).mul(.52).add(.29)
      const albedo=mix(vec3(.132,.161,.064),vec3(.427,.342,.251),stone)
      const yard=albedo.mul(fill.mul(1.54).add(beam)).div(Math.PI)
        .add(vec3(.014,.028,.066).mul(overcast).mul(fill))
      const returnLight=vec3(.152,.065,.016).mul(golden).mul(sunward.mul(.76).add(.24))
      const amber=vec3(.048,.019,.005).mul(night).mul(rain.mul(.27).add(1))
      const town=returnLight.add(amber).add(vec3(.129,.143,.17).mul(fill))
      const ground=yard.add(town.mul(ridge)).add(vec3(.008,.012,.02).mul(night))
      rgb.assign(mix(ground,rgb,smoothstep(-.045,0,d.y)))
    })
    const bounded=vec4(limit(rgb,SPECULAR_PEAK),1).toVar()
    textureStore(source,p,bounded).toWriteOnly()
    textureStore(atlas,p,vec4(gloss(stage,bounded.rgb,d,float(0)),1)).toWriteOnly()
  })().compute([Math.ceil((size+2)/8),Math.ceil((size+2)/8),1],[8,8,1]).setName('Sky capture')
}

// Deterministic importance quadrature, built once. V=N, alpha=roughness².
// Invert the GGX half-vector CDF truncated to N.L>0, reflect -V about H
// and normalize the cosine weights. No rejection, trig or RNG in the loop.
export function ggxSamples(roughness,count){
  const a2=roughness**4,points=[]
  let total=0
  for(let i=0;i<count;i++){
    const u=(i+.5)/(count*(1+a2))
    const z=2*(1-u)/(1+(a2-1)*u)-1
    const radius=Math.sqrt(1-z*z),phi=i*2.399963229728653
    points.push([radius*Math.cos(phi),radius*Math.sin(phi),z,z])
    total+=z
  }
  for(const sample of points)sample[3]/=total
  return points
}

function prefilter(stage,source,atlas){
  // Pack all eight sizes into one dispatch. Each group owns an 8x8 tile
  // with a uniform loop length. No dependencies between roughness levels.
  const tiles=[],kernels=[],ranges=[],peaks=[]
  for(const {width,top,roughness,samples} of skyLevels.slice(1)){
    for(let y=0;y<width+2;y+=8)for(let x=0;x<width+2;x+=8)tiles.push(x,y,ranges.length/4,0)
    ranges.push(width,top,kernels.length/4,samples)
    kernels.push(...ggxSamples(roughness,samples).flat())
    peaks.push(lobePeak(roughness))
  }
  const table=(values,type='uvec4')=>{
    const data=type==='vec4'?new Float32Array(values):new Uint32Array(values)
    return storage(new StorageBufferAttribute(data,4),type,data.length/4).toReadOnly()
  }
  const index=table(tiles),bands=table(ranges),taps=table(kernels,'vec4')
  const ceilings=uniformArray(peaks,'float')
  const src=texture(source)
  return Fn(()=>{
    const tile=index.element(workgroupId.x)
    const band=bands.element(tile.z)
    const p=tile.xy.add(localId.xy)
    If(p.x.max(p.y).greaterThanEqual(band.x.add(2)),()=>{Return()})
    const n=octVector(vec2(p).sub(1),float(band.x)).normalize().toVar()
    // Continuous frame through the zenith, singular only at nadir (between texels).
    const slope=n.x.div(n.y.add(1).max(1e-7))
    const tangent=vec3(slope.mul(n.x).oneMinus(),n.x.negate(),slope.mul(n.z).negate())
    const bitangent=cross(n,tangent)
    const sum=vec3(0).toVar()
    const peak=ceilings.element(tile.z).toVar()
    Loop({start:band.z,end:band.z.add(band.w),type:'uint',condition:'<'},({i})=>{
      const tap=taps.element(i)
      const l=tangent.mul(tap.x).add(bitangent.mul(tap.y)).add(n.mul(tap.z))
      const at=octUV(l).mul(size).add(1).div(size+2)
      sum.addAssign(limit(src.sample(at).level(0).rgb,peak).mul(tap.w))
    })
    const filtered=gloss(stage,sum,n,float(tile.z.add(1)).div(levels))
    textureStore(atlas,ivec2(p.x,p.y.add(band.y)),vec4(filtered,1)).toWriteOnly()
  })().compute([tiles.length/4,1,1],[8,8,1]).setName('Sky GGX')
}

// Orthonormal real SH, using the same basis for projection and evaluation.
const Y=[.2820947918,.4886025119,.4886025119,.4886025119,1.0925484306,1.0925484306,
  .3153915653,1.0925484306,.5462742153]
function basis({x,y,z}){
  return [float(1),y,z,x,x.mul(y),y.mul(z),z.pow2().mul(3).sub(1),x.mul(z),x.pow2().sub(y.pow2())]
}

// Shared evaluation for the native environment and the street bounce.
// Pass the existing SH buffer elements by value. Do not bind a second
// buffer or give either lobe its own copy of the irradiance polynomial.
const skySH=wgslFn(`
fn skySH(n:vec3f,c0:vec3f,c1:vec3f,c2:vec3f,c3:vec3f,c4:vec3f,c5:vec3f,c6:vec3f,c7:vec3f,c8:vec3f)->vec3f{
  let light=c0*${Y[0]}+c1*n.y*${Y[1]*(2/3)}+c2*n.z*${Y[2]*(2/3)}+c3*n.x*${Y[3]*(2/3)}
    +c4*(n.x*n.y)*${Y[4]/4}+c5*(n.y*n.z)*${Y[5]/4}+c6*(n.z*n.z*3.-1.)*${Y[6]/4}
    +c7*(n.x*n.z)*${Y[7]/4}+c8*(n.x*n.x-n.y*n.y)*${Y[8]/4};
  return max(light,vec3f(0));
}`)

function reduce(values,write){
  const lane=invocationLocalIndex
  const bins=workgroupArray('vec4',64*values.length)
  const row=(i,offset=0)=>bins.element(lane.add(i*64+offset))
  values.forEach((value,i)=>row(i).assign(value))
  for(let stride=32;stride>0;stride>>=1){
    workgroupBarrier()
    If(lane.lessThan(stride),()=>{
      values.forEach((_,i)=>row(i).addAssign(row(i,stride)))
    })
  }
  If(lane.equal(0),()=>values.forEach((_,i)=>write(row(i),i)))
}

function project(stage,source,coefficients){
  const blocks=size/16,count=blocks*blocks
  const partials=new StorageBufferAttribute(count*9,4)
  const out=storage(partials,'vec4',count*9)
  const input=storage(partials,'vec4',count*9).toReadOnly()
  const sh=storage(coefficients,'vec4',9)
  const tiles=Fn(()=>{
    const sums=Y.map(()=>vec4(0).toVar())
    Loop(4,({i})=>{
      const p=ivec2(globalId.xy).mul(2).add(ivec2(i.mod(2),i.div(2)))
      const q=octVector(vec2(p),float(size))
      // Solid angle of the normalized octahedral projection. The common
      // 4/N² cancels in the normalization. Never integrate the gutters.
      const inv=q.length().reciprocal()
      const d=q.mul(inv)
      const radiance=limit(textureLoad(source,p.add(1)).rgb,DIFFUSE_PEAK)
      const v=vec4(radiance,1).mul(inv.pow3()).toVar()
      basis(d).forEach((b,k)=>sums[k].addAssign(vec4(v.rgb.mul(b).mul(Y[k]),v.a)))
    })
    const tile=workgroupId.x.add(workgroupId.y.mul(blocks))
    reduce(sums,(value,i)=>out.element(tile.add(i*count)).assign(value))
  })().compute([blocks,blocks,1],[8,8,1]).setName('Sky SH tiles')
  const finish=Fn(()=>{
    const k=workgroupId.x,lane=invocationLocalIndex
    // In clear air a wall facing away from the Sun sees far less sky than
    // the art directed dome carries. Hold open shade beyond two stops below
    // the key. Cloud, twilight and moonlight keep the whole irradiance.
    const clear=openAir(stage.optics)
    const sum=vec4(0).toVar()
    Loop({start:lane,end:count,type:'uint',condition:'<',update:64},({i})=>{
      sum.addAssign(input.element(k.mul(count).add(i)))
    })
    const dye=clear.mul(k.equal(1).select(ZENITH_DYE,SHADE_DYE))
    reduce([sum],v=>sh.element(k).assign(vec4(openShade(v.rgb,dye).mul(mix(4*Math.PI,4*Math.PI*OPEN_SHADE,clear)).div(v.a),0)))
  })().compute([9,1,1],[64,1,1]).setName('Sky SH integral')
  return [tiles,finish]
}

// A threshold is relative to the last completed probe, never the previous
// frame. Slow ephemeris and wind motion therefore cannot be lost to drift.
export class SkyCadence {
  sun=new Vector3()
  moon=new Vector3()
  due(stage,dt){
    const {daylight,overcast,rain,hour,dusk}=stage
    const {phase,flowTime,revision,cover}=stage.optics.atmosphere
    const freeze=dt===0
    const angle=freeze?0:.0016,weather=freeze?0:.004
    if(!stage.budget?.cut&&this.revision===revision&&
      this.sun.distanceToSquared(daylight.sun)<=angle*angle&&
      this.moon.distanceToSquared(daylight.moon)<=angle*angle&&
      Math.abs(overcast-this.overcast)<=weather&&Math.abs(rain-this.rain)<=weather&&
      Math.abs(hour-this.hour)<=weather&&Math.abs(dusk-this.dusk)<=weather&&
      Math.abs(cover.value-this.cover)<=weather&&Math.abs(phase.value-this.phase)<=(freeze?0:.08)&&
      Math.abs(flowTime-this.flowTime)<=(freeze?0:.16))return false
    // Only advance the capture baseline when the GPU will see the probe.
    if(stage.budget&&!stage.budget.claim(SKY))return false
    this.sun.copy(daylight.sun);this.moon.copy(daylight.moon)
    this.revision=revision
    this.overcast=overcast;this.rain=rain;this.hour=hour;this.dusk=dusk
    this.cover=cover.value;this.phase=phase.value;this.flowTime=flowTime
    return true
  }
}

export class SkyIBL {
  cadence=new SkyCadence()
  fill=uniform(0)
  beam=uniform(new Vector3())
  constructor(stage){
    this.stage=stage
    const source=target(size+2,'Touraine · sky radiance')
    const atlas=target(extent[1],'Touraine · GGX')
    const coefficients=new StorageBufferAttribute(9,4)
    this.passes=[capture(stage,source,atlas,this.fill,this.beam),
      prefilter(stage,source,atlas),...project(stage,source,coefficients)]
    this.passes.name='Sky IBL'
    const sh=storage(coefficients,'vec4',9).toReadOnly()
    // Cosine convolution divided by pi. Three multiplies the diffuse
    // environment by pi before applying the material's Lambert BRDF.
    const channels=Y.map((_,i)=>sh.element(i).rgb)
    this.diffuse=Fn(([n])=>skySH(n,...channels))
    const map=texture(atlas)
    this.specular=Fn(([direction,roughness])=>{
      const st=octUV(direction)
      const lod=roughness.clamp().mul(levels)
      const read=i=>{
        const w=i.min(4).negate().exp2().mul(size)
        const top=float(size).sub(w).add(i).mul(2).add(i.sub(4).max(0).mul(tail))
        const uv=st.mul(w).add(vec2(1,top.add(1))).div(vec2(...extent))
        return map.sample(uv).level(0).rgb
      }
      return mix(read(lod.floor()),read(lod.ceil()),lod.fract())
    })
    this.environment=Fn(builder=>{
      const lobe=builder.context.getTextureLevel(),ray=builder.context.getUV()
      return lobe.isConstNode?this.diffuse(ray):this.specular(ray,lobe)
    })()
    stage.optics.atmosphere.maps[0].addEventListener('dispose',()=>{
      for(const pass of this.passes)pass.dispose()
      source.dispose();atlas.dispose()
    })
  }
  update(dt){
    const {stage}=this
    if(!this.cadence.due(stage,dt))return
    const {sun,hemisphere,sunVector}=stage
    this.fill.value=hemisphere.intensity
    this.beam.value.set(sun.color.r,sun.color.g,sun.color.b)
      .multiplyScalar(sun.intensity*Math.max(0,sunVector.y)*.18)
    stage.renderer.compute(this.passes)
  }
}
