import {surveySteps} from './survey-steps.js'
import * as T from 'three/webgpu'
import {attribute,cameraPosition,cameraViewMatrix,dFdx,dFdy,dot,float,fwidth,materialColor,materialReference,mix,normalMap,normalViewGeometry,
  normalWorldGeometry,output,positionWorld,roughness,smoothstep,texture,uv,vec2,vec3,vec4} from 'three/tsl'
import {Grid,clamp,random,smooth} from './math.js'
import {stoneLight} from './stone-light.js'
import {copyPositions} from './landmark-streams.js'
import {boundaryEdges,kerbEdges,heightNormal} from './road-craft.js'
import {splitterAt} from './verges.js'
import {SUN_LAYER} from './shadows.js'
import {trafficSpecs} from './vehicles.js'

const {cos,sin,abs,min,max,hypot,floor}=Math
const p=positionWorld.xz
const fall=(a,b,x)=>smoothstep(a,b,x).oneMinus()
const centred=x=>x.sub(.5)
const worldSlope=v=>cameraViewMatrix.mul(vec4(v.x,0,v.y,0)).xyz

// Survey axes shared with martin_site, juillet_site and boyer_site. V points
// to the platform at the station and towards the car park at the cinema.
function frame(x,z,angle){
  const c=cos(angle),s=sin(angle)
  return {x,z,c,s,at:(u,v)=>[x+c*u+s*v,z-s*u+c*v]}
}
const gare=frame(354.5,62.3,Math.atan2(11.7,26.5))
const mairie=frame(268.933,44.755,-53.28*Math.PI/180)
const boyer=frame(189.5,-263.55,12.58*Math.PI/180)

// Surveyed raised lawn outlines from place_juillet, including the two
// long beds flanking the sculpture. Blender Y runs opposite to local V.
const beds=[
  [[-100.776,-27.539],[-98.6,-28.267],[-89.431,-20.96],[-91.168,-19.066]],
  [[-86.665,-21.509],[-81.066,-20.879],[-81.061,-15.919],[-88.059,-17.953]],
  [[-77.406,-20.41],[-76.548,-20.431],[-76.584,-16.248],[-77.854,-16.176]],
  ...[[-73.297,-57.784,1.836],[-39.181,-19.493,2.185]].map(([a,b,y])=>
    [[a,y-1.534],[b,y-1.534],[b,y+1.472],[a,y+1.472]])
].map(loop=>loop.map(([u,v])=>mairie.at(u,-v)))

function limestone(tile,bytes){
  const n=512
  const map=tile(bytes,n,'Touraine · grave et silex')
  map.anisotropy=4
  return map
}

// Local 128 m charts. Unlike the repeating grain these never wrap.
// R: plinths / hedge feet, G: turning tyres, B: approaches to doorways.
// A is independent: bare shoulders at the lake and coach wheels at Martin.
const charts=[[158,-40],[285,-24],[143,-287],[-582,-388]]
// The two unused alpha quadrants and the green channels outside Boyer
// hold wall feet without reducing the 8 texels/metre of the civic atlas.
const feet=[[-61,-81],[55,-81],[-41,-715],[82,-715]]
const lake=[810,-615]
const turning=[240,6]
export function contactStrokes(net){
  const strokes=[]
  const stroke=(...args)=>strokes.push(args)
  function walls(origin,slot,channel){
    const [x,z]=origin,seen=new Set()
    for(let a=x;a<=x+128;a+=4)for(let b=z;b<=z+128;b+=4){
      for(const s of net.walls.at(a,b)){
        if(seen.has(s))continue
        seen.add(s)
        if(s.feature.base>net.groundAt(s.x,s.z)+1)continue
        stroke(origin,slot,channel,s.x,s.z,s.x+s.dx,s.z+s.dz,.36)
      }
    }
    for(const q of net.map.quarters??[])for(const {name,ring} of q.floors){
      if(!/Escalier|Palier|Rampe/.test(name))continue
      for(let i=0;i<ring.length;i++)stroke(origin,slot,channel,...ring[i],...ring[(i+1)%ring.length],.32)
    }
  }
  for(const [slot,origin] of charts.entries())walls(origin,slot,0)
  for(const [slot,origin] of feet.entries())walls(origin,slot,slot<2?1:3)
  for(const ring of beds)for(let i=0;i<ring.length;i++)
    stroke(charts[0],0,0,...ring[i],...ring[(i+1)%ring.length],.37)
  // Passenger building step and paths from the platform doors and civic steps.
  const approach=(i,a,b)=>stroke(charts[i],i,2,...a,...b,1.18)
  stroke(charts[1],1,0,...gare.at(-5.22,-6.32),...gare.at(5.22,-6.32),.33)
  for(const u of [-6.4,0,6.4])approach(1,gare.at(u,-6.32),gare.at(u+4,-10))
  for(const q of net.map.quarters??[])if(q.asset==='pellet')for(const f of q.floors){
    if(f.name!=='Escalier')continue
    const [x,z]=f.ring[0]
    approach(0,[x,z],[x-3.1,z+2.35])
  }
  // Two quarter-turn traces continuous with the one-way aisle centrelines.
  for(const v of [34.69,50.15,65.57])for(const side of [-1,1])for(const tyre of [-.76,.76]){
    const r=3.63+tyre
    let a=boyer.at(1.94-3.63,v+side*(3.63-r))
    for(let i=1;i<=16;i++){
      const angle=Math.PI*i/32
      const b=boyer.at(1.94-3.63+r*sin(angle),v+side*(3.63-r*cos(angle)))
      stroke(charts[2],2,1,...a,...b,.55,.88)
      a=b
    }
  }
  // Cars wind out of their stalls before straightening in the aisle.
  // Stop stamping when the trace reaches the compacted through tracks.
  for(const car of net.map.parked??[]){
    if(car.x<165||car.x>217||car.z< -245||car.z> -179)continue
    const f=frame(car.x,car.z,car.yaw),rng=random(car.seed)
    for(const dir of [-1,1]){
      const [x,z]=f.at(0,dir*3)
      if(net.contact.lookup(x,z)?.code!==2)continue
      const turn=rng()<.5?-1:1,reach=1.6+rng()*1.04
      const weight=.43+rng()*.39
      for(const wheel of [-.745,.745]){
        let a=f.at(wheel,dir*2.18)
        for(let i=1;i<=9;i++){
          const t=i/9,b=f.at(wheel+turn*.98*t*t,dir*(2.18+reach*t))
          stroke(charts[2],2,1,...a,...b,.36+.17*t,weight*(1-t*t))
          a=b
        }
      }
    }
  }
  for(const w of net.map.ways)if(w.name==='Allée du Lac'&&w.route)
    for(const e of w.route.edges)stroke(lake,0,3,e.x,e.z,e.x+e.dx,e.z+e.dz,w.width*.5+4)

  // The repeated sweep of a coach from the Kiosque kerb into the turning
  // apron. Offset the wheels along the tangent normal, including the rear
  // axle's tighter track. This channel affects only asphalt fragments.
  function sweep(control,strength){
    const path=new T.CatmullRomCurve3(control.map(([x,z])=>new T.Vector3(x,0,z)))
    for(const offset of [-1.01,1.01,-.74,.81]){
      let a
      for(let i=0;i<=72;i++){
        const t=i/72,b=path.getPoint(t),n=path.getTangent(t)
        const rear=abs(offset)<1
        const track=offset+(rear?.53:0)*sin(Math.PI*t)
        b.x-=track*n.z;b.z+=track*n.x
        const weight=strength*(rear?.53:1)*smooth(0,.15,t)*(1-smooth(.79,1,t))
        if(a){
          stroke(turning,1,3,a.x,a.z,b.x,b.z,.65,weight*.44)
          stroke(turning,1,3,a.x,a.z,b.x,b.z,.296,weight)
        }
        a=b
      }
    }
  }
  sweep([stop.at(24,1.53),stop.at(9.7,1.54),[282.4,59.25],[276.6,65.9],[279.1,72.4],
    [288.3,73.43],gare.at(-49,-15.38)],.94)
  sweep([[267.5,74.62],[281,73.3],[290,68.45],[299.3,65.38],gare.at(-36,-16.53)],.61)
  return strokes
}

function contacts(bytes){
  const map=new T.DataTexture(bytes,2048,2048)
  map.name='Langeais · seuils et circulation'
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  function read(origin,slot){
    const q=p.sub(vec2(...origin)).div(128)
    const fade=fall(.49,.5,centred(q.x).abs().max(centred(q.y).abs()))
    return texture(map,q.add(vec2(slot&1,slot>>1)).mul(.5)).mul(fade)
  }
  const slot=p.x.lessThan(0).select(3,p.y.lessThan(-150).select(2,p.x.lessThan(285).select(0,1)))
  const origin=slot.equal(3).select(vec2(...charts[3]),slot.equal(2).select(vec2(...charts[2]),
    slot.equal(0).select(vec2(...charts[0]),vec2(...charts[1]))))
  const q=p.sub(origin).div(128),offset=vec2(slot.mod(2),slot.div(2).floor())
  const fade=fall(.49,.5,centred(q.x).abs().max(centred(q.y).abs()))
  const plateau=p.y.lessThan(-403),east=p.x.greaterThan(plateau.select(84,61))
  const foot=plateau.select(east.select(vec2(...feet[3]),vec2(...feet[2])),
    east.select(vec2(...feet[1]),vec2(...feet[0])))
  const st=p.sub(foot).div(128)
  const texel=texture(map,st.add(vec2(east.select(1,0),plateau.select(1,0))).mul(.5))
  const outside=centred(st).abs()
  const wall=plateau.select(texel.a,texel.g).mul(fall(.49,.5,outside.x.max(outside.y)))
  const local=texture(map,q.add(offset).mul(.5)).rgb.mul(fade)
  return {site:vec3(local.r.max(wall),local.gb),lake:read(lake,0).a,civic:fade,
    wheels:read(turning,1).a}
}

function aggregate(map,grain){
  const a=texture(map,p.div(1.24))
  const b=texture(map,vec2(dot(p,vec2(.8,.6)),dot(p,vec2(-.6,.8))).div(2.86))
  const fines=texture(grain,p.div(5.37))
  const px=fwidth(p).length()
  const t=smoothstep(.22,.8,fines.g).mul(.4).add(.24)
  const tilt=vec2(b.x.mul(.8).sub(b.y.mul(.6)),b.x.mul(.6).add(b.y.mul(.8))).sub(vec2(.1,.7))
  const slope=mix(centred(a.rg),tilt,t).mul(fall(.016,.09,px))
  const chip=centred(mix(a.b,b.b,t)),dust=centred(fines.a)
  return {map,chip,slope,dust,brush:centred(a.a),px,fines}
}

// Only compress the shoulder of the already-lit colour. The street output
// hook can still encode its negative rain film and add passing headlights.
function limitMineral(m){
  // Use the finished GGX roughness (including wetness and normal variance).
  // Leave matte chalk near the old shoulder, but let a polished facet
  // approach the sky's 4.2 scene-linear ceiling before the print curve.
  const width=fall(.29,.76,roughness).mul(2.94).add(.39)
  const peak=output.r.max(output.g).max(output.b).max(.87),d=peak.sub(.87)
  m.outputNode=vec4(output.rgb.mul(d.mul(width).div(d.add(width)).add(.87).div(peak)),output.a)
}

function matte(m,stage,rough,slope,film){
  const wet=stage.optics.wetness
  limitMineral(m)
  const variance=fwidth(slope).length().mul(.36).min(.18)
  m.roughnessNode=mix(rough.add(variance).clamp(.72,.99),rough.mul(.56).add(variance),wet)
  m.normalNode=normalViewGeometry.add(worldSlope(slope)).normalize()
  if(film)m.rainFilm=film.mul(stage.skylight.openness.mul(.78).add(.22))
}

// Separate crushed stone from the matte binder while a chip still covers
// a pixel. Each threshold is centred on its mean over the raster, so the
// carriageway keeps its tone where the mip chain takes over.
export const chipFacets={stone:[.1,.29],bitumen:[-.21,-.05]}
export const chipMeans={chip:.057,stone:.201,bitumen:.107}
function crushed({chip,px}){
  const near=fall(.012,.07,px)
  return {stone:smoothstep(...chipFacets.stone,chip).sub(chipMeans.stone).mul(near),
    bitumen:fall(...chipFacets.bitumen,chip).sub(chipMeans.bitumen).mul(near)}
}

// Unroll the north footway from the parking return to the crossing. These
// are the NORD kerb vertices in the station's metre frame (martin.py).
// Along the straight parking inset the setback is exactly four courses.
function stationFootway(part){
  const rim=[[4.729,-19.941],[6.988,-19.392],[10.286,-17.981],[14.648,-15.726],
    [16.346,-15.089],[18.611,-14.667],[19.842,-14.649]]
  const {pos,uv}=part
  for(let i=0;i<pos.length/3;i++){
    const x=pos[3*i]-gare.x,z=pos[3*i+2]-gare.z
    const u=x*gare.c-z*gare.s,v=x*gare.s+z*gare.c
    // Continue the straight run past the west end so triangles straddling
    // the parking return interpolate within a single UV frame.
    if(v> -14)continue
    let along=u-rim[0][0],across=v-rim[0][1]
    if(along>.02){
      let start=0,best=Infinity
      for(let j=1;j<rim.length;j++){
        const [a,b]=rim[j-1],dx=rim[j][0]-a,dz=rim[j][1]-b,len=hypot(dx,dz)
        const run=((u-a)*dx+(v-b)*dz)/len
        const inset=((v-b)*dx-(u-a)*dz)/len
        const distance=inset**2+(run-clamp(run,0,len))**2
        if(distance<best){best=distance;along=start+run;across=inset}
        start+=len
      }
    }
    uv[2*i]=along
    uv[2*i+1]=across
  }
}

// Raised splitters are disconnected pieces of sidewalk in the land TIN.
// The projected 'island' markings are flat limestone, including at the mairie.
// Unroll each pour from its nose. Keep the two approach slips separate from
// the long footways flanking the junction and the north bridge landing.
// Outside all ordinary planar UVs. U is metres along the pour and V is
// transverse distance. These UVs are otherwise unused by the WebGPU walk.
const pourOrigin=2048
export function splitterCharts({pos,uv}){
  for(let i=0;i<pos.length/3;i++){
    const x=pos[3*i],z=pos[3*i+2]
    const frame=splitterAt(x,z)
    if(!frame)continue
    const [u,v,a,c]=frame,dx=a-u,dz=c-v,len=hypot(dx,dz)
    uv[2*i]=pourOrigin+((x-u)*dx+(z-v)*dz)/len
    uv[2*i+1]=((z-v)*dx-(x-u)*dz)/len
  }
}

function refuge(m,stage,{surface},{chip,slope,dust,fines,px}){
  const {field,warp,wash,grit,detail}=surface,wet=stage.optics.wetness
  const here=uv().x.greaterThan(pourOrigin-1).select(1,0)
  const along=uv().x.sub(pourOrigin),nose=fall(.32,1.92,along)
  const inset=field.y.sub(.154),bank=fall(.012,.34,inset.sub(warp.mul(.58)))
  const sand=fall(.031,.211,inset.sub(warp.mul(.65))).mul(smoothstep(.29,.61,fines.r.add(dust.mul(.78))))
  const stain=fall(.008,.053,inset.add(dust.mul(.044)).add(warp.mul(.23)).abs())
    .mul(smoothstep(.28,.65,grit.r.add(wash.x)).mul(.72).add(.22))
  const near=fall(.024,.121,px)
  const pits=fall(-.23,-.072,chip.add(dust.mul(.35))).mul(near)
  const loss=smoothstep(.52,.75,fines.g.add(chip.mul(.56)).add(wash.y))
  const spall=fall(.019,.115,inset.add(dust.mul(.077)).abs()).mul(loss)
  const moss=smoothstep(.44,.67,grit.g.add(wash.x).add(dust.mul(.49))).mul(bank)
  // Slightly skewed transverse saw cuts. Preserve coverage at grazing
  // angles, and let an irregular fracture propagate away from the slot.
  const line=along.add(uv().y.mul(.084)).add(wash.y.mul(.051)).add(dust.mul(.023))
  const gap=centred(line.div(3.26).fract()).abs().mul(3.26)
  const width=fwidth(line).max(.006)
  const joint=gap.sub(.011).div(width).add(.5).clamp().oneMinus().min(float(.022).div(width))
  const crack=joint.max(grit.b.mul(.63)).max(detail.b.mul(.39))
  // A tyre clips the corner obliquely, leaving two torn rubber ribs.
  const sweep=inset.sub(along.mul(.141)).add(wash.x.mul(.12)).add(.036).abs()
  const rib=fall(.022,.061,sweep.sub(.063).abs().add(dust.mul(.038)))
  const scuff=nose.mul(rib.mul(.57).add(fall(.035,.18,sweep).mul(.32))).mul(loss.mul(.63).add(.41)).clamp()
  const grease=fall(.12,.49,vec2(along.sub(.81),uv().y.mul(1.6)).length().add(warp.mul(1.41)).add(dust.mul(.14)))
  const gritTone=chip.sub(chipMeans.chip).mul(1.13).add(dust.mul(.52)).mul(fall(.026,.132,px))
  // Pale cement paste survives in patches between exposed flint and
  // limestone. Only sheltered pockets keep the windblown fines and moss.
  const exposed=smoothstep(.32,.68,fines.r.add(wash.y.mul(.65)))
  const age=wash.x.mul(.49).add(centred(fines.g).mul(.39)).add(gritTone.mul(exposed.mul(.62).add(.66)))
  const base=mix(vec3(.313,.316,.311),vec3(.545,.516,.461),smoothstep(.26,.69,grit.r))
  const cast=base.mul(age.add(1).sub(bank.mul(.085)).max(.28))
  const sediment=mix(vec3(.42,.348,.242),vec3(.132,.14,.064),moss.mul(.82))
  const bed=mix(cast,sediment.mul(gritTone.add(1).max(.35)),sand.mul(.79).max(moss.mul(.49)))
  const colour=bed.mul(stain.mul(-.37).add(1)).mul(scuff.mul(-.62).add(1))
    .mul(crack.mul(-.57).add(1)).mul(wet.mul(-.42).add(1)).mul(grease.mul(-.31).add(1))
    .mul(pits.mul(-.39).sub(spall.mul(.24)).add(1))
  const depth=joint.mul(.004).add(spall.mul(.005)).add(pits.mul(.0018))
  const normal=heightNormal(depth.negate()).add(worldSlope(slope.mul(exposed.mul(.55).add(.58)))).normalize()
  m.colorNode=mix(m.colorNode,colour.clamp(),here)
  m.aoNode=mix(m.aoNode,stain.mul(-.22).sub(crack.mul(.26)).sub(spall.mul(.19)).sub(pits.mul(.14)).add(1).clamp(),here)
  m.normalNode=mix(m.normalNode,normal,here)
  m.roughnessNode=mix(m.roughnessNode,scuff.mul(-.19).add(.91).sub(wet.mul(.36)).sub(grease.mul(.24))
    .add(chip.mul(.11)).clamp(.3,.99),here)
  m.rainFilm=mix(m.rainFilm,bank.mul(.14).add(.27).add(crack.mul(.18)).mul(stage.skylight.openness),here)
  m.emissiveNode=m.emissiveNode.mul(here.oneMinus())
}

// The opaque kerb stream has a spare alpha byte. Tag whole ribbons using
// the same seven pours as the walk, retaining the survey's RGB shading.
// Duplicate lip vertices must settle together, independent of UV resets.
export function splitterKerbs({pos,uv,color}){
  for(let i=0;i<pos.length/3;i++){
    const x=pos[3*i],z=pos[3*i+2],v=uv[2*i+1]
    if(!splitterAt(x,z))continue
    color[4*i+3]=0
    // The eased face already meets the slab with as little as 0.4 mm
    // to spare. Chip only the inset top, which clears it by >=3.75 mm.
    if(v<.097||v>.1)continue
    const chip=smooth(-.23,.89,sin(x*7.7+z*4.3)+.53*cos(z*11.3-x*6.9))
    pos[3*i+1]-=chip*.0035
  }
}

function refugeKerb(m,wet,{chip,dust,fines}){
  const tint=attribute('color','vec4'),here=tint.a.oneMinus()
  const run=uv().x.mul(4),v=uv().y
  const grit=chip.add(dust.mul(.46)),width=fwidth(run).max(.004)
  const gap=run.sub(run.round()).abs()
  const cut=gap.add(grit.mul(.018)).sub(.009).div(width).add(.5).clamp().oneMinus()
    .min(float(.018).div(width))
  const end=fall(.011,.091,gap).mul(fall(.04,.18,width))
  const lip=fall(.003,.016,v.sub(.097).add(grit.mul(.012)).abs())
  const spall=smoothstep(.118,.33,grit.add(end.mul(.142))).mul(lip.max(end.mul(.55)))
  const seat=smoothstep(.115,.135,v.add(grit.mul(.019))).max(fall(.031,.057,v))
  const moss=smoothstep(.47,.69,fines.g.add(dust.mul(.53))).mul(seat.max(end.mul(.66)))
  const batch=run.floor().mul(2.39).add(1.7).sin()
  const stone=m.colorNode.mul(vec3(.91,.929,.945).add(batch.mul(vec3(.164,.127,.082))))
    .mul(chip.mul(.53).sub(spall.mul(.66)).add(1))
  const joint=mix(vec3(.251,.202,.145),vec3(.071,.084,.033),moss)
  const worn=mix(stone,joint.mul(wet.mul(-.38).add(1)),seat.mul(.43).max(moss.mul(.77)))
  m.vertexColors=false
  m.colorNode=mix(m.colorNode,worn.mul(cut.mul(-.74).add(1)),here).mul(tint.rgb).clamp()
  const recess=cut.mul(.005).add(spall.mul(.006)).mul(here)
  m.normalNode=m.normalNode.add(heightNormal(recess.negate()).sub(normalViewGeometry)).normalize()
  m.aoNode=m.aoNode.mul(cut.mul(.37).add(spall.mul(.24)).mul(here).oneMinus()).clamp()
  m.roughnessNode=m.roughnessNode.add(cut.mul(.16).add(spall.mul(.092)).mul(here)).clamp(.24,1)
}

function dalles(m,stage,street,detail,site,axis,kind){
  const {chip,slope,brush,dust,px,fines}=detail
  const {surface,grain,lanternSheen}=street
  const wet=stage.optics.wetness,up=smoothstep(.83,.97,normalWorldGeometry.y)
  let across=vec2(axis.y.negate(),axis.x)
  const origin=p.y.lessThan(-150).select(vec2(boyer.x,boyer.z),p.x.greaterThan(285)
    .select(vec2(gare.x,gare.z),vec2(mairie.x,mairie.z)))
  const local=kind==='parvis'?p.sub(origin):p
  let st=vec2(dot(local,axis),dot(local,across))
  let pitch=kind==='walk'?materialReference('userData.slabPitch','vec2'):vec2(1.18,.786)
  if(kind==='parvis'){
    const north=p.x.greaterThan(285).and(st.y.lessThan(-14)).and(st.x.greaterThan(-33.08)).and(st.x.lessThan(21))
    // Keep the bevel normals in the same frame as the unrolled joints.
    const dx=dFdx(p),dy=dFdy(p),du=dFdx(uv().x),dv=dFdy(uv().x)
    const tangent=dx.mul(dv).sub(dy.mul(du))
    const direction=vec2(tangent.y.negate(),tangent.x).mul(dx.x.mul(dy.y).sub(dx.y.mul(dy.x)).sign())
    axis=north.select(direction.div(direction.length().max(1e-10)),axis)
    across=vec2(axis.y.negate(),axis.x)
    st=north.select(uv(),st)
    pitch=north.select(vec2(1.03,.608),pitch)
  }
  const pos=st.div(pitch),row=pos.y.floor()
  const grid=vec2(pos.x.add(row.mul(.5)),pos.y)
  const dye=texture(grain,grid.floor().add(.5).div(1024)).level(0).a.sub(.5)
  // A second independent draw for the warmth of each cast or sawn slab.
  const batch=centred(dye.mul(37.7).fract())
  // Integrate a 13 mm dark joint over its projected pixel. Differentiate
  // *before* staggering rows, so a change of course cannot widen the saw cut.
  const w=fwidth(st).max(vec2(.001))
  const face=centred(grid.add(.5).fract()).mul(pitch)
  const eye=cameraPosition.sub(positionWorld)
  const ray=vec2(dot(eye.xz,axis),dot(eye.xz,across)).div(eye.y.max(.24)).clamp(-3,3)
  // One short height-field step across the 3.5 mm recess. Stop displacing
  // as soon as the bevel itself is smaller than the pixel.
  const depth=fall(.003,.019,face.x.abs().min(face.y.abs())).mul(fall(.008,.04,px))
  const q=face.sub(ray.mul(depth.mul(.0035)))
  const cut=q.abs().sub(.0065).div(w).add(.5).clamp().oneMinus().min(vec2(.014).div(w))
  const fade=fall(.24,.74,px),joint=cut.x.max(cut.y).mul(fade)
  // Narrow cross courses of darker limestone demarcate the larger panels.
  const band=centred(pos.y.div(5).add(.5).fract()).abs().mul(pitch.y).mul(5)
  const width=w.y.mul(.54).max(.005)
  let strip=fall(width.negate(),width,band.sub(.076)).mul(fall(.13,.5,w.y))
  if(kind==='parvis'){
    // Two darker limestone courses follow the long planter rims and front
    // steps on Place du 14 Juillet. Filter their edges in metres too.
    const civic=st.x.greaterThan(-82).and(st.x.lessThan(-12)).and(p.x.lessThan(285))
      .and(p.y.greaterThan(-40))
    const outline=st.y.add(3.93).abs().min(st.y.sub(.786).abs())
    const band=fall(width.negate(),width,outline.sub(.172)).mul(fall(.32,.68,w.y))
    strip=strip.max(civic.select(band.mul(1.34),0))
  }
  const bevel=fall(vec2(.005),vec2(.019),q.abs()).mul(q.sign()).mul(fall(vec2(.009),vec2(.041),w))
  const lip=axis.mul(bevel.x).add(across.mul(bevel.y))
  const rake=dot(lip,stage.optics.sunDir.xz).max(0).mul(.21)
  const groove=joint.mul(dust.mul(.24).add(.53)).add(rake)
  const {wash,warp,field}=surface
  // Broom and run-off weathering. Long decimetre streaks follow the
  // course, and expose the aggregate where the laitance has worn through.
  // The same read's alpha is the 3 mm comb of the broom.
  const cast=kind==='parvis'?.45:1
  const weather=texture(grain,st.mul(vec2(.052,.33))),brushMark=centred(weather.a)
  const expose=smoothstep(.36,.6,weather.r.mul(.55).add(fines.r.mul(.45))).mul(cast)
  const arh=m.roughnessMap&&m.userData?.arhPacked?texture(m.roughnessMap,st.div(3.1)):null
  const arhPocket=arh?fall(.24,.68,arh.b):float(0)
  const arhRough=arh?arh.g.sub(.8).mul(.36):float(0)
  const arhAo=arh?arh.r.mul(.35).add(.65):float(1)
  const edge=fall(.024,.413,field.y.sub(warp)).max(site.r)
  const contact=edge.mul(fines.g.mul(.48).add(.74)).clamp()
  const recess=joint.max(fall(-.175,.027,chip).mul(.76)).max(arhPocket.mul(.42))
  const silt=contact.mul(recess.mul(.49).add(.51))
  const streak=smoothstep(.46,.72,weather.g).mul(contact.mul(.55).add(.4)).mul(cast)
  // Damp dirt creeps in from the saw cuts, unevenly along each edge. Fade
  // the margin out before it narrows to a pixel.
  const seep=fall(.004,.085,face.x.abs().min(face.y.abs()).sub(centred(surface.grit.g).mul(.07)))
    .mul(fall(.02,.1,px)).mul(cast)
  const mottle=surface.grit.r.sub(.454).mul(.34).add(centred(weather.g).mul(.4)).mul(cast)
  const grime=streak.mul(.36).add(contact.mul(.2*cast)).add(seep.mul(.17))
  const moss=smoothstep(.35,.68,fines.r.add(wash.y)).mul(recess)
  const soil=mix(vec3(.58,.49,.39),vec3(.33,.406,.267),moss)
  const tone=chip.mul(.49).add(brush.mul(.19)).add(brushMark.mul(.104)).add(dust.mul(.16))
    .add(dye.mul(.195+.2*cast)).add(1).add(chip.sub(chipMeans.chip).mul(expose).mul(.95))
    .add(mottle).add(dust.mul(.16*cast)).add(.09*cast).sub(grime).sub(strip.mul(.24)).sub(groove).sub(site.b.mul(.083)).sub(arhPocket.mul(.065))
  const tint=kind==='parvis'?vec3(.595,.609,.636):kind==='concrete'?vec3(.366,.349,.32):
    materialReference('userData.slabTint','vec3')
  const slab=tint.mul(tone.max(.105)).mul(vec3(batch.mul(.11).add(1),1,batch.mul(-.13).add(1)))
  const stone=slab.mul(surface.tint).mul(mix(vec3(1),soil,silt))
    .mul(wet.mul(contact.mul(-.12).sub(.29)).add(1))
  m.colorNode=kind==='concrete'?mix(materialColor.rgb,stone,up):stone
  m.aoNode=joint.mul(-.23).sub(contact.mul(.18)).add(1).mul(arhAo)
  m.emissiveNode=lanternSheen(stage,joint.oneMinus().mul(.62))
  const micro=slope.mul(expose.mul(.4).add(.45)).sub(lip.mul(.36)).mul(up)
  matte(m,stage,dye.mul(.089).add(.849).sub(site.b.mul(.067)).add(wash.y.mul(.125)).add(silt.mul(.053)).add(arhRough)
    .add(expose.mul(.07)).sub(streak.mul(.07)).add(seep.mul(.05)).add(mottle.mul(.3)),micro,
    joint.mul(.14).add(.235).add(contact.mul(.12)).mul(up))
  if(kind==='parvis')stoneLight(m,stage.optics.night,joint)
  if(kind==='concrete'){
    const original=normalMap(texture(m.normalMap,uv()),vec2(m.normalScale.x))
    m.normalNode=mix(original,m.normalNode,up).normalize()
    m.aoNode=mix(1,m.aoNode,up)
    m.emissiveNode=m.emissiveNode.mul(up)
  }
}

function grave(m,stage,street,detail,site,lot){
  const {chip,slope,dust,fines}=detail
  const {field,detail:coarse,large}=street.surface
  const wet=stage.optics.wetness
  const arh=m.roughnessMap&&m.userData?.arhPacked?texture(m.roughnessMap,p.div(2.8)):null
  const arhPocket=arh?fall(.18,.68,arh.b):float(0)
  const arhRough=arh?arh.g.sub(.82).mul(.36):float(0)
  const arhAo=arh?arh.r.mul(.35).add(.65):float(1)
  const track=(lot?field.x:street.paths.x).add(centred(fines.r).mul(lot?.022:.094))
  const wheel=fall(.06,.44,track).max(lot?site.g.mul(.59):fall(.08,.84,street.paths.y).mul(.61))
  const channel=fall(.21,.98,track).mul(.27).add(wheel.mul(.73))
  const edge=fall(.028,.35,field.y).max(site.r)
  const pressure=channel.mul(lot?1:coarse.g.mul(.51).add(.78)).mul(edge.oneMinus()).clamp()
  const loose=pressure.oneMinus()
  const grit=chip.mul(loose.mul(.79).add(.58)).add(dust.mul(.41))
  const rake=dot(slope,stage.optics.sunDir.xz).max(0).mul(loose).mul(.31)
  // Keep the bright fines between Boyer's tyre tracks free of the broad
  // binder variation used on the country paths. Preserve the chip relief.
  const base=lot?centred(fines.r).mul(.048).add(1.033):
    centred(fines.r).mul(.31).add(centred(coarse.g).mul(.17)).add(centred(large.g).mul(.11)).add(1)
  const tone=base.add(grit).add(rake).sub(pressure.mul(lot?.177:.39)).sub(edge.mul(.23)).sub(arhPocket.mul(.09))
  const chalk=lot?vec3(.689,.694,.702):vec3(.458,.366,.249)
  const flint=vec3(.64,.68,.74).mul(fall(-.31,-.13,chip).mul(.4)).oneMinus()
  m.colorNode=chalk.mul(flint).mul(tone.max(.13)).mul(wet.mul(pressure.mul(-.11).sub(.32)).add(1))
  m.aoNode=edge.mul(-.23).add(1).mul(arhAo)
  matte(m,stage,pressure.mul(-.157).add(.94).add(arhRough),slope.mul(loose.mul(.84).add(.36)),
    pressure.mul(.18).add(.142).add(edge.mul(.11)))
}

// A later drag exposes rough limestone through the old oil. Use world
// metres on both receivers so the multiplicative decal opens exactly
// over the dry, pale scratches in the parking material underneath.
function scrapes({fines,chip}){
  const along=dot(p,vec2(.883,.469)),across=dot(p,vec2(-.469,.883))
  const lane=across.add(centred(fines.g).mul(.087)).add(along.mul(.019))
  const gap=centred(lane.div(.376).fract()).abs().mul(.376)
  const mark=gap.min(gap.sub(.018).abs().add(.0018))
  const pixel=fwidth(lane).max(.001)
  const cut=fall(.003,.007,mark).mul(fall(.007,.036,pixel))
  return cut.mul(smoothstep(.405,.65,fines.r.add(chip.mul(.47))))
}

function paving(stage,net,street,detail){
  const {mats,batches}=stage,{site,lake:bank,civic:plaza,wheels}=contacts(stage.rasters.contacts)
  const {slope,chip,dust,fines}=detail
  const wet=stage.optics.wetness
  const replace=new Map()
  function material(key,name,shared=false){
    const src=mats[key],m=new T.MeshStandardNodeMaterial()
    T.MeshStandardMaterial.prototype.copy.call(m,src)
    m.name=name
    if(!shared){replace.set(src,m);mats[key]=m}
    return m
  }
  const along=f=>vec2(f.c,-f.s)
  const civic=p.y.lessThan(-150).select(along(boyer),p.x.greaterThan(285).select(along(gare),along(mairie)))
  const parvis=material('repair','Langeais · parvis',true)
  parvis.roughnessMap=mats.sidewalk.roughnessMap
  parvis.userData.arhPacked=!!parvis.roughnessMap&&!!mats.sidewalk.userData?.arhPacked
  dalles(parvis,stage,street,detail,site,civic,'parvis')
  const town=p.x.lessThan(0).select(vec2(.647,.7625),
    p.y.lessThan(-165).select(along(boyer),vec2(.5145,-.8575)))
  for(const key of ['sidewalk','concrete','cycle']){
    const m=material(key,'Dallage · '+key)
    if(key!=='concrete'){
      const walk=key==='sidewalk'
      m.userData.slabPitch=walk?new T.Vector2(.91,.606):new T.Vector2(1.18,.786)
      m.userData.slabTint=walk?new T.Vector3(.406,.374,.321):new T.Vector3(.49,.173,.155)
    }
    dalles(m,stage,street,detail,site,town,key==='concrete'?'concrete':'walk')
    if(key==='sidewalk')refuge(m,stage,street,detail)
  }
  const lot=material('repair','Place Léon Boyer · grave calcaire',true)
  lot.roughnessMap=mats.gravel.roughnessMap
  lot.userData.arhPacked=!!lot.roughnessMap&&!!mats.gravel.userData?.arhPacked
  grave(lot,stage,street,detail,site,true)
  for(const key of ['gravel','path'])grave(material(key,'Calcaire · '+key),stage,street,detail,site,false)
  const paint=material('paint','Marquage · résine')
  for(const {part,obj} of batches){
    const {g}=part
    if(replace.has(obj.material))obj.material=replace.get(obj.material)
    if(obj.material===mats.sidewalk)splitterCharts(part)
    if(obj.material===mats.kerb)splitterKerbs(part)
    // An override is a finish, not a change to the TIN contact class.
    // Roadwork repairs and the bus depot keep their bituminous material.
    if(g.finish==='repair'){
      if(g.m==='sidewalk'&&g.c[0]>285)stationFootway(part)
      if(g.m==='road')obj.material=lot
      if(g.m==='sidewalk'||g.m==='paving')obj.material=parvis
    }
    if(g.m==='parking'&&g.finish==='road')obj.material=mats.parking
  }
  const parking=mats.parking
  const road=mats.road
  const {large,detail:grain,grit,field}=street.surface
  const tread=wheels.mul(grain.g.mul(.57).add(dust.mul(.59)).add(.71)).clamp()
  const verge=fall(.022,.31,field.y).mul(centred(grit.r).add(.78))
  const binder=centred(large.r).mul(.39).add(centred(grain.g).mul(.26))
  const fragments=chip.mul(.58).add(dust.mul(.29)).mul(fall(.018,.105,detail.px))
  const {stone,bitumen}=crushed(detail),facet=slope.mul(wet.mul(-.21).add(.36))
  const mineral=stone.mul(.54).sub(bitumen.mul(.42))
  road.colorNode=road.colorNode.mul(binder.add(fragments).add(1).sub(tread.mul(.41)).sub(verge.mul(.18)))
  road.roughnessNode=road.roughnessNode.sub(tread.mul(.118)).add(chip.mul(.073)).clamp(.27,.98)
  // Tyres burnish the proud stones and leave the binder between them dull.
  // Gambetta's strip shares the dressing, but not over its printed setts.
  const spread=fwidth(facet).length().mul(.22).min(.09)
  for(const m of [road,mats.ruban]){
    const gloss=stone.mul(m.roadPolish.mul(.17).add(.07)).sub(bitumen.mul(.06))
    m.colorNode=m.colorNode.mul(mineral.mul(m.tarmac).add(1).max(.2)).clamp()
    m.roughnessNode=m.roughnessNode.add(spread.sub(gloss).mul(m.tarmac)).clamp(.27,.98)
    m.normalNode=m.normalNode.add(worldSlope(facet.mul(m.tarmac).mul(m.roadPolish.mul(-.39).add(1)))).normalize()
  }
  limitMineral(road)
  parking.color.setRGB(.86,.855,.84)
  const scrape=scrapes(detail)
  parking.colorNode=parking.colorNode.mul(chip.mul(.48).add(mineral.mul(.6)).add(.99))
    .add(vec3(.137,.12,.086).mul(scrape).mul(wet.mul(-.52).add(1)))
  parking.roughnessNode=mix(parking.roughnessNode.max(wet.mul(-.43).add(.73)),wet.mul(-.31).add(.972),scrape)
  parking.normalNode=parking.normalNode.add(worldSlope(slope.mul(.4))).normalize()

  limitMineral(parking)
  const kerb=mats.kerb
  limitMineral(kerb)
  const toe=fall(.036,.103,uv().y)
  kerb.colorNode=kerb.colorNode.mul(chip.mul(.3).sub(toe.mul(.23)).add(1)).clamp()
  kerb.roughnessNode=kerb.roughnessNode.max(wet.mul(-.35).add(.57))
  refugeKerb(kerb,wet,detail)

  const island=mats.island
  const rim=fall(.016,.203,field.y.sub(street.surface.warp))
  const rub=smoothstep(.43,.69,grain.g.add(dust.mul(.41))).mul(rim)
  // Flat limestone dividers share the windblown perimeter, without the
  // transverse joints or tyre sweep of the raised concrete pours.
  const block=centred(grain.r).add(centred(grit.g).mul(.54))
  const pit=fall(-.212,-.078,chip.add(dust.mul(.42))).mul(fall(.018,.089,detail.px))
  const sand=rim.mul(smoothstep(.41,.71,grit.r.add(dust.mul(.75))))
  const limestone=island.colorNode.mul(vec3(block.mul(.24).add(1),1,block.mul(-.23).add(1)))
    .mul(rim.mul(-.21).sub(rub.mul(.34)).sub(pit.mul(.34)).add(1))
  island.colorNode=mix(limestone,vec3(.31,.245,.164).mul(wet.mul(-.46).add(1)),sand.mul(.54))
  island.roughnessNode=island.roughnessNode.add(block.mul(.094)).sub(rub.mul(.092)).clamp(.24,1)

  // Chalk showing through abraded resin, including the gold limestone
  // dividers (stored as island in the marking projection).
  for(const m of [mats.stripe,paint,mats.island]){
    limitMineral(m)
    // Let high aggregate break through the resin in irregular groups,
    // retaining a faint broad stain after the chips disappear into a mip.
    const abrasion=centred(fines.g).mul(.36).add(centred(grain.r).mul(.43))
    const loss=chip.add(dust.mul(.49)).add(abrasion)
    const worn=smoothstep(.093,.31,loss)
    const pigment=m.colorNode??materialColor.rgb
    m.colorNode=mix(pigment,vec3(.178,.143,.099),worn.mul(m===mats.island?.39:.67))
      .mul(chip.mul(.35).add(.97)).clamp()
    const floor=m===island?wet.mul(-.32).add(.56):wet.mul(-.39).add(.74)
    m.roughnessNode=(m.roughnessNode??float(.83).sub(wet.mul(.33))).max(floor)
    if(m===mats.stripe){
      m.maskNode=m.maskNode.and(worn.lessThan(.955))
      m.colorNode=m.colorNode.mul(smoothstep(-.037,.19,abrasion).mul(-.28).add(.96))
    }
    if(m===paint)m.rainFilm=float(.24)
  }

  // The wider Allée du Lac apron joins the same mineral layer as the
  // surveyed path edges. Keep the civic charts independent of that blend.
  return {bank,plaza}
}

// Rectangles in ground coordinates. A candidate owns the horizontal
// footprint of the whole object, including its rotated corners.
function footprint(x,z,y,c,s,w,d,type){
  return {x,z,y,c,s,w,d,type,rx:abs(c)*w+abs(s)*d,rz:abs(c)*d+abs(s)*w}
}
function separate(a,b){
  const u=b.x-a.x,v=b.z-a.z
  const c=abs(a.c*b.c+a.s*b.s),s=abs(a.c*b.s-a.s*b.c)
  return abs(u*a.c-v*a.s)>a.w+c*b.w+s*b.d||abs(u*a.s+v*a.c)>a.d+c*b.d+s*b.w
}

// Clip in the actual decal frame, carrying elevation through every cut.
// Never bridge two TIN faces with a quad or project through a kerb.
function clip(poly,k,bound,sign){
  const out=[]
  let a=poly.at(-1)
  for(const b of poly){
    const u=(a[k]-bound)*sign,v=(b[k]-bound)*sign
    if((u>0)!==(v>0)){
      const t=u/(u-v)
      out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2])])
    }
    if(v<=0)out.push(b)
    a=b
  }
  return out
}
function intersect(q,p,a,b,c,pad){
  function local(i){
    const dx=p[i]-q.x,dz=p[i+2]-q.z
    return [dx*q.c-dz*q.s,dx*q.s+dz*q.c,p[i+1]]
  }
  let poly=[local(a),local(b),local(c)]
  for(const sign of [-1,1]){
    poly=clip(poly,0,sign*(q.w+pad),sign)
    poly=clip(poly,1,sign*(q.d+pad),sign)
  }
  return poly
}

// Check the complete horizontal polygon, including a footprint fully
// enclosed by a solid, against our thin installation height interval.
function reserveSolids(grid,quarters){
  for(const district of quarters??[])for(const {ring,top,base} of district.solids??[]){
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
    for(const [x,z] of ring){l=min(l,x);r=max(r,x);t=min(t,z);b=max(b,z)}
    for(let i=floor(l/2);i<=floor(r/2);i++)for(let j=floor(t/2);j<=floor(b/2);j++){
      const list=grid.buckets.get(i+j*65536)
      if(!list)continue
      for(const q of list){
        if(q.blocked||top<q.minY-.035||base>q.maxY+.12||l>q.x+q.rx+.015||r<q.x-q.rx-.015||
           t>q.z+q.rz+.015||b<q.z-q.rz-.015)continue
        let loop=ring.map(([x,z])=>[(x-q.x)*q.c-(z-q.z)*q.s,(x-q.x)*q.s+(z-q.z)*q.c,0])
        for(const sign of [-1,1]){
          loop=clip(loop,0,sign*(q.w+.014),sign)
          loop=clip(loop,1,sign*(q.d+.014),sign)
        }
        if(loop.length)q.blocked=true
      }
    }
  }
}

// Invert the usual spatial query: index just the proposed footprints, then
// stream the scene once. This includes faces spanning a tile with no vertex
// inside it. The temporary index and all source streams die after assembly.
export function surveyPlaza(stage,net,requests,yieldFrame){
  return surveySteps(plazaSteps(stage,net,requests),yieldFrame)
}
function* plazaSteps(stage,net,requests){
  const grid=new Grid(2),cars=new Grid(6)
  const reach=requests.reduce((r,q)=>max(r,q.rx,q.rz),0)
  for(const car of net.map.parked??[]){
    const spec=trafficSpecs[car.id],{x,z,yaw}=car
    const box=footprint(x,z,0,cos(yaw),sin(yaw),spec.width*.5+.09,spec.length*.5+.04)
    box.car=car
    cars.rect(x-box.rx,z-box.rz,x+box.rx,z+box.rz,box,reach)
  }
  for(const q of requests){
    const {x,z,rx,rz}=q
    q.minY=q.maxY=q.y
    if(cars.at(x,z).some(b=>b.car!==q.car&&!separate(q,b)&&!separate(b,q)))q.blocked=true
    // Include a casting's half-diagonal on paint. This makes its centre
    // query conservative even when overlapping corners cross grid cells.
    else grid.rect(x-rx,z-rz,x+rx,z+rz,q,q.type==='resin'?.43:.015)
  }
  // A sparse row index clips long triangles to occupied cells. The old
  // nested scan could probe every empty 2 m cell under a distant vista.
  const rows=new Map()
  for(const [key,list] of grid.buckets){
    const j=Math.round(key/65536),i=key-j*65536
    let row=rows.get(j)
    if(!row)rows.set(j,row={lo:i,hi:i,low:Infinity,high:-Infinity})
    row.lo=min(i,row.lo);row.hi=max(i,row.hi)
    for(const q of list){
      row.low=min(row.low,q.y-.58);row.high=max(row.high,q.y+.58)
    }
  }
  const bounds=new T.Box3()
  function nearby(box){
    const a=floor(box.min.x/2),b=floor(box.max.x/2),c=floor(box.min.z/2),d=floor(box.max.z/2)
    for(let i=c;i<=d;i++){
      const row=rows.get(i)
      if(!row||box.min.y>row.high||box.max.y<row.low)continue
      for(let j=max(row.lo,a),end=min(b,row.hi);j<=end;j++)if(grid.buckets.has(j+i*65536))return true
    }
    return false
  }
  let stamp=0
  function scan(p,idx,ground){
    const n=idx?.length??p.length/3
    for(let i=0;i<n;i+=3){
      const a=3*(idx?idx[i]:i),b=3*(idx?idx[i+1]:i+1),c=3*(idx?idx[i+2]:i+2)
      const x0=min(p[a],p[b],p[c]),x1=max(p[a],p[b],p[c])
      const z0=min(p[a+2],p[b+2],p[c+2]),z1=max(p[a+2],p[b+2],p[c+2])
      const y0=min(p[a+1],p[b+1],p[c+1]),y1=max(p[a+1],p[b+1],p[c+1])
      stamp++
      for(let j=floor(z0/2);j<=floor(z1/2);j++){
        const row=rows.get(j)
        if(!row||y0>row.high||y1<row.low)continue
        for(let k=max(row.lo,floor(x0/2)),end=min(row.hi,floor(x1/2));k<=end;k++){
          const list=grid.buckets.get(k+j*65536)
          if(!list)continue
          for(const q of list){
            if(q.blocked||q.last===stamp||y0>q.y+.58||y1<q.y-.58||
              x0>q.x+q.rx+.015||x1<q.x-q.rx-.015||z0>q.z+q.rz+.015||z1<q.z-q.rz-.015)continue
            q.last=stamp
            if(ground&&ground!==q.code)continue
            const poly=intersect(q,p,a,b,c,ground?0:.014)
            if(!poly.length)continue
            if(!ground){
              if(poly.some(v=>v[2]>=q.minY-.025)&&poly.some(v=>v[2]<=q.maxY+.095))q.blocked=true
              continue
            }
            if(poly.some(v=>abs(v[2]-q.y)>.46))continue
            for(const [u,v,h] of poly){
              q.minY=min(q.minY,h);q.maxY=max(q.maxY,h)
              if(q.type==='scatter'&&abs(h-q.y-u*q.dx-v*q.dz)>.0012)q.blocked=true
            }
            const [u,v]=poly[0]
            for(let t=2;t<poly.length;t++){
              let l=poly[t-1],r=poly[t]
              const cross=(l[0]-u)*(r[1]-v)-(r[0]-u)*(l[1]-v)
              if(abs(cross)<1e-8)continue
              if(cross>0)[l,r]=[r,l]
              q.vertices?.push(poly[0],l,r)
              q.area+=abs(cross)*.5
            }
          }
        }
      }
    }
  }
  const classes=new Map(net.contact.tiles.map(t=>[t.pos,t.code]))
  // Collect elevation bounds before testing vertical clearances. The
  // ends of a long marking can be on quite different grades.
  const obstacles=[]
  for(const {part,box} of stage.batches){
    if(!part||!nearby(box))continue
    const code=classes.get(part.pos)
    // The valley and vista are distant duplicate LODs. Neither carries
    // contact geometry. Painted lines remain blockers for surface details.
    if(!code&&['vista','ground','skyline'].includes(part.g.m))continue
    if(code){scan(part.pos,part.index,code);yield}
    else obstacles.push(part)
  }
  reserveSolids(grid,net.map.quarters)
  for(const part of obstacles){scan(part.pos,part.index);yield}
  function mesh(g,m){
    if(!g.boundingBox)g.computeBoundingBox()
    if(!nearby(bounds.copy(g.boundingBox).applyMatrix4(m)))return
    const pos=g.attributes.position,p=new Float32Array(pos.count*3)
    copyPositions(p,0,pos,m)
    scan(p,g.index?.array)
  }
  for(const {high,low} of stage.landmarks)for(const obj of [high,low]){
    obj?.traverse(o=>{
      if(o.isMesh&&o.layers.mask!==(1<<SUN_LAYER))mesh(o.geometry,o.matrixWorld)
    })
    yield
  }
  // Dynamic LOD may hide the close hedge or a whole furniture group.
  // Reserve its real installed geometry even before the first update.
  if(stage.plants)for(const cell of stage.plants.cells.values()){
    for(const row of cell)for(const tier of stage.plants.groups[row.group])
      for(const m of tier.meshes)mesh(m.geometry,row.matrix)
    yield
  }
  const matrix=new T.Matrix4()
  for(const o of stage.scene.children)if(o.isInstancedMesh&&o.name.startsWith('Ville fleurie / ')){
    for(let i=0;i<o.count;i++){o.getMatrixAt(i,matrix);mesh(o.geometry,matrix)}
    yield
  }
  // Reject incomplete TIN coverage even on the smallest gutter chip.
  // Curvature can bring a grate into a neighbouring edge dash on a bend.
  for(const q of requests)if(q.code&&abs(q.area-4*q.w*q.d)>.000001)q.blocked=true
  for(const q of requests)if(q.type==='grate'&&!q.blocked){
    if(grid.at(q.x,q.z).some(b=>b!==q&&!b.blocked&&b.vertices&&!separate(q,b)&&!separate(b,q)))q.blocked=true
  }
}

// Metric kerb frame from the two ends of NORD in martin.py. Local X runs
// toward the station, positive Z out into the carriageway.
const stop=frame(...gare.at(-61.143,-32.846),Math.atan2(gare.s,gare.c)-Math.atan2(12.438,23.641))
const LINE=0,ZIGZAG=1,BUS=2,TAXIS=3,ARROW=4
const avenues=new Set([39195804,109834634,109834635])

export function transitLayout(net){
  const rows=[]
  function place(f,u,v,w,d,mark=LINE,tone=.64,type='resin',district='Martin',code=2){
    const [x,z]=f.at(u,v),hit=net.contact.lookup(x,z)
    if(hit?.code!==code)return
    const q=footprint(x,z,hit.y,f.c,f.s,w*.5,d*.5,type)
    rows.push(Object.assign(q,{code,mark,tone,district,vertices:[],area:0}))
  }
  // IISR 118-3. Three full 45° pitches, 2.50 m deep, 2u yellow resin.
  place(stop,11.3,1.52,15.14,2.65,ZIGZAG,1)
  // Centre on the middle return, where the chevron recedes to the kerb.
  place(stop,11.3,3.54,2.94,2.04,BUS,1)
  // Short junction guides follow the splay out of Place du 14 Juillet
  // and into the measured kink in way 171603657.
  for(let i=0;i<7;i++){
    const t=i/6
    const a=stop.at(1.69+i*3,5.47+.41*(t-.5)**2)
    place(frame(...a,-.069-.046*(t-.5)),0,0,1.48,.105,LINE,.51)
  }
  place(stop,9.69,-.61,3.06,.518,LINE,1,'studs','Martin',4)
  // SAUF TAXIS is at (-76.987,-11.925), just inside the south footway.
  place(gare,-71.96,-15.71,11.46,.1)
  for(const u of [-77.64,-71.96,-66.28])place(gare,u,-14.5,.1,2.27)
  for(const u of [-74.8,-69.12])place(gare,u,-14.48,2.65,2.01,TAXIS,.86)
  // Complete the short surveyed OUEST strokes on both sides of the gap
  // at the fence. Stop before the existing 1.29 m paint at the nose.
  for(const [a,b,n] of [[-24.195,-14.879,4],[-10.91,4.125,6]])for(let i=0;i<=n;i++){
    const v=a+(b-a)*i/n,u=-91.357+.033*v
    place(gare,u+5.33,v,.09,.69)
    if(i>0&&i<n)place(gare,u+2.01,v,3.56,.087,LINE,.64,'resin','Martin',8)
  }
  // Keep the turning fan open. Pick up the surveyed station centre line
  // after the flare, with one arrow in each direction across the apron.
  for(let i=0;i<8;i++)place(gare,-80.35+6.5*i,-17.38+.06*i,3,.104,LINE,.58)
  place(gare,-55.72,-15.13,3.82,1.19,ARROW,.76)
  const west=frame(...gare.at(-64.1,-19.36),Math.atan2(gare.s,gare.c)+Math.PI)
  place(west,0,0,3.82,1.19,ARROW,.7)
  function grate(f,u,v,district){
    place(f,u,v,.687,.431,LINE,1,'grate',district)
  }
  for(const u of [2.28,20.54,25.24])grate(stop,u,.337,'Martin')
  for(const u of [-60.32,-49.24,-39.08])grate(gare,u,-13.36-(u+78.36)*.0085,'Martin')

  // The COSEC approach is on Clos Christophe, across the plateau from
  // Champ de la Motte. Follow all three surveyed routes and their grades.
  for(const {id,width,route} of net.map.ways){
    if(!avenues.has(id)||!route)continue
    for(const side of [-1,1])for(let s=5.8;s<route.length-3;s+=6.5){
      const district=id+'/'+floor(s/96)
      const at=(d,gap)=>route.at(d,side*(width*.5-gap))
      const a=at(s-1.5,.285),b=at(s+1.5,.285)
      const yaw=Math.atan2(a.z-b.z,b.x-a.x)
      // Interrupt edge paint at mouths, crossings and dropped kerbs.
      const edge=at(s,-.18)
      if(net.contact.lookup(edge.x,edge.z)?.code!==4)continue
      const f=frame((a.x+b.x)*.5,(a.z+b.z)*.5,yaw)
      place(f,0,0,3,.096,LINE,id===39195804?.46:.34,'resin',district)
      const phase=(id===109834635?1:0)+(side<0?2:0)
      if((Math.round((s-5.8)/6.5)+phase)%4===0){
        const q=at(s+2.97,.335)
        grate(frame(q.x,q.z,q.yaw+Math.PI*.5),0,0,district)
      }
    }
  }
  return rows
}

function proposals(stage,net){
  const requests=transitLayout(net),rand=random(371317)
  function patch(f,u,v,w,d,type,car){
    const [x,z]=f.at(u,v),hit=net.contact.lookup(x,z)
    if(!hit||hit.code!==(car?8:4))return
    const q=footprint(x,z,hit.y,f.c,f.s,w*.5,d*.5,type)
    Object.assign(q,{code:hit.code,vertices:[],area:0,car})
    requests.push(q)
  }
  for(const car of net.map.parked??[]){
    const {x,z,yaw,id}=car,{width,wheelbase}=trafficSpecs[id]
    patch(frame(x,z,yaw),0,0,width+.176,wheelbase+1.04,'bay',car)
  }
  // Alignment from the ends of the zebra bars in martin.py and juillet.py.
  // Fit each landing separately to the actual edge (the two kerbs at the
  // station are not parallel). Sample just inside the crossing and walk
  // towards the pavement until the contact mesh changes class.
  function landing(f,u,v,sign,width){
    function nose(a){
      for(let d=0;d<6;d+=.01){
        const b=v+d*sign
        if(net.contact.lookup(...f.at(a,b))?.code===4)return f.at(a,b)
      }
    }
    const a=nose(u-width/2),b=nose(u+width/2)
    if(!a||!b)return
    const angle=Math.atan2(a[1]-b[1],b[0]-a[0])
    const edge=frame((a[0]+b[0])*.5,(a[1]+b[1])*.5,angle)
    patch(edge,0,sign*.679,width,.518,'studs')
  }
  for(const sign of [-1,1]){
    // The ticket kiosk and a bollard occupy opposite ends of the drops.
    landing(gare,sign<0?16.8:15.74,-11.59,sign,1.81)
    landing(mairie,-7.65,11.1,sign,3.04)
  }
  // Lower edge of the station stair at v=-6.358. Leave the ramp open.
  patch(gare,0,-7.03,9.96,.518,'studs')
  patch(gare,8.48,-9.41,3.1,.38,'apron')
  patch(mairie,-75.32,-1.7,3.05,.37,'apron')
  const reserved=new Grid(3)
  for(const q of requests)if(!q.car)reserved.rect(q.x-q.rx,q.z-q.rz,q.x+q.rx,q.z+q.rz,q,.075)
  const used=new Grid(.24)
  function scatter(x,z,mode,shelter){
    const leaf=rand()<(shelter?.39:mode==='bed'?.36:mode==='gutter'?.132:.105)
    const size=shelter?1.13:mode==='gutter'?.68:1
    const length=(leaf?.052+rand()*.063:.021+rand()**2*.058)*size
    const r=length*.52
    const hit=net.contact.lookup(x,z)
    if(!hit||(mode==='gutter'?hit.code!==2:![1,3,4,5,6,8].includes(hit.code)))return
    if(mode==='bay'&&hit.code!==8)return
    if(mode==='lake'&&hit.code!==1&&hit.code!==6)return
    if(mode!=='bed'&&hit.code===5)return
    if(hit.code!==4&&mode!=='gutter'){
      const road=net.nearest(x,z,{byEdge:true})
      if(road&&road.edge<r+.08)return
    }
    if(used.at(x,z).some(b=>(b.x-x)**2+(b.z-z)**2<(b.w+r)**2))return
    const q=footprint(x,z,hit.y,1,0,r,r,'scatter')
    if(reserved.at(x,z).some(b=>!separate(q,b)&&!separate(b,q)))return
    // Reject even a tiny discontinuity or a face change at the corners.
    const sample=(u,v)=>{
      const h=net.contact.lookup(x+u,z+v)
      return h?.code===hit.code?h.y:NaN
    }
    const dx=(sample(r,0)-sample(-r,0))/(2*r),dz=(sample(0,r)-sample(0,-r))/(2*r)
    if(!(hypot(dx,dz)<.27))return
    for(const i of [-r,r])for(const j of [-r,r])
      if(!(abs(sample(i,j)-hit.y-i*dx-j*dz)<.0012))return
    Object.assign(q,{dx,dz,leaf,length,angle:rand()*Math.PI*2,tone:rand(),scale:rand()})
    if(mode==='gutter')Object.assign(q,{code:hit.code,area:0})
    requests.push(q)
    used.rect(x,z,x,z,q,.14)
  }
  function windrow(x,z,u,v,mode,inside=0,corner=false){
    const dx=u-x,dz=v-z,len=hypot(dx,dz)
    if(len<.01)return
    const count=floor(rand()+len*(mode==='lake'?2.19:mode==='gutter'?1.14:.69)+(corner?.55:0))
    for(let i=0;i<count;i++){
      const tucked=corner&&i===0
      const centre=rand()*(tucked?min(.26/len,1):1),side=inside||(rand()<.5?1:-1)
      const n=2+floor(rand()*6)
      const margin=mode==='lake'?.18+rand()**2*1.52:.116+rand()*(tucked?.065:.145)
      for(let k=0;k<n;k++){
        const t=centre+(rand()-.5)*.51/len
        const d=side*(margin+(rand()-.5)*.11)/len
        scatter(x+t*dx-dz*d,z+t*dz+dx*d,mode,tucked)
      }
    }
  }
  const areas=[[166,-259,222,-178],[180,-41,284,64],[290,18,415,90],
    [168,-151,230,-62],[-567,-364,-485,-290],[70,-716,211,-607],[-68,-90,145,61]]
  // Compare incident lower rims, independent of their winding. A break
  // of more than 24 degrees shelters a pocket from the sweeping tyres.
  const tangents=new Map(),corners=new Set()
  const key=(x,z)=>Math.round(x*100)*1000000+Math.round(z*100)
  function incident(id,dx,dz){
    const prev=tangents.get(id)
    if(prev&&abs(prev[0]*dx+prev[1]*dz)<.914)corners.add(id)
    else tangents.set(id,[dx,dz])
  }
  const rimsByArea=[]
  for(const {part} of stage.batches)if(part.g.m==='kerb'){
    const p=part.pos
    kerbEdges(part,(a,b)=>{
      const x=p[a*3],z=p[a*3+2],u=p[b*3],v=p[b*3+2]
      if(!areas.some(([l,t,r,b])=>x>l&&z>t&&x<r&&z<b))return
      const len=hypot(u-x,v-z)
      if(len<.01)return
      const i=key(x,z),j=key(u,v)
      incident(i,(u-x)/len,(v-z)/len)
      incident(j,(u-x)/len,(v-z)/len)
      rimsByArea.push({x,z,u,v,i,j})
    })
  }
  for(const {x,z,u,v,i,j} of rimsByArea){
    if(corners.has(j)&&!corners.has(i))windrow(u,v,x,z,'kerb',0,true)
    else windrow(x,z,u,v,'kerb',0,corners.has(i))
  }
  // Loose gravel collects just inside the parking outline. Only use
  // exposed edges of the surveyed triangles, never interior diagonals.
  for(const {g,pos:p,index} of net.contact.tiles)if(g.m==='parking'&&g.finish==='road'){
    boundaryEdges({index,g},(i,j)=>{
      const a=3*i,b=3*j,x=p[a],z=p[a+2]
      if(x<164||x>217||z< -243||z> -180)return
      for(const side of [-1,1])windrow(x,z,p[b],p[b+2],'bay',side)
    })
  }
  // Grass pockets at the Ville Fleurie beds, and the station's Buis hedge.
  const rims=beds.slice()
  for(const q of net.map.quarters??[])if(q.asset==='parvis')
    for(const {name,ring} of q.solids)if(name==='Haie')rims.push(ring)
  for(const ring of rims)for(let i=0;i<ring.length;i++)
    for(const side of [-1,1])windrow(...ring[i],...ring[(i+1)%ring.length],'bed',side)
  for(const way of net.map.ways)if(way.name==='Allée du Lac'&&way.route){
    for(const e of way.route.edges)for(const side of [-1,1]){
      const k=side*way.width*.5/e.len,x=e.x-e.dz*k,z=e.z+e.dx*k
      windrow(x,z,x+e.dx,z+e.dz,'lake',side)
    }
  }
  // Sweep gravel against the road side of the actual kerbs, including
  // returns where the footway widens away from the mapped centreline.
  for(const {part} of stage.batches)if(part.g.m==='kerb'){
    const p=part.pos
    kerbEdges(part,(a,b)=>{
      const x=p[a*3],z=p[a*3+2],u=p[b*3],v=p[b*3+2]
      const martin=x>265&&x<315&&z>51&&z<89
      const corner=corners.has(key(x,z))
      if(!corner&&!martin&&!net.roads.at(x,z).some(e=>avenues.has(e.way.id)))return
      const length=hypot(u-x,v-z)
      if(length<.01)return
      for(const sign of [-1,1]){
        const m=(x+u)*.5-(v-z)*sign*.19/length,n=(z+v)*.5+(u-x)*sign*.19/length
        if(net.contact.lookup(m,n)?.code===2)windrow(x,z,u,v,'gutter',sign,corner)
      }
    })
  }
  // Tucked leaves and pea gravel in the existing civic scatter cells.
  // Finish the original sequence first so no other district is reseeded.
  for(const {x,z,u,v,i,j} of rimsByArea){
    if(!(x>178&&x<222&&z> -36&&z< -2||x>30&&x<147&&z> -54&&z< -18))continue
    if(!corners.has(i)&&!corners.has(j)&&rand()>.21)continue
    for(const side of [-1,1])windrow(x,z,u,v,'gutter',side,true)
  }
  return requests
}

function decals(stage,detail,type,rows,materials){
  const xyz=[],coords=[],params=[]
  for(const q of rows){
    const {x,z,c,s,car}=q
    const rand=random(car?.seed),spec=car&&trafficSpecs[car.id]
    const data=spec?[spec.width*.433,spec.wheelbase*.5,rand(),rand()]:
      type==='resin'?[q.mark,q.tone,q.w,q.d]:[c,s,q.w,q.d]
    for(const [u,v,y] of q.vertices){
      xyz.push(x+c*u+s*v,y+.0008,z-s*u+c*v)
      coords.push(u,v)
      params.push(...data)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
  geo.setAttribute('survey',new T.Float32BufferAttribute(params,4))
  geo.computeVertexNormals()
  if(!materials.has(type))materials.set(type,decalMaterial(stage,detail,type))
  const mesh=new T.Mesh(geo,materials.get(type))
  mesh.name='Langeais / '+type
  mesh.receiveShadow=type!=='bay'
  return mesh
}

// One mipmapped mask for both elongated logotypes and the straight arrow.
// Vertical stencil breaks remain open in the fine mips. The letters have
// no baked lighting or wear, so exposure follows the local asphalt.
function stencils(){
  const canvas=new OffscreenCanvas(512,1536),c=canvas.getContext('2d')
  c.fillStyle='black';c.fillRect(0,0,512,1536)
  c.font='900 260px Arial, sans-serif';c.textAlign='center'
  for(const [index,text] of ['BUS','TAXIS'].entries()){
    const b=c.measureText(text)
    c.save();c.translate(256,512*index+476)
    c.scale(480/b.width,440/b.actualBoundingBoxAscent)
    c.fillStyle='white';c.fillText(text,0,0);c.restore()
    c.fillStyle='black';c.fillRect(0,index*512+251,512,7)
  }
  c.fillStyle='white';c.translate(0,1024);c.beginPath()
  for(const [x,y] of [[256,14],[482,195],[300,153],[300,499],[212,499],[212,153],[30,195]])c.lineTo(x,y)
  c.fill()
  const map=new T.CanvasTexture(canvas)
  map.flipY=false;map.anisotropy=8
  return map
}

function decalMaterial(stage,detail,type){
  const wet=stage.optics.wetness
  const a=attribute('survey','vec4'),q=uv(),{chip,dust,slope}=detail
  // The clipped faces already sit 0.8 mm proud. A fractional slope bias
  // avoids a visible depth step in screen-space contact shadows at grazing.
  const bias={polygonOffset:true,polygonOffsetFactor:-.12,polygonOffsetUnits:-1}
  let m
  if(type==='resin'){
    m=new T.MeshStandardNodeMaterial(bias)
    const mark=a.x.round(),yellow=mark.equal(ZIGZAG).or(mark.equal(BUS))
    const edge=a.zw.sub(q.abs())
    const coord=q.div(a.zw).mul(.5)
    // Westbound BUS, eastbound TAXIS. Arrows inherit the direction of
    // the local frame. Clamp atlas taps outside the lettering as well.
    const st=mark.equal(BUS).select(vec2(coord.y.negate(),coord.x),vec2(coord.y,coord.x.negate())).add(.5)
    const ink=texture(stencils(),vec2(st.x,st.y.add(mark.sub(BUS).clamp(0,2)).div(3))).r
    const wave=centred(q.x.add(7.5).div(5).fract()).abs().mul(5).sub(1.25)
    const zed=q.y.sub(wave).abs().mul(-.7071).add(.05)
    const rim=mark.equal(ZIGZAG).select(zed,edge.x.min(edge.y))
    const distress=chip.add(dust.mul(.59)).add(centred(detail.fines.g).mul(.72))
    const scuff=centred(detail.fines.r).mul(.43).add(detail.fines.b.mul(.18))
    const loss=smoothstep(.091,.39,distress.add(scuff).mul(mark.equal(TAXIS).select(.71,1)))
    const cut=mark.equal(BUS).select(distress.mul(.34).add(.49),.49)
    const inside=mark.lessThan(BUS).select(rim.greaterThan(distress.mul(.025)),ink.greaterThan(cut))
    m.maskNode=inside.and(loss.lessThan(.976))
    const resin=yellow.select(vec3(.94,.539,.026),vec3(.69,.67,.614))
    const pigment=a.y.mul(chip.mul(.56).add(.915).sub(scuff)).mul(loss.mul(-.72).add(1))
    m.colorNode=mix(vec3(.069,.066,.062),resin,pigment.clamp()).mul(wet.mul(-.28).add(1))
    matte(m,stage,loss.mul(.16).add(.73),slope.mul(.49),float(.23))
  }else if(type==='bay'){
    // Output the absorbed fraction so zero on auxiliary targets leaves
    // their lighting intact. Keep the negative wet-street alpha as well.
    m=new T.MeshBasicNodeMaterial({...bias,transparent:true,depthWrite:false,fog:false,
      blending:T.CustomBlending,blendSrc:T.ZeroFactor,blendDst:T.OneMinusSrcColorFactor,
      blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
    const wheel=q.abs().sub(a.xy)
    const tread=fall(.21,1,wheel.div(vec2(.184,.49)).length())
    const body=fall(.34,1,q.div(vec2(.94,a.y.add(.5))).length())
    const motor=q.add(vec2(centred(a.z).mul(.65),a.y.mul(.84)))
    const spread=motor.div(vec2(a.w.mul(.29).add(.31),a.z.mul(.37).add(.34))).length()
    const noise=chip.mul(.38).add(dust.mul(.45))
    const oil=fall(.07,1,spread.add(noise)).mul(a.w.mul(.35).add(.13))
    const drip=fall(.025,.107,motor.sub(vec2(.13,-.083)).length()).mul(a.z.mul(.34))
    const feather=fall(.90,1,q.x.abs().div(a.x.div(.866).add(.088)))
    const rim=fall(.048,.235,spread.add(noise).sub(.72).abs())
    const core=mix(vec3(.848,.962,1),vec3(1,.96,.89),a.z)
    const sheen=mix(vec3(.69,.89,1),vec3(.976,.759,.845),detail.fines.g)
    const stain=mix(core,sheen,rim).mul(oil.add(drip).add(rim.mul(.043)))
    const print=body.mul(.13).add(tread.mul(a.z.mul(.19).add(.23)))
    m.colorNode=stain.add(print).mul(feather).mul(noise.add(1)).mul(wet.mul(-.26).add(1))
      .mul(scrapes(detail).mul(-.94).add(1)).clamp(0,.72)
  }else{
    m=new T.MeshStandardNodeMaterial(bias)
    const border=a.zw.sub(q.abs()),rim=border.x.min(border.y)
    const studs=type==='studs'
    // Survey holds half-extents. The two zebra landings are 1.81 and
    // 3.04 m across, the existing station stair strip spans 9.96 m.
    const crossing=studs?a.z.lessThan(2):null
    let edge=fall(.004,.016,rim)
    if(studs){
      const pixel=fwidth(q).max(vec2(.012))
      const coverage=vec2(.014).sub(border).div(pixel).add(.5).clamp().min(vec2(.014).div(pixel))
      edge=crossing.select(coverage.x.max(coverage.y),edge)
    }
    const tint=studs?crossing.select(vec3(.922,.857,.69),vec3(.69,.627,.496)):vec3(.334,.307,.273)
    const mark=centred(q.x.add(.3).div(.6).fract()).abs().mul(.6)
    const seam=fall(.002,.006,mark).mul(fall(.01,.05,fwidth(q.x)))
    let height=float(0),shadow=float(0),gradient=slope.mul(.38)
    if(studs){
      // Alternating rows, 25 mm domes. Filter the entire ring of each
      // stud before subpixel highlights can collapse into a moiré band.
      const row=q.y.div(.0375).add(.5).floor()
      const delta=vec2(centred(q.x.div(.075).add(row.mul(.5)).add(.5).fract()).mul(.075),
        q.y.sub(row.mul(.0375)))
      const r=delta.length(),aa=fall(.008,.04,fwidth(q).length()).mul(smoothstep(.018,.04,rim))
      height=fall(.004,.013,r).mul(aa)
      const light=stage.optics.sunDir.xz
      const cast=delta.add(vec2(dot(light,vec2(a.x,a.y.negate())),dot(light,a.yx)).mul(.005))
      shadow=fall(.009,.017,cast.length()).mul(aa).mul(height.oneMinus())
      const radial=delta.mul(height.mul(crossing.select(109,84)))
      gradient=gradient.add(vec2(radial.x.mul(a.x).add(radial.y.mul(a.y)),
        radial.y.mul(a.x).sub(radial.x.mul(a.y))))
    }
    const contrast=studs?crossing.select(1.52,1):float(1)
    m.colorNode=tint.mul(chip.mul(.28).add(1).add(height.mul(.145)).sub(shadow.mul(.22).mul(contrast))
      .sub(edge.mul(.39).mul(contrast)).sub(seam.mul(.29))).mul(wet.mul(-.29).add(1))
    m.aoNode=shadow.mul(-.18).mul(contrast).add(1)
    matte(m,stage,float(.86),gradient,float(.23))
  }
  return m
}

function fragments(stage){
  // Separate shallow fractured chips and curled leaves. Hard facets on
  // the former, a raised central vein and bent tip on the latter.
  function shape(leaf){
    const p=[],t=[]
    if(leaf){
      for(const [x,w,y] of [[-.5,.005,.03],[-.21,.207,.01],[.148,.165,.027],[.48,.004,.12]]){
        p.push(x,y,-w,x,y+.056,0,x,y+.016,w)
      }
      for(let i=0;i<9;i+=3)for(let k=i;k<i+2;k++)t.push(k,k+1,k+3,k+1,k+4,k+3)
    }else{
      const ring=[[-.48,-.01],[-.21,-.37],[.24,-.28],[.49,.02],[.23,.32],[-.22,.28]]
      for(const [x,z] of ring)p.push(x,0,z)
      for(const [x,z] of ring)p.push(.65*x+.04,.21+.162*x,.62*z)
      for(let i=0;i<6;i++){
        const j=(i+1)%6
        t.push(i,i+6,j,j,i+6,j+6)
        if(i>0&&i<5)t.push(6,j+6,i+6)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setIndex(t)
    const result=g.toNonIndexed()
    result.computeVertexNormals()
    return result
  }
  const rock=shape(false),leaf=shape(true)
  const m=new T.MeshStandardNodeMaterial({side:T.DoubleSide})
  m.colorNode=vec3(1).sub(stage.optics.wetness.mul(.34))
  limitMineral(m)
  m.roughnessNode=stage.optics.wetness.mul(-.31).add(.922)
  const up=new T.Vector3(0,1,0),pose=new T.Object3D()
  const stone=[0xaa9471,0x897254,0xe2c69a,0xc0ad8e,0x695b4d,0x514b44]
  const dry=[0x926031,0x96632d,0xad752e,0xb48b42,0x725031]
  return (rows,isLeaf)=>{
    const mesh=new T.InstancedMesh(isLeaf?leaf:rock,m,rows.length)
    mesh.name='Langeais / '+(isLeaf?'Feuilles':'Éclats')
    mesh.receiveShadow=true
    const palette=isLeaf?dry:stone
    rows.forEach(({x,y,z,dx,dz,length,angle,scale,tone},i)=>{
      pose.position.set(x,y+.00045,z)
      pose.quaternion.setFromUnitVectors(up,new T.Vector3(-dx,1,-dz).normalize())
      pose.rotateY(angle)
      pose.scale.set(length,length*(.53+.44*scale),length*(.6+.38*scale))
      pose.updateMatrix()
      mesh.setMatrixAt(i,pose.matrix)
      mesh.setColorAt(i,new T.Color(palette[floor(tone*palette.length)]))
    })
    mesh.computeBoundingSphere()
    return mesh
  }
}

// Seat the entire casting on a TIN tangent, including all clipped vertices
// along internal diagonals. A steep change of grade rejects the fixture.
export function gratePose(q){
  const corner=(u,v)=>q.vertices.find(p=>abs(p[0]-u)<.00001&&abs(p[1]-v)<.00001)?.[2]
  const {w,d,x,y,z,c,s}=q
  const a=corner(-w,-d),b=corner(w,-d),f=corner(-w,d),g=corner(w,d)
  const du=(b+g-a-f)/(4*w),dv=(f+g-a-b)/(4*d)
  if(!(hypot(du,dv)<.14))return
  if(q.vertices.some(([u,v,h])=>abs(y+u*du+v*dv-h)>.0012))return
  return new T.Matrix4().set(-s,0,c,x, -dv,1,du,y+.0012, -c,0,-s,z, 0,0,0,1)
}

export async function dressPlazas(stage,net,street,yieldFrame){
  const detail=aggregate(limestone(street.tile,stage.rasters.rock),street.grain)
  const {bank,plaza}=paving(stage,net,street,detail)
  let rows=stage.fittings?.get('plazas')
  if(!rows){
    rows=proposals(stage,net)
    await surveyPlaza(stage,net,rows,yieldFrame)
    // The clipping pass is complete. Recreate poses, materials and
    // geometry from the accepted footprints on every visit.
    stage.fittings?.put('plazas',rows.filter(q=>!q.blocked))
  }
  const groups=new Map(),materials=new Map(),debris=fragments(stage),meshes=[]
  for(const q of rows){
    if(q.blocked)continue
    if(q.type==='grate'&&!(q.pose=gratePose(q)))continue
    const span=q.type==='scatter'?80:64
    const key=q.type+':'+(q.leaf?1:0)+':'+(q.district??(floor(q.x/span)+':'+floor(q.z/span)))
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(q)
  }
  for(const batch of groups.values()){
    const {type,leaf}=batch[0],small=type==='scatter'
    const mesh=type==='grate'?street.casting(stage.streetscape.grates(batch)):
      small?debris(batch,leaf):decals(stage,detail,type,batch,materials)
    if(!mesh.isInstancedMesh)mesh.geometry.computeBoundingSphere()
    const sphere=mesh.isInstancedMesh?mesh.boundingSphere:mesh.geometry.boundingSphere
    mesh.matrixAutoUpdate=false
    stage.scene.add(mesh)
    // The kiosk crossing is visible down the length of Place du 14 Juillet.
    const reach=small?32:type==='studs'?105:75
    meshes.push({mesh,centre:sphere.center,range:(sphere.radius+reach)**2})
  }
  return {bank,plaza,detail,update(eye){
    for(const entry of meshes)entry.mesh.visible=entry.centre.distanceToSquared(eye)<entry.range
  }}
}
