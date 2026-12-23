import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {Fn,If,Loop,attribute,cameraPosition,cameraViewMatrix,cross,dFdx,dFdy,dot,float,fwidth,
  globalId,hash,int,materialRoughness,mix,normalViewGeometry,normalWorldGeometry,output,
  positionLocal,positionWorld,renderGroup,smoothstep,storage,storageTexture,texture,textureLoad,
  uniform,uv,vec2,vec3,vec4} from 'three/tsl'
import {lawnSurvey,vergeSurvey} from './verges.js'
import {heightNormal} from './road-craft.js'
import {pathTufts} from './footpath.js'
export {lawnSurvey}
import {pasture,riverMargin,riverUV,rotateField,sward} from './terrain.js'
import {Grid,TAU,project,random,smooth} from './math.js'
import {shadeLeaves} from './foliage-shading.js'
import {coverage,groundCoverage} from './coverage.js'
import {footprints} from './grass.js'
import {copyPositions} from './landmark-streams.js'
import {trafficSpecs} from './vehicles.js'
import {RIVER_LEVEL,RIVER_SLOPE} from './river-plane.js'

const {abs,ceil,cos,floor,hypot,max,min,sin}=Math
const p=positionWorld,n=normalWorldGeometry
const fade=(lo,hi,x)=>smoothstep(lo,hi,x).oneMinus()
const centre=x=>x.sub(.5)
const viewSlope=v=>cameraViewMatrix.mul(vec4(v,0)).xyz
const tilt=v=>normalViewGeometry.add(viewSlope(v.sub(n.mul(dot(v,n))))).normalize()
const horizontal=v=>vec3(v.x,0,v.y)

// Bake a continuous field of fracture planes once. F2-F1 bounds the
// broken rim, while the independent slope of each crown keeps the facets
// legible in grazing sun. RG slope, B height, A mineral reflectance.
function fracture(renderer,soil){
  // Share one binding with the thatch colour and micro-normal. The
  // lighting and river passes leave no spare fragment texture slots.
  const dst=new T.StorageArrayTexture(1024,1024,2)
  dst.name='Touraine · calcaire et porphyre'
  dst.wrapS=dst.wrapT=T.RepeatWrapping
  dst.minFilter=T.LinearMipmapLinearFilter
  dst.generateMipmaps=dst.mipmapsAutoUpdate=true
  dst.anisotropy=4
  const {turf}=soil.sward
  renderer.initTexture(turf)
  renderer.initTexture(soil.normalMap)
  const kernel=Fn(()=>{
    const mat=textureLoad(turf,globalId.xy),normal=textureLoad(soil.normalMap,globalId.xy)
    storageTexture(dst).depth(1).store(globalId.xy,vec4(mat.rb,normal.rg))
    const q=vec2(globalId.xy).add(.5).mul(48/1024)
    const cell=q.floor(),f=q.fract()
    const first=float(8).toVar(),next=float(8).toVar()
    const facet=vec2(0).toVar(),id=int(0).toVar()
    Loop(9,({i})=>{
      const offset=vec2(i.mod(3),i.div(3)).sub(1)
      const key=dot(cell.add(offset).add(48).mod(48),vec2(1,48)).toInt()
      const seed=vec2(hash(key),hash(key.add(2304))).mul(.79).add(.105)
      const v=f.sub(offset).sub(seed).toVar()
      const d=dot(v,v).toVar()
      next.assign(next.min(first.max(d)))
      If(d.lessThan(first),()=>{
        first.assign(d)
        facet.assign(v)
        id.assign(key)
      })
    })
    const plane=vec2(hash(id.add(4608)),hash(id.add(6912))).sub(.5)
    const vein=hash(id.add(9216))
    const edge=smoothstep(.007,.19,next.sqrt().sub(first.sqrt()))
    const crown=hash(id.add(11520)).mul(.34).add(.47).sub(dot(plane,facet).mul(.64))
    const slope=plane.mul(.49).add(facet.mul(edge.oneMinus()).mul(.91)).clamp(-.49,.49)
    storageTexture(dst).depth(0).store(globalId.xy,vec4(slope.add(.5),edge.mul(crown),vein.mul(.71).add(.14)))
  })().compute([128,128,1],[8,8,1]).setName(dst.name)
  renderer.compute(kernel)
  kernel.dispose()
  soil.sward.turf=dst
  soil.normalMap.dispose()
  soil.normalMap=null
  turf.dispose()
  return dst
}

function marginField({starts,data,nx,nz,west,north,size,pad}){
  const cells=storage(new T.StorageBufferAttribute(starts,1),'uint',starts.length).toReadOnly()
  const lines=storage(new T.StorageBufferAttribute(data,4),'vec4',data.length/4).toReadOnly()
  return Fn(()=>{
    const cell=p.xz.sub(vec2(west,north)).div(size).floor().clamp(vec2(0),vec2(nx-1,nz-1))
    const key=int(cell.x.add(cell.y.mul(nx)))
    const best=vec3(pad*pad).toVar()
    Loop({start:int(cells.element(key)),end:int(cells.element(key.add(1))),type:'int',condition:'<'},({i})=>{
      const s=lines.element(i.mul(2)).toVar(),m=lines.element(i.mul(2).add(1)).toVar()
      const q=p.xz.sub(s.xy),t=dot(q,s.zw).clamp(0,m.x)
      const d=q.sub(s.zw.mul(t)),dy=p.y.sub(m.y.add(t.mul(m.z))).abs().sub(.46).max(0)
      const r=dot(d,d).add(dy.pow2())
      best.assign(best.min(m.w.greaterThan(1.5).select(vec3(4,4,r),
        m.w.greaterThan(.5).select(vec3(r,4,4),vec3(4,r,4)))))
    })
    return best.sqrt()
  })().toVar()
}

// Garden walls stand on the soil without a contact edge of their own. Add
// both of their faces to the survey as walk edges: only the ground reads
// that channel, so the road and the paths keep their exact fields. Untouched
// cells are copied in whole runs.
export function wallFeet(field,segments,groundAt){
  const {starts,data,nx,nz,west,north,size,pad}=field,rows=new Map()
  for(const [x,z,a,b,radius,,,type] of segments){
    if(type!==0)continue
    const length=hypot(a-x,b-z)
    if(length<.05)continue
    const u=(a-x)/length,v=(b-z)/length,count=ceil(length/6),len=length/count
    for(let k=0;k<count;k++)for(const side of [-radius,radius]){
      const px=x+u*len*k-v*side,pz=z+v*len*k+u*side
      const y=groundAt(px,pz),grade=(groundAt(px+u*len,pz+v*len)-y)/len
      const row=[px,pz,u,v,len,y,grade,2]
      const left=max(0,floor((px-west+min(0,u*len)-pad)/size)),right=min(nx-1,floor((px-west+max(0,u*len)+pad)/size))
      const top=max(0,floor((pz-north+min(0,v*len)-pad)/size)),low=min(nz-1,floor((pz-north+max(0,v*len)+pad)/size))
      for(let j=top;j<=low;j++)for(let i=left;i<=right;i++){
        const key=j*nx+i,list=rows.get(key)
        if(list)list.push(row)
        else rows.set(key,[row])
      }
    }
  }
  if(!rows.size)return field
  const cells=[...rows.keys()].sort((a,b)=>a-b)
  let extra=0
  for(const list of rows.values())extra+=list.length
  const next=new Uint32Array(starts.length),packed=new Float32Array((starts.at(-1)+extra)*8)
  let cell=0,added=0
  const copy=end=>{
    packed.set(data.subarray(starts[cell]*8,starts[end]*8),(starts[cell]+added)*8)
    for(;cell<end;cell++)next[cell]=starts[cell]+added
  }
  for(const key of cells){
    copy(key+1)
    for(const row of rows.get(key))packed.set(row,(starts[key+1]+added++)*8)
  }
  copy(starts.length-1)
  next[cell]=starts[cell]+added
  return {...field,starts:next,data:packed}
}

function replace(stage,key,name){
  const source=stage.mats[key],mat=new T.MeshStandardNodeMaterial()
  T.MeshStandardMaterial.prototype.copy.call(mat,source)
  mat.name=name
  for(const {obj} of stage.batches)if(obj.material===source)obj.material=mat
  stage.mats[key]=mat
  return mat
}

// Three oriented gradients, projected back onto the real surface plane.
// At grazing angles a vertical face must keep the same grain size as a cap.
function triplanar(map,q){
  const w=n.abs().pow2().pow2(),k=w.div(w.x.add(w.y).add(w.z).max(.001))
  const read=st=>map.isArrayTexture?texture(map,st).depth(0):texture(map,st)
  const a=read(q.zy),b=read(q.xz),c=read(q.xy)
  const field=a.mul(k.x).add(b.mul(k.y)).add(c.mul(k.z))
  const slope=vec3(0,centre(a.g),centre(a.r)).mul(k.x)
    .add(horizontal(centre(b.rg)).mul(k.y)).add(vec3(centre(c.rg),0).mul(k.z))
  return {field,slope}
}

// Sun-bleached straw on the drained crowns, deep clover where the hollows
// hold their moisture. Both follow the fields that bend the sward itself.
function meadow({flow,wash,breakup,hollow},cover){
  const parched=smoothstep(-.02,.36,flow.sub(wash.mul(.46)).add(breakup.mul(.52)).sub(hollow.mul(.19))).mul(cover)
  const lush=smoothstep(.01,.37,wash.sub(flow.mul(.41)).sub(breakup.mul(.37)).add(hollow.mul(.13))).mul(cover)
  return mix(vec3(1),vec3(1.55,1.09,.75),parched).mul(mix(vec3(1),vec3(.53,.74,.59),lush))
}

function alluvium(stage,street,rock,edge){
  const {mats,plazas:{bank,plaza,detail}}=stage
  const {chip,slope,dust,fines}=detail
  const soil=mats.ground,fields=soil.sward,wet=fields.wet
  fields.grain=street.grain
  const lawn=uv().x,rail=uv().y
  const turf=sward(fields,p.xz,p.y,lawn)
  const {fibres,base,shade,grass,fall,breakup,flow,wash,fine,hollow}=turf
  const river=riverMargin(fields,p.xz,fall,breakup,fine,vec2(wash,flow).add(.5))
  const grit=texture(rock,rotateField(p.xz,.753,.658).div(1.63)).depth(0)
  const gap=fade(.06,.48,grit.b),flint=fade(.16,.29,grit.a)
  const drift=centre(fines.r).mul(.23).add(centre(fine.b).mul(.09)).add(chip.mul(.14))
  const scatter=drift.add(centre(grit.a).mul(.08))
  const dry=wet.mul(-.35).add(1)
  const rind=grit.b.mul(.34).add(.79).sub(flint.mul(.28))
  const chips=chip.mul(1.02).add(dust.mul(.33)).add(centre(grit.a).mul(.42))
  // Use only shared mineral samples on the two sides of the break.
  // The wheel line wanders slowly. Individual chips interrupt the edge
  // at a much smaller scale without dragging the entire rut with them.
  const {large,detail:grain,wash:streak,roadPocket}=street.surface
  const wander=centre(large.g).mul(.43).add(centre(grain.r).mul(.28))
  const ragged=wander.mul(.7).add(centre(fines.r).mul(.35)).add(centre(grit.a).mul(.164))
    .add(chip.mul(.26)).add(dust.mul(.109)).clamp(-.209,.228)
  const lane=edge.x.add(wander).add(centre(fines.g).mul(.091))
  const rut=fade(.032,.169,lane.sub(.258).abs()).mul(fade(.38,.82,edge.x))
  const retention=rut.mul(wet.mul(.38).add(.45)).mul(gap.mul(.29).add(.71))
  const pressed=rut.mul(.214).add(fade(.01,.28,lane).mul(.096))
  const calcite=vec3(.332,.266,.179).mul(dry).mul(rind.add(chips).sub(pressed).max(.13))
  const mud=vec3(.101,.073,.047).mul(dry).mul(chips.mul(.59).add(.87).max(.29))
  const gravel=mix(calcite,mud,retention)
  const crust=vec3(.077,.073,.066).mul(dry).mul(centre(grit.b).mul(.62).add(chips.mul(.55)).add(1).max(.29))
  const crumble=signed=>smoothstep(-.046,.061,signed.add(ragged))
  const lip=fade(.084,.329,edge.x)
  const soilLip=mix(crust,gravel,crumble(edge.x))
  const gravelSlope=horizontal(slope.mul(1.27).add(rotateField(centre(grit.rg),.753,-.658).mul(.78)))
    .mul(pressed.oneMinus())
  const limeRough=wet.mul(-.34).add(.92).sub(pressed.mul(.31)).sub(retention.mul(.28)).max(.28)
  const lake=smoothstep(.018,.42,bank).mul(fade(.13,.96,grass))
  const apron=fade(.17,1.18,lane.add(breakup.mul(.43))).mul(grass.mul(.72).oneMinus()).mul(fade(1,1.35,edge.x))
  // Signed metres into the sward. At the shared edge both meshes have
  // exactly the same noisy coverage, even along a very narrow towpath.
  // Resolve the compacted edge in centimetres. Leave a narrow strip
  // of rooted soil on the inside of the survey line for overhanging tufts.
  const upland=smoothstep(50,65,p.y)
  const loose=d=>mix(fade(-.28,.19,d.add(scatter.mul(1.47)).add(breakup.mul(.58))),
    fade(-.17,.012,d.add(scatter.mul(.86)).add(breakup.mul(.34))),upland).max(apron)
  const verge=loose(edge.y).max(lip).mul(plaza.oneMinus()).max(lake).mul(river.shore.oneMinus())

  // Keep the full fitted ballast shoulders along the twin railway axes.
  // Away from them only steep exposed cuts carry fractured limestone.
  const grade=n.y.oneMinus()
  const pitch=mix(smoothstep(.142,.286,grade),smoothstep(.006,.081,grade),rail)
  const talus=pitch.mul(smoothstep(1.9,4.4,fall)).mul(fade(.015,.22,lawn))
  const scree=triplanar(rock,p.div(4.29))
  const fissure=fade(.12,.58,scree.field.b)
  const bare=smoothstep(.12,.77,talus.mul(.52).add(flow.mul(.92)).add(breakup)
    .add(centre(scree.field.b).mul(.55))).mul(talus)
  const chalk=vec3(.304,.252,.18).mul(scree.field.a.mul(.61).add(.79))
  const earth=mix(vec3(.139,.086,.041),vec3(.066,.054,.032),hollow)
  const marl=mix(earth,chalk,smoothstep(.33,.68,scree.field.b.add(wash.mul(.38))))
  const bankGrass=mix(base,vec3(.238,.172,.062),talus.mul(.29))
  const loam=mix(bankGrass.mul(meadow(turf,grass.mul(lawn.mul(-.55).add(1)))),marl,bare)
  const wind=stage.wind.speed
  const sheen=dot(p.xz,vec2(.73,-.34)).add(flow.mul(4)).sub(wind.mul(2.51)).sin().mul(.022).add(.974)
  const body=river.color(loam,turf.detail.mul(mix(1,sheen,grass)),shade)
  // Tipped stone holds the bank above the Loire. Its blocks average 35 cm,
  // the same fracture bake at one more scale. Sand bars stay clear of it.
  const basin=smoothstep(.015,.19,texture(fields.bars,riverUV(p.xz)).level(4).r.oneMinus())
  const block=texture(rock,rotateField(p.xz,.904,.427).div(16.7)).depth(0)
  const crest=fall.add(breakup.mul(1.7)).add(wash.mul(.8)).add(centre(block.b).mul(.5))
  const rubble=fade(1.9,3.7,crest).mul(basin).mul(river.shore.mul(-.72).add(1)).mul(verge.oneMinus())
  const crevice=fade(.09,.4,block.b)
  const tipped=mix(vec3(.198,.176,.139),vec3(.29,.264,.215),block.a).mul(centre(fine.b).mul(.36).add(1))
    .mul(crevice.mul(-.67).add(1))
  // Splash and capillary water darken the last metre, stones and silt alike.
  const soak=fade(.26,1.62,fall.add(breakup.mul(.8))).mul(basin).mul(river.film.mul(-.62).add(1))
  // Trodden, damp earth and fallen chips where the mower cannot reach: at
  // the foot of walls and kerbs, and between the ballast and the first roots.
  const foot=fade(.05,.47,edge.z.add(breakup.mul(.31)).add(scatter.mul(.42)))
  // The path mesh has no such joint. Release it before the shared edge.
  const joint=verge.mul(verge.oneMinus()).mul(4).mul(upland.mul(.35).add(.65)).mul(smoothstep(.01,.17,edge.y))
  const humus=mix(vec3(.149,.113,.073),vec3(.268,.222,.157),fade(.52,.86,grit.a.oneMinus().add(gap.mul(.4))))
    .mul(chips.mul(.46).add(1).max(.4)).mul(dry)
  const bedding=foot.mul(.71).max(joint.mul(.37)).mul(river.shore.oneMinus())
  const margin=mix(mix(body,tipped.mul(shade),rubble.mul(.86)),mix(gravel,soilLip,lip).mul(shade),verge)
  soil.colorNode=mix(margin,humus.mul(shade),bedding).mul(soak.mul(vec3(-.54,-.5,-.43)).add(1))
  const root=fade(.012,.148,edge.z.add(breakup.mul(.052))).mul(lawn.max(.41))
  soil.aoNode=bare.mul(fissure).mul(-.35).sub(gap.mul(verge).mul(.21)).sub(root.mul(.48))
    .sub(talus.mul(bare.oneMinus()).mul(fissure).mul(.24)).sub(crevice.mul(rubble).mul(.46)).add(1).max(.2)
  const rough=materialRoughness.add(centre(fine.g).mul(.09)).sub(hollow.mul(.059)).sub(grass.mul(.044))
    .sub(soak.mul(.29)).sub(rubble.mul(block.a).mul(.07))
  soil.roughnessNode=mix(mix(rough.min(1),river.sheen,river.film),limeRough,verge).add(bedding.mul(.03)).clamp(.1,1)
  const thatched=mix(horizontal(fibres.mul(1.69)),scree.slope.mul(1.57),bare)
  const faceted=horizontal(rotateField(centre(block.rg),.904,-.427)).mul(1.62)
  soil.normalNode=tilt(mix(mix(mix(thatched,faceted,rubble),gravelSlope,verge),gravelSlope.mul(.72),bedding))

  // Continue the dust feather across the joint. Edges shared with kerbs,
  // crossings and paved squares are absent from this distance field.
  const road=mats.road
  const spill=crumble(edge.x.negate())
  const asphaltLip=mix(crust,gravel,spill)
  // Tyres skim the chalk shoulder and rejoin in short dusty arcs. The
  // finest powder stays in the aggregate pockets after the first rain.
  const pickup=smoothstep(.492,.697,grain.g.add(streak.x.mul(.51)))
  const reach=centre(large.r).mul(1.09).add(streak.y.mul(.42)).add(.412).clamp(.19,.89)
  const arc=fade(.043,.165,edge.x.sub(reach).add(centre(fines.g).mul(.116)).abs())
  const transfer=arc.mul(pickup).mul(wet.mul(-.91).add(1)).mul(roadPocket.mul(.71).add(.29))
    .mul(fade(.73,1.15,edge.x))
  const powder=vec3(.252,.197,.133).mul(transfer).mul(chips.mul(.43).add(.94))
  road.colorNode=mix(road.colorNode,asphaltLip,lip.mul(.87)).add(powder)
  road.roughnessNode=mix(road.roughnessNode,limeRough,spill).add(transfer.mul(.144)).min(.99)

  // Keep the existing lamp and rain-film integration. The loose-route
  // field contains distinct wheel and walking lines, in metres.
  const walk=street.paths.y
  const tracks=fade(.039,.195,walk.sub(.316).add(drift.mul(.46)).abs())
    .max(fade(.05,.29,street.paths.x)).mul(smoothstep(.25,.68,edge.x))
  const swept=fade(.03,.46,walk).mul(.23).max(tracks)
  const interior=smoothstep(.015,.39,edge.y)
  const mineral=loose(edge.y.negate())
  // Path UVs still belong to the gravel survey. Never read them as lawn
  // weights, even when crossing a plot or connecting two pavements.
  const trail=sward(fields,p.xz,p.y)
  const returnToSoil=trail.base.mul(meadow(trail,trail.grass)).mul(trail.detail).mul(mix(1,sheen,trail.grass))
  const middle=fade(.03,.23,walk.add(scatter)).mul(trail.grass).mul(swept.oneMinus())
  const flake=texture(rock,rotateField(p.xz,.387,.922).div(.74)).depth(0)
  const pebble=centre(flake.a).mul(.84).add(centre(flake.b).mul(.47)).add(chip.mul(.42))
  const crushed=horizontal(rotateField(centre(flake.rg),.387,-.922))
  const path=fade(.76,.999,walk).mul(upland)
  const aggregate=gravelSlope.add(crushed.mul(path.mul(.91)))
  for(const m of [mats.path,mats.gravel]){
    const arh=m.roughnessMap&&m.userData?.arhPacked?texture(m.roughnessMap,uv()):null
    const pocket=arh?smoothstep(.18,.68,arh.b).oneMinus():float(0)
    const gritRough=arh?arh.g.sub(.82).mul(.46):float(0)
    const gritAo=arh?arh.r.mul(.38).add(.62):float(1)
    const gravelBed=mix(m.colorNode.mul(.71),calcite,.64).mul(swept.mul(-.28).add(1))
      .mul(pocket.mul(-.14).add(1))
    const compact=gravelBed.mul(mix(vec3(1),vec3(.94,.89,.82).mul(pebble.add(1).max(.38)),path))
    const trace=mix(compact,returnToSoil,middle.mul(path.mul(-.2).add(.35)))
    const shoulder=mix(mix(gravel,soilLip,lip),trace,interior.mul(smoothstep(.3,.85,lane)))
    const relief=mix(horizontal(fibres.mul(1.69)),aggregate.mul(swept.mul(-.47).add(1)),mineral)
    const stoneMask=mineral.max(plaza)
    m.colorNode=mix(mix(returnToSoil,shoulder,mineral).mul(shade),m.colorNode.mul(pocket.mul(-.09).add(1)),plaza)
    m.normalNode=mix(tilt(relief),m.normalNode,plaza).normalize()
    m.roughnessNode=mix(limeRough.sub(swept.mul(.119)).max(.27),m.roughnessNode,plaza)
      .add(gritRough.mul(stoneMask)).clamp(.27,.99)
    m.aoNode=m.aoNode.mul(gap.mul(-.23).mul(plaza.oneMinus()).add(1)).mul(mix(float(1),gritAo,stoneMask))
  }
  const valley=replace(stage,'valley','Touraine · coteaux')
  const far=pasture(street.grain,p.xz)
  valley.colorNode=vec3(1,.984,.917).mul(far.flow.mul(.55).add(1))
    .mul(mix(vec3(1.12,.93,.74),vec3(.64,1,.75),far.wash.add(.5).clamp())).mul(wet.mul(-.31).add(1))
  valley.normalMap=null
  valley.roughnessNode=materialRoughness.sub(wet.mul(.24))
}

// Lime, soot and lichen over the enclosure walls and the kerb stones. The
// town and street passes already hold every texture read here, so neither
// material gains a binding. Each term is centred on its own mean.
function boundaries(stage,street){
  const {mats}=stage,wet=stage.optics.wetness,age=mats.render.map
  const cap=smoothstep(.55,.9,n.y),side=fade(.2,.7,n.y.abs())
  const face=vec2(dot(p.xz,vec2(n.z,n.x.negate())),p.y),st=mix(p.xz,face,side)
  const broad=texture(age,rotateField(st,.921,.389).div(6.3)).g.sub(.795)
  const fleck=texture(age,rotateField(st,.454,-.891).div(1.27)).g.sub(.795)
  const run=texture(age,face.mul(vec2(.94,.071))).g
  const soot=fade(.715,.822,run.add(fleck.mul(.24))).mul(side)
  const crust=smoothstep(.012,.081,fleck.add(broad.mul(.7))).mul(cap.mul(.62).add(.2))
  const tone=broad.mul(1.35).add(fleck.mul(.92)).clamp(-.2,.16).add(1)
  for(const key of ['gardenWall','rubble']){
    const m=mats[key]
    if(!m?.colorNode)continue
    const strength=key==='rubble'?.72:1
    const aged=m.colorNode.mul(mix(float(1),tone,strength)).mul(soot.mul(strength).mul(vec3(-.25,-.23,-.19)).add(1))
    m.colorNode=mix(aged,vec3(.302,.297,.224).mul(tone),crust.mul(.52))
    m.roughnessNode=m.roughnessNode.add(crust.mul(.06)).sub(soot.mul(wet).mul(.12)).clamp(.36,.99)
  }
  const {grit,detail}=street.surface,kerb=mats.kerb
  const growth=smoothstep(.49,.68,detail.r.mul(.55).add(grit.g.mul(.45))).mul(smoothstep(.58,.93,n.y.abs()))
  kerb.colorNode=kerb.colorNode.mul(mix(vec3(1),vec3(.71,.735,.62),growth.mul(.67)))
  kerb.roughnessNode=kerb.roughnessNode.add(growth.mul(.05)).min(1)
}

// The civil export uses four distinct vertices per shutter face. Preserve
// its red-channel tint ramp and encode distances to the actual portal,
// even where the carriageway disappears below the railway height grid.
// UVs hold metres down from the coping and above the footing. No change
// to position, index or any of the contact streams.
function surveyConcrete(part,net,railway){
  const {pos:q,color,uv:st}=part
  const spans=railway?net.map.railway.underpasses:[]
  for(let i=0;i<q.length/3;i+=4){
    const j=i*3,x=(q[j]+q[j+6])*.5,z=(q[j+2]+q[j+8])*.5
    const top=max(q[j+1],q[j+4],q[j+7],q[j+10])
    let deck
    for(const span of spans){
      const [a,,c]=span.ring
      if(abs(x-(a[0]+c[0])*.5)<14&&abs(z-(a[1]+c[1])*.5)<14){deck=span;break}
    }
    for(let k=i;k<i+4;k++){
      const u=q[3*k],y=q[3*k+1],v=q[3*k+2]
      const floor=deck?.floor??net.groundAt(u,v)
      st[k*2]=top-y
      st[k*2+1]=y-floor
      let depth=0
      if(deck){
        const [a,,,b]=deck.ring,dx=b[0]-a[0],dz=b[1]-a[1]
        depth=((u-a[0])*dx+(v-a[1])*dz)/(dx*dx+dz*dz)
      }
      color[k*4+1]=deck?255:0
      color[k*4+2]=Math.round(255*min(1,max(0,depth)))
      color[k*4+3]=deck?Math.round(255*min(1,max(0,(deck.ceiling-y+2)/7))):255
    }
  }
}

function concrete(stage,grain,surface,rock){
  const mat=stage.mats.concrete,wet=stage.optics.wetness
  mat.vertexColors=false
  mat.name='SNCF · béton banché'
  const tint=attribute('color','vec4'),down=uv().x,above=uv().y
  const side=fade(.12,.79,n.y.abs()),soffit=fade(-.96,-.63,n.y)
  const aperture=centre(tint.b).abs().mul(-1).add(.5)
  const lintel=tint.a.mul(7).sub(2)
  const tunnel=smoothstep(.002,.235,aperture).mul(smoothstep(-.19,.04,lintel)).mul(tint.g)
  const corner=fade(.09,.85,lintel.abs()).mul(tunnel)
  const recess=tunnel.mul(.49).add(corner.mul(.24)).max(soffit.mul(.61))
  // Stable tangent shared by adjacent panels, with a fallback on caps.
  const tangent=vec2(n.z,n.x.negate()).div(n.xz.length().max(.001))
  const s=dot(p.xz,tangent),st=vec2(s,p.y)
  // Meter the pores in the panel frame. On the horizontal coping use
  // plan coordinates so the relief survives the change of tangent.
  const upright=side.greaterThan(.5),chart=upright.select(st,p.xz).div(1.84)
  const dx=dFdx(chart),dy=dFdy(chart),eye=cameraPosition.sub(p)
  const view=upright.select(vec2(dot(eye.xz,tangent),eye.y),eye.xz)
  const ray=view.div(dot(eye,n).abs().max(.18)).clamp(-3,3).mul(.006/1.84)
  let arh
  if(mat.roughnessMap){
    const slice=t=>texture(mat.roughnessMap,chart.sub(ray.mul(t))).grad(dx,dy)
    // Refine once at the predicted intersection, keeping the undisplaced
    // gradients at the lip of each pinhole and along the shutter boards.
    const depth=texture(mat.roughnessMap,chart).b.oneMinus()
    const next=slice(depth).b.oneMinus()
    arh=slice(mix(depth,next,.67)).toVar()
  }else arh=vec3(1,mat.roughness,.6).toVar()
  const pit=fade(.344,.55,arh.b)
  const read=(map,k)=>texture(map,chart.mul(k)).grad(dx.mul(k),dy.mul(k))
  const pin=read(grain,3.02),grainLine=texture(grain,st.mul(vec2(.26,3.8)))
  const pores=smoothstep(.73,.92,pin.g.add(centre(pin.a).mul(.36)))
  const panel=vec2(2.46,1.14),cell=st.div(panel)
  const seam=centre(cell.add(.5).fract()).mul(panel)
  const px=fwidth(st).max(vec2(.001))
  const groove=(d,r,w)=>fade(w.mul(-.53),w.mul(.53),d.abs().sub(r)).mul(w.reciprocal().mul(2*r).min(1))
  const joint=groove(seam.x,.016,px.x).max(groove(seam.y,.013,px.y))
  const board=centre(p.y.div(.19).fract()).mul(.19)
  const lines=groove(board,.005,px.y).mul(fade(.078,.22,px.y))
  const cone=centre(st.div(vec2(1.23,.57)).fract()).mul(vec2(1.23,.57))
  const hole=groove(cone.length(),.024,px.length()).mul(fade(.042,.15,px.length()))
  const seamAO=joint.mul(.45).add(lines.mul(.19)).add(hole.mul(.66)).mul(side)
  // The pours step at each joint. Let them go before a joint can alias.
  const lot=centre(texture(grain,cell.floor().add(.5).div(1024)).level(0)).mul(fade(.17,.62,px.x.max(px.y)))
  const panelTint=lot.a.mul(.23)
  const bead=fade(.004,.033,down.abs()).mul(side).mul(fade(.029,.11,px.y))
  const streak=texture(grain,st.mul(vec2(.53,.029)))
  const hair=texture(grain,st.mul(vec2(2.74,.103)))
  const leak=fade(.014,.153,seam.x.abs()).mul(.134)
  const rain=smoothstep(.505,.74,streak.r.mul(.7).add(hair.g.mul(.3)).add(leak))
  const drip=rain.mul(fade(.027,streak.g.mul(1.13).add(.16),down)).mul(side)
    .mul(tunnel.oneMinus()).mul(bead.oneMinus())
  // Long runs reach well below the coping. The lime they dissolve dries out
  // again as a pale fringe along each run.
  const trail=smoothstep(.49,.71,hair.r.mul(.58).add(streak.g.mul(.42))).mul(fade(.16,2.9,down))
    .mul(side).mul(tunnel.oneMinus()).mul(bead.oneMinus())
  const lime=rain.mul(rain.oneMinus()).mul(4).mul(fade(.1,1.35,down)).mul(side).mul(tunnel.oneMinus())
  // Piers standing in the Loire carry a tide mark above the moving plane.
  const level=p.y.sub(p.x.mul(RIVER_SLOPE).add(RIVER_LEVEL)).add(centre(streak.g).mul(.52))
  const tide=fade(.14,1.12,level)
  const damp=fade(.055,.91,above.add(centre(streak.g).mul(.58)).add(centre(pin.r).mul(.17))).max(tide)
  const stain=damp.mul(.87).max(drip.mul(.82)).max(trail.mul(.61)).mul(pit.mul(.22).add(.91)).clamp()
  // Rain strips the laitance from caps, arrises and wet runs, and leaves the
  // 12 mm Loire gravel standing proud. The mips settle on its mean colour.
  const stones=read(rock,3.17).depth(0)
  const cap=smoothstep(.62,.93,n.y)
  const bare=smoothstep(.43,.64,pin.r.mul(.46).add(streak.a.mul(.54)).add(cap.mul(.13)).add(drip.mul(.09)))
    .mul(.78).add(.12)
  const pebble=mix(vec3(.83,.79,.73),vec3(1.2,1.15,1.05),stones.a)
  const paste=fade(.1,.44,stones.b)
  const aggregate=mix(vec3(1),pebble.mul(paste.mul(-.31).add(1.05)),bare)
  const grey=vec3(.357,.343,.311).mul(tint.r.mul(.49).add(.66)).mul(aggregate)
    .mul(vec3(1.05,1,.93).sub(1).mul(lot.r.mul(2)).mul(side).add(1))
  const algae=mix(vec3(.146,.145,.096),vec3(.071,.083,.045),smoothstep(.41,.78,streak.g))
  const moss=damp.mul(smoothstep(.44,.63,pin.g.mul(.6).add(streak.r.mul(.4)))).mul(pit.max(paste).mul(.45).add(.55))
  const lichen=smoothstep(.5,.61,pin.g.mul(.5).add(pin.r.mul(.5))).mul(cap.mul(.64).add(fade(.02,.42,down).mul(side).mul(.31)))
    .mul(tunnel.oneMinus())
  const crusted=mix(mix(grey,algae,stain),vec3(.434,.418,.312),lichen.mul(.55))
  const patina=mix(crusted,vec3(.056,.078,.026),moss.mul(.58)).mul(lime.mul(.13).add(1))
  const grainValue=centre(grainLine.r).mul(.27).add(panelTint).mul(side).add(centre(pin.a).mul(.173))
  const tone=grainValue.add(1).sub(seamAO).sub(pores.mul(.22)).add(bead.mul(.17)).sub(pit.mul(.17))
  mat.colorNode=patina.mul(surface.tint).mul(tone.max(.22)).mul(recess.mul(-.59).add(1)).mul(wet.mul(-.22).add(1))
  mat.aoNode=recess.mul(-.8).sub(stain.mul(.18)).sub(seamAO.mul(.42)).sub(paste.mul(bare).mul(.17)).add(1)
    .mul(arh.r).mul(pit.mul(-.19).add(1)).max(.16)
  const bevel=fade(.002,.028,seam.y.abs()).mul(seam.y.sign()).mul(fade(.023,.081,px.y))
  const facet=centre(stones.rg).mul(bare).mul(.46)
  const chipped=upright.select(vec3(tangent.x.mul(facet.x),facet.y,tangent.y.mul(facet.x)),horizontal(facet))
  const slope=vec3(0,bead.mul(.68).add(bevel.mul(side).mul(.33)),0).add(chipped)
  mat.normalNode=(mat.roughnessMap?heightNormal(arh.b.mul(.0039)):normalViewGeometry).add(viewSlope(slope)).normalize()
  mat.roughnessNode=arh.g.add(surface.wash.y.mul(.109)).sub(bead.mul(.31))
    .sub(stain.mul(.12)).sub(tide.mul(.21)).sub(bare.mul(stones.b).mul(.13)).add(moss.add(lichen).mul(.09))
    .sub(wet.mul(.277)).clamp(.24,1)
  mat.rainFilm=wet.mul(.18).mul(recess.oneMinus())
}

// Match the surveyed cant and changing track separation at each end of
// the swept ballast quads. U is across both tracks, V is station in 2.5 m
// units. Preserve the 616 mm sleeper pitch through every tile join.
function gauge(part,axes){
  const {uv:st,color,pos}=part
  const [a,b]=axes
  for(let i=0;i<st.length/2;i++){
    const j=min(a.length-1,Math.round(st[i*2+1]*2.5))
    const width=hypot(a[j][0]-b[j][0],a[j][1]-b[j][1])
    color[i*4]=min(255,Math.round(width*32))
    // Both ends of a cross section share the same tangent. Encoding it
    // here avoids a singular screen Jacobian on the grazing ballast lip.
    const k=(i&~3)*3
    const dx=pos[k+3]-pos[k],dy=pos[k+4]-pos[k+1],dz=pos[k+5]-pos[k+2]
    const inv=127/max(.001,hypot(dx,dy,dz))
    color[i*4+1]=128+Math.round(dx*inv)
    color[i*4+2]=128+Math.round(dy*inv)
    color[i*4+3]=128+Math.round(dz*inv)
  }
}

function ballast(stage,mat){
  const st=uv(),wet=stage.optics.wetness
  mat.vertexColors=false
  const width=attribute('color','vec4').r.mul(255/64)
  const track=st.x.mul(2.5).abs().sub(width).abs()
  const oil=fade(.13,.74,track)
  const gap=centre(st.y.mul(2.5).sub(2).div(.616).add(.5).fract()).abs().mul(.616)
  const pitch=fade(.107,.197,gap).mul(fade(1.22,1.38,track)).mul(fade(.12,.4,fwidth(st.y).mul(2.5)))
  const dx=dFdx(st),dy=dFdy(st)
  const eye=cameraPosition.sub(p)
  const across=attribute('color','vec4').gba.sub(128/255).normalize()
  const along=cross(n,across).normalize()
  const tangent=q=>vec2(dot(q,across),dot(q,along))
  const footprint=dx.length().max(dy.length())
  const relief=fade(.008,.028,footprint).mul(.042/2.5)
  const ray=tangent(eye).div(dot(n,eye).max(.18)).clamp(-3,3).mul(relief).toVar()
  // The same five layers now trace the actual 42 mm porphyry bed. All
  // channels, including the sun blocker, follow the displaced chips.
  const sun=stage.optics.sunDir
  let hit=st,arh,shadow
  if(mat.roughnessMap){
    const sample=q=>texture(mat.roughnessMap,q).grad(dx,dy)
    hit=Fn(()=>{
      const z=float(0).toVar(),lod=footprint.mul(mat.roughnessMap.image?.width??768).max(1).log2().toVar()
      const height=t=>texture(mat.roughnessMap,st.sub(ray.mul(t))).level(lod).b
      If(relief.greaterThan(.0001),()=>{
        const last=height(0).oneMinus().toVar()
        Loop(5,({i})=>{
          const t=float(i).add(1).mul(.2)
          const d=height(t).oneMinus().sub(t).toVar()
          const weight=last.div(last.sub(d).max(.001)).clamp()
          z.addAssign(last.greaterThan(0).select(d.greaterThan(0).select(.2,weight.mul(.2)),0))
          last.assign(last.min(d))
        })
      })
      return st.sub(ray.mul(z.clamp()))
    })()
    arh=sample(hit).toVar()
    const cast=tangent(sun).mul(relief).mul(1.33)
    shadow=sample(hit.add(cast)).b.sub(arh.b).sub(dot(n,sun).max(0).mul(.29)).clamp()
  }else{
    arh=vec3(1,mat.roughness,.55).toVar()
    shadow=float(0)
  }
  const low=fade(.123,.387,arh.b)
  const chips=texture(mat.map,hit).grad(dx,dy).rgb
  const granite=mix(chips.mul(vec3(1.12,1.15,1.19)),vec3(.073,.057,.043),low.mul(.38))
  mat.colorNode=granite.mul(arh.r).mul(oil.mul(-.24).sub(pitch.mul(.31))
    .sub(shadow.mul(.54)).add(1).max(.27)).mul(wet.mul(-.34).add(1))
  mat.aoNode=arh.r.mul(low.mul(-.32).add(1)).sub(pitch.mul(.26)).max(.16)
  mat.normalNode=mat.roughnessMap?heightNormal(arh.b.mul(.019)):normalViewGeometry
  mat.roughnessNode=arh.g.add(.081).sub(oil.mul(.105)).sub(wet.mul(.26)).clamp(.27,1)
}

// One paired elastic clip assembly per rail seat. Coordinates are in the
// sleeper frame, centred under the polished crown. Both curved spring
// toes bear on the existing foot and the bolt seats on the concrete.
function fastening(){
  const pieces=[]
  function add(g,tint){
    // Keep the shared rings of the clip and bolt. Give the extruded pad
    // an identity index so the merged geometry preserves every seam.
    if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
    const color=new T.Color(tint),v=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<v.length;i+=3)color.toArray(v,i)
    g.setAttribute('color',new T.BufferAttribute(v,3))
    pieces.push(g)
  }
  const pad=new T.Shape()
  pad.moveTo(-.15,-.098)
  for(const [x,z] of [[.15,-.098],[.171,-.075],[.171,.075],[.15,.098],[-.15,.098],[-.171,.075],[-.171,-.075]])pad.lineTo(x,z)
  pad.closePath()
  add(new T.ExtrudeGeometry(pad,{depth:.006,bevelEnabled:false}).rotateX(-Math.PI/2),0x443c32)
  for(const sign of [-1,1]){
    const clip=new T.CatmullRomCurve3([
      [.057,.017,-.062],[.091,.028,-.066],[.143,.029,-.05],[.144,.017,-.026],
      [.087,.019,0],[.144,.017,.026],[.143,.029,.05],[.091,.028,.066],[.057,.017,.062]
    ].map(([x,y,z])=>new T.Vector3(sign*x,y,z)))
    add(new T.TubeGeometry(clip,14,.009,5,false),0x825239)
    add(new T.CylinderGeometry(.022,.024,.016,6).translate(.116*sign,.039,0),0x65594b)
  }
  return mergeGeometries(pieces)
}

function fitClips({pos},stock){
  // Four side quads and one cap on every sleeper. The cap starts with
  // the full transverse edge. Follow its actual yaw, including curves.
  const tint=new T.Color()
  for(let i=48;i<pos.length;i+=60){
    const dx=pos[i+3]-pos[i],dz=pos[i+5]-pos[i+2]
    const x=(pos[i]+pos[i+6])*.5,z=(pos[i+2]+pos[i+8])*.5
    const angle=Math.atan2(-dz,dx),scale=.754/hypot(dx,dz)
    for(const side of [-1,1])stock.plant(stock.clips,x+dx*side*scale,pos[i+1],z+dz*side*scale,
      angle,1,1,1,tint,47)
  }
}

function railway(stage,net,street,rock,stock){
  const {grain}=street
  const {mats}=stage,wet=stage.optics.wetness
  const sleepers=new T.MeshStandardNodeMaterial({name:'SNCF · traverses',vertexColors:true,side:T.DoubleSide})
  const crossing=new T.MeshStandardNodeMaterial({name:'SNCF · platelage',vertexColors:true,side:T.DoubleSide})
  const oxide=new T.MeshStandardNodeMaterial({name:'SNCF · âme et patin',vertexColors:true,side:T.DoubleSide})
  const bed=replace(stage,'ballast','SNCF · ballast')
  for(const {part,obj} of stage.batches){
    const rail=obj.name.startsWith('railway / ')
    if(obj.material===bed)gauge(part,net.map.railway.axes)
    if(rail&&part.g.l==='rail'&&obj.material===mats.detail)obj.material=oxide
    if(obj.material!==mats.concrete)continue
    if(part.g.l==='rail'){
      // The rubber panels at the level crossing have no exposed seats.
      obj.material=part.g.d===160?sleepers:crossing
      if(obj.material===sleepers)fitClips(part,stock)
    }
    else surveyConcrete(part,net,rail)
  }
  concrete(stage,grain,street.surface,rock)
  ballast(stage,bed)
  const top=replace(stage,'railhead','SNCF · champignon')
  const zinc=replace(stage,'galvanised','SNCF · galvanisation')
  const grainField=texture(grain,p.xz.add(p.y.mul(vec2(.71,-.53))).div(2.28))
  const worn=centre(grainField.r),pits=centre(grainField.a)
  const dry=wet.mul(-.29).add(1)
  const metre=uv().mul(2.1),up=smoothstep(.88,.98,n.y)
  const rail=metre.x.sub(1.27).abs().sub(.754).abs()
  const seat=fade(.104,.243,rail.add(worn.mul(.066))).mul(up)
  const polish=fade(.001,.012,metre.y.sub(.1245).abs().sub(.1245).abs()).mul(up)
  const casting=texture(grain,p.xz.div(.79))
  crossing.colorNode=vec3(.69,.71,.74).mul(centre(casting.g).mul(.35).add(1)).mul(dry)
  crossing.roughnessNode=wet.mul(-.26).add(.83)
  crossing.normalNode=tilt(horizontal(centre(casting.rg).mul(.22)))
  const stain=seat.mul(.59).add(fade(.03,.46,rail).mul(up).mul(.12))
  sleepers.colorNode=vec3(.771,.744,.712).mul(worn.mul(.53).add(pits.mul(.42))
    .add(centre(casting.g).mul(.43)).add(1)).mul(dry)
    .mul(mix(vec3(1),vec3(.39,.245,.173),stain))
  sleepers.roughnessNode=wet.mul(-.31).add(.92).sub(polish.mul(.24))
  sleepers.aoNode=seat.mul(-.36).add(1)
  sleepers.normalNode=tilt(horizontal(centre(casting.rg).mul(.43)))
  const polished=fade(.31,.5,centre(uv().x).abs())
  // Keep the mill scale in metres on the vertical web as well as the foot.
  const upright=vec2(dot(p.xz,vec2(n.z,n.x.negate())),p.y)
  const scale=texture(grain,n.y.abs().greaterThan(.82).select(p.xz,upright).div(1.36))
  const rust=smoothstep(.27,.75,scale.g.add(centre(scale.a).mul(.41)))
  oxide.colorNode=mix(vec3(.41,.47,.52),vec3(.95,.83,.68),rust).mul(dry)
  oxide.roughnessNode=rust.mul(.22).add(.61).sub(wet.mul(.18))
  oxide.metalnessNode=rust.mul(-.39).add(.55)
  top.colorNode=mix(vec3(.331,.213,.143),vec3(.84,.891,.947),polished)
    .mul(worn.mul(.16).add(pits.mul(.076)).add(1))
  top.roughnessNode=polished.mul(-.37).add(.63).add(worn.mul(.074)).sub(wet.mul(.068))
  top.metalnessNode=polished.mul(.34).add(.53)
  const spangle=triplanar(rock,p.div(.82))
  zinc.colorNode=vec3(.78,.848,.922).mul(centre(spangle.field.a).mul(.43).add(worn.mul(.2)).add(1)).mul(dry)
  zinc.normalNode=tilt(spangle.slope.mul(.123))
  zinc.roughnessNode=centre(spangle.field.a).mul(.19).add(.573).sub(wet.mul(.125))
  for(const m of [zinc,top]){
    const peak=output.r.max(output.g).max(output.b),excess=peak.sub(.79).max(0)
    m.outputNode=vec4(output.rgb.mul(excess.mul(.99).add(1).reciprocal()),output.a)
  }
}

// At this point all roof seams and hedges are in their final positions.
// While the main thread fits residential details, sweep the *same* static
// triangles in the worker. Transfer bounded copies, never the backing
// archives still needed by the renderer and the contact index.
async function surveyCoverage(stage,visit,yieldFrame){
  let vertices=0
  for(const {part} of stage.batches){
    if(['ground','vista','skyline','river'].includes(part.g.m))continue
    visit(part.pos,part.index,false)
    vertices+=part.pos.length
    if(vertices>=300000){vertices=0;await yieldFrame()}
  }
  for(const {high,low} of stage.landmarks)for(const model of [high,low]){
    model?.traverse(o=>{
      if(!o.isMesh||!o.layers.isEnabled(0))return
      const {geometry:g}=o,pos=g.attributes.position,q=new Float32Array(pos.count*3)
      copyPositions(q,0,pos,o.matrixWorld)
      visit(q,g.index?.array,true)
    })
    await yieldFrame()
  }
}

export async function beginCoverage(stage,net,yieldFrame){
  let worker
  try{
    worker=new Worker(new URL('./coverage-worker.js',import.meta.url),{type:'module'})
    const ready=new Promise(resolve=>{
      worker.onerror=e=>{e.preventDefault();resolve(null)}
      worker.onmessageerror=()=>resolve(null)
      worker.onmessage=e=>resolve(e.data)
    })
    worker.postMessage({extent:net.extent})
    await surveyCoverage(stage,(p,index,owned)=>{
      const positions=owned?p:p.slice(),indices=index?.slice()
      worker.postMessage({positions,indices},indices?[positions.buffer,indices.buffer]:[positions.buffer])
    },yieldFrame)
    worker.postMessage({finish:true,parking:parkingFootprints(net)})
    return {ready:ready.finally(()=>worker.terminate())}
  }catch{worker?.terminate();return null}
}

function parkingFootprints(net){
  const [west,north]=net.extent,quads=[]
  for(const car of net.map.parked??[]){
    const {length,width}=trafficSpecs[car.id],c=cos(car.yaw),s=sin(car.yaw)
    const w=width*.5+.23,d=length*.5+.19
    const corner=(u,v)=>quads.push((car.x-west+c*u+s*v)*8,(car.z-north-s*u+c*v)*8)
    corner(-w,-d);corner(w,-d);corner(w,d);corner(-w,d)
  }
  return quads
}

async function exclusion(stage,net,yieldFrame,job){
  const [west,north,east,south]=net.extent,inside=footprints(net.map)
  let packed=await job?.ready
  if(!packed){
    const mask=coverage(net.extent)
    await surveyCoverage(stage,mask.scan,yieldFrame)
    packed=mask.pack(parkingFootprints(net))
  }
  const {covered,sealed}=groundCoverage(packed,net.extent)
  const blocked=(x,z,r,clearCentre=false)=>{
    if(x-r<=west||z-r<=north||x+r>=east||z+r>=south)return true
    const plots=stage.residential.plots.at(x,z)
    for(let i=0;i<plots.length;i++){
      const b=plots[i]
      if(x+r>b.min.x&&z+r>b.min.z&&x-r<b.max.x&&z-r<b.max.z)return true
    }
    const a=floor((x-west-r)*8),b=floor((x-west+r)*8)
    const c=floor((z-north-r)*8),d=floor((z-north+r)*8)
    // A surviving root has already passed the footprint test at its
    // centre. Its wider fringe changes only the coverage and plot bounds.
    return covered(a,b,c,d,false)||(!clearCentre&&inside(x,z))
  }
  blocked.sealed=sealed
  return blocked
}

// Split bedding planes, a chipped shoulder and an off-centre crown.
// The buried ring extends below the root even on the outer face of a bank.
function fragment(seed,small){
  const rand=random(seed),count=small?6:9,rings=[],vertices=[],colors=[]
  const a=rand()*.32-.16,b=rand()*.26-.13
  for(let i=0;i<count;i++){
    const theta=(i+rand()*.43)*TAU/count,r=.69+rand()*.31
    const x=r*cos(theta),z=r*sin(theta)
    const course=a*x+b*z+.63+rand()*.17
    rings.push([[x*.76,-.81,z*.81],[x,.13+rand()*.22,z],
      [x*(.79+.18*rand()),course-.167,z*.86],[x*.65+.073,course,z*(.51+.16*rand())]])
  }
  function face(i,j,k){
    const tint=.87+rand()*.22
    for(const v of [i,j,k]){
      vertices.push(...v)
      const l=tint*min(1,max(.38,.57+v[1]*.66))
      colors.push(l,l,l)
    }
  }
  for(let i=0;i<count;i++){
    const left=rings[i],right=rings[(i+1)%count]
    for(let k=0;k<3;k++){
      face(left[k],left[k+1],right[k])
      face(left[k+1],right[k+1],right[k])
    }
    face(left[3],[.08,.82,.014],right[3])
    face(left[0],right[0],[0,-.81,0])
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  return geo
}

// Tussocks have a short dark skirt and long folded leaves bowing outwards.
// The root and each blade tip share the woodland transmission model.
function rushes(){
  const rand=random(371919),pos=[],normals=[],shell=[],pigment=[],indices=[]
  for(let i=0;i<34;i++){
    const azimuth=i*2.39996,x=cos(azimuth),z=sin(azimuth)
    const reach=.19+.84*rand(),height=.88-reach*.51+rand()*.31
    const width=.019+rand()*.027,root=rand()*.179
    const straw=rand()<.34
    for(let j=0;j<=3;j++){
      const t=j/3,l=root+reach*(.36*t+.57*t*t)
      const y=t*height+.94*reach*t*(1-t)-.083
      for(const sign of [-1,1]){
        const w=sign*width*(1-.96*t*t)
        const k=shell.length
        pos.push(x*l-z*w,y,z*l+x*w)
        const nx=x-sign*z*.63,ny=1.36+t,nz=z+sign*x*.63
        const scale=1/hypot(nx,ny,nz)
        normals.push(nx*scale,ny*scale,nz*scale)
        shell.push(.34+.66*t)
        const tint=(.55+t*.53)*(.91+.17*rand())
        pigment.push(tint*(straw?.43:.161),tint*(straw?.32:.227),tint*(straw?.093:.049))
        if(j&&sign===1)indices.push(k-3,k-2,k-1,k-1,k-2,k)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(pigment,3))
  geo.setAttribute('leafShell',new T.Float32BufferAttribute(shell,1))
  geo.setIndex(indices)
  return geo
}

function nursery(stage,rock,grain){
  const wet=stage.optics.wetness
  const stone=new T.MeshStandardNodeMaterial({name:'Falun · éclats',vertexColors:true})
  const small=triplanar(rock,p.div(.83))
  const strata=texture(grain,vec2(p.x.add(p.z.mul(.65)).mul(.73),p.y.mul(7.5)))
  const fleck=centre(small.field.a).mul(.36).add(centre(strata.g).mul(.31))
  const vein=smoothstep(.72,.86,strata.r)
  stone.colorNode=vec3(1,.985,.942).mul(fleck.add(1).add(vein.mul(.31))).mul(wet.mul(-.35).add(1))
  stone.normalNode=tilt(small.slope.mul(.53))
  stone.roughnessNode=wet.mul(-.32).add(.903).sub(vein.mul(.114))
  stone.aoNode=attribute('color','vec3').g.mul(.47).add(.53).min(1)
  const sedge=new T.MeshStandardNodeMaterial({name:'Laîches',vertexColors:true,side:T.DoubleSide})
  sedge.colorNode=vec4(1)
  shadeLeaves(stage,sedge)
  const thorn=shadeLeaves(stage,new T.MeshStandardNodeMaterial({
    name:'Ronciers',map:stage.woodland.sprays,vertexColors:true,side:T.DoubleSide,
    alphaTest:.39,alphaToCoverage:true
  }))
  const focus=uniform(new T.Vector3()).setGroup(renderGroup)
  const car=uniform(new T.Vector4(1e5,1e5,0,1)).setGroup(renderGroup)
  const elevation=uniform(0).setGroup(renderGroup)
  const anchor=attribute('bedRoot','vec4')
  const distance=anchor.xyz.sub(focus).length()
  const fraction=fade(anchor.w.mul(.73),anchor.w,distance)
  // The GT can leave the road. Bound the entire swept crown against its
  // oriented body before applying the wind, even between streaming ticks.
  const delta=anchor.xz.sub(car.xy),forward=car.zw
  const across=dot(delta,vec2(forward.y.negate(),forward.x)).abs().sub(1.03)
  const along=dot(delta,forward).abs().sub(2.31)
  const outside=across.max(along).max(anchor.y.sub(elevation).abs().sub(2.45))
  const clearance=outside.mul(attribute('inverseReach','float')).clamp()
  const wind=stage.wind.sway(1,.041,.19,0,attribute('leafShell','float'))
  const steel=new T.MeshStandardNodeMaterial({name:'SNCF · attaches',vertexColors:true,metalness:.61})
  steel.roughnessNode=wet.mul(-.13).add(.56)
  steel.positionNode=vec3(positionLocal.x,mix(anchor.y.sub(.06),positionLocal.y,fraction),positionLocal.z)
  for(const mat of [stone,sedge,thorn]){
    const moving=mat===stone?positionLocal:wind
    mat.positionNode=anchor.xyz.add(moving.sub(anchor.xyz).mul(fraction.min(clearance)))
  }
  const parts=[]
  function batch(geometry,material,name,limit,capacity,shadow){
    const pos=geometry.attributes.position
    let extent=0
    for(let i=0;i<pos.count;i++)extent=max(extent,hypot(pos.getX(i),pos.getZ(i)))
    const root=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4)
    geometry.setAttribute('bedRoot',root)
    if(material!==steel)geometry.setAttribute('inverseReach',new T.InstancedBufferAttribute(new Float32Array(capacity),1))
    const mesh=new T.InstancedMesh(geometry,material,capacity)
    mesh.matrixAutoUpdate=false
    mesh.castShadow=shadow
    mesh.receiveShadow=true
    mesh.name='Val de Loire · '+name
    mesh.count=0
    mesh.visible=false
    mesh.boundingSphere=new T.Sphere(new T.Vector3(),limit+14)
    mesh.setColorAt(0,new T.Color())
    stage.scene.add(mesh)
    const part={mesh,limit,extent,root,flex:material===stone?0:.18}
    parts.push(part)
    return part
  }
  const flint=batch(fragment(191,true),stone,'Silex',57,3200,false)
  const clips=batch(fastening(),steel,'Attaches',47,768,false)
  const marl=batch(fragment(193,false),stone,'Calcaire',159,1600,true)
  const reeds=batch(rushes(),sedge,'Carex',142,1200,true)
  const thorns=stage.woodland.brush.map(([b],i)=>
    batch(b.geometry.clone().deleteAttribute('plantRange'),thorn,'Ronce '+i,238,850,true))
  const cells=new Grid(40)
  const last=new T.Vector3(Infinity,Infinity,Infinity),matrix=new T.Matrix4(),size=new T.Vector3()
  function plant(part,x,y,z,yaw,r,h,d,tint,end){
    matrix.makeRotationY(yaw).scale(size.set(r,h,d)).setPosition(x,y,z)
    const inverse=1/(part.extent*max(r,d)+part.flex+.02)
    cells.rect(x,z,x,z,{part,x,y,z,transform:matrix.toArray(),tint,end,inverse})
  }
  // One upload per species when crossing the prefetch band. Keep the
  // same world-space root and LOD in driver, shadow and reflection views.
  function update(eye){
    focus.value.copy(eye)
    if(stage.player){
      const {rotation:{y:yaw},position}=stage.player
      car.value.set(position.x,position.z,-sin(yaw),-cos(yaw))
      elevation.value=position.y
    }
    if(last.distanceToSquared(eye)<16)return
    last.copy(eye)
    for(const {mesh} of parts){
      mesh.count=0
      mesh.boundingSphere.center.copy(eye)
    }
    const a=floor(eye.x/40),b=floor(eye.z/40)
    for(let j=b-7;j<=b+7;j++)for(let i=a-7;i<=a+7;i++){
      const rows=cells.buckets.get(i+j*65536)
      if(!rows)continue
      for(const row of rows){
        const {x,y,z,part:{mesh,root},end}=row
        if((x-eye.x)**2+(z-eye.z)**2>(end+5)**2||mesh.count>=root.count)continue
        const k=mesh.count++
        root.setXYZW(k,x,y,z,end)
        mesh.geometry.attributes.inverseReach?.setX(k,row.inverse)
        mesh.instanceMatrix.array.set(row.transform,k*16)
        mesh.setColorAt(k,row.tint)
      }
    }
    for(const {mesh,root} of parts){
      mesh.visible=mesh.count>0
      if(!mesh.visible)continue
      for(const attr of [root,mesh.instanceMatrix,mesh.instanceColor,mesh.geometry.attributes.inverseReach]){
        if(!attr)continue
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,mesh.count*attr.itemSize)
        attr.needsUpdate=true
      }
    }
  }
  return {flint,marl,reeds,thorns,clips,plant,update,car,elevation,meshes:parts.map(p=>p.mesh)}
}

// Follow the *outside* normal of the contacted edge. Each stone or
// root in a colony gets its own TIN height and its own swept footprint.
function sowBanks(net,edges,blocked,stock){
  const rand=random(370019),hit={},deck={},surface={},closest={},edgeOptions={byEdge:true}
  const {flint,marl,reeds,thorns,plant}=stock
  const chalk=[0xbba888,0xb7af9a,0xcac1aa,0x948677,0x746e64,0xa7a090]
  const leaves=[0xe8e1ae,0xa9ba87,0xb1c595,0xcac381,0xb9c48e]
  const choose=list=>list[floor(rand()*list.length)]
  const cover=new Grid(4)
  function place(part,x,z,r,h){
    const mineral=part===flint||part===marl
    const radius=r*part.extent+part.flex+.02
    if(blocked(x,z,radius)||net.water[net.index(x,z)]||net.deckAt(x,z,null,deck))return
    if(net.contact.lookup(x,z,null,hit)?.code!==1)return
    const {y}=hit
    if(y<RIVER_LEVEL+x*RIVER_SLOPE+.79||net.floorAt(x,z,y)>y+.01)return
    const {road,asphalt,bridge,curb,wet}=net.sample(x,z,y,surface)
    if(asphalt||bridge||curb||wet||road&&road.edge<radius+.07)return
    for(const wall of net.walls.at(x,z)){
      const t=project(wall,x,z)
      if((x-wall.x-wall.dx*t)**2+(z-wall.z-wall.dz*t)**2<(radius+.08+(wall.feature.radius??0))**2)return
    }
    for(const tree of net.trees.at(x,z))if((tree.x-x)**2+(tree.z-z)**2<(radius+tree.r)**2)return
    // Reject a ledge or a break in grade anywhere at the base.
    for(const sign of [-1,1])for(const axis of [0,1]){
      const u=x+sign*r*axis,v=z+sign*r*(1-axis)
      if(net.contact.lookup(u,v,null,hit)?.code!==1||abs(hit.y-y)>r*.72+.035||net.water[net.index(u,v)])return
    }
    for(const q of cover.at(x,z))if((x-q.x)**2+(z-q.z)**2<(.73*(q.r+r))**2)return
    cover.rect(x,z,x,z,{x,z,r},r+1.6)
    const tint=new T.Color(mineral?choose(chalk):part===reeds?0xffffff:choose(leaves))
    tint.multiplyScalar(.79+.29*rand())
    const end=part.limit*(.78+.22*rand())
    plant(part,x,y-(mineral?.08*h:.035),z,rand()*TAU,r,h,r*(.66+.33*rand()),tint,end)
  }
  function scatter(x,z,large){
    const radius=large?.17+rand()*.27:.036+rand()*.056
    if(large)place(marl,x,z,radius,radius*(.61+rand()*.54))
    const count=3+floor(rand()*6)
    for(let i=0;i<count;i++){
      const a=rand()*TAU,d=radius*(.54+rand()*3.2)
      const r=radius*(.19+rand()*.63)
      place(r>.084?marl:flint,x+d*cos(a),z+d*sin(a),r,r*(.53+rand()*.46))
    }
  }
  function colony(x,z,scale){
    const count=2+floor(rand()*5)
    for(let i=0;i<count;i++){
      const a=rand()*TAU,d=scale*(i?.33+rand()*2.2:0)
      const r=scale*(.29+rand()*.64)
      const rush=i&&rand()<.52
      const size=rush?min(.57,r):r
      place(rush?reeds:choose(thorns),x+d*cos(a),z+d*sin(a),size,size*(rush?1.21:.71+rand()*.53))
    }
  }
  for(const {x,z,y,u,v,len,sign,soil} of edges){
    if(!soil)continue
    // The Loire corridor and the lake's low banks. Skip elevated yards,
    // station platforms, hard urban forecourts and the suspension deck.
    const lake=x>798&&x<1030&&z> -660&&z< -475
    if(!lake&&(y>46.5||z<90||z>880))continue
    const dense=lake||x> -580&&x<700&&z<510
    const stride=dense?1.72:8.4
    for(let s=rand()*stride;s<len;s+=stride){
      const offset=sign*(.155+rand()*(lake?1.79:.39))
      const a=x+s*u-v*offset,b=z+s*v+u*offset
      const road=net.nearest(a,b,edgeOptions,null,closest)
      if(!lake&&road&&road.edge<4&&net.hasWalk(road.way,road.x,road.z))continue
      const side=road&&road.edge<2.8
      if(rand()<.74)scatter(a,b,false)
      if(rand()<.57){
        const r=.086+rand()*.189
        place(reeds,a-v*sign*.35,b+u*sign*.35,r,r*(.79+rand()*.57))
      }
      if(lake)continue
      // Rough grass below the mown highway strip and on the two banks of
      // the towpath. Leave clear sightlines at junctions and crossings.
      const distance=sign*(side?3.2+rand()*5.8:1.04+rand()*2.7)
      const h=a-v*distance,k=b+u*distance
      const slope=abs(net.groundAt(h-v,k+u)-net.groundAt(h+v,k-u))*.5
      const chance=slope>.16?.39:.085
      if(rand()<chance)colony(h,k,.51+rand()*.78)
      if(rand()<chance*.47)scatter(h,k,true)
    }
  }

  // The axes are ordered west to east, the second is on the Loire side.
  // Vary the distance from the cess to the toe with the measured grade.
  for(const [side,axis] of net.map.railway.axes.entries()){
    for(let i=1;i<axis.length-1;i+=2+floor(rand()*6)){
      const [x,z,y]=axis[i],dx=axis[i+1][0]-x,dz=axis[i+1][1]-z
      const inv=(side?1:-1)/hypot(dx,dz)
      const d=3.64+rand()*8.9,a=x-dz*d*inv,b=z+dx*d*inv
      const drop=y-net.groundAt(a,b)
      if(drop<.88||drop>6.2)continue
      if(rand()<.76)colony(a,b,.72+rand()*.87)
      if(rand()<.61)scatter(a+rand()-.5,b+rand()-.5,true)
    }
  }
  for(const {ring} of net.map.railway.underpasses){
    for(const [i,[x,z]] of ring.entries()){
      const [a,b]=ring[i^3],inv=1/hypot(x-a,z-b)
      for(let j=0;j<4;j++){
        const d=1.3+rand()*3.1
        const u=x+(x-a)*inv*d+rand()*2-1,v=z+(z-b)*inv*d+rand()*2-1
        if(j===0)colony(u,v,1.15)
        else scatter(u,v,true)
      }
    }
  }
}

export async function dressLandscape(stage,net,street,yieldFrame,coverageJob){
  const rock=fracture(stage.renderer,stage.mats.ground)
  const {edges,field}=net.verges??vergeSurvey(net)
  net.verges=null
  const lawn=lawnSurvey(net,edges,false)
  alluvium(stage,street,rock,marginField(wallFeet(field,net.map.enclosures?.segments??[],(x,z)=>net.groundAt(x,z))))
  boundaries(stage,street)
  const blocked=await exclusion(stage,net,yieldFrame,coverageJob),stock=nursery(stage,rock,street.grain)
  railway(stage,net,street,rock,stock)
  await yieldFrame()
  sowBanks(net,edges.filter(e=>!e.walk),blocked,stock)
  pathTufts(net,edges,lawn,blocked,stock)
  return {blocked,lawn,update:stock.update,car:stock.car,elevation:stock.elevation,meshes:stock.meshes}
}
