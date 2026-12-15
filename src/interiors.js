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

// Each pane has a hemisphere looking out from its centre, sampled from
// the actual street meshes. Offset the ray to this point on the glass
// using the first hit distance. Do not mirror this side with the room.
function street(probes,id,from,ray,power,fresnel){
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
  const slate=vec3(.39,.357,.327).mul(taps.r)
  const sky=mix(vec3(.39,.655,.971),vec3(.98,.558,.371),power.w).mul(taps.g)
  const lamps=vec3(.76,.379,.124).mul(taps.b).mul(power.y)
  return slate.add(sky).mul(power.z).add(lamps).mul(fresnel.mul(.52).add(.069))
}

function room(atlas,reflection,power,lit,night){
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
    const sheet=texture(atlas)
    const read=(index,xy,mip)=>{
      const uv=vec2(index,frame.z.negate().add(7)).add(xy.clamp(0,1).mul(usable/256).add(8/256)).div(vec2(columns,rows))
      const sun=sheet.sample(uv).level(mip)
      // Both exposures share coverage. Screens and foliage use straight
      // alpha, the shell is solid. All radiances here are linear.
      const light=sun.rgb.mul(power.x)
      if(!lit)return vec4(light,sun.a)
      const artificial=sheet.sample(uv.add(vec2(.5,0))).level(mip).rgb.mul(power.y)
      if(!night)return vec4(light.add(artificial),sun.a)
      const seed=id.mul(.618034).add(frame.z.mul(.317)).fract()
      const tint=roomTint(seed)
      const shade=index===7?.84:index===6?1.09:1
      return vec4(light.add(artificial.mul(mix(vec3(1),tint.mul(shade),night))),sun.a)
    }
    const result=read(page,hit,level(vec3(end,dz))).rgb.toVar()
    const place=(index,z,xy)=>{
      const sample=read(index,xy,level(xy)).toVar()
      const edge=xy.sub(.5).abs()
      const mask=smoothstep(.495,.5,edge.x.max(edge.y)).oneMinus().mul(t.greaterThan(z).select(1,0))
      result.assign(mix(result,sample.rgb,mask.mul(sample.a)))
    }
    place(5,1.90,coord(start.add(slope.mul(1.90))))
    place(6,.904,coord(start.add(slope.mul(.904))))
    place(7,.081,offset.add(slope.mul(.081)).div(frame.xy.mul(2)).add(.5))
    const fresnel=ratio.oneMinus().clamp(0,1).pow(5)
    const reflect=street(texture(reflection),id,glass,vec3(view,facing).normalize(),power,fresnel)
    const edge=frame.xy.sub(glass.abs())
    const reveal=smoothstep(.011,.108,edge.x.min(edge.y)).mul(.27).add(.73)
    return result.mul(fresnel.oneMinus()).mul(reveal).add(reflect)
  })()
}

export class Upstairs {
  constructor(night){this.night=night}
  power=uniform(new T.Vector4(.24,0,1,0)).setGroup(renderGroup)
  paint(mesh,atlas,reflection){
    const src=mesh.material
    const m=new T.MeshStandardNodeMaterial({
      name:src.name,vertexColors:true,side:T.FrontSide,color:0x626568,
      roughness:.165,metalness:.09,envMapIntensity:.91
    })
    m.emissiveNode=room(atlas,reflection,this.power,src.name.endsWith(' | Veille'),this.night)
    mesh.material=m
  }
  update(stage,lamps){
    const sky=1-stage.hour
    this.power.value.set(.006+sky*(.219-.083*stage.dusk-.046*stage.rain),lamps*.78,
      .013+sky*(.672-.287*stage.dusk-.229*stage.overcast),stage.daylight.red*.86+stage.dusk*.13)
  }
}
