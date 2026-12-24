import * as T from 'three/webgpu'
import {Fn,attribute,cameraPosition,normalWorldGeometry,positionWorld,
  renderGroup,texture,uniform,float,vec2,vec3,vec4,dot,mix,smoothstep,dFdx,dFdy} from 'three/tsl'

// Depths and axes follow blender_src/logis.py. The clear opening is a
// rectangle in metres about its centre. Project a ray through the entire
// pane, so the room stays continuous under the real wooden crossbars.
const width=3.76,height=3.14,depth=3.12
const half=vec2(width/2,height/2)
const columns=16,rows=8,usable=240

// Quadratic fit to the Planckian locus in linear sRGB, normalised
// to red for 2400–5600 K. Exposure is controlled separately.
export function kelvin(temperature){
  const t=float(temperature).sub(2400).div(3200).clamp()
  return vec3(1,t.mul(t.mul(-.216).add(.725)).add(.351),
    t.mul(t.mul(.217).add(.508)).add(.054))
}

// Divide out the incandescent source in blender_src/logis.py, retaining
// a little of its bounced warmth on the furnishings and curtains.
export function roomTint(seed){
  const study=smoothstep(.83,.96,seed)
  const temperature=mix(mix(2500,3500,smoothstep(.08,.71,seed)),5200,study)
  const balance=kelvin(temperature).div(vec3(1,.55,.29))
  return mix(vec3(1),balance,.84).mul(mix(1.19,.87,study))
}

// Take derivatives of the continuous hit, before selecting an atlas page.
// This avoids wide bands of blur at the junctions between walls. The
// gutters insulate the first three mips, including the transparent cards.
function level(q){
  const u=dFdx(q),v=dFdy(q)
  return dot(u,u).max(dot(v,v)).mul(usable**2).max(1).log2().mul(.5).min(3)
}

// Two air-glass interfaces return a little over 8% head on, and nearly the
// whole street at a grazing angle.
export const paneReflectance=cosine=>float(cosine).oneMinus().clamp(0,1).pow(5).mul(.86).add(.092)

// Old drawn glass is never quite flat, and no two casements close alike.
// Lean each leaf by a few milliradians and add a slow ripple, so adjoining
// panes catch different parts of the same sky without blurring either.
function drawnGlass(ray,local,id){
  const seed=id.mul(.754878).add(local.x.greaterThan(0).select(.37,0)).fract()
  const lean=vec2(seed.sub(.5),seed.mul(7.31).fract().sub(.5)).mul(.075)
  const wave=vec2(local.y.mul(9.1).add(seed.mul(19)).sin(),local.x.mul(12.7).add(local.y.mul(3.7)).add(seed.mul(31)).sin())
  return ray.add(vec3(lean.add(wave.mul(.026)),0)).normalize()
}

// Each pane has a hemisphere looking out from its centre, sampled from
// the actual street meshes. Offset the ray to this point on the glass
// using the first hit distance. Do not mirror this side with the room.
function street(probes,id,from,ray,power,sun,glow,reflectance){
  const origin=vec2(id.mod(8),float(8).sub(id.div(8).floor()))
  const map=p=>p.xy.div(p.z.add(1).sqrt())
  const sample=(xy,lod)=>{
    const address=origin.add(.5).add(xy.mul(60/128)).div(vec2(8,9))
    return probes.sample(address).level(lod)
  }
  const p=map(ray).toVar()
  const lod=level(p.mul(.25)).min(2)
  const inverse=sample(p,lod).a.sub(.2).mul(1/3.2).max(0)
  const corrected=map(ray.add(vec3(from.mul(inverse),0)).normalize())
  const taps=sample(corrected,lod).toVar()
  // Scene-linear radiance, so bright sky stays above diffuse stone until
  // the camera's own shoulder. The low band carries the horizon glow.
  const slate=mix(vec3(.98,.84,.67),vec3(.74,.55,.45),power.w).mul(taps.r)
  const high=smoothstep(.04,.62,ray.y)
  const blue=mix(vec3(1.02,1.31,1.6),vec3(.36,.8,1.52),high)
  const gold=mix(vec3(1.22,.68,.34),vec3(.5,.53,.83),high)
  const sky=mix(blue,gold,power.w).mul(taps.g)
  // The solar image, spread by the ripples. The probe's own sky opening
  // hides it wherever a roof or a tree stands in front.
  const near=dot(ray,sun).max(0)
  const near2=near.mul(near),near4=near2.mul(near2),near8=near4.mul(near4)
  const near16=near8.mul(near8),near32=near16.mul(near16)
  const glare=near8.mul(.05).add(near32.mul(near32).mul(.95))
  const lamps=vec3(1.24,.62,.2).mul(taps.b).mul(power.y)
  return slate.add(sky).mul(power.z).add(glow.mul(glare).mul(taps.g)).add(lamps).mul(reflectance)
}

function room(atlas,reflection,{power,sun,glow},lit,night){
  // Fetch constant size and style in the vertex shader. Four metres of
  // signed U per style and four of V per probe survive the packed glTF.
  const a=attribute('uv','vec2')
  const code=a.x.mul(.25).round()
  const id=a.y.mul(.25).round().toVarying().setInterpolation('flat')
  const local=a.sub(a.mul(.25).round().mul(4))
  const frame=vec4(local.x.abs(),local.y.abs(),code.mod(8),
    code.lessThan(8).select(1,-1)).toVarying().setInterpolation('flat')
  return Fn(()=>{
    const eye=cameraPosition.sub(positionWorld)
    const n=normalWorldGeometry
    const facing=dot(n,eye).abs().max(.001)
    const ratio=facing.div(eye.length().max(.001))
    const view=vec2(dot(eye.xz,vec2(n.z,n.x.negate())),eye.y).negate().toVar()
    const orientation=vec2(frame.w,1)
    const slope=view.div(facing).mul(orientation).toVar()
    const glass=vec2(local.x,local.y.negate()).toVar()
    const offset=glass.mul(orientation)
    const sill=float(.78)
    const start=offset.add(vec2(0,frame.y.add(sill).sub(height*.5))).toVar()
    const coord=p=>p.div(vec2(width,height)).add(.5)

    // Intersect in 2D with the left/right walls and floor/ceiling. The
    // rear is a cap on the travel distance, including a straight-on ray.
    const delta=half.sub(start.mul(slope.sign())).div(slope.abs().max(.00001)).toVar()
    const t=delta.x.min(delta.y).min(depth).max(0).toVar()
    const end=coord(start.add(slope.mul(t))).toVar()
    const dz=t.div(depth)
    const side=delta.x.lessThan(delta.y)
    const back=delta.x.min(delta.y).greaterThanEqual(depth)
    const page=back.select(0,side.select(slope.x.lessThan(0).select(1,2),slope.y.greaterThan(0).select(3,4)))
    const hit=back.select(end,side.select(vec2(dz,end.y),vec2(end.x,dz)))
    // Sunlight through the opening. From a point in the room, follow the
    // real solar ray back to the sash and test the two leaves around the
    // centre stile. The street probe decides whether that sun is blocked.
    const beam=vec3(dot(sun.xz,vec2(n.z,n.x.negate())),sun.y,dot(sun.xyz,n)).toVar()
    const facingSun=smoothstep(.02,.16,beam.z).toVar()
    const origin=vec2(id.mod(8),float(8).sub(id.div(8).floor()))
    const outlook=beam.xy.div(beam.z.max(0).add(1).sqrt())
    const probe=texture(reflection)
    const clearing=probe.sample(origin.add(.5).add(outlook.mul(60/128)).div(vec2(8,9))).level(1).g
    const sunshine=glow.xyz.mul(clearing.mul(facingSun)).toVar()
    const shine=beam.xy.mul(orientation).div(beam.z.max(.08)).toVar()
    const patch=z=>{
      const q=offset.add(slope.add(shine).mul(z)).abs()
      const soft=float(z).mul(.018).add(.012)
      const inside=smoothstep(soft.negate(),soft,frame.xy.sub(q))
      return inside.x.mul(inside.y).mul(smoothstep(soft.negate(),soft,q.x.sub(.034)))
    }
    // Daylight falls away from the sash. Lamps are hung in the room and
    // keep their full strength against the back wall.
    const seed=id.mul(.618034).add(frame.z.mul(.317)).fract().toVar()
    const evening=night?night.max(glow.w).clamp(0,1):glow.w
    const tint=roomTint(seed),wattage=seed.mul(5.17).fract().mul(.75).add(.72)
    const sheet=texture(atlas)
    const read=(index,xy,mip,z)=>{
      const uv=vec2(index,frame.z.negate().add(7)).add(xy.clamp(0,1).mul(usable/256).add(8/256)).div(vec2(columns,rows))
      const day=sheet.sample(uv).level(mip)
      // Both exposures share coverage. Screens and foliage use straight
      // alpha, the shell is solid. All radiances here are linear.
      const spread=mix(1.5,.6,smoothstep(0,depth,z))
      const light=day.rgb.mul(sunshine.mul(patch(z)).add(power.x.mul(spread)))
      if(!lit)return vec4(light,day.a)
      // The bake is display-referred. Reopen its bulbs and lit walls so a
      // lamp sits well above the plaster it illuminates.
      const baked=sheet.sample(uv.add(vec2(.5,0))).level(mip).rgb
      const peak=baked.r.max(baked.g).max(baked.b)
      const artificial=baked.mul(peak.mul(peak).mul(1.3).add(.82)).mul(power.y).mul(wattage)
      const shade=index===7?.84:index===6?1.25:1
      return vec4(light.add(artificial.mul(mix(vec3(1),tint.mul(shade),evening))),day.a)
    }
    const result=read(page,hit,level(vec3(end,dz)),t).rgb.toVar()
    const place=(index,z,xy)=>{
      const sample=read(index,xy,level(xy),float(z)).toVar()
      const edge=xy.sub(.5).abs()
      const mask=smoothstep(.495,.5,edge.x.max(edge.y)).oneMinus().mul(t.greaterThan(z).select(1,0))
      result.assign(mix(result,sample.rgb,mask.mul(sample.a)))
    }
    place(5,1.90,coord(start.add(slope.mul(1.90))))
    place(6,.904,coord(start.add(slope.mul(.904))))
    place(7,.081,offset.add(slope.mul(.081)).div(frame.xy.mul(2)).add(.5))
    const reflectance=paneReflectance(ratio)
    const mirror=drawnGlass(vec3(view,facing).normalize(),glass,id)
    const reflect=street(probe,id,glass,mirror,power,beam,glow.xyz,reflectance)
    const edge=frame.xy.sub(glass.abs())
    // The putty line, and the deeper shadow cast into the room by the
    // head of the sash and the meeting stiles of the two leaves.
    const line=smoothstep(.004,.034,edge.x.min(edge.y))
    const head=smoothstep(.01,.3,edge.y.add(glass.y.lessThan(0).select(.3,0)))
    const stile=smoothstep(.018,.1,glass.x.abs())
    const reveal=smoothstep(.011,.13,edge.x.min(edge.y)).mul(.38).add(.62)
      .mul(head.mul(.34).add(.66)).mul(stile.mul(.2).add(.8))
    return result.mul(reflectance.oneMinus()).mul(reveal).add(reflect.mul(line.mul(.45).add(.55)))
  })()
}

export class Upstairs {
  constructor(night){this.night=night}
  power=uniform(new T.Vector4(.24,0,1,0)).setGroup(renderGroup)
  sun=uniform(new T.Vector3(0,1,0)).setGroup(renderGroup)
  // Linear colour of the direct sun on the glass, and the hour of the lamps.
  glow=uniform(new T.Vector4()).setGroup(renderGroup)
  paint(mesh,atlas,reflection){
    const src=mesh.material
    const m=new T.MeshStandardNodeMaterial({
      name:src.name,vertexColors:true,side:T.FrontSide,color:0x24292c,
      roughness:.095,metalness:0,envMapIntensity:.6
    })
    m.emissiveNode=room(atlas,reflection,this,src.name.endsWith(' | Veille'),this.night)
    mesh.material=m
  }
  update(stage,lamps){
    const {hour,dusk,rain,overcast,daylight,colour,sunVector}=stage
    const sky=1-hour
    this.power.value.set(.006+sky*(.27-.12*dusk-.075*rain),lamps*(.82+1.05*dusk),
      .013+sky*(1.02-.26*dusk-.5*overcast),Math.min(1,daylight.red*.5+dusk*.72))
    this.sun.value.copy(sunVector)
    // The moon shares the scene light. It must not throw a sun patch.
    const direct=daylight.lunar?0:.62*colour.beam*sky
    this.glow.value.set(colour.red*direct,colour.green*direct,colour.blue*direct,Math.min(1,hour+dusk))
  }
}
