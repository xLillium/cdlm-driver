import * as T from 'three/webgpu'
import {Fn,Loop,If,Break,globalId,hash,textureStore,texture3DLevel,property,outputStruct,
  vec2,vec3,vec4,float,screenCoordinate,interleavedGradientNoise,equirectDirection,
  dot,mix,exp,smoothstep} from 'three/tsl'

// Build one seamless 3D tile on the GPU. Share the 27-cell F1 neighbourhood
// with gradient noise (only the eight corners have nonzero spline weights).
// Wrap the seed, never the displacement to the neighbour across the seam.
function billowTile(renderer,noise){
  const tile=new T.Storage3DTexture(96,96,96)
  tile.generateMipmaps=false
  tile.name='Nuages · Worley–Perlin'
  tile.wrapS=tile.wrapT=tile.wrapR=T.RepeatWrapping
  const bake=Fn(()=>{
    const p=vec3(globalId).add(.5).div(12)
    const cell=p.floor(),f=p.fract()
    const nearest=float(2).toVar(),gradient=float(0).toVar()
    Loop(27,({i})=>{
      const corner=vec3(i.mod(3),i.div(3).mod(3),i.div(9)).sub(1)
      const key=dot(cell.add(corner).add(8).mod(8),vec3(1,8,64)).toUint()
      const random=vec3(hash(key),hash(key.add(512)),hash(key.add(1024))).toVar()
      const delta=f.sub(corner)
      const v=delta.sub(random.mul(.86).add(.07))
      nearest.assign(nearest.min(dot(v,v)))
      const t=delta.abs().oneMinus().max(0)
      const weight=t.pow3().mul(t.mul(t.mul(6).sub(15)).add(10))
      gradient.addAssign(dot(random.sub(.5).normalize(),delta).mul(weight.x).mul(weight.y).mul(weight.z))
    })
    const eddy=texture3DLevel(noise,p.div(8),0).r
    const curl=texture3DLevel(noise,p.zxy.div(8).add(.36),0).r
    textureStore(tile,globalId,vec4(nearest.sqrt().oneMinus(),gradient.add(.5),eddy,curl))
  })().computeKernel([4,4,4]).setName(tile.name)
  renderer.compute(bake,[24,24,24])
  return tile
}

// Three orders of scattering. Each subsequent bounce has a longer mean
// free path and less directional energy. The powder term models light
// returned by droplets just inside a dense edge.
function scatteringOrders(depth){
  const beam=exp(depth.negate())
  const powder=exp(depth.mul(-2)).oneMinus()
  return beam.mul(.68).add(exp(depth.mul(-.32)).mul(.23))
    .add(exp(depth.mul(-.08)).mul(.09)).mul(powder.mul(.32).add(.82))
}

// A pair of premultiplied integrals. Attachment zero is also the lightweight
// weather map used by glazing. Attachment one carries local sun, mean height,
// storm illumination and ice cover for the full sky and its planar mirrors.
export function cloudQuad(atmosphere,{cloud,noise,width,height},steps){
  const {stage,size,eye,baseHeight,drift,beam:sun}=atmosphere
  const tile=billowTile(stage.renderer,noise)
  const mat=new T.NodeMaterial()
  mat.name='Nuages · diffusion volumétrique'
  mat.depthWrite=false;mat.depthTest=false;mat.toneMapped=false
  mat.blending=T.NoBlending
  const aux=property('vec4')
  const integrate=Fn(()=>{
    // Absolute fragment coordinates make the full render and all 96
    // viewports bit-identical, even at grazing angles and density cutoffs.
    const at=screenCoordinate.xy.div(vec2(size,size/4))
    const dir=equirectDirection(vec2(at.x,at.y.mul(-.5).add(1))).toVar()
    // Same height datum, curved ray and advected XZ origin as CloudLight.
    // Work in metres (east, south, height) until the last texture lookup.
    const slope=dir.xz.div(dir.y.pow2().add(.0035).sqrt())
    const origin=eye.add(slope.mul(baseHeight))
    const scale=vec3(1/width,1/width,1/height)
    const toward=sun.xzy.mul(scale)
    // Rays at a low elevation traverse more cells. Concentrate work on
    // the first 27 levels and take longer steps through the storm cap.
    // Both the sky and the glazing fade out before the grazing limit.
    const coverage=smoothstep(.026,.135,dir.y)
    const count=float(steps).mul(dir.y.mul(-.91).add(1.24).max(.38)).mul(coverage).max(1).toVar()
    const ds=dir.y.max(.118).reciprocal().mul(height/48).div(count)
    const pixel=screenCoordinate.xy.floor()
    const jitter=interleavedGradientNoise(pixel)
      .add(hash(dot(pixel,vec2(1,8192)).toUint()).mul(.49)).fract().toVar()
    const flow=vec3(drift,drift.y.mul(.4))
    const clear=float(1).toVar(),light=vec2(0).toVar(),squall=float(1).toVar()
    const solar=float(0).toVar(),altitude=float(0).toVar(),storm=float(0).toVar()
    Loop(count.ceil().toInt(),({i})=>{
      // Spend more samples at the condensation level. Full-stratum pixel
      // jitter in the *target* (including viewport origin) breaks up slabs
      // without changing the pattern between a full reset and a stripe.
      const t=float(i).add(jitter).div(count)
      const cap=t.sub(.79).max(0)
      const stretch=(1-.72)/(.21**2)
      const z=t.mul(.72).add(cap.pow2().mul(stretch)).mul(height)
      const path=ds.mul(cap.mul(2*stretch).add(.72))
      const p=vec3(origin.add(slope.mul(z)),z).toVar()
      const q=p.div(1140).add(flow)
      const base=texture3DLevel(tile,q,0).sub(.5).toVar()
      const warp=vec3(base.b,base.a,base.g).mul(vec3(159,133,162))
        .add(vec3(base.a,base.r,base.b).mul(vec3(36,33,58)))
      const shaped=p.add(warp).mul(scale)
      const macro=texture3DLevel(cloud,shaped,0).toVar()
      const fair=macro.r.greaterThan(.002).and(clear.greaterThan(.003))
      const wet=macro.a.greaterThan(.094).and(squall.greaterThan(.003))
      If(fair.or(wet),()=>{
        const fine=texture3DLevel(tile,p.add(warp.mul(.43)).yzx.div(462).sub(flow),0).sub(.5)
        const wisp=texture3DLevel(tile,p.zxy.div(196).add(flow),0).sub(.5)
        const curl=base.r.mul(.58).add(base.g.mul(.24)).add(fine.r.mul(.49))
          .add(fine.g.mul(.31)).add(wisp.r.mul(.37)).add(wisp.b.mul(.26)).toVar()
        const density=macro.r.add(curl.mul(.88)).sub(.154).max(0).min(macro.r.mul(1.6))
        // A drier inversion separates low, ragged scud from the high
        // anvil. Only the wettest columns bridge both layers.
        const inversion=smoothstep(360,606,z).mul(smoothstep(606,834,z).oneMinus())
        // Saturated air fills the fine gaps between billows. Keep the
        // long rolls in both extinction and the first sun-march sample.
        const rolls=base.r.mul(.51).add(base.g.mul(.24)).add(fine.r.mul(.22)).add(fine.g.mul(.13))
        const deck=macro.a.add(rolls.mul(.61)).sub(inversion.mul(.21).add(.151)).max(0)
        const water=vec2(density,deck).mul(path).mul(vec2(1.85,.58))
        const loss=exp(water.negate()).oneMinus().mul(vec2(clear,squall)).toVar()
        If(loss.x.greaterThan(.0002).or(loss.y.greaterThan(.0002)),()=>{
          // Expanding sun march. Resolve the nearest lobe with the same
          // erosion as the view ray, then follow the larger water masses.
          const near=texture3DLevel(cloud,shaped.add(toward.mul(29)),0).ra
          const mid=texture3DLevel(cloud,shaped.add(toward.mul(97)),0).ra
          const far=texture3DLevel(cloud,shaped.add(toward.mul(235)),0).ra
          const bias=vec2(.052,.15)
          const depth=near.add(vec2(curl,rolls).mul(.78)).sub(bias).max(0).mul(2.93)
            .add(mid.sub(bias).max(0).mul(3.27)).add(far.sub(bias).max(0).mul(4.43))
          const bounce=scatteringOrders(depth.add(water.mul(.69)))
          solar.addAssign(loss.x.mul(bounce.x))
          altitude.addAssign(loss.x.mul(smoothstep(180,824,z)))
          light.addAssign(macro.gb.mul(loss.x))
          storm.addAssign(loss.y.mul(bounce.y))
        })
        clear.subAssign(loss.x)
        squall.subAssign(loss.y)
      })
      If(clear.max(squall).lessThan(.003),()=>{Break()})
    })
    // Two wind-sheared ice layers, projected well above the liquid water.
    const high=dir.xz.div(dir.y.add(.085))
    const axis=vec2(high.x.add(high.y.mul(.39)),high.y.sub(high.x.mul(.39)))
    const jet=texture3DLevel(tile,vec3(axis.mul(.119).add(drift.mul(.12)),.64),0)
    const sheet=axis.mul(vec2(.118,.35)).add(drift.mul(.27)).add(jet.gb.mul(vec2(.064,.094)))
    const feather=texture3DLevel(tile,vec3(sheet,.57),0)
    const threads=texture3DLevel(noise,vec3(sheet.mul(vec2(2.5,7.8)).add(feather.ba.mul(.33)),.32),0).r
    const scales=texture3DLevel(tile,vec3(axis.mul(vec2(.97,1.74)).sub(drift.mul(.32)).add(jet.gb.mul(.14)),.23),0)
    const ice=smoothstep(.51,.91,feather.b).mul(threads.pow2().mul(.68).add(.097))
      .add(smoothstep(.58,.93,feather.a).mul(scales.r).mul(scales.g).mul(.87))
    aux.assign(vec4(solar,altitude,storm,ice))
    return vec4(clear.oneMinus(),light,squall)
  })()
  mat.fragmentNode=outputStruct(integrate,aux)
  return new T.QuadMesh(mat)
}

// Henyey–Greenstein relative to isotropic scattering. Retain the signed
// cosine for the soft backward lobe, even on the opposite side of the sky.
function phase(mu,g){
  const d=mu.mul(-2*g).add(1+g*g)
  return float(1-g*g).div(d.mul(d.sqrt()))
}

// A hue-preserving bound for atmospheric scatter, including the aureole.
// Leave more than two stops above a lit wall for cloud crests and the halo.
// The camera's film stock owns the visible rolloff, this only stops the
// forward lobe from growing without limit. Slope is one at the knee.
export const SKY_KNEE=.9,SKY_PEAK=4.2
const HORIZON_HOLD=vec3(.7,.79,.87)
function shoulder(rgb){
  const peak=rgb.r.max(rgb.g).max(rgb.b).max(.001)
  const excess=peak.sub(SKY_KNEE).max(0),room=SKY_PEAK-SKY_KNEE
  const mapped=peak.min(SKY_KNEE).add(excess.mul(room).div(excess.add(room)))
  return rgb.mul(mapped.div(peak))
}

// A probe has neither a camera projection nor screen derivatives. Integrate
// the same two stellar energies at its angular footprint and retain the
// lunar aureole under the local cloud transmission. The key light already
// supplies the collimated beam. Spread each unresolved disc over the probe
// footprint instead of letting one texel switch on and off as the sky turns.
function celestialCapture(c,d,opacity,cover,night){
  const q=c.vault.mul(d)
  const uv=q.xz.mul(.5/c.radius).div(q.y.add(1).max(.08).sqrt()).add(.5)
  const field=c.stars.sample(uv).level(4).rg
  const stars=vec3(.61,.79,1).mul(field.x).add(vec3(.69,.018,-.68).mul(field.y))
    .mul(night.mul(1.86).add(.469)).mul(c.size.z).mul(smoothstep(.045,.29,d.y)).mul(opacity.oneMinus())
  const mu=dot(d,c.moon).clamp()
  const halo=mu.pow(36).mul(.014).add(mu.pow(628).mul(.056)).add(mu.pow(6650).mul(.123))
  const phase=dot(c.sun,c.moon).oneMinus().mul(.5)
  const face=mu.pow(9400).mul(phase).mul(c.size.y.pow2()).mul(9400).mul(opacity.oneMinus())
  const moon=vec3(.59,.744,1).mul(halo).mul(opacity.mul(.784).oneMinus())
    .add(vec3(1,.936,.781).mul(face)).mul(c.size.w).mul(smoothstep(0,.071,d.y))
  return stars.add(moon).mul(cover.oneMinus().pow2())
}

export function physicalSky(atmosphere,d,read,columns,visibility,radiance,sunColor,twilight,capture){
  const {celestial,detail,phase:blend,lighting}=atmosphere
  const {sun,light,air}=celestial
  const dusk=light.y
  const local=mix(read(detail[0]),read(detail[1]),blend).toVar()
  const mu=dot(d,sun).clamp(-1,1)
  const cosine=mu.max(0)
  const mie=phase(mu,.79).mul(.79).add(phase(mu,-.21).mul(.21))
  const forward=mie.div(mie.add(3))
  const upper=smoothstep(.036,.443,d.y)
  // The diffusion LUT already integrates molecular Rayleigh, aerosol
  // Mie and ground return. Keep the low horizon joined to valley air.
  const vault=mix(vec3(.72,.87,1),vec3(.15,.4,.7),dusk)
  const sunset=mix(vec3(1),vec3(1.05,.94,.52),dusk.mul(forward).mul(upper.oneMinus()))
  // Hold the daylight horizon back by a third of a stop, most in red, so
  // the lit cloud decks separate from pale blue air instead of white paper.
  const horizon=sunset.mul(mix(HORIZON_HOLD,vec3(1),dusk))
  const clear=radiance.mul(mix(horizon,vault,upper))
  const beam=smoothstep(-.052,.105,sun.y)
  const ice=local.a.mul(visibility).mul(.46).mul(smoothstep(-.089,.115,sun.y))
  const iceColor=mix(vec3(.95,1,1.08),vec3(1.21,.748,.382),dusk)
  const aureole=forward.mul(.2).add(cosine.pow(24).mul(.16)).add(cosine.pow(140).mul(.62)).add(cosine.pow(1209).mul(2.3))
  // Low sun already reddens the vault. Keep the wide skirt narrow there.
  const sky=mix(clear,iceColor,ice).add(sunColor.mul(aureole).mul(light.x).mul(dusk.mul(-.42).add(1)))
  // Thin vapour clears before the dense core, so a billow frays into the
  // blue. All premultiplied light below carries the same thinning.
  const fray=columns.r.mul(.42).add(.58)
  const a=columns.r.mul(fray).toVar(),base=columns.r.sub(local.g).max(0).mul(fray)
  const baked=mix(columns.g,columns.b,dusk)
  // Long paths in the bake give broad shadow masses. The short live
  // march picks out the rolls facing the current sun within those masses.
  const energy=local.r.mul(.86).add(baked.mul(.14))
  // Separate the crests from the body. Droplets scatter strongly forward,
  // so the same crest is several times brighter on the sunward side.
  const scatter=energy.pow(dusk.mul(-.4).add(2.1)).mul(dusk.mul(-.9).add(2.8)).mul(forward.mul(2.3).add(.86)).mul(fray)
  const ambient=mix(vec3(.225,.272,.345),vec3(.136,.135,.198),dusk)
  const ground=mix(vec3(.082,.078,.07),vec3(.204,.112,.049),dusk)
  const fill=ambient.mul(a.mul(.56).add(local.g.mul(fray).mul(.95))).add(ground.mul(base))
  const amber=mix(vec3(1.23,1.19,1.078),vec3(1.74,.93,.281),dusk)
    .mul(mix(vec3(1),vec3(1,.51,.38),light.z))
  const rim=a.mul(a.oneMinus()).mul(forward.mul(dusk.mul(-.6).add(4.6)).add(dusk.mul(.18)).add(.2))
  // The evening beam has already lost its blue on the way to the cloud.
  const silver=mix(amber,mix(vec3(1.36,1.18,.859),vec3(1.58,1.02,.473),dusk),forward.mul(.72))
  const lit=fill.mul(air.y).add(amber.mul(scatter).add(silver.mul(rim)).mul(beam))
  // Longer sightlines return progressively more skylight. Keep the
  // distance fade local to the sky so it cannot wash over the rooftops.
  const fairView=visibility.mul(mix(smoothstep(.04,.31,d.y).mul(.34).add(.66),1,dusk))
  const sunny=sky.mul(a.mul(fairView).oneMinus()).add(lit.mul(fairView))

  // The high deck transmits cold skylight through fissures. Light inside
  // the lower scud is integrated independently, including opaque columns.
  const gaps=columns.a
  const scud=vec3(.089,.112,.148).mul(gaps.oneMinus())
    .add(vec3(.324,.38,.45).mul(local.b.pow(1.19)))
    .add(vec3(.545,.626,.721).mul(gaps))
  const stormView=visibility.mul(smoothstep(.065,.38,d.y).mul(.58).add(.42))
  const storm=mix(vec3(.324,.38,.454),scud,stormView)
    .mul(mix(vec3(1),vec3(.87,.64,.59),dusk)).mul(air.y)
  const disk=capture?cosine.pow(5900).mul(celestial.size.x.pow2()).mul(2950):celestial.disc(d)
  const disc=disk.mul(28).mul(light.x).mul(a.mul(visibility).oneMinus())
  const weather=mix(sunny,storm,lighting.overcast).add(twilight)
  // The cache already marched along the ephemeris Moon after handoff.
  // local.r is the premultiplied, live short-path integral. The two
  // baked channels are solar and must not steer the lunar terminator.
  const night=smoothstep(.72,1,lighting.night).mul(lighting.overcast.max(lighting.rain).oneMinus().pow2())
  const lunar=celestial.size.w.mul(night)
  const angle=dot(d,celestial.moon).clamp(-1,1)
  const lobes=phase(angle,.76).mul(.84).add(phase(angle,-.29).mul(.16))
  const halo=lobes.div(lobes.add(2.4))
  const lining=a.oneMinus().mul(a).mul(halo.pow2().mul(2.6).add(.094))
  const exposed=local.r.mul(halo.mul(1.15).add(.59))
  const rolls=vec3(.043,.061,.092).mul(exposed.add(lining))
  const multiple=vec3(.003,.004,.006).mul(base).add(vec3(.009,.013,.021).mul(local.g))
  const vapour=rolls.add(multiple).mul(fairView)
  const highIce=local.a.mul(visibility).mul(a.oneMinus())
  const cirrus=vec3(.014,.019,.031).mul(highIce).mul(halo.mul(1.6).add(.47))
  const valley=vec3(.017,.023,.032).mul(exp(d.y.max(0).mul(-9.8))).mul(night)
  const moonlit=weather.add(vapour.add(cirrus).mul(lunar)).add(valley)
  const opacity=a.mul(visibility).add(highIce.mul(night).mul(.83)).clamp()
  const direct=sunColor.mul(disc).mul(lighting.overcast.oneMinus())
  if(capture)return moonlit.add(direct).add(celestialCapture(celestial,d,opacity,lighting.overcast,night))
  return shoulder(moonlit).add(direct).add(celestial.radiance(d,opacity,lighting.overcast,night))
}
