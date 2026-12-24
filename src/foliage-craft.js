import * as T from 'three/webgpu'
import {Fn,attribute,float,mix,normalMap,positionGeometry,positionLocal,positionWorld,renderGroup,
  smoothstep,texture,uniform,uv,vec2,vec3,vec4} from 'three/tsl'
import {clamp,Grid,lineSegment,mix as lerp,project,random,TAU} from './math.js'

// Keep the four deciduous tiles intact. Two feathery, forked sprays occupy
// a third column, sharing one sampler and the same startup impostor bake.
// Each rosette has a dark rachis, short radial needles and glaucous tips.
export function needleAtlas(source){
  const size=source.image.width/2
  const canvas=new OffscreenCanvas(size*3,size*2),ctx=canvas.getContext('2d')
  ctx.drawImage(source.image,0,0)
  ctx.lineCap='round'
  const rng=random(40237)
  function stroke(x,y,u,v,r,c){
    ctx.strokeStyle=c;ctx.lineWidth=r
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()
  }
  function plume(x,y,angle,length,level){
    const dx=Math.cos(angle)*length,dy=Math.sin(angle)*length
    const count=[18,7,9][level]
    stroke(x,y,x+dx,y+dy,[2.8,5.2,8][level],level?'#665b3c':'#495834')
    for(let i=0;i<count;i++){
      const t=(i+.28+rng()*.49)/count
      const px=x+dx*t,py=y+dy*t
      const side=i%2?1:-1
      if(level){
        const spread=(level===2?1.14:.94)-.38*t
        const reach=(level===2?.44:.42)*(1.12-.48*t*t)*(.67+.66*rng())
        plume(px,py,angle+side*spread+(rng()-.5)*.37,length*reach,level-1)
      }else{
        const a=angle+side*(.42+.86*rng()),l=(7+rng()*13)*(1-.31*t)
        const c=['#3c5132','#54753c','#7a964d','#99ab61','#c3ce82'][Math.floor(1.7*t+3.26*rng())]
        stroke(px,py,px+Math.cos(a)*l,py+Math.sin(a)*l,1.22+rng()*1.68,c)
      }
    }
  }
  for(let i=0;i<2;i++){
    ctx.save()
    ctx.translate(2*size,i*size);ctx.scale(size/512,size/512)
    ctx.beginPath();ctx.rect(10,10,492,492);ctx.clip()
    for(const a of i?[-.71,.62,-.28,.25,.04]:[-.63,.69,-.21,.15])
      plume(256,437+rng()*21,-Math.PI/2+a+(i?-.085:.063),384-183*Math.abs(a)+rng()*27,2)
    ctx.restore()
  }
  const map=new T.CanvasTexture(canvas)
  map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return map
}

// A crown seen edge-on is thousands of tilted blades, not one waxed sheet.
// Its mirror lobe spreads over the whole sky, so the smooth envelope normal
// must not return the zenith as a flat blue film over the pigment.
export function softCuticle(mat,direct,sky){
  const setup=mat.setupLightingModel
  mat.setupLightingModel=()=>{
    const model=setup(),occlude=model.ambientOcclusion
    model.ambientOcclusion=function(builder){
      occlude.call(this,builder)
      const {directSpecular,indirectSpecular}=builder.context.reflectedLight
      directSpecular.mulAssign(direct)
      indirectSpecular.mulAssign(sky)
    }
    return model
  }
  return mat
}

// Bake a periodic tangent-space field once. The nursery unwraps each
// branch around U, with V following the limb at 0.49 turns per metre.
function periderm(data){
  const size=512
  const map=new T.DataTexture(data,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

// Match the summed triangle area of the folded oak, poplar, willow and
// ash sprays. Each Grove uses 65 larger cards with species-specific spans.
const groveSpread=[.635,.77,.61,.735]

// The nursery exports independent four-corner fans with an extra folded
// midrib in the close tier. Thin by shoot, leaving its centre and both
// wind joints in place. The inner forks carry fewer leaves than the tips.
export function dressTree(crown,bole,species,grove=false){
  const {position:p,color,_pivot,_fork,_flex}=crown.attributes
  const stride=grove?4:5,pine=species===4
  const rng=random(2471+species),centre=new T.Vector3(),v=new T.Vector3()
  for(let i=0;i<p.count;i+=stride){
    centre.set(0,0,0)
    for(let j=i;j<i+4;j++)centre.add(v.fromBufferAttribute(p,j))
    centre.multiplyScalar(.25)
    const bough=Math.sin(_pivot.getY(i)*8.71+species)
    const shoot=Math.sin(_fork.getX(i)*3.1+_fork.getZ(i)*4.7+centre.y*1.9)
    const inner=_flex.getY(i)>0&&_flex.getY(i)<.4
    const spread=pine?.91:grove?groveSpread[species]:inner?.49:.69
    // Reverse the bough variation on the long willow fans to keep
    // the outermost sprays from stretching the whole crown envelope.
    const scale=spread*(grove&&species===2 ? .95+.10*rng()-.10*bough : .88+.22*rng()+.095*bough)
    const bronze=Math.max(0,(bough+shoot-1.42)*1.6)
    const warm=(.05*bough+.036*shoot+.045*bronze)*(pine?.4:1)
    for(let j=i;j<i+stride;j++){
      v.fromBufferAttribute(p,j).sub(centre).multiplyScalar(scale).add(centre)
      p.setXYZ(j,v.x,v.y,v.z)
      const tip=clamp(v.y-centre.y+.45,0,1)
      color.setXYZ(j,Math.min(1,color.getX(j)*(1.07+warm+.16*tip)),
        Math.min(1,color.getY(j)*(1.09+.10*tip-.034*bronze)),
        Math.min(1,color.getZ(j)*(1.12-.78*warm)))
    }
  }
  // Lift the exporter’s baked vertex shadow. The live sky probe already
  // accounts for the crown. Broaden the buried foot and six lateral roots.
  const {position:wood,color:dye}=bole.attributes
  for(let i=0;i<wood.count;i++){
    const y=wood.getY(i),flare=1+.22*clamp(1-y/.54,0,1)
    wood.setXYZ(i,wood.getX(i)*flare,y,wood.getZ(i)*flare)
    const k=.78+.22*dye.getX(i)
    dye.setXYZ(i,k,k,k)
  }
  for(const g of [crown,bole]){
    g.computeBoundingBox()
    g.computeBoundingSphere()
  }
}

export function shadeBark(stage,mat){
  const bark=texture(mat.map),field=texture(periderm(stage.rasters.bark))
  const chips=field.sample(uv().mul(vec2(2,3)).add(.37))
  const wet=stage.optics.wetness
  const collar=smoothstep(.04,1.28,positionGeometry.y).oneMinus()
  const colony=field.a.mul(.68).add(chips.a.mul(.32))
  const moss=smoothstep(.55,.79,colony.add(collar.mul(.12))).mul(collar)
  const lichen=smoothstep(.608,.69,colony).mul(collar.mul(.22).add(.47))
  const fissure=smoothstep(.23,.82,field.b.mul(.82).add(chips.b.mul(.32)))
  const wood=bark.rgb.mul(vec3(.91,.89,.83)).add(vec3(.132,.126,.118))
  const growth=mix(wood,vec3(.092,.123,.051),moss.mul(.76))
  const surface=mix(growth,vec3(.345,.36,.276),lichen)
  mat.colorNode=vec4(surface.mul(fissure.mul(-.48).add(1.12)).mul(wet.mul(-.32).add(1)),1)
  const slopes=texture(mat.normalMap).rg.sub(.5).mul(.56).add(field.rg.sub(.5))
    .add(chips.rg.sub(.5).mul(.64))
  mat.normalNode=normalMap(vec3(slopes.add(.5),1),vec2(.94,.83))
  mat.roughnessNode=float(.83).add(field.b.mul(.14)).sub(wet.mul(.24)).add(moss.mul(.07)).min(1)
  mat.aoNode=fissure.mul(-.22).add(1).mul(smoothstep(-.05,.34,positionGeometry.y).mul(.29).add(.71))
}

// The opaque volume still seals the shadow. Layer the nursery's twig
// silhouettes over the baked boxwood, with cool gaps and umber stems.
export function shadeInterior(stage,mat){
  const base=texture(mat.map)
  mat.colorNode=Fn(()=>{
    const branch=texture(stage.woodland.sprays,uv().mul(3.2).fract().mul(.487).add(.006).mul(vec2(2/3,1)))
    const twig=mix(vec3(.054,.065,.022),vec3(.116,.073,.035),base.g.mul(3.1).clamp())
    const wood=mix(twig,branch.rgb.mul(vec3(.58,.78,.49)),branch.a)
    return vec4(base.rgb.mul(.67).add(wood.mul(.58)),1)
  })()
}

// One nursery module repeats every 2.4 m along a clipped run. Two octaves
// of growth in world space, with incommensurate periods, cross its joints.
// X follows whole plants, Y the tufts left between two passes of the shears.
export function hedgeGrowth(q){
  const drift=q.x.mul(.41).sub(q.z.mul(.53)).sin().mul(1.9)
  const plant=q.x.mul(1.31).add(q.z.mul(.97)).add(drift).sin().mul(.58)
    .add(q.z.mul(1.63).sub(q.x.mul(.74)).add(q.y.mul(1.27)).sin().mul(.42))
  const curl=q.z.mul(3.71).add(q.y.mul(2.33)).sin().mul(1.7)
  const tuft=q.x.mul(5.27).add(q.y.mul(4.13)).add(curl).sin()
    .mul(q.z.mul(5.93).sub(q.y.mul(6.71)).add(q.x.mul(1.69)).sin()).mul(.62)
    .add(q.x.mul(8.63).add(q.z.mul(7.91)).sub(q.y.mul(9.7)).add(curl.mul(1.3)).sin().mul(.38))
  return vec2(plant,tuft)
}

// Linear multipliers on the nursery pigment: mature leaves in the shade of
// the run, and the pale flush of new shoots on its cut shoulders.
export const hedgeTones={olive:[.60,.67,.55],flush:[1.46,1.33,.72],foot:.30,hollow:.52}

function dressHedges({backend,optics,plants}){
  if(backend!=='WebGPU'||!plants.meshes)return
  const {olive,flush,foot,hollow}=hedgeTones,wet=optics.wetness
  for(const mat of new Set(plants.meshes.map(m=>m.material))){
    const height=positionGeometry.y,leafy=mat.alphaTest>0
    if(leafy){
      // The shears leave a shallow swell along the top. It is vertical, so
      // the sprays keep their clearance from walls and gate piers.
      const grown=hedgeGrowth(positionLocal)
      const swell=grown.x.mul(.027).add(grown.y.mul(.019)).mul(smoothstep(.3,1.3,height))
      mat.positionNode=mat.positionNode.add(vec3(0,swell,0))
    }
    const tone=Fn(()=>{
      const grown=hedgeGrowth(positionWorld).toVar()
      const young=smoothstep(-.35,.85,grown.x.mul(.55).add(grown.y.mul(.60)).add(height.mul(.62)).sub(.50))
      // A ragged line of leafless stems and splashed soil above the root.
      const ground=smoothstep(.02,grown.x.mul(.13).add(grown.y.mul(.11)).add(.78),height)
      const shade=mix(foot,1,ground).mul(smoothstep(-.62,.08,grown.y).oneMinus().mul(-hollow).add(1))
      return mix(vec3(...olive),vec3(...flush),young).mul(shade)
    })().toVarying()
    const color=mat.colorNode
    mat.colorNode=vec4(color.rgb.mul(tone).clamp(),color.a)
    // Water films the proud tufts and leaves the hollows between them matt.
    const film=wet.mul(Fn(()=>smoothstep(-.05,.62,hedgeGrowth(positionWorld).y)
      .mul(smoothstep(.12,.95,height)))().toVarying())
    mat.roughnessNode=mat.roughnessNode.sub(film.mul(.20)).clamp(.34,.98)
    softCuticle(mat,film.mul(.8).add(1),film.mul(.75).add(.72))
  }
}

// Sample surface area, not vertices. The same density works on the long
// flat flanks of a hedge and on the little triangles around a topiary.
function scatter(geometry,indices,density,rng,place,underside=false){
  const {position,normal}=geometry.attributes
  const a=new T.Vector3(),u=a.clone(),v=a.clone(),p=a.clone(),n=a.clone(),s=a.clone()
  let carry=rng()
  for(let i=0;i<indices.length;i+=3){
    const j=indices[i],k=indices[i+1],l=indices[i+2]
    a.fromBufferAttribute(position,j)
    u.fromBufferAttribute(position,k).sub(a)
    v.fromBufferAttribute(position,l).sub(a)
    n.crossVectors(u,v)
    const area=n.length()*.5
    if(!area)continue
    n.normalize()
    if(n.dot(s.fromBufferAttribute(normal,j))<0)n.negate()
    if(n.y<-.78&&!underside)continue
    carry+=area*density
    for(;carry>=1;carry--){
      const r=Math.sqrt(rng()),t=r*rng()
      p.copy(a).addScaledVector(u,r-t).addScaledVector(v,t)
      place(p,n,j)
    }
  }
}

// A folded spray with a raised midrib, shaded insertion and sun-facing
// tip. Keep the nursery's padded tile coordinates and vertex colour format.
export class Shoots {
  position=[];normal=[];uv=[];color=[];index=[];shell=[];broad=[]
  add(p,n,roll,pitch,w,h,tile,tint,broad=false){
    const across=new T.Vector3(n.z,0,-n.x)
    if(across.lengthSq()<.001)across.set(1,0,0)
    across.normalize().applyAxisAngle(n,roll)
    const up=new T.Vector3().crossVectors(n,across)
    const dir=up.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(n,Math.sin(pitch))
    const i=this.position.length/3,point=new T.Vector3()
    for(const x of [-.5,0,.5])for(const y of [0,1]){
      point.copy(p).addScaledVector(across,x*w).addScaledVector(dir,(y-.35)*h)
        .addScaledVector(n,(x===0?.12:.015)*h*(.57+.43*y))
      this.position.push(point.x,point.y,point.z)
      point.copy(n).addScaledVector(across,x*.87).addScaledVector(up,.17+y*.28).normalize()
      this.normal.push(point.x,point.y,point.z)
      this.uv.push((tile%2)*.5+.25+x*.488,(tile<2?.5:0)+.006+(1-y)*.488)
      const value=y?1:.43
      this.color.push(...tint.map(c=>Math.round(Math.min(1,c*value)*65535)),65535)
      this.shell.push(y?1:.51)
      this.broad.push(broad?1:0)
    }
    this.index.push(i,i+2,i+1,i+1,i+2,i+3,i+2,i+4,i+3,i+3,i+4,i+5)
  }
  geometry(source,wax=.044){
    const g=new T.BufferGeometry()
    const field=(name,data,size,Type=Float32Array)=>{
      const old=source?.attributes[name].array
      const array=new Type(data.length+(old?.length??0))
      if(old)array.set(old)
      array.set(data,old?.length??0)
      g.setAttribute(name,new T.BufferAttribute(array,size,Type===Uint16Array))
    }
    field('position',this.position,3)
    field('normal',this.normal,3)
    field('color',this.color,4,Uint16Array)
    // UV and leaf traits share a buffer. The instanced pass also binds
    // matrix, colour and range, leaving five vertex buffers on WebGPU.
    const count=g.attributes.position.count,base=source?.attributes.position.count??0
    const packed=new T.InterleavedBuffer(new Float32Array(4*count),4)
    const coords=new T.InterleavedBufferAttribute(packed,2,0)
    const traits=new T.InterleavedBufferAttribute(packed,2,2)
    for(let i=0;i<count;i++){
      const j=i-base
      if(j<0)coords.setXY(i,source.attributes.uv.getX(i),source.attributes.uv.getY(i))
      else coords.setXY(i,this.uv[j*2],this.uv[j*2+1])
      traits.setXY(i,j<0?0:this.broad[j],wax)
    }
    g.setAttribute('uv',coords)
    g.setAttribute('leafTraits',traits)
    if(source){
      const offset=source.attributes.position.count
      g.setIndex([...source.index.array,...this.index.map(i=>i+offset)])
    }else{
      field('leafShell',this.shell,1)
      g.setIndex(this.index)
    }
    return g
  }
}

// Independent draws leave bald patches in the clipped flanks, which the
// module then repeats down the whole run. Seat one more shoot in each, on
// the plane of its nearest neighbour.
export function bareFlanks(shoots,reach=.155){
  const bare=[]
  for(const side of [-1,1]){
    const flank=shoots.filter(({p,n})=>n.z*side>.6)
    if(!flank.length)continue
    for(let row=0;row<9;row++)for(let col=0;col<15;col++){
      const x=(col-7+(row%2-.5)*.5)*.152,y=.10+row*.148
      let near=Infinity,host
      for(const s of flank.concat(bare)){
        const d=s.n.z*side>.6?Math.hypot(s.p.x-x,s.p.y-y):Infinity
        if(d<near){near=d;host=s}
      }
      if(near>reach)bare.push({p:new T.Vector3(x,y,host.p.z),n:host.n.clone()})
    }
  }
  return bare
}

const pigments={
  Troene:[.69,.89,.73],Charmille:[.96,.89,.56],
  Laurier:[.51,.74,.72],Abelia:[.72,.84,.68]
}

// The nursery splits the two cut faces at the UV seams. Use that extra
// ring for a rounded heart, tucked behind the surrounding shoots. Its
// narrow centre overlaps the next module by 36 mm on 2.4 m centres.
function bevelEnds(core){
  const {position:p,normal:n}=core.attributes
  const sides=new Map(),edges=new Map(),rim=new Map()
  const key=i=>[p.getX(i),p.getY(i),p.getZ(i)].join(',')
  for(let i=0;i<p.count;i++)if(Math.abs(n.getX(i))<.98)sides.set(key(i),i)
  for(let i=0;i<p.count;i++)if(Math.abs(n.getX(i))>=.98)rim.set(i,sides.get(key(i)))
  const indices=Array.from(core.index.array)
  for(let i=0;i<indices.length;i+=3){
    if(!rim.has(indices[i]))continue
    for(let j=0;j<3;j++){
      const a=indices[i+j],b=indices[i+(j+1)%3]
      if(!edges.delete(b+','+a))edges.set(a+','+b,[a,b])
    }
  }
  for(const [a,b] of edges.values())indices.push(b,a,rim.get(a),b,rim.get(a),rim.get(b))
  for(const i of rim.keys())p.setXYZ(i,Math.sign(p.getX(i))*1.218,.66+(p.getY(i)-.66)*.61,p.getZ(i)*.38)
  core.setIndex(indices)
}

export function nursery(name,core,foliage,clipped){
  const rng=random(617+Object.keys(pigments).indexOf(name))
  const shoots=new Shoots(),tint=pigments[name],seats=[]
  if(name==='Abelia'||clipped){
    // Reserve blossoms for the short terminal sprays. On a full-size
    // nursery card the same painted flowers would be nearly 15 cm wide.
    // Charmille also exports flower cards, including on the vertical
    // flanks. Their pale diagonal petals repeat every 2.4 m. Move the
    // complete cards to the leaf quadrant, including their alpha masks.
    const {uv}=foliage.attributes
    for(let i=0;i<uv.count;i++)if(uv.getY(i)<.5)uv.setY(i,uv.getY(i)+.5)
  }
  scatter(core,core.index.array,clipped?19:16,rng,(p,n)=>{
    const angle=(rng()-.5)*1.83
    const tile=name==='Laurier'||rng()<.44?1:0
    const size=.32+rng()*.19
    const shade=(.69+.38*rng())*(.73+.27*Math.min(1,p.y))
    shoots.add(p,n,angle,.14+.46*rng(),size*1.14,size,tile,tint.map(c=>c*shade))
    if(clipped)seats.push({p:p.clone(),n:n.clone()})
    // Break the clipping line with a second, smaller lateral shoot.
    const flower=name==='Abelia'&&p.y>.77&&rng()<.095
    const tip=flower?size*.52:size*.74
    shoots.add(p,n,angle+1.23,.56+rng()*.68,tip*.93,tip,flower?2:name==='Laurier'?1:0,
      flower?[1,.86,.81]:tint.map(c=>c*(.82+.39*rng())),true)
  },!clipped)
  if(clipped){
    for(const {p,n} of bareFlanks(seats)){
      const size=.33+rng()*.13,shade=(.70+.30*rng())*(.75+.25*Math.min(1,p.y))
      shoots.add(p,n,(rng()-.5)*2.4,.12+.35*rng(),size*1.2,size,rng()<.5?1:0,tint.map(c=>c*shade))
    }
    // Two staggered layers across the cut, including the bottom corners.
    // The outermost shoots turn the corner into the flanks. These whorls
    // ride the existing instanced leaf draw, including at a trimmed pier.
    const p=new T.Vector3(),n=p.clone()
    for(const end of [-1,1])for(let row=0;row<10;row++)for(let col=0;col<6;col++){
      const z=(col-2.5+.54*(rng()-.5))*.15
      const y=.035+row*.146+.082*(rng()-.5)
      const turn=Math.abs(z)/.45,top=clamp((y-1.08)*3,0,1)
      p.set(end*(1.206+.054*rng()-.068*turn**3-.037*top),y,z*(1-.18*top))
      n.set(end,.12+.66*top,z*turn*2.7).normalize()
      const shade=(.73+.36*rng())*(.73+.25*Math.min(1,y))
      const roll=(rng()-.5)*1.76
      shoots.add(p,n,roll,.09+.44*rng(),.39+rng()*.16,.33+rng()*.19,col%2,tint.map(c=>c*shade))
      shoots.add(p,n,roll+1.91,.54+.57*rng(),.24+rng()*.13,.21+rng()*.14,row%2,tint,true)
    }
    // Thin lateral growth lies parallel to the street, carrying the leaf
    // envelope across the otherwise visible seam between two end sprays.
    for(const end of [-1,1])for(const side of [-1,1])for(let row=0;row<10;row++){
      const y=.039+row*.142+.06*rng()
      p.set(end*(1.134+.06*rng()),y,side*(.446-.053*clamp((y-1)*3,0,1)))
      n.set(.13*end,.16+.15*y,side).normalize()
      shoots.add(p,n,(rng()-.5)*1.13,.14+.24*rng(),.47,.36+rng()*.19,row%2,tint)
    }
  }
  const {position}=core.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    // Identical offsets on both sides of UV splits. Recess the cut wood
    // behind the interlocking 2.56 m leaf envelope on 2.4 m centres.
    const k=.895+.024*Math.sin(8*x+5*y)*Math.cos(6*z-7*y)
    const radial=clipped?k:k-.15*clamp(1-y/.55,0,1)
    const shoulder=clipped?clamp((Math.abs(x)-.82)/.39,0,1):0
    const cut=.895-.044*clamp((y-1)*3,0,1)-.047*(z/.45)**2
    position.setXYZ(i,clipped?x*lerp(1,cut,shoulder):x*radial,y>0?y*k:y,z*radial)
  }
  if(clipped)bevelEnds(core)
  core.computeBoundingSphere()
  const wax=name==='Laurier'?.115:name==='Abelia'?.089:name==='Troene'?.047:.018
  const tips=shoots.geometry(foliage,wax)
  if(clipped){
    // Roll the projecting end sprays back into the cut face. Reserve
    // 1.28 local metres either side of the centre for the solid and tips.
    const p=tips.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i)
      if(Math.abs(x)>1.19)p.setX(i,Math.sign(x)*(1.19+.09*Math.tanh((Math.abs(x)-1.19)/.09)))
      if(Math.abs(z)>.47)p.setZ(i,Math.sign(z)*(.47+.09*Math.tanh((Math.abs(z)-.47)/.09)))
    }
  }
  return tips
}

// Intersect the actual oriented lid with the swath swept by the leaves.
// Projecting the entire wall onto the hedge trims metres off acute joins.
function wallInterval(p,i,x,z,u,v,width){
  let l=Infinity,r=-Infinity
  let a,b
  for(let k=0;k<=4;k++){
    const j=i+48+3*(k%4),dx=p[j]-x,dz=p[j+2]-z,s=dx*u+dz*v,d=dz*u-dx*v
    if(Math.abs(d)<=width){l=Math.min(l,s);r=Math.max(r,s)}
    if(k)for(const edge of [-width,width])if((d<edge)!==(b<edge)){
      const hit=a+(s-a)*(edge-b)/(d-b)
      l=Math.min(l,hit);r=Math.max(r,hit)
    }
    a=s;b=d
  }
  if(l<=r)return [l-.052,r+.052]
}

// A property of the surveyed root alone, like the rest of the planting.
export function turned(x,z){
  const v=Math.sin(x*12.9898+z*78.233)*43758.5453
  return v-Math.floor(v)>.5
}

// Each clipped module is a graded 2.4 m run. The foundation exported by
// enclosures.py shares its centre and bearing. Inset that prism inside the
// root collar. Independent walls and piers instead stop the living run.
export function fitHedges(stage){
  const {plants,batches}=stage
  const counts={footings:0,ends:0,splits:0,occluded:0}
  if(!plants)return counts
  dressHedges(stage)
  const masonry=new Grid(5)
  for(const {obj,part:{pos:p}} of batches){
    if(!/^enclosures \/ (gardenWall|rubble)$/.test(obj.name))continue
    for(let i=0;i+59<p.length;i+=60){
      const a=i+48,x=(p[a]+p[a+6])*.5,z=(p[a+2]+p[a+8])*.5
      const w=Math.hypot(p[a]-p[a+3],p[a+2]-p[a+5])
      const length=Math.hypot(p[i+3]-p[i],p[i+5]-p[i+2])
      masonry.rect(x,z,x,z,{p,i,w,x,z},Math.hypot(w,length)*.5+2.6)
    }
  }
  for(const cell of plants.cells.values())for(const {x,z,group,matrix} of cell){
    if(group>1)continue
    const m=matrix.elements,half=1.2*Math.hypot(m[0],m[2]),width=Math.hypot(m[8],m[10])
    const u=m[0]*1.2/half,v=m[2]*1.2/half
    // Shear the slope along the baseline instead of leaning the crown
    // through the next gate pier. Both LODs share this exact transform.
    m[5]=Math.hypot(m[4],m[5],m[6]);m[4]=m[6]=0
    // Turn about half of the modules to show their other flank. The module
    // is symmetric in plan, so its joints and its footing do not move.
    if(turned(x,z))for(const i of [0,1,2,8,9,10])m[i]=-m[i]
    for(const wall of masonry.at(x,z)){
      const {p,i,w,x:a,z:b}=wall
      if(Math.abs(p[i+10]-p[i+1]-.405)<.0003&&Math.hypot(a-x,b-z)<.001){
        wall.footing=true
        const shrink=Math.max(0,1-.42*width/w)
        if(shrink>0){
          for(let j=i;j<i+60;j+=3){
            const d=((p[j+2]-z)*u-(p[j]-x)*v)*shrink
            p[j]+=v*d;p[j+2]-=u*d
          }
          counts.footings++
        }
      }
    }
  }
  for(const [id,cell] of plants.cells){
    const fitted=[]
    for(const row of cell){
      const {x,z,group,matrix}=row
      if(group>1){fitted.push(row);continue}
      const m=matrix.elements,scale=Math.hypot(m[0],m[2]),half=1.28*scale
      const u=m[0]/scale,v=m[2]/scale,width=.56*Math.hypot(m[8],m[10])+.052
      const rise=Math.abs(m[1])*1.28
      let spans=[[-half,half]]
      for(const {p,i,footing} of masonry.at(x,z)){
        if(footing||Math.min(p[i+1],p[i+4])>m[13]+rise+m[5]*1.85||
           Math.max(p[i+7],p[i+10])<m[13]-rise-.05)continue
        const cut=wallInterval(p,i,x,z,u,v,width)
        if(!cut||cut[0]>=half||cut[1]<=-half)continue
        const next=[]
        for(const [a,b] of spans){
          if(cut[0]-a>.21)next.push([a,Math.min(cut[0],b)])
          if(b-cut[1]>.21)next.push([Math.max(cut[1],a),b])
        }
        spans=next
      }
      if(!spans.length){counts.occluded++;continue}
      if(spans.length===1&&spans[0][0]===-half&&spans[0][1]===half){fitted.push(row);continue}
      counts.ends++
      counts.splits+=spans.length-1
      for(const [a,b] of spans){
        const transform=matrix.clone(),t=transform.elements
        for(let j=0;j<3;j++){
          t[12+j]+=(a+b)*.5/scale*m[j]
          t[j]*=(b-a)*.5/half
        }
        fitted.push({...row,x:t[12],z:t[14],matrix:transform})
      }
    }
    plants.cells.set(id,fitted)
  }
  return counts
}

// Read the packed, world-space Buis stream once. Store a compact row for
// each whorl, then stream only nearby cells into a single instanced draw.
export class Topiary {
  cells=new Map()
  focus=uniform(new T.Vector2()).setGroup(renderGroup)
  constructor(woodland,material){
    const sprays=new Shoots(),p=new T.Vector3(),n=new T.Vector3(0,0,1)
    sprays.add(p,n,-.49,.21,.56,.45,0,[.78,.86,.72])
    sprays.add(p,n,.84,.58,.41,.38,1,[.85,.91,.78])
    sprays.add(p,n,-1.92,.94,.32,.28,0,[.96,.97,.82],true)
    // Reuse the district's range stream. Retire sprays individually into
    // the opaque hedge, continuously between district uploads. Use the
    // driver focus for shadow and colour so the silhouettes agree.
    const root=attribute('plantRange','vec4')
    const distance=root.xz.sub(this.focus).length()
    const end=root.w.abs()
    const active=smoothstep(end.sub(6),end,distance).oneMinus()
    material.positionNode=mix(root.xyz,material.positionNode??positionLocal,active)
    this.mesh=woodland.batch(sprays.geometry(),material,16384,true)
    // Landmark boxwood is a separate growth layer. Account for the full
    // spun spray, including the 34 mm coping overhang and wind excursion.
    this.radius=0
    for(let i=0;i<sprays.position.length;i+=3)
      this.radius=Math.max(this.radius,p.fromArray(sprays.position,i).length())
    const rng=random(84721)
    for(const {at:p,n,size,top} of woodland.stage.cedarPads??[]){
      const c=.76+.31*rng(),reach=Math.min(size,(top-p.y-.08)/this.radius)
      this.cell(p).rows.push(p.x,p.y,p.z,n.x,n.y,n.z,rng()*TAU,reach,c*.79,c,c*1.14,1)
    }
    woodland.stage.cedarPads=null
    this.walls=new Grid(4)
    for(const q of woodland.net.map.quarters??[])for(const solid of q.solids){
      if(!['Muret','Pilier','Portail'].includes(solid.name))continue
      const {ring}=solid
      for(let i=0;i<ring.length;i++)
        this.walls.segment(lineSegment(...ring[i],...ring[(i+1)%ring.length],solid),this.radius*1.29+.08)
    }
  }
  cell(p){
    const x=Math.floor(p.x/8),z=Math.floor(p.z/8),key=x+z*65536
    let cell=this.cells.get(key)
    if(!cell)this.cells.set(key,cell={x:x*8+4,z:z*8+4,rows:[]})
    return cell
  }
  seed(mesh,cedar){
    const rng=random(1367),{color}=mesh.geometry.attributes
    for(const {indices} of mesh.tiles){
      scatter(mesh.geometry,indices,21,rng,(p,n,i)=>{
        if(cedar.getX(i))return
        const cell=this.cell(p)
        // A dwarf shrub flags its heart. Hedge shoots would bury it.
        let s=(.71+.58*rng())*(color.getW(i)<1?.43:1)
        const c=.64+.48*color.getY(i),spin=rng()*TAU
        for(const wall of this.walls.at(p.x,p.z)){
          const t=project(wall,p.x,p.z),{base,top}=wall.feature
          const gap=Math.hypot(wall.x+t*wall.dx-p.x,wall.z+t*wall.dz-p.z,Math.max(0,base-p.y,p.y-top-.06))
          s=Math.min(s,(gap-.076)/this.radius)
        }
        if(s<.105)return
        cell.rows.push(p.x,p.y,p.z,n.x,n.y,n.z,spin,s,
          c*(.7+.29*color.getX(i)),c,c*(.78+.22*color.getZ(i)),0)
      })
    }
  }
  pack(){
    this.walls=null
    // Round the survey to its original Float32 stream before building the
    // immutable basis. Keep spin and species for the full precision cutoff.
    const origin=new T.Vector3(),normal=origin.clone(),size=origin.clone()
    const forward=new T.Vector3(0,0,1),rotation=new T.Quaternion(),spin=rotation.clone()
    const matrix=new T.Matrix4()
    for(const cell of this.cells.values()){
      const source=new Float32Array(cell.rows)
      const rows=cell.rows=new Float32Array(source.length/12*17)
      for(let i=0,j=0;i<source.length;i+=12,j+=17){
        rotation.setFromUnitVectors(forward,normal.fromArray(source,i+3))
          .multiply(spin.setFromAxisAngle(forward,source[i+6]))
        const a=matrix.compose(origin,rotation,size.setScalar(source[i+7])).elements
        // Root, spin, cedar flag, tint and three columns of the scaled rotation.
        rows[j]=source[i];rows[j+1]=source[i+1];rows[j+2]=source[i+2]
        rows[j+3]=source[i+6];rows[j+4]=source[i+11]
        rows[j+5]=source[i+8];rows[j+6]=source[i+9];rows[j+7]=source[i+10]
        for(let c=0;c<3;c++){
          const k=j+8+c*3
          rows[k]=a[c*4];rows[k+1]=a[c*4+1];rows[k+2]=a[c*4+2]
        }
      }
    }
  }
  update(focus){
    const m=this.mesh,cells=[]
    for(const cell of this.cells.values()){
      cell.d=(focus.x-cell.x)**2+(focus.z-cell.z)**2
      if(cell.d<34**2)cells.push(cell)
    }
    cells.sort((a,b)=>a.d-b.d)
    const a=m.instanceMatrix.array
    for(const {rows} of cells)for(let i=0;i<rows.length;i+=17){
      if(m.count===m.instanceMatrix.count)return
      // Favour the near field in the dense parterres of Rue Gambetta.
      // A few whorls carry through to 24 m. Allow a full refresh margin.
      const x=rows[i],y=rows[i+1],z=rows[i+2],cedar=rows[i+4]
      const end=(cedar?20:14)+10*(rows[i+3]/TAU)**2
      if((focus.x-x)**2+(focus.z-z)**2>(end+4)**2)continue
      const index=m.count++,offset=16*index
      // InstancedMesh starts with identities. The affine bottom row stays put.
      for(let c=0;c<3;c++){
        const j=offset+c*4,k=i+8+c*3
        a[j]=rows[k];a[j+1]=rows[k+1];a[j+2]=rows[k+2]
      }
      a[offset+12]=x;a[offset+13]=y;a[offset+14]=z
      // The sign selects the needle tile without a second instance stream.
      m.geometry.attributes.plantRange.setXYZW(index,x,y,z,cedar?-end:end)
      m.instanceColor.setXYZ(index,rows[i+5],rows[i+6],rows[i+7])
    }
  }
}
