import * as T from 'three/webgpu'
import {Fn,If,Loop,Break,storage,attribute,positionWorld,positionGeometry,cameraPosition,normalWorldGeometry,negateOnBackSide,uv,
  materialReference,materialColor,materialRoughness,normalMap,texture,vec2,vec3,
  int,float,vec4,mix,dot,cross,dFdx,dFdy,fwidth,smoothstep,normalWorld,reflect} from 'three/tsl'
import {clamp,random,smooth} from './math.js'
import {laneOffset} from './network.js'
import {satinLimit} from './commerce-craft.js'

// The land TIN has arbitrary chords, even through the middle of a bend.
// Keep a small read-only list per 6 m square instead of interpolating
// distances from its vertices. Each segment occupies two vec4s:
// origin XZ, unit direction, length, elevation, grade, lane offset.
// Offset -1 is a physical edge. Both ends are capped in the shader.
const cellSize=6
export function roadField(net,parts,loose=false){
  const [west,north,east,south]=net.extent
  const nx=Math.ceil((east-west)/cellSize),nz=Math.ceil((south-north)/cellSize)
  const starts=new Uint32Array(nx*nz+1)
  const lines=[]
  function segment(x,z,y,u,v,h,offset){
    const dx=u-x,dz=v-z,len=Math.hypot(dx,dz)
    if(len<.005)return
    lines.push(x,z,dx/len,dz/len,len,y,(h-y)/len,offset)
  }
  for(const way of net.map.ways){
    if(!way.route||(loose?way.paved:!way.paved))continue
    // Use the same centre as traffic, including one-way shopping streets.
    const offset=laneOffset(way)
    const {pts}=way.route
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i]
      segment(a.x,a.z,a.y,b.x,b.z,b.y,offset)
    }
  }
  // Use a separate lookup for unsealed routes so no path can wear a
  // crossing road. Its second channel is the walking line instead of kerb.
  if(loose)for(const {type,area,bridge,pts} of net.map.paths??[]){
    if(area||bridge||!['path','footway','track'].includes(type))continue
    for(let i=1;i<pts.length;i++){
      const [x,z]=pts[i-1],[u,v]=pts[i]
      segment(x,z,net.height(x,z),u,v,net.height(u,v),type==='track'?0:-1)
    }
  }
  // The sky probes are wider than an individual café canopy. Put the
  // surveyed mast centres in the same grid as the kerbs. A point has no
  // tangent or length and the last component carries its negative radius.
  if(!loose)for(const {name,ring,base} of net.map.terraces?.solids??[]){
    if(name!=='Pied de parasol')continue
    const x=ring.reduce((s,p)=>s+p[0],0)/ring.length
    const z=ring.reduce((s,p)=>s+p[1],0)/ring.length
    lines.push(x,z,0,0,0,base,0,-1.47)
  }
  for(const {g,pos:p,uv,index} of parts){
    const edge=(a,b)=>segment(p[3*a],p[3*a+2],p[3*a+1],p[3*b],p[3*b+2],p[3*b+1],-1)
    if(g.m==='kerb'){
      // Lower rim of the upstand (v=.03), excluding bevel and back lip.
      kerbEdges({index,uv},edge)
    }else if(g.m==='cobbles'||g.m==='road'&&g.finish==='cobbles'){
      // Flush aprons have no upstand. Cancel shared triangle edges.
      boundaryEdges({index,g},edge)
    }
  }

  let data
  for(let pass=0;pass<2;pass++){
    for(let i=0;i<lines.length;i+=8){
      const x=lines[i]-west,z=lines[i+1]-north,len=lines[i+4]
      const u=x+lines[i+2]*len,v=z+lines[i+3]*len
      // Include the complete filter footprint across grid boundaries.
      const pad=len===0?2:lines[i+7]<0?(loose?.85:.65):lines[i+7]+(loose?1.84:1.65)
      const a=Math.max(0,Math.floor((Math.min(x,u)-pad)/cellSize))
      const b=Math.min(nx-1,Math.floor((Math.max(x,u)+pad)/cellSize))
      const c=Math.max(0,Math.floor((Math.min(z,v)-pad)/cellSize))
      const d=Math.min(nz-1,Math.floor((Math.max(z,v)+pad)/cellSize))
      for(let j=c;j<=d;j++)for(let k=j*nx+a;k<=j*nx+b;k++){
        if(pass){
          const base=--starts[k]*8
          for(let m=0;m<8;m++)data[base+m]=lines[i+m]
        }else starts[k]++
      }
    }
    if(!pass){
      for(let k=1;k<starts.length;k++)starts[k]+=starts[k-1]
      data=new Float32Array(Math.max(1,starts[nx*nz])*8)
    }
  }
  return {starts,data,nx,nz,west,north}
}

export function kerbEdges({index,uv},visit){
  for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){
    const a=index[i+k],b=index[i+(k+1)%3]
    if(uv[2*a+1]<.04&&uv[2*b+1]<.04)visit(a,b)
  }
}

export function boundaryEdges({index,g},visit){
  const rim=new Set()
  for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){
    const a=index[i+k],b=index[i+(k+1)%3]
    const id=Math.min(a,b)*g.v+Math.max(a,b)
    if(!rim.delete(id))rim.add(id)
  }
  for(const id of rim)visit(Math.floor(id/g.v),id%g.v)
}

function fieldSample({starts,data,nx,nz,west,north}){
  const cells=storage(new T.StorageBufferAttribute(starts,1),'uint',starts.length).toReadOnly()
  const lines=storage(new T.StorageBufferAttribute(data,4),'vec4',data.length/4).toReadOnly()
  return Fn(([drift])=>{
    const p=positionWorld
    const cell=p.xz.sub(vec2(west,north)).div(cellSize).floor().clamp(vec2(0),vec2(nx-1,nz-1))
    const key=int(cell.x.add(cell.y.mul(nx)))
    const wander=drift.toVar(),distances=vec4(1).toVar()
    Loop({start:int(cells.element(key)),end:int(cells.element(key.add(1))),type:'int',condition:'<'},({i})=>{
      const s=lines.element(i.mul(2)).toVar()
      const meta=lines.element(i.mul(2).add(1)).toVar()
      const q=p.xz.sub(s.xy),along=dot(q,s.zw),t=along.clamp(0,meta.x)
      const off=dot(q,vec2(s.w,s.z.negate())).abs()
      // Height separates the deck, lower towpath, embankments and subways.
      const dy=p.y.sub(meta.y.add(t.mul(meta.z))).abs().sub(.65).max(0)
      const end=along.sub(t).pow2().add(dy.pow2())
      If(meta.w.lessThan(0),()=>{
        If(meta.x.equal(0),()=>{
          const r=dot(q,q).add(dy.pow2()).div(meta.w.pow2())
          distances.w.assign(distances.w.min(smoothstep(.43,1.34,r)))
        }).Else(()=>{distances.y.assign(distances.y.min(off.pow2().add(end)))})
      }).Else(()=>{
        const lane=off.sub(meta.w).abs()
        const wheel=lane.sub(.762).add(wander)
        distances.x.assign(distances.x.min(wheel.pow2().add(end)))
        distances.z.assign(distances.z.min(off.pow2().add(end)))
      })
    })
    return vec4(distances.xyz.sqrt(),distances.w)
  })
}

function tile(bytes,n,name){
  const map=new T.DataTexture(bytes,n,n)
  map.name=name
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

// A periodic packed tile, sampled in different metre frames. R/G are
// independent binder and patch fields, B is poured bitumen, A is grit.
function dressing(){
  const n=1024,bytes=new Uint8ClampedArray(n*n*4),rand=random(371305)
  const field=new Float32Array(n*n)
  const weights=new Float32Array(n)
  for(let channel=0;channel<2;channel++){
    field.fill(0)
    for(let f=4,amp=88;f<=512;f*=2,amp*=.69){
      const lattice=new Float32Array(f*f)
      for(let i=0;i<lattice.length;i++)lattice[i]=amp*(rand()-.5)
      const pitch=n/f
      for(let x=0;x<pitch;x++)weights[x]=smooth(0,1,x/pitch)
      for(let y=0;y<n;y++){
        const j=Math.floor(y/pitch),t=weights[y%pitch]
        const a=j*f,b=(j+1)%f*f
        let left=lattice[a]*(1-t)+lattice[b]*t
        for(let x=0,i=y*n;x<f;x++){
          const k=(x+1)%f,right=lattice[a+k]*(1-t)+lattice[b+k]*t
          for(let u=0;u<pitch;u++)field[i++]+=left+(right-left)*weights[u]
          left=right
        }
      }
    }
    for(let i=0;i<n*n;i++)bytes[4*i+channel]=128+field[i]*1.7
  }
  for(let i=0;i<n*n;i++)bytes[4*i+3]=255*rand()
  function split(x,y,heading,count,radius){
    let angle=heading
    for(let i=0;i<count;i++){
      angle+=.22*(heading-angle)+(rand()-.5)*1.13
      const length=3+rand()*9,dx=Math.cos(angle),dy=Math.sin(angle)
      const width=radius*(.54+rand()*.63)*Math.min(1,(count-i)*.23)
      for(let j=0;j<length;j++){
        const u=x+j*dx,v=y+j*dy
        for(let b=Math.floor(v)-2;b<=v+2;b++)for(let a=Math.floor(u)-2;a<=u+2;a++){
          const k=4*((b&(n-1))*n+(a&(n-1)))+2
          bytes[k]=Math.max(bytes[k],255*clamp(width+.56-Math.hypot(u-a,v-b),0,1))
        }
      }
      x+=length*dx;y+=length*dy
      if(radius>1&&rand()<.058)split(x,y,angle+(rand()<.5?-1:1),13,.64)
    }
  }
  for(let i=0;i<9;i++)split(rand()*n,rand()*n,rand()*Math.PI*2,16+rand()*38,1.08)
  return tile(new Uint8Array(bytes.buffer),n,'Touraine · enrobé')
}

// Both the deck mesh and its existing three 40 mm bands are built in
// this frame (surfaces.add_deck). Seat the bands in a dark sealant bed
// with narrow worn steel arrises, including where the stripe crosses.
function suspensionDeck({x,z,dx,dz,len}){
  const q=positionWorld.xz.sub(vec2(x,z))
  const s=dot(q,vec2(dx/len,dz/len)),t=dot(q,vec2(-dz/len,dx/len)).abs()
  const u=s.div(len).clamp()
  const y=u.mul(u.mul(-2.6387).add(2.6722)).add(46.2101)
  const deck=positionWorld.y.sub(y).abs().lessThan(.09).and(t.lessThan(3.01))
    .and(s.greaterThan(-.05)).and(s.lessThan(len+.05))
  let arch=s.sub(44.893).abs()
  for(const a of [134.958,224.978,315.068])arch=arch.min(s.sub(a).abs())
  const station=s.sub(.015).abs().min(s.sub(len-.015).abs()).min(arch)
  const pixel=fwidth(s).mul(.5).max(.002)
  const fade=smoothstep(.042,.18,pixel).oneMinus()
  const band=(d,r)=>smoothstep(pixel.negate(),pixel,d.sub(r)).oneMinus().mul(fade)
  const bed=deck.select(band(station,.166),0)
  const steel=deck.select(band(station.sub(.058).abs(),.018),0)
  const underArch=positionWorld.y.sub(y).abs().lessThan(.32).and(t.lessThan(4.5))
  const opening=underArch.select(smoothstep(.68,2.52,arch).mul(.69).add(.31),1)
  return {bed,steel,gutter:deck.select(t.sub(3.005).abs(),1),opening}
}

// One metre frame through asphalt, painted lines, flush aprons and stone.
function streetGrain(grain,sample){
  const p=positionWorld.xz
  const alternate=vec2(p.x.mul(.81).add(p.y.mul(.586)),p.y.mul(.81).sub(p.x.mul(.586)))
  const large=texture(grain,p.div(31.37))
  const detail=texture(grain,alternate.div(13.71))
  const grit=texture(grain,p.div(8.43))
  const drift=large.g.sub(.5).mul(.19).add(detail.r.sub(.5).mul(.058))
  const field=sample(drift).toVar()
  return {alternate,large,detail,grit,drift,field}
}

// Height of the water table relative to the substrate. Three spatial
// bands describe settling, shallow hollows and a broken capillary lip.
function drainage(m,stage,{field,large,detail,grit},deck,up,joint=null){
  const wet=stage.optics.wetness
  const portal=smoothstep(-.65,.96,stage.shower.clearance(positionWorld))
  const open=smoothstep(.065,.345,stage.skylight.openness).mul(field.w).mul(deck.opening).mul(portal)
  const exposure=open.mul(.79).add(.21).mul(up)
  const channel=smoothstep(.04,.44,field.y.min(deck.gutter)).oneMinus()
  const track=smoothstep(.024,.44,field.x).oneMinus()
  const crown=smoothstep(.03,.78,field.z).oneMinus()
  const basin=large.g.sub(.5).mul(.39).add(detail.r.sub(.5).mul(.44))
    .add(grit.g.sub(.5).mul(.37)).add(grit.a.sub(.5).mul(.034))
  const head=basin.add(channel.mul(.145)).add(track.mul(.138)).sub(crown.mul(.095))
    .sub(wet.oneMinus().mul(.39)).sub(open.oneMinus().mul(.31))
  // Profile B is depth below the parallax-corrected crown, not albedo.
  // Joints fill before the lip overtops. The narrow transition is also
  // a darker band of saturated pores around the free water.
  // Daylight exposes the broad satin margin of porous asphalt. Keep the
  // mortar lips and the narrower night-time light streaks intact.
  const day=stage.optics.night.oneMinus()
  const aggregate=grit.r.sub(.5).mul(.058).add(grit.a.sub(.5).mul(.016))
  const level=joint?head.add(smoothstep(.022,.52,joint).mul(.32)).sub(.067):
    head.sub(.076).add(aggregate.mul(day))
  // Integrate the waterline over the pixel, especially a mortar groove
  // foreshortened to less than one pixel at the far end of a street.
  const width=fwidth(level).mul(.43).clamp(joint?.042:day.mul(.042).add(.042),.146)
  const pool=smoothstep(width.negate(),width,level).mul(open).mul(up).toVar()
  const rim=smoothstep(joint?-.092:day.mul(-.043).sub(.092),.006,level).mul(pool.oneMinus()).mul(open)
  const damp=exposure.mul(wet)
  const absorb=pool.mul(.31).add(rim.mul(.36)).add(basin.mul(.14)).add(joint?.47:.17)
  const dry=m.colorNode,rough=m.roughnessNode
  const active=wet.greaterThan(.0005)
  let absorption=absorb.mul(damp)
  if(joint&&m.map.name==='setts'){
    // Ease absorption only where little lamp light reaches the stone face.
    const shade=smoothstep(.08,.46,stage.lamps.diffuse.r).oneMinus().mul(stage.optics.night)
    absorption=absorption.mul(shade.mul(.13).oneMinus())
  }
  m.colorNode=active.select(dry.mul(absorption.oneMinus()),dry)
  // Keep the GGX base broad even underneath the separate water interface.
  const satin=pool.mul(-.17).sub(rim.mul(.09)).add(joint?.54:.49).add(open.oneMinus().mul(.23))
  m.roughnessNode=active.select(mix(rough,satin,wet.mul(up)).clamp(.27,1),rough)
  // A monotone coverage code survives MSAA resolves and bilinear sampling.
  // The first interval is damp substrate, the second is standing water.
  m.rainFilm=exposure.mul(.30).add(pool.mul(.65)).add(up.mul(.04))
}

// A dry mineral lobe. The first moment shortens in mixed light, naturally
// suppressing glints where the probes cannot resolve a single source.
function lanternSheen(stage,grain){
  const {sample,color}=stage.lamps
  const eye=cameraPosition.sub(positionWorld).normalize()
  const n=mix(normalWorldGeometry,normalWorld,.51).normalize()
  const axis=reflect(eye.negate(),n)
  const grazing=dot(eye,n).abs().oneMinus().clamp().pow2()
  const along=dot(axis,sample.xyz).clamp()
  const across=axis.x.mul(sample.z).sub(axis.z.mul(sample.x))
  const lobe=along.pow(7).div(across.pow2().mul(64).add(1))
  const flux=sample.w.div(sample.w.mul(.29).add(1))
  return color.mul(flux).mul(lobe).mul(grazing).mul(grain).mul(.126)
    .mul(stage.optics.night).mul(stage.optics.wetness.oneMinus())
}

// Keep the ordinary shadowed directional beam, GGX, probes, street lights
// and bounced light. Mineral flashes and relief occlusion affect sun only.
class StreetLight extends T.PhysicalLightingModel {
  constructor(sun,visibility,quartz,powder){
    super()
    Object.assign(this,{sun,visibility,quartz,powder})
  }
  direct(data,builder){
    if(data.lightNode.light!==this.sun)return super.direct(data,builder)
    const lightColor=data.lightColor.mul(this.visibility)
    super.direct({...data,lightColor},builder)
    if(this.quartz)data.reflectedLight.directSpecular.addAssign(lightColor.mul(this.quartz))
  }
  indirectDiffuse(builder){
    super.indirectDiffuse(builder)
    // The matte mineral fraction scatters more of the broad sky fill.
    // Apply this before the usual probe AO, with no emission in shadow.
    if(this.powder)builder.context.reflectedLight.indirectDiffuse.mulAssign(this.powder.add(1))
  }
}

function carriageway(m,key,stage,surface,deck){
  const {alternate,large,detail,grit,drift,field}=surface
  const edge=field.y.min(deck.gutter)
  const path=field.x
  const view=cameraPosition.sub(positionWorld)
  const distance=dot(view,view).max(.0001).sqrt()
  const up=smoothstep(.68,.95,normalWorldGeometry.y)
  const visible=up.mul(smoothstep(22,76,distance).oneMinus())
  const wear=smoothstep(.045,.382,path).oneMinus().mul(.63)
    .add(smoothstep(.09,.63,path).oneMinus().mul(.37))
  const rut=wear.mul(detail.g.mul(.48).add(.76)).mul(smoothstep(.065,.34,edge)).clamp().mul(visible)
  const wet=stage.optics.wetness
  const coarse=detail.r.sub(.5).add(large.r.sub(.5).mul(.73))
  const fleck=grit.a.sub(.5)
  if(key==='stripe'){
    const scuff=grit.g.mul(.53).add(detail.g.mul(.47)).add(fleck.mul(.71)).add(rut.mul(.16))
    const chip=smoothstep(.665,.881,scuff)
    const resin=materialColor.rgb.mul(rut.mul(-.28).add(.94)).mul(chip.mul(-.82).add(1))
    m.maskNode=deck.bed.lessThan(.5)
    m.colorNode=mix(materialColor.rgb,resin,up)
    m.roughnessNode=materialRoughness.mul(rut.mul(-.16).add(1))
    drainage(m,stage,surface,deck,up)
    return
  }
  // Alternate a second, rotated aggregate sample with the original. The
  // Gambetta chart includes two real stone courses. Never scramble them.
  const ruban=key==='ruban'
  const inside=ruban?smoothstep(1.46,1.52,uv().y.sub(.5).abs().mul(3.84)).oneMinus():up
  const rotated=texture(stage.mats.road.map,alternate.div(3.69))
  const base=ruban?materialColor.rgb:mix(materialColor.rgb,
    rotated.rgb.mul(materialReference('color','color')),smoothstep(.26,.72,large.g).mul(.66))
  const patch=smoothstep(.623,.66,large.r.add(detail.g.sub(.5).mul(.21)).add(fleck.mul(.044)))
  const join=smoothstep(.005,.031,field.z.add(drift.mul(.22)).add(fleck.mul(.019))).oneMinus()
  const seam=join.mul(smoothstep(.41,.64,large.r)).mul(.62)
  const cracks=mix(grit.b,detail.b,smoothstep(.28,.62,large.g))
  const tar=cracks.max(seam).mul(inside)
  const polish=rut.mul(inside)
  m.roadPolish=polish
  const shade=coarse.mul(.27).sub(patch.mul(.105)).add(fleck.mul(.25)).mul(inside)
    .sub(polish.mul(.44)).sub(tar.mul(.64)).add(1.065).max(.22)
  // A pale, broken windrow, then the darker drainage channel at the foot.
  const wash=edge.add(detail.g.sub(.5).mul(.18)).add(fleck.mul(.11))
  const dust=smoothstep(.058,.414,wash).oneMinus().mul(smoothstep(.006,.078,edge))
    .mul(coarse.mul(.71).add(.89)).mul(fleck.mul(1.61).add(.91)).mul(wet.mul(-.65).add(1)).mul(up)
  const shadow=smoothstep(.002,.067,edge).oneMinus().mul(.51)
    .add(smoothstep(.032,.37,edge).oneMinus().mul(.19)).mul(up)
  const paving=base.mul(shade).add(vec3(.204,.159,.092).mul(dust)).mul(shadow.oneMinus())
  const steel=vec3(.195,.183,.16).mul(fleck.mul(.51).add(1))
  m.colorNode=mix(materialColor.rgb,mix(mix(paving,paving.mul(.34),deck.bed),steel,deck.steel),up)
  m.metalnessNode=deck.steel.mul(.73)
  const worn=polish.mul(.255).add(tar.mul(.23)).add(patch.mul(.072).mul(inside)).sub(dust.mul(.13))
  m.roughnessNode=mix(materialRoughness.mul(worn.oneMinus()).clamp(.19,.97),.38,deck.steel)
  m.normalNode=normalMap(texture(m.normalMap,uv()),vec2(m.normalScale.x).mul(polish.mul(-.21).add(1)))
  m.aoNode=shadow.mul(.64).oneMinus()
  // Only resolvable chips in direct light. Filtering the random grain
  // before the threshold removes the glints as the footprint expands.
  const sun=stage.optics.sunDir
  const half=sun.add(view.div(distance))
  const alignment=half.y.max(0).div(dot(half,half).max(.0001).sqrt()).clamp()
  const sparkle=smoothstep(.782,.958,grit.a).mul(alignment.pow(9).mul(.047).add(.009))
    .mul(sun.y.max(0)).mul(inside).mul(wet.mul(-.68).add(1))
  const powder=polish.oneMinus().mul(.32).add(dust.mul(.59)).mul(wet.oneMinus()).mul(tar.oneMinus()).mul(inside)
  m.emissiveNode=lanternSheen(stage,grit.a.mul(.78).add(polish).mul(up))
  m.setupLightingModel=()=>new StreetLight(stage.sun,shadow.mul(.39).oneMinus(),sparkle,powder)
  drainage(m,stage,surface,deck,up)
}

// markings.py clips each utility cut and then its narrow bitumen bead to
// the road TIN. Fit one oriented chart to the two consecutive triangle
// runs together. No new faces, and no discontinuity on internal diagonals.
export function repairCharts({pos,uv,color}){
  const count=pos.length/3
  let charts=0
  for(let first=0;first<count;){
    let end=first
    // The resin is 48..52 sRGB, the asphalt 64..84. The archive stores
    // the linear byte value. A tile boundary can leave just the seal.
    while(end<count&&color[4*end]>9)end+=3
    while(end<count&&color[4*end]<=9)end+=3
    const x=pos[first*3],z=pos[first*3+2]
    let best=Infinity,angle=0,ox,oz,w,d
    function fit(a){
      const c=Math.cos(a),s=Math.sin(a)
      let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity
      for(let i=first;i<end;i++){
        const dx=pos[i*3]-x,dz=pos[i*3+2]-z,u=dx*c-dz*s,v=dx*s+dz*c
        l=Math.min(l,u);r=Math.max(r,u);b=Math.min(b,v);t=Math.max(t,v)
      }
      const area=(r-l)*(t-b)
      if(area>=best)return
      best=area;angle=a;ox=(l+r)/2;oz=(b+t)/2;w=(r-l)/2;d=(t-b)/2
    }
    // Refine from 7.5 degrees to 0.1. A covariance fit would be biased
    // by the uneven density of TIN intersections along a long edge.
    let step=Math.PI/24
    for(let i=0;i<12;i++)fit(i*step)
    for(let j=0;j<4;j++){
      step/=3
      const a=angle
      for(const i of [-2,-1,1,2])fit(a+i*step)
    }
    const c=Math.cos(angle),s=Math.sin(angle)
    for(let i=first;i<end;i++){
      const dx=pos[i*3]-x,dz=pos[i*3+2]-z
      uv[i*2]=(dx*c-dz*s-ox)/Math.max(w,.0001)
      uv[i*2+1]=(dx*s+dz*c-oz)/Math.max(d,.0001)
      // The material only needs the original grey level (red). Store
      // half-dimensions in centimetres in the redundant colour channels.
      color[4*i+1]=Math.min(255,Math.round(w*100))
      color[4*i+2]=Math.min(255,Math.round(d*100))
    }
    charts++
    first=end
  }
  return charts
}

function reinstatement(stage,surface,deck){
  const {grit,detail,large,alternate}=surface
  const road=stage.mats.road,wet=stage.optics.wetness
  const m=new T.MeshStandardNodeMaterial({name:'Voirie · reprise en enrobé'})
  const paint=attribute('color','vec4')
  const edge=uv().abs().oneMinus().mul(paint.gb).mul(2.55)
  const grain=grit.a.sub(.5),binder=detail.g.sub(.5),stress=grit.r.sub(.5)
  // Additional centimetre-scale erosion within the original saw cut.
  // Vary the width of the poured seal independently of its reflectance.
  const fracture=grit.sample(alternate.div(1.13)).rg.sub(.5)
  const depth=edge.x.min(edge.y).add(grain.mul(.058)).add(stress.mul(.071))
    .add(binder.mul(.064)).add(fracture.x.mul(.162))
  const ribbon=smoothstep(.011,.093,depth).oneMinus().max(paint.r.lessThan(9.5/255).select(.43,0))
  const tar=ribbon.mul(grain.mul(.68).add(binder.mul(.38)).add(fracture.y.mul(1.22)).add(.79)).clamp()
  const worn=smoothstep(.022,.243,depth).oneMinus()
  const chips=texture(road.map,alternate.div(2.81)).rgb
  const aggregate=grain.mul(.47).add(stress.mul(.42)).add(binder.mul(.39)).add(large.g.mul(.32))
  const dye=paint.r.mul(2.35).add(.325).add(aggregate.mul(.84)).add(fracture.y.mul(.59)).max(.22)
  // Burst holes along chipped arrises expose the real underlying aggregate.
  m.maskNode=depth.add(grain.mul(.055)).greaterThan(.012)
  m.colorNode=chips.mul(dye).mul(tar.mul(-.57).add(worn.mul(.17)).add(1))
  m.normalNode=normalMap(texture(road.normalMap,alternate.div(2.81)),vec2(.73).mul(tar.mul(-.56).add(1)))
  m.roughnessNode=grain.mul(.117).sub(tar.mul(.28)).add(.959).clamp(.3,.99)
  m.aoNode=tar.mul(-.41).add(1)
  const powder=tar.oneMinus().mul(.48).mul(wet.oneMinus())
  m.setupLightingModel=()=>new StreetLight(stage.sun,float(.87),null,powder)
  drainage(m,stage,surface,deck,float(1))
  satinLimit(m)
  return m
}

// The archive retains colour, normal and (sometimes) roughness, not
// displacement. Recover the eroded joint network from local contrast on
// the actual chart. A dark replacement stone is not itself a depression.
export function stoneHeight(green,n,style){
  const at=(x,y)=>(y+n)%n*n+(x+n)%n
  const joint=new Float32Array(n*n)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x
    if(style==='walkway'){
      // Saw cuts in the poured pavement, much shallower than granite.
      const a=(x+.5)/n*3,b=(y+.5)/n*2
      const d=Math.min(Math.abs(a-Math.round(a))/3,Math.abs(b-Math.round(b))/2)
      joint[i]=1-smooth(.0005,.0029,d)
    }else if(style==='kerb'){
      // The four one-metre stones in this chart have coarse granite
      // speckle. Only accept depressions near the actual end cuts.
      const u=(x+.5)*4/n
      joint[i]=(1-smooth(.006,.021,Math.abs(u-Math.round(u))))*(1-smooth(119,168,green[i]))
    }else{
      const across=(green[at(x-6,y)]+green[at(x+6,y)])*.5
      const along=(green[at(x,y-6)]+green[at(x,y+6)])*.5
      const delta=Math.max(across,along)-green[i]
      joint[i]=smooth(13,style==='calade'?56:35,delta)
    }
  }
  // Soften the chips and roll the stone lips. Convolve periodically so
  // the depth and its gradient agree at the texture boundary as well.
  function blur(src,r){
    const dst=new Float32Array(src.length)
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=y*n+x
      dst[i]=src[i]*.5+(src[at(x-r,y)]+src[at(x+r,y)]+src[at(x,y-r)]+src[at(x,y+r)])*.125
    }
    return dst
  }
  const fine=blur(blur(joint,1),1),wide=blur(blur(blur(fine,2),3),4)
  for(let i=0;i<fine.length;i++)fine[i]=clamp(fine[i]*.85+wide[i]*.69,0,1)
  const out=new Uint8ClampedArray(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x
    out[4*i]=128+139*(fine[at(x+1,y)]-fine[at(x-1,y)])
    out[4*i+1]=128+139*(fine[at(x,y+1)]-fine[at(x,y-1)])
    out[4*i+2]=255*fine[i]
    out[4*i+3]=255*joint[i]
  }
  return new Uint8Array(out.buffer)
}

function heights(map){
  const n=map.name==='walkway'||map.name==='kerb'?512:768
  const canvas=new OffscreenCanvas(n,n)
  const ctx=canvas.getContext('2d')
  // BitmapLoader has already inverted the rows. TextureLoader leaves
  // this to the uploader, so mirror that path for the derived map.
  if(map.flipY){ctx.translate(0,n);ctx.scale(1,-1)}
  ctx.drawImage(map.image,0,0,n,n)
  const pixels=ctx.getImageData(0,0,n,n).data
  const green=new Uint8Array(n*n)
  for(let i=0;i<green.length;i++)green[i]=pixels[i*4+1]
  const relief=tile(stoneHeight(green,n,map.name),n,'Touraine · relief '+map.name)
  relief.anisotropy=2
  return relief
}

// Transform metre vectors with the inverse surface Jacobian. Handles
// rotated, mirrored and fanned courses, including the castle approach.
// All derivatives are taken before branching or displacing the chart.
function relief(depthMap,metres,sun,n){
  return Fn(()=>{
    const st=uv(),dx=dFdx(st),dy=dFdy(st)
    const px=dFdx(positionWorld),py=dFdy(positionWorld)
    const a=cross(py,n),b=cross(n,px),det=dot(px,a)
    const inv=det.sign().div(det.abs().max(1e-10))
    const project=v=>dx.mul(dot(v,a)).add(dy.mul(dot(v,b))).mul(inv)
    const eye=cameraPosition.sub(positionWorld)
    const distance=dot(eye,eye).max(.0001).sqrt()
    const view=eye.div(distance),cosine=dot(view,n)
    const fade=smoothstep(.115,.34,cosine).mul(smoothstep(8,21,distance).oneMinus())
      .mul(smoothstep(.58,.93,n.y))
    const ray=project(view).mul(fade.mul(-metres).div(cosine.max(.14))).toVar()
    const footprint=dot(dx,dx).max(dot(dy,dy)).mul(depthMap.image.width**2)
    const lod=footprint.max(1).log2().mul(.5).sub(.65).max(0).toVar()
    const depth=q=>texture(depthMap,q).level(lod).b
    const hit=vec2(st).toVar(),shadow=float(0).toVar()
    If(fade.greaterThan(.001),()=>{
      // Bisect the first crossing twice before the secant, so that a
      // steep lip does not show the steps at tyre height.
      const last=depth(st).toVar()
      const layer=float(0).toVar()
      Loop(8,()=>{
        layer.addAssign(1/8)
        const gap=depth(st.add(ray.mul(layer))).sub(layer).toVar()
        If(gap.lessThanEqual(0),()=>{
          for(const span of [1/16,1/32]){
            const mid=layer.sub(span).toVar()
            const delta=depth(st.add(ray.mul(mid))).sub(mid).toVar()
            If(delta.greaterThan(0),()=>{last.assign(delta)})
              .Else(()=>{layer.assign(mid);gap.assign(delta)})
          }
          const back=gap.negate().div(last.sub(gap).max(.00001)).clamp()
          hit.assign(st.add(ray.mul(layer.sub(back.div(32)))))
          Break()
        })
        last.assign(gap)
      })
      const base=depth(hit).toVar()
      const slope=dot(sun,n)
      If(base.greaterThan(.06).and(slope.greaterThan(.025)),()=>{
        const step=project(sun).mul(base.mul(metres/4).div(slope.max(.15))).toVar()
        // Trace up from the intersection towards the moving sun. A
        // blocker has smaller depth than the rising segment of the ray.
        for(let i=1;i<=3;i++){
          const gap=base.mul(1-i/4).sub(depth(hit.add(step.mul(i))))
          shadow.assign(shadow.max(smoothstep(.018,.19,gap)))
        }
      })
    })
    return vec3(hit,shadow.mul(fade))
  })().toVar()
}

function stone(m,stage,height,surface,grain,deck){
  const kerb=m.map.name==='kerb'
  // The double-sided kerb ribbon has downward winding on its top lip.
  const n=negateOnBackSide(normalWorldGeometry)
  const hit=relief(height,kerb?.006:.011,stage.optics.sunDir,n)
  const dx=dFdx(uv()),dy=dFdy(uv())
  const sample=map=>texture(map,hit.xy).grad(dx,dy)
  const profile=sample(height)
  const up=smoothstep(.58,.93,n.y)
  const mottling=texture(grain,positionWorld.xz.div(7.21))
  const cut=kerb?float(0):smoothstep(.001,.01,surface.field.y.add(mottling.a.sub(.5).mul(.008)))
    .oneMinus().mul(.65)
  const joint=profile.b.max(cut).mul(up)
  const sand=profile.a.mul(up)
  const base=sample(m.map).rgb
  const tint=materialReference('color','color')
  const filled=mix(base,vec3(.39,.284,.161),sand.mul(.31))
  m.colorNode=filled.mul(tint).mul(joint.mul(-.55).add(1)).mul(mottling.r.sub(.5).mul(up).mul(.19).add(1))
  const rough=materialReference('roughness','float')
  const finish=m.roughnessMap?rough.mul(sample(m.roughnessMap).g):rough
  m.roughnessNode=finish.mul(joint.mul(.54).add(up.mul(-.125)).add(1)).clamp(.24,1)
  const micro=sample(m.normalMap).rgb
  const slope=profile.rg.sub(128/255).mul(up).mul(.88)
  m.normalNode=normalMap(vec3(micro.xy.sub(.5).mul(.78).add(.5).add(slope),micro.z.max(.65)),vec2(m.normalScale.x))
  m.aoNode=joint.mul(-.65).add(1)
  m.emissiveNode=lanternSheen(stage,joint.oneMinus().mul(up).mul(mottling.r.add(.46)))
  m.setupLightingModel=()=>new StreetLight(stage.sun,hit.z.mul(-.74).add(1))
  drainage(m,stage,surface,deck,up,joint)
}

// The drain bars and raised lettering are rubbed through to bright iron.
// The daylight kit already has a painted highlight. Resolve the exposed
// conductor in lamp light on the raised faces only, leaving the oxide in
// the recesses. Keep the casting's own grain, AA and wet roughness.
function castings(stage){
  let iron
  for(const mesh of stage.scene.children){
    if(!mesh.name.startsWith('Ville fleurie / Voirie'))continue
    if(!iron){
      const source=mesh.material
      iron=source.clone()
      iron.setupLightingModel=source.setupLightingModel
      const relief=smoothstep(.0047,.007,positionGeometry.y)
      const wear=attribute('finish','vec2').x.mul(relief).mul(stage.optics.night)
      iron.colorNode=source.colorNode.mul(vec4(vec3(wear.mul(2.85).add(1)),1))
    }
    mesh.material=iron
  }
}

export function dressStreets(stage,net){
  castings(stage)
  const {mats,batches}=stage
  const sample=fieldSample(roadField(net,batches.map(t=>t.part)))
  const grain=dressing(),deck=suspensionDeck(net.deck)
  const surface=streetGrain(grain,sample)
  const replacements=new Map(),charts=new Map()
  function upgrade(key){
    const source=mats[key],m=new T.MeshStandardNodeMaterial()
    T.MeshStandardMaterial.prototype.copy.call(m,source)
    replacements.set(source,m)
    mats[key]=m
    return m
  }
  for(const key of ['road','parking','ruban','stripe']){
    carriageway(upgrade(key),key,stage,surface,deck)
  }
  for(const key of ['paving','cobbles','calade','island','oldPaving','kerb']){
    const m=upgrade(key)
    if(!charts.has(m.map))charts.set(m.map,heights(m.map))
    stone(m,stage,charts.get(m.map),surface,grain,deck)
  }
  const repair=reinstatement(stage,surface,deck)
  for(const {obj,part} of batches){
    if(replacements.has(obj.material))obj.material=replacements.get(obj.material)
    if(obj.name==='roadwork / repair'){
      repairCharts(part)
      obj.material=repair
    }
  }
  const paths=fieldSample(roadField(net,[],true))(surface.drift).toVar()
  return {surface,grain,paths,lanternSheen,tile}
}
