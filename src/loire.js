import {WATER} from './frame-budget.js'
import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'
import * as T from 'three/webgpu'
import {Fn,uniform,cameraPosition,cameraViewMatrix,texture,texture3DLevel,vec2,vec3,vec4,attribute,uv,float,fwidth,
  dot,cross,positionWorld,mix,output,smoothstep,pow,abs,dFdx,dFdy,step,refract,exp,diffuseColor} from 'three/tsl'
import {riverSand,riverUV} from './terrain.js'
import {compressed,tex} from './assets.js'
import {WaterView,channelBounds,reachStations} from './water-view.js'
import {PlanarImage} from './planar.js'
import {inlandCharts} from './inland-water.js'
import {highlight} from './artisan.js'
import {SKY_KNEE,SKY_PEAK} from './sky-craft.js'

export async function waterResources(){
  const [chop,banks,beds,drops]=await Promise.all([
    tex('clapot',false),tex('greves',false,false),tex('falun'),compressed('averses.bin',false,'textures/')
  ])
  const rings=new T.Data3DTexture(new Uint8Array(drops),192,192,32)
  rings.name='Ondes · averses'
  rings.format=T.RGFormat
  rings.minFilter=rings.magFilter=T.LinearFilter
  rings.wrapS=rings.wrapT=rings.wrapR=T.RepeatWrapping
  rings.needsUpdate=true
  chop.anisotropy=4
  return {chop,banks,beds,rings}
}

// Wind draws the Loire out in long bands. Zero is a glassy slick in the lee
// of the bank or over an upwelling, one is a breeze-ruffled reach. The two
// broad wave fields already resident supply the bands and their torn edges.
export const windLanes=(fetch,long)=>
  smoothstep(-.11,.15,fetch.b.mul(.9).add(fetch.r.mul(.42)).add(long.b.mul(.3)))

// Sky beyond the edge of the planar capture, and the wide lobe of a ruffled
// facet. The upper colour only shows where the water looks away from the
// horizon. Same scene-linear levels as the dome, before any lens response.
export function riverSky({dusk,night,overcast},up){
  const high=smoothstep(.03,.52,up)
  const clear=mix(vec3(.47,.66,.91),vec3(.2,.37,.72),high)
  const golden=mix(vec3(.81,.47,.29),vec3(.17,.19,.33),high)
  const cloud=mix(vec3(.31,.36,.415),vec3(.27,.23,.245),dusk)
  return mix(mix(mix(clear,golden,dusk),cloud,overcast),vec3(.011,.017,.029),night)
}

// Beer-Lambert column over the bars, per metre and linear RGB. Tannin and
// silt take the blue first, so ankle-deep water is amber over the sand. The
// suspended load returns olive, then teal, once the bed has gone.
export function riverColumn(thickness,depth,silt){
  const transmission=exp(vec3(-.87,-.75,-1.58).mul(thickness).mul(silt.mul(.24).add(1)))
  const shelf=mix(vec3(.076,.099,.052),vec3(.036,.071,.05),smoothstep(.16,.78,depth))
  const mineral=mix(shelf,vec3(.015,.045,.042),smoothstep(.62,2.3,depth))
  const water=mix(mineral,vec3(.162,.128,.067),smoothstep(.12,.95,silt).mul(smoothstep(.35,1.5,depth).mul(-.55).add(1)))
  return {transmission,water}
}

// The same little-endian centimetre grid as Skylight. Upload only the
// southern rows covered by greves, sharing RoadNetwork's CPU buffer.
function riverGround(net,p){
  const first=Math.max(0,Math.floor((-100-net.oz)/2))
  const rows=net.depth-first,width=net.width
  const cm=new Uint8Array(net.ground.buffer,net.ground.byteOffset+first*width*2,rows*width*2)
  const elevation=new T.DataTexture(cm,width,rows,T.RGFormat)
  elevation.name='Loire · lit'
  elevation.magFilter=elevation.minFilter=T.LinearFilter
  elevation.needsUpdate=true
  const uv=p.sub(vec2(net.ox-1,net.oz+first*2-1)).div(vec2(2*width,2*rows))
  return dot(texture(elevation,uv).level(0).rg,vec2(2.55,652.8))
}

function hydrography(net,banks,p,atlas){
  if(atlas){
    const profile=texture(atlas,uv()).level(0)
    const range=profile.g,velocity=profile.ba,stream=velocity.length().clamp()
    const measured=positionWorld.y.sub(profile.r).max(0)
    // Surface returns over ponds and the covered mill race do not
    // sound the bed. Infer a gently shelving section from their banks.
    const shelf=mix(smoothstep(0,7,range).mul(1.76),smoothstep(0,1.7,range).mul(.42),stream)
    const depth=measured.max(shelf.add(mix(.018,.052,stream))).min(4)
    const shore=smoothstep(.02,mix(3.2,.96,stream),range).oneMinus()
    return {depth,shore,range,velocity,stream,onRiver:float(0),shoal:float(0)}
  }
  const plane=p.x.mul(RIVER_SLOPE).add(RIVER_LEVEL)
  const onRiver=step(abs(positionWorld.y.sub(plane)),.135)
  const bars=texture(banks,riverUV(p)).rgb.mul(onRiver)
  const shore=bars.r.sqrt()
  const waterDepth=plane.sub(riverGround(net,p)).max(0)
  // alluvium.py flattens submerged returns at 38 cm beyond the littoral
  // shelf. Estimate optical depth ONLY off that shelf, using distance from
  // the bars and the mapped shoals. This is not a navigation sounding.
  const shelf=smoothstep(.32,.375,waterDepth).mul(smoothstep(.39,.46,waterDepth).oneMinus())
  const channel=shelf.mul(smoothstep(.14,.83,shore).oneMinus())
  const shoal=bars.b.mul(1.38).add(bars.g.mul(.73)).clamp()
  const inferred=channel.mul(shoal.mul(.89).oneMinus()).mul(2.65)
  const depth=mix(1.65,waterDepth.max(inferred),onRiver)
  return {onRiver,depth,shore,shoal}
}

function streamBed(stage,kit,q,shore){
  // The terrain's calcite fracture field supplies crown height, mineral
  // colour and slopes at two independent scales. No new terrain sampler.
  const stone=stage.mats.ground.sward.turf
  const grit=texture(stone,q.div(2.36)).depth(0)
  const cobble=texture(stone,vec2(q.x.add(q.y.mul(.54)),q.y.sub(q.x.mul(.54))).div(7.91)).depth(0)
  const sand=riverSand(kit.beds,q)
  const seam=smoothstep(.06,.44,cobble.b)
  const mineral=mix(vec3(.109,.103,.071),vec3(.53,.493,.355),cobble.a)
  const facet=dot(cobble.rg.sub(.5),vec2(.51,-.78)).add(cobble.b.mul(.57)).add(.62)
  const chips=grit.b.mul(.72).add(grit.a.mul(.55)).add(.34)
  const gravel=mix(sand.mul(.53),mineral.mul(facet),seam.mul(.84)).mul(chips)
  const moss=smoothstep(.44,.8,sand.g.add(shore.mul(.22)).sub(seam.mul(.14)))
  return mix(gravel,gravel.mul(vec3(.33,.63,.39)),moss)
}

// Chainages from RoadNetwork's pylon collars. In landmark_bridge.pile
// the downstream semicircle is centred 4.73 m left of the deck axis,
// radius 1.93 m, both scaled by 1.08 at the summer waterline.
function cutwater(deck,p,t,noise,braid){
  const {x,z,dx,dz,len}=deck
  const left=4.73*1.08
  const centres=[44.893,134.958,224.978,315.068].map(s=>
    vec2(x+(dx*s+dz*left)/len,z+(dz*s-dx*left)/len))
  // The wakes are much narrower than a span. Pick the nearest by
  // northing, then evaluate one spreading pair of shear layers.
  let centre=centres[0]
  for(const next of centres.slice(1)){
    centre=mix(centre,next,step(abs(p.y.sub(next.y)),abs(p.y.sub(centre.y))))
  }
  const along=centre.x.sub(p.x)
  const tail=smoothstep(-1.8,1.3,along).mul(smoothstep(5,43,along).oneMinus())
  const run=along.max(0)
  const offset=p.y.sub(centre.y).add(noise.mul(run.mul(.094).add(.64)))
  // The two flanks shed eddies in turn. Each roll swells the shear line as
  // it drifts downstream, then tears it into separate rafts of froth.
  const roll=run.mul(.58).sub(t.mul(1.24)).add(noise.mul(5.2)).sin().mul(offset.sign())
  const seam=abs(offset).sub(along.mul(.105).add(1.93*1.08)).add(roll.mul(run.min(14)).mul(.046))
  const raft=mix(1,smoothstep(-.7,.62,roll.add(braid.mul(2.1))),smoothstep(.8,10,run))
  return smoothstep(.08,run.mul(.038).add(.71),abs(seam)).oneMinus().mul(tail).mul(raft)
}

// Convert the distance-to-shore derivatives back to the world XZ plane.
// This follows curved island edges without fetching four adjacent texels.
function shoreNormal(p,range){
  const u=dFdx(p),v=dFdy(p)
  const g=vec2(v.y,u.y.negate()).mul(dFdx(range)).add(vec2(v.x.negate(),u.x).mul(dFdy(range)))
  const det=u.x.mul(v.y).sub(u.y.mul(v.x))
  return g.mul(det.sign()).div(g.length().max(.000001))
}

function currents(kit,hydro,p,t,distance,rain,deck){
  const {chop,rings}=kit
  const {depth,shore,onRiver}=hydro
  const range=hydro.range??shore.oneMinus().mul(27)
  const bank=shoreNormal(p,range)
  const fetch=texture(chop,vec2(p.x.add(p.y.mul(.34)),p.y).add(vec2(t.mul(2.1),t.mul(-.91)))
    .div(vec2(178,79))).rgb.sub(.5)
  const speed=smoothstep(.08,2.4,depth).mul(.84).add(.24).mul(onRiver.mul(.81).add(.19))
  const eddy=bank.x.mul(bank.y).mul(shore).add(fetch.b.mul(.45))
  const flow=hydro.velocity?hydro.velocity.mul(shore.mul(.64).sub(1)).mul(1.86)
    .add(bank.mul(shore).mul(fetch.b).mul(.61)):vec2(speed,eddy.mul(-.69)).mul(4.6)
  // Backtrace two phases of the velocity field. Each resets with zero
  // weight as the other crosses the origin. Preserve slope variance during
  // the crossfade rather than pumping the whole river twice per cycle.
  const phase=t.div(4.6).fract()
  const a=p.add(flow.mul(phase.sub(.5)))
  const b=p.add(flow.mul(phase.add(.5).fract().sub(.5)))
  const w=smoothstep(0,1,phase.mul(2).sub(1).abs())
  const energy=w.pow2().add(w.oneMinus().pow2()).inverseSqrt()
  const sample=(point)=>{
    const long=texture(chop,point.add(vec2(t.mul(.18),t.mul(-.47))).div(vec2(49,37))).rgb.sub(.5)
    const cross=vec2(point.x.add(point.y.mul(.63)),point.y.sub(point.x.mul(.63)))
    const short=texture(chop,cross.add(vec2(t.mul(-.29),t.mul(.66))).div(16.7)).rgb.sub(.5)
    return {long,short}
  }
  const first=sample(a),second=sample(b)
  const long=mix(first.long,second.long,w).mul(energy)
  const short=mix(first.short,second.short,w).mul(energy)
  const gust=hydro.velocity?smoothstep(-.21,.23,fetch.b):windLanes(fetch,long)
  const fine=smoothstep(19,96,distance).oneMinus()
  const alias=smoothstep(65,305,distance)
  const cap=texture(chop,p.add(vec2(t.mul(.72),t.mul(-.26))).div(hydro.velocity?4.12:3.07)).rgb.sub(.5)
  const impact=texture3DLevel(rings,vec3(p.mul(.582),t.mul(1.405)),0).rg.sub(.502)
  const wake=hydro.velocity?shore.mul(hydro.stream).mul(.19):cutwater(deck,p,t,short.b,long.b.add(short.g)).mul(onRiver).mul(smoothstep(.02,.24,depth))
  const force=(hydro.velocity?gust.mul(.83).add(.49):gust.mul(1.05).add(.24)).add(wake.mul(.59)).add(rain.mul(.44))
    .mul(onRiver.mul(.51).add(.49)).mul(shore.mul(-.43).add(1))
  const crossSlope=vec2(short.r.sub(short.g.mul(.63)),short.g.add(short.r.mul(.63)))
  const waves=long.rg.mul(.323).add(crossSlope.mul(.189)).add(cap.rg.mul(fine).mul(hydro.velocity?.138:.157))
    .add(fetch.rg.mul(alias.mul(.142).add(.129)))
  let phaseShore=range.mul(hydro.velocity?18:3.67).add(t.mul(2.83)).add(long.b.mul(6.7)).add(short.b.mul(2.1))
  // Shear the bank wave with the two advected scales of the stream.
  // Still ponds have zero flow. The Loire builds neither of these nodes.
  let breakup
  if(hydro.velocity){
    const shear=long.g.mul(6.9).add(short.r.mul(4.4)).add(cap.b.mul(1.71))
    phaseShore=phaseShore.add(shear.mul(hydro.stream))
    const pockets=short.b.sub(cap.r.mul(.68)).add(long.r.mul(.83))
    breakup=smoothstep(-.24,.23,pockets).mul(hydro.stream)
  }
  const shallows=smoothstep(.04,.18,depth).mul(smoothstep(.24,.74,depth).oneMinus()).mul(shore)
  const lap=phaseShore.sin().mul(shallows).mul(hydro.velocity?.057:.028).mul(alias.oneMinus())
  const slope=waves.mul(hydro.velocity?force.mul(1.37):force).mul(alias.mul(-.38).add(1)).add(bank.mul(lap))
    .add(impact.mul(rain).mul(.37).mul(fine))
  const filaments=cap.g.add(short.r.mul(.67)).add(cap.b.mul(.52))
  const lace=smoothstep(.13,.41,filaments.add(short.b.mul(.65)).add(long.b.mul(.34)))
  let crest=smoothstep(.67,1,phaseShore.cos().add(short.g.mul(.67)))
  if(hydro.velocity)crest=crest.mul(breakup.mul(-.87).add(1))
  const bubbles=smoothstep(.035,.31,long.b.add(short.g).sub(cap.r.mul(.56)))
  let foam=crest.mul(shallows).mul(lace).mul(hydro.velocity?.47:.23)
    .add(wake.mul(bubbles.mul(.21).add(lace.mul(.51)))).mul(alias.oneMinus())
  if(hydro.velocity)foam=foam.mul(breakup.mul(-.53).add(1))
  return {slope,foam,gust,alias,wake,cap,short,breakup}
}

const schlick=cosine=>pow(cosine.clamp().oneMinus(),5).mul(.98).add(.02)

// Sparkles stay linear over a wider range than the dome, to clear the bloom
// threshold with contrast between one facet and the next.
export const GLINT_KNEE=1.6

// The light loop supplies stage.sun.color * intensity, multiplied once
// by the deck shadow and atmosphere.clouds.light (CloudLight.getShadow).
// Separate the focused beam from diffuse skylight so shade never glows.
class RiverLight extends T.LightingModel {
  constructor(stage,beam,glitter,access){
    super()
    Object.assign(this,{stage,beam,glitter,access})
  }
  direct({lightNode,lightColor,reflectedLight}){
    if(lightNode.light!==this.stage.sun)return
    reflectedLight.directDiffuse.addAssign(lightColor.mul(this.beam))
    // Bound the finished radiance, not the lobe. The key arrives at several
    // times the level of a lit wall, and a facet should end where the sky does.
    reflectedLight.directSpecular.addAssign(highlight(lightColor.mul(this.glitter),GLINT_KNEE,SKY_PEAK))
  }
  indirect(builder){
    const {irradiance,reflectedLight}=builder.context
    reflectedLight.indirectDiffuse.addAssign(irradiance.mul(diffuseColor.rgb).mul(this.access).div(Math.PI))
  }
}

const forward=new T.Vector3()
const normal=new T.Vector3(-RIVER_SLOPE,1,0).normalize()
const Y=new T.Vector3(0,1,0)
const planeOffset=-RIVER_LEVEL*normal.y

export class Loire {
  constructor(stage,net,kit){
    this.stage=stage;this.net=net
    this.image=new PlanarImage(stage,'Loire · reflet')
    this.time=uniform(0)
    this.level=uniform(new T.Vector2(RIVER_LEVEL,RIVER_SLOPE))
    this.kit=kit
    this.material=this.surface()
    this.stations=this.samples()
    this.view=new WaterView(net,stage.backend==='WebGPU')
    this.lastWeather=-3
  }
  samples(){
    const net=this.net
    const list=[]
    // Sample the hydrographic envelope in 28 m cells. An approach on the
    // bank can see the river even if there is dry land beneath the camera.
    for(let j=0;j<net.depth;j+=14)for(let i=0;i<net.width;i+=14){
      if(net.water[i+j*net.width]!==1)continue
      const x=net.ox+i*2,z=net.oz+j*2
      list.push({x,z,h:RIVER_LEVEL,d:238,r:24,main:true})
    }
    for(const row of net.map.waters){
      if(row.name==='La Loire')continue
      if(row.openChannel){
        // A 300 m bank can be just around the corner but hidden. Use
        // small, overlapping clusters with their own exact water bounds.
        const boxes=channelBounds(row)
        const area=new T.Box3()
        for(const line of row.openChannel){
          for(let i=1;i<line.length;i++){
            const [a,b]=line[i-1],[u,v]=line[i]
            const count=Math.ceil(Math.hypot(u-a,v-b)/8)
            for(let j=0;j<count;j++){
              const x=a+(u-a)*(j+.5)/count,z=b+(v-b)*(j+.5)/count
              area.min.set(x-6,row.h-1,z-6)
              area.max.set(x+6,row.h+1,z+6)
              const bounds=boxes.filter(box=>area.intersectsBox(box)).map(box=>box.clone().intersect(area))
              if(bounds.length)list.push({x,z,h:row.h,d:17,r:9,bounds})
            }
          }
        }
        continue
      }
      const bounds=row.name==='La Roumer'?channelBounds(row):null
      for(const [x,z] of row.outer)list.push({x,z,h:row.h,d:bounds?14:81,r:9,bounds})
    }
    return list
  }
  inlandSurvey(){
    const {stage,net}=this
    const {atlas,tiles}=inlandCharts(net,stage.batches)
    this.inland=this.surface(atlas)
    for(const {obj,row,part} of tiles){
      obj.material=this.inland
      if(!row)this.stations.push(...reachStations(net,part))
    }
    // Only the sculpted bank carries this blue control value. Keep the
    // seepage below the capillary rise, even on adjacent high soil.
    const ground=stage.mats.ground,p=positionWorld
    const bank=smoothstep(.62,.95,attribute('color','vec4').b)
    const cut=p.x.greaterThan(-302).and(p.x.lessThan(-8)).and(p.z.greaterThan(-99)).and(p.z.lessThan(-26))
    const rise=p.y.sub(net.map.channelLevel)
    const film=cut.select(bank.mul(smoothstep(.018,.215,rise).oneMinus()),0)
    ground.colorNode=ground.colorNode.mul(mix(vec3(1),vec3(.39,.55,.44),film))
    ground.roughnessNode=mix(ground.roughnessNode,.32,film)
  }
  surface(atlas=null){
    const {stage,kit,image,time:t,level}=this
    const {rain,overcast,dusk,night,sunDir:sun}=stage.optics
    // Keep opaque depth writes and a single draw. Blend only the contact
    // film over the actual lit sand, without a scene colour copy or SSR.
    const surface=new T.MeshStandardNodeMaterial({side:T.DoubleSide,name:'Loire · eaux courantes',
      blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
      blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor})
    const p=positionWorld.xz
    const hydro=hydrography(this.net,kit.banks,p,atlas)
    const {onRiver,depth,shore,shoal}=hydro
    const delta=cameraPosition.sub(positionWorld)
    const view=delta.normalize(),distance=delta.length()
    const {slope,foam,gust,alias,wake,cap,short,breakup}=currents(kit,hydro,p,t,distance,rain,this.net.deck)
    const n=vec3(slope.x.sub(atlas?0:RIVER_SLOPE),1,slope.y).normalize()
    const facing=dot(n,view).clamp()
    const film=atlas?smoothstep(.01,.13,depth):mix(1,smoothstep(.015,.29,depth),onRiver)
    const lapDepth=depth.add(short.b.mul(.047)).add(cap.g.mul(.018))
    surface.opacityNode=atlas?smoothstep(.004,.126,lapDepth):
      mix(1,smoothstep(.01,.208,lapDepth),onRiver.mul(smoothstep(130,224,distance).oneMinus()))
    const fresnel=schlick(facing).mul(film).mul(foam.oneMinus())
    // Resolve the probe lazily: Stage finishes installing Skylight after
    // constructing its palette, before compiling any of the materials.
    const access=Fn(()=>stage.skylight.at(positionWorld).r.mul(.55).add(.45))()
    const clear=smoothstep(.012,.13,sun.y).mul(night.oneMinus())
      .mul(smoothstep(.22,.91,overcast).oneMinus()).mul(rain.oneMinus())
    surface.normalNode=cameraViewMatrix.mul(vec4(n,0)).xyz.normalize()
    surface.roughnessNode=gust.mul(.09).add(.145).add(rain.mul(.103)).add(alias.mul(.13))
    surface.setupEnvironment=()=>null

    // Snell's law, air to fresh water. Trace to the local bed and include
    // both the incoming solar path and the outgoing refracted path in the
    // Beer-Lambert optical thickness. Extinction is per metre, linear RGB.
    const ray=refract(view.negate(),n,1/1.333)
    const path=depth.div(ray.y.negate().max(.35))
    const q=p.add(ray.xz.mul(path.min(2)))
    const bed=atlas?streamBed(stage,kit,q,shore):riverSand(kit.beds,q).mul(vec3(.405,.378,.335))
    const silt=shore.mul(.49).add(shoal.mul(.57)).clamp()
    const thickness=path.add(depth.mul(mix(1.48,1,sun.y.clamp())))
    const column=atlas?null:riverColumn(thickness,depth,silt)
    const transmission=atlas?exp(vec3(-1.13,-.51,-.43).mul(thickness).mul(silt.mul(.49).add(1))):
      column.transmission.mul(onRiver)
    const water=atlas?mix(vec3(.052,.176,.134),vec3(.026,.071,.061),smoothstep(.15,1.82,depth)):
      mix(vec3(.024,.068,.052),column.water,onRiver)
    const substrate=mix(water,bed,transmission)
    const body=substrate.mul(fresnel.oneMinus())
    surface.colorNode=mix(body,vec3(.61,.63,.54),foam)

    // Intersect two moving ridges from the independent short and
    // capillary spectra. Focus direct sunlight only, never the skylight.
    const caustic=Fn(()=>{
      const a=smoothstep(.009,.058,abs(short.r.add(cap.g.mul(.34)))).oneMinus()
      const b=smoothstep(.012,.069,abs(cap.r.sub(short.g.mul(.61)))).oneMinus()
      const focus=a.add(b).add(a.mul(b)).mul(atlas?.51:.25).sub(atlas?.15:.09)
      return focus.mul(clear).mul(smoothstep(.12,.48,sun.y)).mul(film)
        .mul(smoothstep(15,74,distance).oneMinus())
    })()
    const beam=diffuseColor.rgb.add(bed.mul(transmission).mul(caustic).mul(fresnel.oneMinus()))
      .mul(sun.y.max(0)).div(Math.PI)

    const glitter=Fn(()=>{
      const h=view.add(sun)
      const half=h.div(h.length().max(.0001))
      const nh=dot(n,half).clamp(),nl=dot(n,sun).clamp()
      // GGX NDF and height-correlated Smith visibility. Broaden the lobe
      // as unresolved capillaries drop out; bound the HDR tail before bloom.
      const width=gust.mul(.046).add(atlas?.036:.029).add(alias.mul(.08)).add(wake.mul(.042))
      const alpha=width.add(fwidth(n).length().mul(.35).min(atlas?.21:.13))
      const a2=alpha.pow2()
      const tangent=vec3(n.y,n.x.negate(),0).normalize()
      const stretch=gust.mul(.43).add(1.13)
      const projected=vec2(dot(tangent,half).mul(stretch),dot(cross(n,tangent),half).div(stretch))
      const distribution=a2.div(dot(projected,projected).add(a2.mul(nh.pow2())).pow2().max(1e-8).mul(Math.PI))
      const smith=c=>c.pow2().mul(a2.oneMinus()).add(a2).sqrt()
      const visibility=nl.mul(.5).div(nl.mul(smith(facing)).add(facing.mul(smith(nl))).max(.003))
      // Independent capillary facets flash within the lobe. Return to its
      // mean before they shrink below a pixel.
      const facet=atlas?float(1):mix(float(1),smoothstep(-.05,.2,cap.b.add(short.r.mul(.58))).pow2().mul(2.35).add(.27),
        smoothstep(14,83,distance).oneMinus())
      const spec=distribution.mul(visibility).mul(schlick(dot(view,half))).mul(facet)
      // The aureole spans more sky than the disc. Sample its angular
      // falloff in the reflected ray, even when the sun is off screen.
      const alignment=dot(view,sun).negate()
      const solar=alignment.add(facing.mul(nl).mul(2)).clamp()
      const aureole=pow(solar,53).mul(smoothstep(.025,.19,nl)).mul(dusk.mul(.32).add(.046))
      const forward=alignment.clamp().pow2().pow2().pow2()
      const crest=dot(slope,sun.xz).mul(3.2).add(.46).clamp()
      const scatter=forward.mul(dusk).mul(crest.pow2()).mul(facing.oneMinus()).mul(.088)
      return spec.min(12).add(aureole).add(scatter).mul(clear).mul(access)
        .mul(film).mul(foam.oneMinus())
    })()
    surface.setupLightingModel=()=>new RiverLight(stage,beam,glitter,access)

    surface.emissiveNode=Fn(()=>{
      const h=level.x.add(level.y.mul(positionWorld.x))
      const ok=smoothstep(.103,.668,abs(h.sub(positionWorld.y))).oneMinus()
      const sky=riverSky(stage.optics,view.y.abs().add(gust.mul(.17)))
      // Resolve the slope in the view's transverse and longitudinal axes.
      // Keep a soft, wide sky lobe as fine reflected detail goes out of band.
      const axes=vec2(dot(slope,vec2(view.z,view.x.negate())),dot(slope,view.xz))
      const distortion=axes.mul(vec2(.19,.54)).mul(distance.max(4).reciprocal().mul(1.56).add(.92))
      const rough=gust.mul(atlas?1.18:1.32).add(atlas?.91:.26).add(rain.mul(1.02)).add(alias.mul(.67)).add(wake)
      const reflected=image.sample(positionWorld,atlas?distortion.mul(1.48):distortion,atlas?rough.mul(.52):rough,sky)
      const lobe=gust.mul(atlas?.157:.19).add(atlas?.043:.014).add(alias.mul(.061)).add(rain.mul(.096))
      const wrap=atlas?mix(vec3(.23,.44,.21),vec3(1),access).mul(sky):sky.mul(access)
      const radiance=mix(mix(sky,reflected,ok),wrap,atlas?lobe.mul(.72):lobe)
      const luminance=dot(radiance,vec3(.213,.715,.072))
      // The film is neutral. Only the unresolved ripple mixes a little of
      // the neighbouring directions, and the canopy green over a stream.
      const muted=mix(radiance,vec3(luminance),atlas?.13:.14)
      // The disc is already in the planar capture. End it where the dome
      // ends, under the explicit GGX lobe. A ruffled facet leans towards
      // the viewer, reflects less and lets more of the body through.
      const reflection=highlight(muted,SKY_KNEE,SKY_PEAK)
        .mul(atlas?vec3(.9,.925,.865):mix(vec3(.97,.98,.975),vec3(.76,.81,.85),gust))
      const silver=smoothstep(.37,.84,luminance).mul(smoothstep(.043,.16,axes.y))
        .mul(alias.oneMinus()).mul(clear).mul(film)
      const plate=reflection.mul(fresnel.add(atlas?silver.mul(.34):silver.mul(gust).mul(.15)))
      if(!hydro.velocity)return plate
      // Short tilted facets catch a slice of the bright sky between
      // crowns. Widen the glint with the pixel footprint before filtering.
      const tumble=cap.r.mul(.092).sub(short.g.mul(.073)).mul(hydro.stream)
      const angle=axes.y.add(cap.g.mul(.12)).add(short.r.mul(.11)).add(tumble)
      const spread=fwidth(angle).mul(.56).clamp(.004,.053)
      const fleck=smoothstep(spread.negate().add(.061),spread.add(.079),angle)
        .mul(film).mul(hydro.stream).mul(smoothstep(19,54,distance).oneMinus())
      const glint=sky.mul(fleck).mul(clear.mul(.53).add(.24)).mul(access).mul(breakup.mul(-.83).add(1))
      return plate.add(glint).add(sky.mul(foam).mul(.42))
    })()
    if(atlas){
      surface.name='Roumer · eau vive'
      // Close to the lens a riffle still needs a bound, two stops over a wall.
      surface.outputNode=vec4(highlight(output.rgb,SKY_KNEE,2.8),output.a)
    }
    return surface
  }
  ready(){
    const {stage}=this
    // Opaque survey batches sort front-to-back by default. Draw the
    // water after the bed so the contact film always has a destination.
    for(const mesh of stage.views)if(mesh.material===this.material||mesh.material===this.inland)mesh.renderOrder=1
    const omit=this.omit=[]
    const far=this.vista=[]
    // Small rail equipment, paint, flower pots and individual blades cannot
    // resolve in a half-height ripple. Keep the deck and the terrain.
    for(const b of stage.batches){
      const o=b.obj
      if(b.bounds){
        if(b.layer==='vista')far.push(b)
        else omit.push(o)
      }else if(o.material===this.material||o.material===this.inland||b.layer==='moulding'||b.layer==='hero'||b.layer==='edge'||b.layer==='decal'||
         b.layer==='street'||b.layer==='house'||o.name.startsWith('railway')||o.name.startsWith('enclosures'))omit.push(o)
    }
    // At a two-metre channel the brush itself crosses the specular ray.
    // Keep the near coppice for these captures, never the grass layer.
    this.brush=stage.woodland.brush.map(([near])=>near)
    for(const m of stage.woodland.parts)if(!this.brush.includes(m))omit.push(m)
    for(const m of stage.plants?.meshes??[])omit.push(m)
    if(stage.player)omit.push(stage.player)
  }
  update(){
    const {stage,image}=this
    const {camera,quality}=stage
    this.time.value=stage.time
    const eye=camera.position
    camera.getWorldDirection(forward)
    let target=null,nearest=Infinity
    const c=Math.cos(Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.max(camera.aspect,1))+.23)
    for(const row of this.stations){
      const dx=row.x-eye.x,dz=row.z-eye.z
      if(Math.abs(dx)>row.d||Math.abs(dz)>row.d||eye.y<=row.h+.017)continue
      const d=dx*dx+dz*dz
      if(d>nearest||d>row.d*row.d)continue
      const along=forward.x*dx+forward.z*dz+forward.y*(row.h-eye.y)
      if(along+row.r<c*Math.sqrt(d))continue
      if(!this.view.visible(camera,stage.frame,row))continue
      nearest=d;target=row
    }
    if(!target){image.strength.value=0;return}
    const h=target.h
    const main=target.main
    const low=quality==='performance',high=quality==='ultra'
    // Do not pay for both auxiliary cameras in one frame unless the view
    // changes abruptly (a cut, teleport, changed water level or weather).
    const interval=(low?6:high?2:3)+(stage.mirrorFrame===stage.frame?1:0)
    const elapsed=stage.time-image.time
    const fresh=stage.backend==='WebGPU'&&stage.budget.live&&elapsed>=0?elapsed<interval/60-1e-6:stage.frame-image.frame<interval
    const weather=stage.dusk+stage.rain+stage.overcast+stage.hour*3
    const force=Math.abs(weather-this.lastWeather)>.156||Math.abs(this.level.value.x-h)>(main?0:.094)||
      this.level.value.y!==(main?RIVER_SLOPE:0)||
      Math.abs(this.lastSun-stage.daylight.utc)>.125
    if(!force&&!stage.budget.cut&&fresh&&image.strength.value&&
       !image.moved(3.4,.986))return
    if(!stage.budget.claim(WATER))return
    this.level.value.set(h,main?RIVER_SLOPE:0)
    this.lastWeather=weather;this.lastSun=stage.daylight.utc
    image.render(main?normal:Y,main?planeOffset:-h,low?448:high?1024:736,pass=>{
      for(const obj of this.omit)pass.hide(obj)
      if(main||!this.inland)for(const obj of this.brush)pass.hide(obj)
      for(const b of this.vista){
        if(!b.obj.visible&&b.c.distanceToSquared(eye)<(b.r+1400)**2){
          pass.standIns.push(b.obj);b.obj.visible=true
        }
      }
      for(const l of stage.landmarks)pass.silhouette(l)
      const near=stage.woodland.far.near,prior=near.value
      near.value=0
      return ()=>{near.value=prior}
    })
  }
}
