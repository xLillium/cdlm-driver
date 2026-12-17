import {DataTexture,RGFormat,LinearFilter,NearestFilter,HalfFloatType} from 'three/webgpu'
import {Fn,If,Loop,dot,exp,float,interleavedGradientNoise,mix,rtt,screenCoordinate,
  smoothstep,texture,texture3DLevel,textureSize,uniform,uv,vec2,vec3,vec4,wgslFn} from 'three/tsl'
import {smooth} from './math.js'
import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'

const basin={clear:20,full:38,ceiling:9.5,reach:520}
const steps=26
const fade=(lo,hi,x)=>smoothstep(lo,hi,x).oneMinus()

// Keep the incoming medium below the glare knee without clipping any
// pre-existing highlights transmitted through it.
export const airlight=wgslFn(`
fn airlight(rgb:vec3f)->vec3f{
  return clamp(rgb,vec3f(0.),vec3f(1.04));
}`)

export const mistGate=wgslFn(`
fn mistGate(t:f32)->f32{
  return smoothstep(${basin.clear}.,${basin.full}.,t)*(1.-smoothstep(397.,${basin.reach}.,t));
}`)

// The cool boundary layer stays in contact with the water. Curl its
// lifted inversion sheet independently so there are gaps between banks.
export const stratification=wgslFn(`
fn stratification(h:f32,above:f32,roll:f32,thread:f32)->f32{
  let wave=roll*2.35+thread*1.25;
  let air=max(0.,above-wave*1.86);
  let vapour=exp(-air/1.82)*max(0.,.72+wave*1.35);
  let lift=above-2.38-roll*5.6-thread*1.55;
  let sheet=exp(-lift*lift*1.18)*smoothstep(-.47,.36,wave);
  return (vapour+sheet*.93)*(1.-smoothstep(6.7,${basin.ceiling},h))*smoothstep(0.,.15,above);
}`)

export function mistStrength({dusk,hour,rain,overcast,camera}){
  const {x,y}=camera.position
  const altitude=y-RIVER_LEVEL-x*RIVER_SLOPE
  return (.054+.946*dusk+.17*hour)*(1-.68*overcast)*
    (1-smooth(.16,.88,rain))*(1-smooth(18,34,altitude))
}

// Height above the sloping Loire, and relative saturation at that height.
// The open Roumer has its own surveyed waterline. Leave the paved returns
// and built footprints dry even when their elevation matches a meadow.
export function mistBed(h,water,surface){
  if(h>=basin.ceiling)return 0
  if(water)return 1
  if(surface===2)return 0
  const damp=surface===4?.86:surface===3?.48:.73
  return damp*Math.exp(-Math.max(0,h)/10)*(1-smooth(6.6,basin.ceiling,h))
}

function moisture({width,depth,ox,oz,ground,water,surface,map}){
  const roumer=map.waters.find(row=>row.name==='La Roumer')?.h
  // Four terrain soundings per texel. Weight the bed by moisture so a
  // high dry embankment cannot pull the narrow mill stream up the wall.
  const w=Math.ceil(width/2),d=Math.ceil(depth/2),data=new Uint8Array(2*w*d)
  for(let j=0;j<depth;j+=2)for(let i=0;i<width;i+=2){
    let floor=0,wet=0
    for(let b=j;b<Math.min(j+2,depth);b++)for(let a=i;a<Math.min(i+2,width);a++){
      const k=b*width+a,plane=RIVER_LEVEL+(ox+2*a)*RIVER_SLOPE
      const channel=water[k]
      const y=channel===3?roumer:channel===4?map.channelLevel:null
      const h=Math.max(0,(y??ground[k]*.01)-plane)
      const amount=mistBed(h,channel,surface[k])
      floor+=amount*h
      wet+=amount
    }
    const k=j*w+i
    data[k]=wet?Math.round(floor*255/(wet*basin.ceiling)):255
    data[k+1]=Math.round(wet*255/4)
  }
  const map2D=new DataTexture(data,w,d,RGFormat)
  map2D.name='Loire · humidité'
  map2D.minFilter=map2D.magFilter=LinearFilter
  map2D.generateMipmaps=false
  map2D.needsUpdate=true
  return p=>texture(map2D,p.sub(vec2(ox-1,oz-1)).div(vec2(4*w,4*d))).level(0).rg
}

// A shallow inversion and a broader aerosol layer share a clipped interval.
// Store optical depths, not a pre-lit colour, for the bilateral resolve.
// Nothing here depends on the end of the sun shadow march.
export class ValleyMist {
  constructor(stage,depthAt){
    const {camera,optics,wind,skylight}=stage
    const {noise,sunDir,night,dusk}=optics
    const {reach,clear,full,ceiling}=basin
    const bed=moisture(stage.water.net)
    const inverse=uniform(camera.projectionMatrixInverse),world=uniform(camera.matrixWorld)
    const amount=this.amount=uniform(0)
    const march=Fn(()=>{
      const at=uv(),z=depthAt(at).min(reach).toVar()
      const sums=vec3(0).toVar()
      If(z.greaterThan(clear),()=>{
        const view=inverse.mul(vec4(at.sub(.5).mul(vec2(2,-2)),0,1)).xyz
        const eye=world.element(3).xyz,dir=world.mul(vec4(view.normalize(),0)).xyz.toVar()
        const h0=eye.y.sub(eye.x.mul(RIVER_SLOPE)).sub(RIVER_LEVEL)
        const slope=dir.y.sub(dir.x.mul(RIVER_SLOPE))
        const rate=slope.greaterThanEqual(0).select(slope.max(.00001),slope.min(-.00001))
        const bounds=vec2(0,16).sub(h0).div(rate)
        const start=bounds.x.min(bounds.y).max(clear)
        const end=bounds.x.max(bounds.y).min(z.mul(view.length())).min(reach)
        If(end.greaterThan(start),()=>{
          const ds=end.sub(start).div(steps).toVar()
          const offset=interleavedGradientNoise(screenCoordinate.xy).mul(.32).add(.34)
          const drift=vec3(-.96,.013,.34).mul(wind.speed)
          Loop(steps,({i})=>{
            const t=start.add(ds.mul(float(i).add(offset))).toVar()
            const p=eye.add(dir.mul(t)).toVar()
            const h=h0.add(slope.mul(t)).toVar()
            const wet=bed(p.xz).toVar(),above=h.sub(wet.x.mul(ceiling))
            const sky=skylight.at(p).toVar()
            const trees=sky.a.mul(1.7).clamp()
            const open=smoothstep(.22,.91,sky.r.add(trees.mul(.36)))
            const q=vec3(p.x,h,p.z).add(drift)
            const roll=texture3DLevel(noise,q.mul(vec3(.0016,.011,.0028)),0).r.sub(.53)
            const thread=texture3DLevel(noise,q.zxy.mul(vec3(.011,.0056,.043)).add(roll.mul(.15)),0).r.sub(.53)
            const meadow=smoothstep(.16,.42,wet.x)
            const gate=mistGate(t).mul(wet.y)
            const column=stratification(h,above,roll,thread).mul(open.add(trees.mul(.7)))
              .mul(gate).mul(meadow.mul(1.68).add(.81))
            // The first directional moment separates a clearing lit through
            // a canopy gap from the cooler reverse side of the same stand.
            const lit=smoothstep(.36,.96,sky.r.add(dot(sky.gb.sub(128/255),sunDir.xz).mul(1.9)))
            const dust=fade(6,16,h).mul(smoothstep(0,2,above)).mul(open).mul(lit)
              .mul(gate).mul(roll.add(1)).mul(meadow.mul(1.51).add(.62))
            sums.addAssign(vec3(column,column.mul(lit),dust))
          })
          sums.mulAssign(ds)
        })
      })
      return vec4(sums,z)
    })()
    const field=this.field=rtt(march,null,null,{type:HalfFloatType,resolutionScale:1/3,
      minFilter:NearestFilter,magFilter:NearestFilter,depthBuffer:false,autoUpdate:false})
    field.value.name='Loire · brume'
    field.value.generateMipmaps=false
    this.resolve=(surface,at,z)=>{
      const result=surface.toVar()
      If(amount.greaterThan(0).and(z.greaterThan(clear)),()=>{
        const size=vec2(textureSize(field)),q=at.mul(size).sub(.5),base=q.floor(),delta=q.fract()
        const depth=z.min(reach),tolerance=depth.mul(.095).add(.22)
        const sum=vec4(0).toVar()
        for(const x of [0,1])for(const y of [0,1]){
          const centre=base.add(vec2(x+.5,y+.5))
          const tap=field.sample(centre.div(size)).level(0).toVar()
          const w=delta.sub(vec2(x,y)).abs().oneMinus()
          const match=fade(tolerance.mul(.24),tolerance,tap.a.sub(depth).abs())
          sum.addAssign(vec4(tap.rgb,1).mul(w.x).mul(w.y).mul(match))
        }
        const paths=sum.xyz.div(sum.w.max(.15))
        const view=inverse.mul(vec4(at.sub(.5).mul(vec2(2,-2)),0,1)).xyz
        const mu=dot(world.mul(vec4(view.normalize(),0)).xyz,sunDir).clamp(-1,1)
        // Henyey-Greenstein forward scattering with a soft shoulder on
        // the sunward reach. The underlying aerial perspective is retained.
        const d=mu.mul(-1.32).add(1.4356)
        const mie=float(.5644).div(d.mul(d.sqrt()).add(.47))
        const sunlit=paths.y.div(paths.x.max(.001))
        const fill=mix(vec3(.57,.65,.76),vec3(.207,.225,.305),dusk)
        const sky=mix(fill,vec3(.033,.061,.116),night)
        const key=vec3(.95,.56,.201).mul(sunlit).mul(mie.mul(.82).add(.109)).mul(dusk)
        const amber=vec3(1.02,.656,.30).mul(mie.mul(.42).add(.68))
        const haze=paths.z.mul(.00152).mul(dusk)
        // The sheltered side of the channel picks up very little direct
        // light. Ease only the near inversion there so the ripples survive
        // under the bridge. Leave the far bank and valley aerosol intact.
        const shelter=fade(45,155,depth).mul(sunlit.oneMinus()).mul(dusk)
        const tau=paths.x.mul(.0071).mul(shelter.mul(-.32).add(1)).add(haze)
        const light=airlight(mix(sky.add(key),amber,haze.div(tau.max(.00001))))
        const opacity=exp(tau.mul(amount).negate()).oneMinus().mul(smoothstep(clear,full,z))
        result.assign(mix(result,light,opacity))
      })
      return result
    }
  }
  update(stage){
    this.amount.value=mistStrength(stage)
    this.field.autoUpdate=this.amount.value>0
  }
}
