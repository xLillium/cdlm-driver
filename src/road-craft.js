import {boundaryEdges,boundaryRuns} from './verges.js'
export {boundaryEdges}
import * as T from 'three/webgpu'
import {Fn,If,Loop,Break,storage,struct,attribute,positionWorld,positionGeometry,cameraPosition,normalWorldGeometry,negateOnBackSide,uv,
  materialReference,materialColor,materialRoughness,normalMap,normalViewGeometry,positionView,texture,vec2,vec3,
  int,float,vec4,mix,dot,cross,dFdx,dFdy,fwidth,smoothstep,normalWorld,reflect,hash} from 'three/tsl'
import {laneOffset} from './network.js'
import {random} from './math.js'
import {satinLimit} from './commerce-craft.js'
import {TyreTracks,trackWords} from './tyre-tracks.js'

// Saw cuts in route metres. A service trench crosses the way, whereas a
// local reinstatement follows one wheel line. Anchor the two junction
// approaches explicitly and scatter the rest independently per way.
function sawCuts(way,segment){
  const {route,width,id}=way
  if(way.bridge||way.private||way.ring||width<3||!route.length)return
  const rand=random(id^0x8597cc)
  function cut(s,offset,span,halfWidth,skew=0){
    const a=route.at(s-span*.5,offset+skew),b=route.at(s+span*.5,offset-skew)
    segment(a.x,a.z,a.y,b.x,b.z,b.y,-2-halfWidth)
  }
  if(id===109508029)cut(46.88,.685,1.22,.517,.025)
  else if(id===345780728)cut(35.58,0,.61,1.62,.052)
  else for(let s=6+rand()*22;s<route.length-4;s+=14+rand()*32){
    const side=rand()<.5?-1:1
    if(rand()<.32)cut(s,0,.36+rand()*.48,width*.5-.16,rand()*.1-.05)
    else cut(s,side*width*(.12+rand()*.096),.92+rand()*2.57,.32+rand()*.44,rand()*.14-.07)
  }
}

// The land TIN has arbitrary chords, even through the middle of a bend.
// Keep a small read-only list per 6 m square instead of interpolating
// distances from its vertices. Each segment occupies two vec4s:
// origin XZ, unit direction, length, elevation, grade, lane offset.
// Offset -1 is a physical edge, -2 a flush stone/asphalt join.
// Values below -2 store the negative half-width of a rectangular cut minus two.
const cellSize=6
export function roadField(net,parts,loose=false,reserve=0){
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
    if(!loose)sawCuts(way,segment)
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
  const hit={},rims=new Map()
  for(const {g,pos:p,uv,index} of parts){
    // Both lips of a footway usually already have a kerb. Keep one
    // metric segment per surveyed edge, allowing for stacked roads.
    const key=i=>Math.round(p[3*i]*100)*1000000+Math.round(p[3*i+2]*100)
    const edge=(a,b,flush=false)=>{
      const i=key(a),j=key(b),id=i<j?i+':'+j:j+':'+i
      const y=(p[3*a+1]+p[3*b+1])*.5
      if(Math.abs(rims.get(id)-y)<.28)return
      rims.set(id,y)
      segment(p[3*a],p[3*a+2],p[3*a+1],p[3*b],p[3*b+2],p[3*b+1],flush?-2:-1)
    }
    if(g.m==='kerb'){
      // Lower rim of the upstand (v=.03), excluding bevel and back lip.
      kerbEdges({index,uv},edge)
    }else if(g.m==='island'){
      // The marking projection is triangle soup. Weld only its lookup
      // indices so internal TIN cuts cannot acquire a bitumen outline.
      const ids=new Map(),welded=index.map(i=>{
        const key=Math.round(p[3*i]*1000)+':'+Math.round(p[3*i+2]*1000)
        if(!ids.has(key))ids.set(key,i)
        return ids.get(key)
      })
      boundaryRuns({index:welded,g,pos:p},edge)
    }else if(['cobbles','calade','paving','oldPaving','sidewalk'].includes(g.finish??g.m)||
      g.finish==='repair'&&(g.m==='sidewalk'||g.m==='paving')){
      // Distinguish an open edge from a continuation in the next tile.
      // Include the back of footways where turf meets a garden wall.
      const boundary=g.finish==='calade'?boundaryRuns:boundaryEdges
      boundary({index,g,pos:p},(a,b)=>{
        if(!net.contact)return edge(a,b)
        const x=p[3*a],z=p[3*a+2],dx=p[3*b]-x,dz=p[3*b+2]-z
        const y=(p[3*a+1]+p[3*b+1])*.5,len=Math.hypot(dx,dz)
        if(len<.005)return
        const side=d=>net.contact.lookup(x+dx*.5-dz*d/len,z+dz*.5+dx*d/len,y,hit)?.code
        const l=side(.04),left=hit.y,r=side(-.04)
        const stoneOnly=l===4&&r===5||l===5&&r===4
        const inset=g.m==='road'&&g.finish==='cobbles'
        if(l===r&&!inset||stoneOnly)return
        // Gambetta's lateral paving meets the two granite courses printed
        // on ruban. Only the drivable calade crosses its bitumen centre.
        const stone=g.finish??g.m
        const apron=stone==='calade'?g.m==='cobbles':stone==='cobbles'||stone==='oldPaving'||stone==='paving'
        const across=l===2?r:r===2?l:null
        const asphalt=inset?across===2||across===8:across===4||across===5
        const flush=apron&&asphalt&&Math.abs(left-hit.y)<.04
        edge(a,b,flush)
      })
    }
  }

  let data
  for(let pass=0;pass<2;pass++){
    for(let i=0;i<lines.length;i+=8){
      const x=lines[i]-west,z=lines[i+1]-north,len=lines[i+4]
      const u=x+lines[i+2]*len,v=z+lines[i+3]*len
      // Include the complete filter footprint across grid boundaries.
      const offset=lines[i+7]
      const pad=len===0?2:offset< -2?-offset-2+.32:offset<0?(loose?.85:.65):
        loose?offset+1.84:Math.max(3,offset+1.65)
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
      data=new Float32Array(Math.max(1,starts[nx*nz])*8+reserve)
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

const StreetField=struct({distances:'vec4',cut:'float'})
function fieldSample({starts,data,nx,nz,west,north},tracks){
  const cells=storage(new T.StorageBufferAttribute(starts,1),'uint',starts.length).toReadOnly()
  const buffer=new T.StorageBufferAttribute(data,4)
  const lines=storage(buffer,'vec4',data.length/4).toReadOnly()
  tracks?.bind(buffer,lines)
  return Fn(([drift])=>{
    const p=positionWorld
    const cell=p.xz.sub(vec2(west,north)).div(cellSize).floor().clamp(vec2(0),vec2(nx-1,nz-1))
    const key=int(cell.x.add(cell.y.mul(nx)))
    const wander=drift.toVar(),distances=vec4(1).toVar(),side=float(1).toVar()
    const cut=float(.3).toVar()
    if(tracks)distances.z.assign(9)
    Loop({start:int(cells.element(key)),end:int(cells.element(key.add(1))),type:'int',condition:'<'},({i})=>{
      const s=lines.element(i.mul(2)).toVar()
      const meta=lines.element(i.mul(2).add(1)).toVar()
      const q=p.xz.sub(s.xy),along=dot(q,s.zw),t=along.clamp(0,meta.x)
      const off=dot(q,vec2(s.w,s.z.negate())).abs()
      // Height separates the deck, lower towpath, embankments and subways.
      const dy=p.y.sub(meta.y.add(t.mul(meta.z))).abs().sub(.65).max(0)
      const overrun=along.sub(t)
      const end=overrun.mul(overrun).add(dy.pow2())
      If(meta.w.lessThan(0),()=>{
        If(meta.w.lessThan(-2),()=>{
          const across=off.add(meta.w).add(2)
          const ends=along.negate().max(along.sub(meta.x))
          cut.assign(cut.min(across.max(ends).max(dy.mul(2).sub(1))))
        }).ElseIf(meta.x.equal(0),()=>{
          const r=dot(q,q).add(dy.pow2()).div(meta.w.mul(meta.w))
          distances.w.assign(distances.w.min(smoothstep(.43,1.34,r)))
        }).Else(()=>{
          const d=off.pow2().add(end)
          if(tracks)side.assign(d.lessThan(distances.y).select(meta.w.equal(-2).select(-1,1),side))
          distances.y.assign(distances.y.min(d))
        })
      }).Else(()=>{
        const lane=off.sub(meta.w).abs()
        const wheel=lane.sub(.762).add(wander)
        distances.x.assign(distances.x.min(wheel.mul(wheel).add(end)))
        distances.z.assign(distances.z.min(off.pow2().add(end)))
      })
    })
    const metres=distances.xyz.sqrt()
    const result=vec4(metres.x,metres.y.mul(side),metres.z,distances.w)
    return tracks?StreetField(result,cut):result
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

function dressing(bytes){
  const n=1024
  return tile(bytes,n,'Touraine · enrobé')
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
  // Unpack the closest edge's role here. Drainage, verges and tyre
  // tracks all still see exactly the original unsigned metric field.
  const street=sample(drift).toVar(),raw=street.get('distances'),field=raw.abs()
  const flush=raw.y.lessThan(0).select(1,0)
  // Two differently oriented mineral washes, steered by a much slower
  // field. Share the same phase across the asphalt and its stone lip.
  const wash=mix(detail.rg,grit.gr,smoothstep(.28,.72,large.r)).sub(.5)
  const tint=vec3(wash.x.mul(.32),wash.y.mul(.13),wash.x.mul(-.29)).add(1)
  const warp=wash.y.mul(.43).add(grit.r.sub(.5).mul(.24)).add(grit.a.sub(.5).mul(.091)).clamp(-.16,.16)
  const lip=warp.add(.101).clamp(.012,.18)
  const collar=smoothstep(lip.mul(.47),lip.add(.029),field.y).oneMinus()
  const binder=mix(vec3(.042,.041,.039),vec3(.132,.109,.081),smoothstep(-.15,.22,wash.x))
    .mul(grit.a.mul(.55).add(.725))
  return {alternate,large,detail,grit,drift,field,wash,tint,warp,collar,binder,flush,cut:street.get('cut')}
}

// Evaluate the same wandering pour from either side of the polygon cut.
// A common centre colour hides the cut even when the tar wanders onto
// the opposite material. Keep the actual stone grooves under the stain.
function flushJoin(surface,colour,wet,up,joint=null){
  const {field,flush,large,detail,grit,binder,alternate}=surface
  const chips=grit.a.sub(.5)
  // Resolve decimetre bites in the edge even after the 8 mm aggregate
  // has mip-filtered away. Sample the same grain tile only at the join.
  const st=alternate.div(1.13)
  return Fn(()=>{
    const dx=dFdx(st).toVar(),dy=dFdy(st).toVar(),result=colour.toVar()
    If(flush.greaterThan(0).and(field.y.lessThan(.26)),()=>{
      const bites=grit.sample(st).grad(dx,dy).rg.sub(.5)
      const wave=large.g.sub(.5).mul(.16).add(detail.r.sub(.5).mul(.23))
        .add(grit.g.sub(.5).mul(.16)).add(chips.mul(.071)).add(bites.x.mul(.49)).clamp(-.16,.16)
      const line=(joint?field.y:field.y.negate()).sub(wave)
      const width=detail.g.sub(.5).add(bites.y).mul(.18).add(.22).clamp(.18,.26)
      const edge=smoothstep(.031,width,field.y).oneMinus().mul(up)
      const tar=smoothstep(.009,.044,line.abs()).oneMinus()
      const stone=smoothstep(-.046,.058,line)
      const sand=vec3(.298,.243,.177).mul(chips.mul(.42).add(bites.y.mul(.64)).add(1))
      const join=mix(binder.mul(.73),sand,stone.mul(.86)).mul(tar.mul(-.68).add(1))
      const fleck=smoothstep(.49,.81,grit.a.add(bites.y.mul(.86)))
      const dust=wet.mul(-.73).add(1)
      const worn=joint?result.mul(joint.mul(.55).add(fleck.mul(.32)).mul(edge).oneMinus()):
        mix(result,sand,fleck.mul(.53).mul(dust).mul(edge))
      const faded=mix(worn,sand,edge.mul(dust).mul(.14))
      result.assign(mix(faded,join,edge))
    })
    return result
  })()
}

// Height of the water table relative to the substrate. Three spatial
// bands describe settling, shallow hollows and a broken capillary lip.
function drainage(m,stage,{field,large,detail,grit},deck,up,joint=null,pocket=null){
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
  // The mortar profile stores depth. Packed ARH stores the opposite,
  // so only the low aggregate pockets raise the local water table.
  // Joints fill before the lip overtops. The narrow transition is also
  // a darker band of saturated pores around the free water.
  // Daylight exposes the broad satin margin of porous asphalt. Keep the
  // mortar lips and the narrower night-time light streaks intact.
  const day=stage.optics.night.oneMinus()
  const aggregate=pocket?pocket.mul(.139).sub(.041):grit.r.sub(.5).mul(.058).add(grit.a.sub(.5).mul(.016))
  const level=joint?head.add(smoothstep(.022,.52,joint).mul(.32)).sub(.067):
    head.sub(.076).add(pocket?aggregate:aggregate.mul(day))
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
  // Evaluate the dry finish once, ahead of the branch. Both sides of a
  // select would compile their own copy of its relief march and samples.
  m.colorNode=Fn(()=>{
    const result=vec3(dry).toVar()
    If(active,()=>{result.mulAssign(absorption.oneMinus())})
    return result
  })()
  // Keep the GGX base broad even underneath the separate water interface.
  const satin=pool.mul(-.17).sub(rim.mul(.09)).add(joint?.54:.49).add(open.oneMinus().mul(.23))
  m.roughnessNode=Fn(()=>{
    const result=float(rough).toVar()
    If(active,()=>{result.assign(mix(result,satin,wet.mul(up)).clamp(.27,1))})
    return result
  })()
  // A monotone coverage code survives MSAA resolves and bilinear sampling.
  // The first interval is damp substrate, the second is standing water.
  const pores=pocket?pocket.mul(.084).add(.274):float(.30)
  // Smoother tracks retain a thin connected film between the pools.
  const film=m.roadPolish?pores.add(m.roadPolish.mul(.071).mul(pool.oneMinus())):pores
  m.rainFilm=exposure.mul(film).add(pool.mul(.65)).add(up.mul(.04)).min(.99)
  if(m.map?.name!=='kerb')stage.tyreTracks.dress(m,wet,grit,up,deck.steel,joint)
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
  const lobe=along.pow(7).div(across.mul(across).mul(64).add(1))
  const flux=sample.w.div(sample.w.mul(.29).add(1))
  return color.mul(flux).mul(lobe).mul(grazing).mul(grain).mul(.126)
    .mul(stage.optics.night).mul(stage.optics.wetness.oneMinus())
}

// Keep the ordinary shadowed directional beam, GGX, probes, street lights
// and bounced light. Mineral flashes and relief occlusion affect sun only.
class StreetLight extends T.PhysicalLightingModel {
  constructor(sun,visibility,quartz,powder,matte){
    super()
    Object.assign(this,{sun,visibility,quartz,powder,matte})
  }
  // The quartz flash is not tied to the terminator, and paving that carries
  // it faces the sky anyway.
  sunlit(lit){return this.quartz?null:lit}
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
  indirectSpecular(builder){
    super.indirectSpecular(builder)
    if(this.matte)builder.context.reflectedLight.indirectSpecular.mulAssign(this.matte.mul(-.52).add(1))
  }
}

// Compare the local fill line with authored height. Even a heavy deposit
// must leave the protruding aggregate dry and exposed.
function pockets(arh,wash){
  const fill=wash.mul(.19).add(.415)
  return smoothstep(fill.sub(.095),fill.add(.085),arh.b).oneMinus()
}

// Convert a height in metres into a bounded surface gradient. A single
// displaced ARH sample supplies both the facet and its slope on materials
// without a spare binding for a separate tangent-space normal.
export function heightNormal(height){
  const n=normalViewGeometry,dx=dFdx(positionView),dy=dFdy(positionView)
  const u=cross(dy,n),v=cross(n,dx),det=dot(dx,u)
  const slope=u.mul(dFdx(height)).add(v.mul(dFdy(height))).mul(det.sign()).div(det.abs().max(1e-10))
  return n.sub(slope.div(slope.length().mul(1.7).max(1))).normalize()
}

// Mineral dust darkens gradually as pores fill, independently of the
// wet-film switch. Dusk hands its share to night as the sun sets.
export function mineralLight({wetness,dusk,night}){
  return smoothstep(0,.3,wetness).oneMinus().mul(dusk.add(night).clamp().oneMinus())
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
  const course=uv().y.sub(.5).abs().mul(3.84)
  const inside=ruban?smoothstep(1.46,1.52,course).oneMinus():up
  const arh=m.roughnessMap?texture(m.roughnessMap,uv()).toVar():vec3(1,m.roughness,.55).toVar()
  // The depot is the only full-area repair finish. It has no street
  // line buffers. Keep its three maps and the original high colour gain.
  if(key==='repair'){
    const pocket=pockets(arh,float(0))
    const dust=pocket.mul(wet.oneMinus())
    m.colorNode=materialColor.rgb.mul(arh.r).add(vec3(.088,.071,.045).mul(dust))
    m.roughnessNode=materialReference('roughness','float').mul(arh.g).add(dust.mul(.063)).clamp(.24,.99)
    m.aoNode=arh.r
    m.rainFilm=stage.skylight.openness.mul(pocket.mul(.15).add(.24)).add(.04)
    return
  }
  const pocket=pockets(arh,surface.wash.x)
  if(key==='road')surface.roadPocket=pocket
  const cavity=arh.r.oneMinus().mul(1.45).clamp()
  const rotated=texture(stage.mats.road.map,alternate.div(3.69))
  const base=ruban?materialColor.rgb:mix(materialColor.rgb,
    rotated.rgb.mul(materialReference('color','color')),smoothstep(.26,.72,large.g).mul(.66))
  const patch=smoothstep(.623,.66,large.r.add(detail.g.sub(.5).mul(.21)).add(fleck.mul(.044)))
  const join=smoothstep(.005,.031,field.z.add(drift.mul(.22)).add(fleck.mul(.019))).oneMinus()
  const seam=join.mul(smoothstep(.41,.64,large.r)).mul(.73)
  const cracks=mix(grit.b,detail.b,smoothstep(.28,.62,large.g))
  // A resurfaced patch keeps a broken bead of hot-poured seal at its rim.
  const bead=patch.mul(patch.oneMinus()).mul(smoothstep(.4,.62,detail.r)).mul(1.5)
  // Distances are in metres, including across road UV resets. Filter the
  // two sides of the pour together as they collapse into a single pixel.
  const cut=surface.cut.add(fleck.mul(.031)).add(grit.r.sub(.5).mul(.052)).add(surface.wash.y.mul(.049))
  const px=fwidth(cut).mul(.55).clamp(.006,.16)
  const range=visible.mul(inside).mul(smoothstep(.046,.18,edge))
  const inlay=smoothstep(px.negate(),px,cut).oneMinus().mul(range)
  const width=detail.g.mul(.032).add(.018)
  const pour=smoothstep(width.sub(px),width.add(px),cut.abs()).oneMinus().mul(range)
    .mul(width.div(px).min(1))
  const tar=cracks.max(seam).max(bead).mul(inside).mul(inlay.mul(-.87).add(1)).max(pour)
  // Traffic polishes the crowns unevenly, over decimetres.
  const core=smoothstep(.042,.244,path).oneMinus().mul(rut)
  const polish=rut.add(core.mul(.24)).mul(inside).mul(detail.r.sub(.454).mul(.72).add(.94))
    .mul(inlay.mul(-.55).add(1)).clamp()
  // A sealed crack interrupts the polished tyre line. Retain the original
  // polish for drainage as soon as the wet interface is active.
  const dry=smoothstep(0,.0005,wet).oneMinus()
  const binder=tar.mul(deck.bed.oneMinus())
  const dryTar=binder.mul(dry)
  m.roadPolish=polish.mul(dryTar.mul(-.65).add(1))
  m.tarmac=inside
  const shade=coarse.mul(.27).sub(patch.mul(.105)).add(fleck.mul(.25)).mul(inside)
    .sub(polish.mul(.375)).sub(tar.mul(.65)).sub(pour.mul(.21)).add(1.085).max(.13)
  // The two set courses printed inside the Gambetta strip also need
  // a wandering seal, even where no triangle ends at the course.
  const gap=ruban?course.sub(1.49).abs().min(edge):edge
  const wash=gap.sub(surface.warp).sub(large.g.sub(.5).mul(.098))
  const bank=smoothstep(.046,.233,wash).oneMinus().mul(smoothstep(.012,.066,gap))
  const fines=bank.mul(coarse.mul(.66).add(.86)).mul(fleck.mul(1.39).add(.95))
  const dust=fines.add(polish.oneMinus().mul(.084)).mul(pocket).mul(wet.mul(-.72).add(1)).mul(up)
  const silt=bank.mul(pocket.mul(.72).add(.28)).mul(smoothstep(.32,.68,detail.r))
  const shadow=smoothstep(.002,.071,gap.sub(surface.warp.mul(.43))).oneMinus().mul(.47)
    .add(bank.mul(.23)).add(silt.mul(.25)).mul(up)
  const chalk=mix(vec3(.137,.134,.127),vec3(.249,.19,.104),large.g)
  // Pale chips from the saw survive in short pockets outside the pour.
  // Reinstatements on the limestone shopping street use a lighter mix.
  const chips=smoothstep(.04,.087,cut).mul(smoothstep(.09,.145,cut).oneMinus()).mul(range)
    .mul(smoothstep(.47,.76,grit.r.add(fleck.mul(.87)))).mul(wet.oneMinus())
  const tint=ruban?vec3(1.115,1.05,.976):mix(vec3(.32,.33,.36),vec3(.68,.65,.59),large.r)
  const fresh=tint.mul(grit.g.mul(.72).add(.64))
  // Exposed pale aggregate in Gambetta's charcoal mix. Use the existing
  // filtered chips, leaving the two sett courses and fresh tar alone.
  const light=mineralLight(stage.optics)
  const mineral=ruban?inside.mul(light).mul(tar.oneMinus()).mul(fleck.mul(.74).add(1)):null
  const chipsBase=base.mul(mix(surface.tint,fresh,inlay))
  const stone=ruban?chipsBase.add(vec3(.135,.119,.058).mul(mineral)):chipsBase
  // Weathered binder retains a little mineral dust. Its diffuse return
  // keeps a matte saw cut legible even when it no longer mirrors the sky.
  const bitumen=vec3(.118,.096,.073).mul(grit.g.mul(.58).add(.71)).mul(binder).mul(light)
  const aggregate=stone.mul(shade).add(bitumen).add(chalk.mul(dust.add(chips.mul(.19)))).mul(shadow.oneMinus())
    .mul(cavity.mul(-.48).add(1))
  const seal=ruban?surface.collar.max(smoothstep(.008,.113,wash).oneMinus().mul(.63)):surface.collar
  const collar=seal.mul(surface.flush.mul(inside).oneMinus())
  // At Gambetta the inner gap is printed in the chart, independent of
  // the lateral paving's flush join. Let the fines reach this seam too.
  const toe=gap.sub(surface.warp.mul(.12)).add(fleck.mul(.016))
  const widthPx=fwidth(gap).mul(.52).clamp(.004,.086)
  const line=smoothstep(.024,widthPx.add(.046),toe).oneMinus()
  const drifted=smoothstep(.083,.184,toe.sub(surface.warp.mul(.39))).oneMinus().mul(smoothstep(.024,.064,toe))
    .mul(smoothstep(.43,.69,grit.r.add(fleck.mul(.94)).add(surface.wash.y)))
  const margin=(ruban?inside:surface.flush.oneMinus()).mul(up).mul(deck.bed.oneMinus())
  const gritBed=mix(surface.binder,vec3(.317,.244,.157),grit.g.mul(.69).add(.24))
  const gutter=mix(mix(aggregate,surface.binder,collar.mul(.58)),gritBed,
    drifted.mul(margin).mul(wet.mul(-.58).add(.78))).mul(line.mul(margin).mul(-.61).add(1))
  // Gambetta's two outer courses are baked into the asphalt chart.
  // Bring their sand up to the lip without lightening the road itself.
  const fill=ruban?smoothstep(.19,.46,arh.b).oneMinus().mul(inside.oneMinus())
    .mul(smoothstep(.17,.48,detail.r.add(surface.wash.x))):null
  const paved=ruban?mix(gutter,vec3(.373,.293,.207).mul(fleck.mul(.45).add(1)),fill.mul(.84)):gutter
  const paving=flushJoin(surface,paved,wet,inside)
  const steel=vec3(.195,.183,.16).mul(fleck.mul(.51).add(1))
  m.colorNode=mix(materialColor.rgb,mix(mix(paving,paving.mul(.34),deck.bed),steel,deck.steel),up).clamp()
  m.metalnessNode=deck.steel.mul(.73)
  const worn=polish.mul(.335).add(tar.mul(.36)).add(inlay.mul(.13)).add(patch.mul(.072).mul(inside)).sub(dust.mul(.13))
  // At low sun the tyre lanes otherwise read as two wet silver bands.
  // Gate the porous lobe before drainage so even damp roads keep their film.
  const grazing=smoothstep(.13,.5,view.y.abs().div(distance)).oneMinus()
  const matte=grazing.mul(stage.optics.dusk).mul(dry)
    .mul(inside).mul(deck.bed.oneMinus()).mul(tar.oneMinus())
  const rough=materialReference('roughness','float').mul(arh.g).mul(worn.oneMinus())
    .add(surface.wash.y.mul(.087)).add(arh.b.sub(.49).mul(.085)).sub(seal.mul(.089))
  m.roughnessNode=mix(rough.add(matte.mul(.13)).add(dryTar.mul(.17)).clamp(.19,.97),.38,deck.steel)
  // A rounded crown falls ~2 cm/m. Differentiate the continuous metre
  // profile before masking it so chart boundaries cannot tip the normal.
  const crown=smoothstep(0,3,field.z).mul(-.046)
  const sink=smoothstep(-.087,.044,cut).oneMinus().mul(.0046)
  const channel=smoothstep(.012,.117,toe).oneMinus().mul(.005)
  const relief=heightNormal(crown.sub(sink).sub(channel)).sub(normalViewGeometry)
  const micro=normalMap(texture(m.normalMap,uv()),vec2(m.normalScale.x).mul(polish.mul(-.39).add(1)))
  m.normalNode=micro.add(relief.mul(inside).mul(visible).mul(deck.bed.oneMinus())).normalize()
  const occlusion=shadow.mul(.64).oneMinus().mul(arh.r)
  m.aoNode=ruban?mix(occlusion,.89,fill):occlusion
  // Only resolvable chips in direct light. Filtering the random grain
  // before the threshold removes the glints as the footprint expands.
  const sun=stage.optics.sunDir
  const half=sun.add(view.div(distance))
  const alignment=half.y.max(0).div(dot(half,half).max(.0001).sqrt()).clamp()
  const sparkle=smoothstep(.782,.958,grit.a).mul(alignment.pow(9).mul(.047).add(.009))
    .mul(sun.y.max(0)).mul(inside).mul(wet.mul(-.68).add(1))
  const powder=polish.oneMinus().mul(.32).add(dust.mul(.59)).mul(wet.oneMinus()).mul(tar.oneMinus()).mul(inside)
  m.emissiveNode=lanternSheen(stage,grit.a.mul(.78).add(polish).mul(up))
  m.setupLightingModel=()=>new StreetLight(stage.sun,shadow.mul(.39).oneMinus(),sparkle,powder,matte.add(dryTar.mul(.38)))
  drainage(m,stage,surface,deck,up,null,pocket)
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
  // The pour wanders over decimetres independently of the chipped cut.
  // Both layers use world metres, even where an edge crosses a TIN split.
  const flow=large.r.sub(.5).mul(.17).add(binder.mul(.14)).add(fracture.y.mul(.087))
  const width=flow.add(.069).clamp(.032,.132)
  const feather=fwidth(depth).mul(.46).clamp(.014,.055)
  const ribbon=smoothstep(width.sub(feather),width.add(feather),depth).oneMinus()
    .max(paint.r.lessThan(9.5/255).select(.24,0))
  const tar=ribbon.mul(grain.mul(.68).add(binder.mul(.38)).add(fracture.y.mul(1.22)).add(.79)).clamp()
  const worn=smoothstep(.022,.243,depth).oneMinus()
  const chips=texture(road.map,alternate.div(2.81)).rgb
  const arh=road.roughnessMap?texture(road.roughnessMap,alternate.div(2.81)).toVar():vec3(1,road.roughness,.55).toVar()
  const pocket=pockets(arh,surface.wash.x)
  const aggregate=grain.mul(.47).add(stress.mul(.42)).add(binder.mul(.39)).add(large.g.mul(.32))
  // The compactor leaves a cooler strip inside the cut and an oxidised
  // shoulder. Fade out short repairs where the roller did not fit.
  const across=paint.g.lessThan(paint.b).select(uv().x,uv().y)
  const trench=smoothstep(.23,.52,paint.g.sub(paint.b).abs().mul(2.55))
  const rolled=smoothstep(.48,.83,across.add(fracture.x.mul(.21)).abs()).oneMinus().mul(trench)
  const dye=paint.r.mul(2.35).add(.325).add(aggregate.mul(.84)).add(fracture.y.mul(.59)).max(.22)
    .mul(rolled.mul(-.24).add(1))
  // Burst holes along chipped arrises expose the real underlying aggregate.
  m.maskNode=depth.add(grain.mul(.055)).greaterThan(.012)
  const fines=pocket.mul(worn).mul(tar.oneMinus()).mul(wet.oneMinus())
  m.colorNode=chips.mul(surface.tint).mul(dye).mul(tar.mul(-.57).add(worn.mul(.17)).add(1))
    .add(vec3(.083,.066,.044).mul(fines))
  m.normalNode=road.roughnessMap?heightNormal(arh.b.mul(.0028).mul(tar.mul(-.56).add(1))):normalViewGeometry
  m.roughnessNode=arh.g.mul(1.13).add(grain.mul(.117)).sub(tar.mul(.28)).sub(rolled.mul(.107))
    .add(surface.wash.y.mul(.095)).clamp(.3,.99)
  m.aoNode=tar.mul(-.41).add(1).mul(arh.r)
  const powder=tar.oneMinus().mul(.48).mul(wet.oneMinus())
  m.setupLightingModel=()=>new StreetLight(stage.sun,float(.87),null,powder)
  drainage(m,stage,surface,deck,float(1),null,pocket)
  satinLimit(m)
  return m
}

export {stoneHeight} from './surface-rasters.js'

function heights(map,bytes){
  const n=Math.sqrt(bytes.length/4)
  const relief=tile(bytes,n,'Touraine · relief '+map.name)
  relief.anisotropy=2
  return relief
}

// Transform metre vectors with the inverse surface Jacobian. Handles
// rotated, mirrored and fanned courses, including the castle approach.
// All derivatives are taken before branching or displacing the chart.
function relief(depthMap,metres,sun,n,packed){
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
    const depth=q=>{
      const b=texture(depthMap,q).level(lod).b
      // The reference plane passes through the dressed crowns. Their
      // residual grain belongs to the normal map, above the mortar bed.
      return packed?b.mul(-1.54).add(1.105).clamp():b
    }
    const hit=vec2(st).toVar(),shadow=float(0).toVar()
    If(fade.greaterThan(.001),()=>{
      const last=depth(st).toVar()
      const base=float(0).toVar()
      If(last.greaterThan(.012),()=>{
        // Bisect the first crossing twice before the secant. Reuse its
        // depth for the sun ray instead of sampling the same hit again.
        const layer=float(0).toVar()
        Loop(6,()=>{
          layer.addAssign(1/6)
          const gap=depth(st.add(ray.mul(layer))).sub(layer).toVar()
          If(gap.lessThanEqual(0),()=>{
            for(const span of [1/12,1/24]){
              const mid=layer.sub(span).toVar()
              const delta=depth(st.add(ray.mul(mid))).sub(mid).toVar()
              If(delta.greaterThan(0),()=>{last.assign(delta)})
                .Else(()=>{layer.assign(mid);gap.assign(delta)})
            }
            const back=gap.negate().div(last.sub(gap).max(.00001)).clamp()
            base.assign(layer.sub(back.div(24)))
            Break()
          })
          last.assign(gap)
        })
        hit.assign(st.add(ray.mul(base)))
      })
      const slope=dot(sun,n)
      If(base.greaterThan(.105).and(slope.greaterThan(.025)),()=>{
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

// The upstand, chamfer and bed have duplicated corners. Sample wear
// from XZ alone so the two copies of a lip always move together. Leave
// the contact edge and the footway seat fixed, even on dropped kerbs.
export function easeKerbs({pos,uv,normal}){
  for(let i=0;i<pos.length/3;i++){
    const v=uv[i*2+1]
    if(v<.094||v>.1)continue
    const k=3*i,x=pos[k],z=pos[k+2],top=v>.097
    const wear=.5+.3*Math.sin(x*3.4+z*2.7)+.2*Math.sin(z*13.7-x*8.9)
    pos[k+1]-=(top?.0058:.0016)*wear
    // Round only the chamfer normals. Rolling the whole upright or bed
    // would tilt the rain film and turn the shaded foot towards the sky.
    const j=4*i,ny=normal[j+1]
    if(Math.abs(ny)<52||Math.abs(ny)>123)continue
    const y=top?.986:.54+wear*.17
    const scale=127*Math.sqrt(1-y*y)/Math.max(1,Math.hypot(normal[j],normal[j+2]))
    normal[j]=Math.round(normal[j]*scale)
    normal[j+1]=Math.round(Math.sign(ny)*127*y)
    normal[j+2]=Math.round(normal[j+2]*scale)
  }
}

// Rain drags tyre dust down the upstand. Wheels bruise its arris, where
// the ribbon turns from the face (v=.095) to the top bed (v=.099).
function kerbWeather(m,grit,up){
  const {x,y}=uv(),pixel=fwidth(y)
  // One unit of either coordinate is four metres. Stains are round on the
  // bed and drawn out into vertical runs on the face.
  const run=grit.sample(vec2(x.mul(2.5),y.mul(up.mul(2.2).add(.3)))).rg
  const face=smoothstep(.028,.05,y).mul(smoothstep(.09,.099,y).oneMinus()).mul(up.oneMinus())
  const stain=smoothstep(.47,.7,run.g),streak=stain.mul(face)
  const foot=smoothstep(.034,.074,y.add(run.r.sub(.454).mul(.034))).oneMinus()
  // Average the narrow arris away before it is thinner than a pixel.
  const arris=smoothstep(.083,.095,y).mul(smoothstep(.099,.111,y).oneMinus())
    .mul(smoothstep(.007,.026,pixel).oneMinus())
  const bruise=smoothstep(.43,.6,run.r.mul(.7).add(grit.a.mul(.3))).mul(arris)
  const cut=x.mul(4),joint=cut.sub(cut.round()).abs()
  const end=smoothstep(.012,.103,joint.add(grit.a.sub(.5).mul(.056))).oneMinus()
    .mul(smoothstep(.026,.12,fwidth(cut)).oneMinus())
  const spall=smoothstep(.54,.764,grit.r.add(grit.a.sub(.5).mul(.61)).add(end.mul(.23))).mul(arris)
  const moss=smoothstep(.48,.72,grit.g.add(grit.a.sub(.5).mul(.39)).add(run.g.sub(.5).mul(.73)))
    .mul(foot.max(end.mul(.83)))
  const scar=y.sub(.086).add(run.r.sub(.5).mul(.045)).add(grit.a.sub(.5).mul(.008))
  const scrape=smoothstep(.003,.012,scar.abs()).oneMinus().mul(smoothstep(.49,.69,grit.g))
    .mul(smoothstep(.009,.027,pixel).oneMinus())
  const speck=grit.a.sub(.5).mul(.26)
  const bloom=grit.r.sub(.454).mul(.4).sub(stain.mul(up).mul(.38))
  const stone=m.colorNode.mul(speck.add(bloom).sub(streak.mul(.38)).sub(foot.mul(.38))
    .add(arris.mul(.16)).sub(bruise.mul(.46)).sub(spall.mul(.54)).sub(scrape.mul(.66)).add(1.12).max(.18))
  m.colorNode=mix(stone,vec3(.076,.09,.036).mul(grit.a.add(.5)),moss.mul(.77)).clamp()
  m.roughnessNode=m.roughnessNode.add(bruise.mul(.13)).sub(arris.mul(.07)).add(foot.mul(.045))
    .add(speck.mul(.3)).add(spall.mul(.19)).sub(scrape.mul(.18)).clamp(.24,1)
  return spall
}

// Kerb charts repeat every four metres and start on a cut. Keep the
// colour and polish constant across the bevel of each individual block.
function kerbstone(m,metres,toe,fleck){
  const block=metres.floor().add(16384)
  const lot=hash(block),age=hash(block.add(43))
  const tint=mix(vec3(.79,.837,.879),vec3(1.138,1.052,.926),lot)
  const skip=metres.fract().sub(.5).abs().add(fleck.mul(.19))
  const scuff=smoothstep(.69,.85,age).mul(smoothstep(.11,.42,skip).oneMinus()).mul(toe)
  m.colorNode=m.colorNode.mul(tint).mul(age.mul(.18).add(.917).sub(scuff.mul(.59)))
  m.roughnessNode=m.roughnessNode.add(age.sub(.5).mul(.122)).sub(scuff.mul(.146)).clamp(.24,1)
}

// Linear means of the three sett charts, the neutral point of quarryTone.
const quarries={setts:[.58,.429,.292],pavers:[.516,.415,.304],calade:[.607,.451,.312]}
// Spread the individual blocks about their quarry's mean. A coarse mip
// holds one colour per stone and settles to that mean with distance, so
// the course neither shimmers nor changes tone. The slow wash varies the
// spread, and no replacement stone stands out again in the next repeat.
function quarryTone(m,st,lod,wash){
  const mean=quarries[m.map.name]
  if(!mean)return vec3(1)
  const own=texture(m.map,st).level(lod.max(4.5)).rgb.div(vec3(...mean))
  return own.sub(1).mul(wash.x.mul(.97).add(.87).clamp(.42,1.19)).add(1).clamp(.47,1.62)
}

function stone(m,stage,height,surface,deck){
  const kerb=m.map.name==='kerb'
  // The double-sided kerb ribbon has downward winding on its top lip.
  const n=negateOnBackSide(normalWorldGeometry)
  const packed=m.userData.arhPacked&&m.roughnessMap
  const hit=relief(packed||height,kerb?.007:.008,stage.optics.sunDir,n,packed)
  const dx=dFdx(uv()),dy=dFdy(uv())
  const sample=map=>texture(map,hit.xy).grad(dx,dy)
  const profile=sample(height)
  const arh=packed?sample(packed).toVar():vec3(1,1,profile.b.oneMinus())
  const up=smoothstep(.58,.93,n.y)
  const {grit,wash,field,warp,collar,binder}=surface
  const bank=smoothstep(.056,.444,field.y.sub(warp)).oneMinus()
  const low=smoothstep(.32,.566,arh.b).oneMinus()
  // Give the stones their extra relief only while the joints resolve.
  const lod=dot(dx,dx).max(dot(dy,dy)).mul(m.map.image.width**2).max(1).log2().mul(.5)
  const near=kerb?float(0):smoothstep(2.8,5,lod).oneMinus()
  const joint=low.mul(.77).add(profile.b.mul(.34)).clamp().mul(up)
  const shelter=bank.max(smoothstep(.12,.59,stage.skylight.openness).oneMinus())
  // The packed height and the dark joint in the colour chart coincide.
  // Cover both, including their baked AO and steep normals. Downwash
  // exposes isolated deep seams. The shaded margins retain moss.
  const washout=smoothstep(.59,.82,grit.r.add(wash.y).add(grit.a.sub(.5).mul(.31)))
  const fill=wash.x.mul(.21).add(shelter.mul(.047)).add(.505).sub(washout.mul(.26))
  const deposit=smoothstep(-.124,.083,fill.sub(arh.b)).max(profile.b.mul(.8))
  const bed=kerb?float(0):deposit.mul(up).mul(washout.mul(-.87).add(.97))
  const moss=smoothstep(.48,.81,grit.g.add(wash.x)).mul(shelter).mul(smoothstep(.23,.61,field.x))
  const sand=mix(vec3(.342,.249,.157),vec3(.547,.449,.309),grit.g)
  const sediment=mix(sand,vec3(.135,.153,.066),moss.mul(.84)).mul(grit.a.mul(.41).add(.795))
  const base=sample(m.map).rgb
  const tint=materialReference('color','color')
  const crystal=kerb?float(1):grit.a.sub(.5).mul(.17).mul(joint.oneMinus()).add(1)
  const lot=kerb?null:quarryTone(m,hit.xy,lod,wash)
  const block=kerb?base:base.mul(lot).mul(crystal)
  const hollow=joint.mul(bed.oneMinus())
  const filled=mix(block,sediment,bed).mul(tint).mul(surface.tint)
    .mul(hollow.mul(near.mul(-.13).sub(.41)).add(1)).mul(mix(arh.r,1,bed))
  const dust=bank.mul(grit.a.mul(.48).add(.52)).mul(stage.optics.wetness.mul(-.7).add(1))
  const rim=kerb?smoothstep(.03,.065,uv().y).oneMinus().mul(.4):collar
  const dusty=mix(filled,vec3(.262,.212,.139),dust.mul(.192))
  m.colorNode=kerb?mix(dusty,binder,rim):flushJoin(surface,
    mix(dusty,binder,rim.mul(surface.flush.mul(up).oneMinus())),stage.optics.wetness,up,joint)
  const rough=materialReference('roughness','float')
  const finish=rough.mul(arh.g).mul(joint.mul(near.mul(.13).add(.48)).add(up.mul(near.mul(-.03).sub(.139))).add(1))
  m.roughnessNode=finish.add(wash.y.mul(.109)).add(bed.mul(.076)).sub(rim.mul(.083)).clamp(.24,1)
  let spall
  if(kerb){
    const rubber=smoothstep(.041,.062,uv().y).mul(smoothstep(.085,.108,uv().y.add(warp.mul(.058))).oneMinus())
    kerbstone(m,uv().x.mul(4),rubber,grit.a.sub(.5))
    spall=kerbWeather(m,grit,up)
  }
  const micro=sample(m.normalMap).rgb
  let slope=profile.rg.sub(128/255).mul(up).mul(near.mul(.3).add(.88)).add(micro.xy.sub(.5).mul(.78))
  if(!kerb){
    // The coarse albedo follows even the irregular, fanned calade. Use
    // its hue and brightness for two independent, mip-filtered slopes.
    const crown=joint.oneMinus().mul(near).mul(up)
    const tilt=vec2(lot.r.sub(lot.b),lot.g.sub(1)).clamp(-.36,.36)
    slope=slope.mul(bed.mul(-.84).add(1)).add(tilt.mul(crown).mul(.072))
    const polish=lot.g.sub(.81).mul(.39).clamp(0,.21).mul(crown)
    m.roughnessNode=m.roughnessNode.sub(polish).clamp(.37,1)
  }
  m.normalNode=normalMap(vec3(slope.add(.5),micro.z.max(.65)),vec2(m.normalScale.x))
  if(kerb)m.normalNode=m.normalNode.add(heightNormal(spall.mul(-.0038)).sub(normalViewGeometry)).normalize()
  m.aoNode=hollow.mul(near.mul(-.12).sub(.51)).add(1).mul(mix(arh.r,.97,bed))
  m.emissiveNode=lanternSheen(stage,joint.oneMinus().mul(up).mul(grit.r.add(.46)))
  const visibility=hit.z.mul(bed.mul(-.82).add(1)).mul(-.74).add(1)
  m.setupLightingModel=()=>new StreetLight(stage.sun,visibility)
  drainage(m,stage,surface,deck,up,joint.mul(bed.mul(-.59).add(1)))
}

// The atlas pads each cell by 16 of 448 texels. The three round covers
// need a radial collar. The grilles and cellar doors have straight edges.
// This is the one ARM chart: blue measures exposed metal, never height.
function fonte(m,stage){
  const arm=m.roughnessMap?texture(m.roughnessMap,uv()).toVar():vec3(1,m.roughness,m.metalness).toVar()
  const chart=uv().mul(3),cell=dot(chart.floor(),vec2(1,3))
  const q=chart.fract().sub(.5).abs()
  const round=cell.lessThan(2).or(cell.equal(4))
  const radius=round.select(q.length(),q.x.max(q.y))
  const rim=smoothstep(.389,.464,radius)
  const rub=smoothstep(.54,.91,arm.b).mul(arm.r).mul(rim.oneMinus())
  const oxide=arm.r.oneMinus().mul(arm.b.oneMinus())
  const burnish=stage.optics.night.mul(.46).add(.22)
  const patina=mix(materialColor.rgb,vec3(.067,.039,.023),oxide.mul(.57))
  m.colorNode=patina.mul(rub.mul(burnish).add(1)).mul(rim.mul(-.51).add(1)).mul(arm.r)
  m.aoNode=arm.r.mul(rim.mul(-.32).add(1))
  m.metalnessNode=arm.b.mul(rim.mul(-.48).add(1))
  m.roughnessNode=materialReference('roughness','float').mul(arm.g)
    .add(rim.mul(.165)).add(oxide.mul(.12)).sub(rub.mul(.067)).clamp(.19,.97)
}

// The separate 3D kit has real raised bars and a recessed bedding ring.
function castings(stage){
  let iron
  function dress(mesh){
    if(!iron){
      const source=mesh.material
      iron=source.clone()
      iron.setupLightingModel=source.setupLightingModel
      const relief=smoothstep(.0047,.007,positionGeometry.y)
      const wear=attribute('finish','vec4').x.mul(relief)
      const bed=smoothstep(.0014,.0042,positionGeometry.y).oneMinus()
      const flash=stage.optics.night.mul(2.61).add(.24).mul(wear)
      iron.colorNode=source.colorNode.mul(flash.sub(bed.mul(.42)).add(1))
      iron.roughnessNode=source.roughnessNode.sub(wear.mul(.091)).max(.24)
      iron.aoNode=bed.mul(-.35).add(1)
      iron.rainFilm=bed.mul(.19).add(.18)
    }
    mesh.material=iron
    return mesh
  }
  for(const mesh of stage.scene.children)if(mesh.name.startsWith('Ville fleurie / Voirie'))dress(mesh)
  return dress
}

export async function dressStreets(stage,net,yieldFrame){
  const casting=castings(stage)
  const {mats,batches}=stage
  stage.tyreTracks=new TyreTracks(stage)
  const sample=fieldSample(roadField(net,batches.map(t=>t.part),false,trackWords),stage.tyreTracks)
  const grain=dressing(stage.rasters.road),deck=suspensionDeck(net.deck)
  const surface=streetGrain(grain,sample)
  const replacements=new Map(),charts=new Map()
  function upgrade(key){
    const source=mats[key],m=new T.MeshStandardNodeMaterial()
    T.MeshStandardMaterial.prototype.copy.call(m,source)
    replacements.set(source,m)
    mats[key]=m
    return m
  }
  fonte(upgrade('fonte'),stage)
  const curb=upgrade('curb')
  curb.colorNode=materialColor.rgb
  curb.roughnessNode=materialRoughness
  kerbstone(curb,uv().x,normalWorldGeometry.y.abs().oneMinus(),uv().y.sub(.5))
  for(const key of ['road','parking','ruban','repair','stripe']){
    carriageway(upgrade(key),key,stage,surface,deck)
  }
  for(const key of ['paving','cobbles','calade','island','oldPaving','kerb']){
    const m=upgrade(key)
    if(!charts.has(m.map)){
      await yieldFrame()
      charts.set(m.map,heights(m.map,stage.rasters.heights[m.map.name]))
    }
    stone(m,stage,charts.get(m.map),surface,deck)
  }
  const repair=reinstatement(stage,surface,deck)
  for(const {obj,part} of batches){
    if(replacements.has(obj.material))obj.material=replacements.get(obj.material)
    if(part.g.m==='kerb')easeKerbs(part)
    if(obj.name==='roadwork / repair'){
      repairCharts(part)
      obj.material=repair
    }
  }
  const paths=fieldSample(roadField(net,[],true))(surface.drift).toVar()
  return {surface,grain,paths,lanternSheen,tile,casting}
}
