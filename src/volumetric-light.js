import {HalfFloatType,NearestFilter} from 'three/webgpu'
import {Fn,If,Loop,abs,cos,dot,exp,float,interleavedGradientNoise,mix,reference,rtt,
  screenCoordinate,sin,smoothstep,texture,texture3DLevel,textureSize,uniform,uv,vec2,vec3,vec4,wgslFn} from 'three/tsl'
import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'

const steps=28,reach=155,ratio=1.084

// Response of the air for the three states of the sky: the damp or moonlit
// column, clear high sun, and golden hour. Weights come from shaftWeather.
//   lift    1/m, falloff of the aerosol with height above the river
//   thin    1/m, handover of the long column to the aerial perspective
//   dust    1/m, extra extinction of warm, dry evening air
//   veil    share of the scattered light that is not part of a beam
//   beam    gain on sunlight above its own local surroundings
//   knee    shoulder, the reciprocal of the brightest possible beam
//   dim     share of the extinction applied to the scene behind
export const air={
  damp:{lift:1/12,thin:.028,dust:0,veil:.62,beam:19,knee:26,dim:.54},
  clear:{lift:1/12,thin:.028,dust:0,veil:.12,beam:19,knee:26,dim:.54},
  gold:{lift:1/30,thin:.0145,dust:.0062,veil:.36,beam:13,knee:15,dim:.8}
}

// Cloud, rain and night each retire the authored sunlight completely.
export function shaftWeather({dusk,night,overcast,rain}){
  const dry=smoothstep(.04,.42,overcast.max(rain).max(night)).oneMinus()
  const gold=smoothstep(.1,.72,dusk).mul(dry)
  const clear=smoothstep(0,.4,dusk).oneMinus().mul(dry)
  return {gold,clear}
}

// A beam is air brighter than the metre-wide neighbourhood around it. Keep
// its energy, drop the even veil, and leave blocked air at its own level.
export const shaftRadiance=wgslFn(`
fn shaftRadiance(lit:f32,around:f32,veil:f32,beam:f32,knee:f32)->f32{
  let excess=max(0.,lit-around*1.018);
  let open=smoothstep(.1,1.05,lit/max(around,.00002));
  let energy=lit*veil*mix(.5,1.,open)+excess*beam;
  return energy/(1.+energy*knee);
}`)

// Henyey-Greenstein phase density per steradian. Use the actual 3D angle
// to the light, including for beams entering from behind the camera.
function phase(mu,g){
  const d=mu.mul(-2*g).add(1+g*g)
  return float((1-g*g)/(4*Math.PI)).div(d.mul(d.sqrt()))
}

// The orthographic transforms are affine. Project the origin and vector
// once per ray, using the matrix paired with the last *rendered* depth.
function project(light,eye,dir){
  const transform=uniform(light.shadow.matrix)
  const start=transform.mul(vec4(eye,1)).xyz.toVar()
  const slope=transform.mul(vec4(dir,0)).xyz.toVar()
  return distance=>start.add(slope.mul(distance))
}

function visible(light,p,shift=vec2(0)){
  const at=vec2(p.x,p.y.oneMinus())
  return texture(light.shadow.map.depthTexture,at.add(shift)).compare(p.z)
}

export function volumetricLight(stage,noise,depthAt){
  const {sun,splits,camera,optics}=stage
  const inverse=uniform(camera.projectionMatrixInverse),world=uniform(camera.matrixWorld)
  const {sunDir,atmosphere,dusk,rain}=optics
  const {offset,weight,paths}=atmosphere.clouds
  const clearDay=smoothstep(0,.4,dusk.max(optics.night).max(optics.overcast)).oneMinus()
  const sky=shaftWeather(optics)
  const state=key=>float(air.damp[key]).add(sky.clear.mul(air.clear[key]-air.damp[key]))
    .add(sky.gold.mul(air.gold[key]-air.damp[key]))
  const beam=reference('color','color',sun).mul(reference('intensity','float',sun))
    .mul(vec3(.065,.009,-.092).mul(clearDay).add(1))
    // High sun through dry air is nearly white, golden hour is deep amber.
    .mul(mix(vec3(1),vec3(.95,1.05,1.24),sky.clear)).mul(mix(vec3(1),vec3(1.12,.9,.62),sky.gold))
  const integrate=(at,z)=>{
    const view=inverse.mul(vec4(at.sub(.5).mul(vec2(2,-2)),0,1)).xyz
    const eye=world.element(3).xyz
    const ray=world.mul(vec4(view,0)).xyz
    const dir=ray.normalize().toVar()
    const end=z.mul(view.length()).min(reach)
    const detail=project(sun,eye,dir),valley=project(splits.far,eye,dir)
    const wind=vec3(-.72,.035,.28).mul(atmosphere.elapsed)
    // Keep the distribution fixed across frames. Use independent dimensions
    // for the longitudinal offset and the orientation of the light-space disk.
    const jitter=interleavedGradientNoise(screenCoordinate.xy).toVar()
    const phi=interleavedGradientNoise(screenCoordinate.yx).mul(Math.PI)
    const axis=vec2(cos(phi),sin(phi)).toVar()
    const extinction=dusk.mul(.003).add(rain.mul(.0038)).add(.0068).add(state('dust')).toVar()
    const lift=state('lift').toVar(),thin=state('thin').toVar()
    const distance=float(0).toVar()
    const ds=end.mul((ratio-1)/(ratio**steps-1)).toVar()
    const through=float(1).toVar(),scatter=float(0).toVar(),surround=float(0).toVar()
    Loop(steps,({i})=>{
      const t=distance.add(ds.mul(jitter)).toVar()
      const p=eye.add(dir.mul(t)).toVar()
      const delta=p.sub(splits.focus)
      const r2=dot(delta,delta).toVar()
      const far=valley(t).toVar()
      const lit=float(0).toVar()
      If(r2.lessThan(17*17),()=>{
        lit.assign(visible(sun,detail(t)))
      }).ElseIf(r2.lessThan(22*22),()=>{
        lit.assign(mix(visible(sun,detail(t)),visible(splits.far,far),smoothstep(17*17,22*22,r2)))
      }).Else(()=>{
        lit.assign(visible(splits.far,far))
      })
      const cloudUV=p.xz.div(paths.width).add(offset.xy).add(offset.zw.mul(p.y))
      const cloud=texture3DLevel(paths.map,vec3(cloudUV,weight.x),0).r.mul(weight.y)
      const eddy=texture3DLevel(noise,p.add(wind).mul(vec3(.019,.032,.019)),0).r
      const height=p.y.sub(p.x.mul(RIVER_SLOPE)).sub(RIVER_LEVEL).max(0)
      // Hand the long, low-frequency column back to the aerial perspective
      // already on the terrain. No additive ambient term in blocked air.
      const open=stage.skylight.at(p)
      // The alpha probe measures surrounding greenery. Keep the extra
      // moisture under the canopy principally for humid and low light.
      const shelter=open.r.oneMinus().mul(1.6).add(open.a.mul(mix(5.4,1.10,clearDay)))
      // When looking into the sun the light camera's near plane can
      // precede the end of the ray. Never extend its edge texels into sky.
      const edge=abs(far.sub(.5))
      const inside=smoothstep(.486,.5,edge.x.max(edge.y).max(edge.z)).oneMinus()
      const column=exp(height.mul(lift).add(t.mul(thin)).negate()).mul(eddy.mul(.8).add(.6))
        .mul(shelter.add(.72)).mul(smoothstep(120,reach,t).oneMinus()).mul(inside)
      const loss=exp(column.mul(extinction).mul(ds).negate()).oneMinus().mul(through).toVar()
      const energy=loss.mul(cloud.oneMinus())
      scatter.addAssign(energy.mul(lit))
      // Estimate the low-frequency light field across the shaft in the
      // orthographic sun plane. Stratify a pair of opposed samples along
      // the march rather than convolving across screen-space silhouettes.
      const radius=float(i).add(.5).div(steps).sqrt().mul(4.4/(2*splits.far.shadow.camera.right))
      // Shift sideways, at an almost constant height. A tap that dips under
      // a sunlit road reads as shade and would set the whole deck aglow.
      const spread=axis.mul(vec2(1,.1)).mul(radius)
      const wide=visible(splits.far,far,spread).add(visible(splits.far,far,spread.negate())).mul(.5)
      surround.addAssign(energy.mul(wide))
      axis.assign(axis.mul(-.737368879).add(vec2(axis.y.negate(),axis.x).mul(.675490294)))
      through.subAssign(loss)
      distance.addAssign(ds)
      ds.mulAssign(ratio)
    })
    const mu=dot(dir,sunDir).clamp(-1,1)
    const mie=mix(phase(mu,.24),phase(mu,.78),dusk.mul(.17).add(.25))
    return vec3(scatter.mul(mie),through.oneMinus(),surround.mul(mie))
  }
  // The receiver fade starts at 14 m. At that boundary the reconstruction
  // can reach back 0.306 m and the bilateral filter another 0.47 m. Both
  // lower bounds increase with distance. Leave ample room for FP16 depth
  // rounding and retain the actual depth at every rejected tap.
  const march=Fn(()=>{
    const at=uv(),z=depthAt(at).min(reach).toVar()
    const light=vec3(0).toVar()
    If(z.greaterThan(12.5),()=>{light.assign(integrate(at,z))})
    return vec4(light,z)
  })()
  const options={type:HalfFloatType,depthBuffer:false,resolutionScale:.5,
    minFilter:NearestFilter,magFilter:NearestFilter}
  const rays=rtt(march,null,null,options)
  rays.value.name='Loire · sunlight'
  const filter=centre=>{
    const sum=vec4(centre.xyz,1).toVar()
    const texel=vec2(textureSize(rays)).reciprocal()
    const threshold=centre.w.mul(mix(.032,.074,smoothstep(14,40,centre.w))).add(.03)
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
      if(i===0&&j===0)continue
      if(i*i+j*j>11)continue
      const sample=rays.sample(uv().add(vec2(i,j).mul(texel))).level(0).toVar()
      const match=smoothstep(threshold.mul(.22),threshold,abs(sample.w.sub(centre.w))).oneMinus()
      sum.addAssign(vec4(sample.xyz,1).mul(match).mul(Math.exp(-.145*(i*i+j*j))))
    }
    return sum.xyz.div(sum.w)
  }
  const field=rtt(Fn(()=>{
    const centre=rays.sample(uv()).level(0).toVar()
    const light=vec3(0).toVar()
    If(centre.w.greaterThan(13.5),()=>{light.assign(filter(centre))})
    return vec4(light,centre.w)
  })(),null,null,options)
  field.value.name='Loire · integration'

  // Point reads only. A quadratic B-spline integrates adjacent IGN strata
  // without interpolating depth or admitting the sky behind a cable.
  const illuminate=(surface,at,z)=>{
    const size=vec2(textureSize(field))
    const cell=at.mul(size).floor()
    const sum=vec4(0).toVar()
    const depth=z.min(reach)
    const fade=smoothstep(14,36,depth)
    const tolerance=depth.mul(depth.mul(.00088).add(.036)).mul(mix(.4,1,fade)).add(.035)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const centre=cell.add(vec2(i+.5,j+.5))
      const sample=field.sample(centre.div(size)).level(0).toVar()
      const d=abs(centre.sub(at.mul(size)))
      const kernel=d.mul(-1).add(1.5).pow2().mul(.5).sub(d.mul(-1).add(.5).max(0).pow2().mul(1.5))
      const match=smoothstep(tolerance.mul(.35),tolerance,abs(sample.w.sub(depth))).oneMinus()
      sum.addAssign(vec4(sample.xyz,1).mul(kernel.x.mul(kernel.y).mul(match)))
    }
    const light=sum.xyz.div(sum.w.max(.02))
    // Compress the broad veil already represented in valleyFog, retaining
    // contrast where a sunlit path cuts through a locally occluded column.
    // Apply the shoulder after denoising so a single open tap cannot bloom.
    const scattered=shaftRadiance(light.x,light.z,state('veil'),state('beam'),state('knee'))
    // The full golden column belongs in distant gaps. Shorter paths
    // ending on a roof receive less forward scatter, even at the knee.
    const column=mix(float(1),smoothstep(reach*.7,reach*1.6,z).mul(.56).add(.44),sky.gold)
    // Apply the full-resolution receiver fade after compression, so even
    // a bright shaft behind a thin foreground bar cannot lift its black.
    return mix(surface,surface.mul(light.y.mul(state('dim')).oneMinus()).add(beam.mul(scattered).mul(column)),fade)
  }
  // The moon also illuminates this column. Even with a black beam its
  // transmittance still attenuates the scene, including practical lights.
  return (surface,at,z)=>{
    const result=surface.toVar()
    If(z.greaterThan(14),()=>{result.assign(illuminate(result,at,z))})
    return result
  }
}
