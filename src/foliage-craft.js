import * as T from 'three/webgpu'
import {Fn,attribute,float,mix,normalMap,positionGeometry,positionLocal,renderGroup,
  smoothstep,texture,uniform,uv,vec2,vec3,vec4} from 'three/tsl'
import {clamp,Grid,lineSegment,mix as lerp,project,random,TAU} from './math.js'

// Bake a periodic tangent-space field once. The nursery unwraps each
// branch around U, with V following the limb at 0.49 turns per metre.
// RG carry slopes, B carries the fissure depth and A the lichen colonies.
function periderm(){
  const size=512,rng=random(1657)
  const lattice=Float32Array.from({length:256*256},rng)
  function noise(x,y,w,h){
    x*=w;y*=h
    const i=Math.floor(x),j=Math.floor(y)
    const u=i&(w-1),v=(i+1)&(w-1),a=(j&(h-1))*256,b=((j+1)&(h-1))*256
    x-=i;y-=j
    x*=x*(3-2*x);y*=y*(3-2*y)
    return lerp(lerp(lattice[a+u],lattice[a+v],x),lerp(lattice[b+u],lattice[b+v],x),y)
  }
  const height=new Float32Array(size*size),data=new Uint8Array(size*size*4)
  for(let i=0;i<height.length;i++){
    const u=(i%size)/size,v=Math.floor(i/size)/size
    const warp=u+.032*noise(u,v,8,4)+.01*noise(u,v,32,16)+.004*noise(u,v,64,64)
    const plate=noise(warp,v,32,16)
    const grain=noise(warp,v,128,32)
    const fleck=noise(u,v,256,256)
    const split=Math.abs(plate+.22*grain+.058*fleck-.64)
    const groove=1/(1+310*split*split)
    height[i]=.46*plate+.27*grain+.19*noise(warp,v,256,64)+.17*fleck-.48*groove
    data[4*i+2]=255*(.69*groove+.18*(1-grain)+.13*fleck)
    data[4*i+3]=255*(.46*noise(u,v,8,8)+.31*noise(u,v,32,32)+.23*fleck)
  }
  for(let i=0;i<height.length;i++){
    const row=i&-size
    const x=height[row+((i-1)&(size-1))]-height[row+((i+1)&(size-1))]
    const y=height[(i-size)&(height.length-1)]-height[(i+size)&(height.length-1)]
    data[4*i]=clamp(128+x*152,16,240)
    data[4*i+1]=clamp(128+y*147,16,240)
  }
  const map=new T.DataTexture(data,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

export function shadeBark(stage,mat){
  const bark=texture(mat.map),field=texture(periderm())
  const chips=field.sample(uv().mul(vec2(2,3)).add(.37))
  const wet=stage.optics.wetness
  const collar=smoothstep(.04,1.53,positionGeometry.y).oneMinus()
  const colony=field.a.mul(.68).add(chips.a.mul(.32))
  const moss=smoothstep(.41,.78,colony.add(collar.mul(.19))).mul(collar)
  const lichen=smoothstep(.609,.667,colony).mul(collar.mul(.52).add(.36))
  const fissure=field.b.mul(.8).add(chips.b.mul(.46)).clamp()
  const wood=bark.rgb.mul(vec3(.82,.74,.71)).add(vec3(.034,.026,.022))
  const growth=mix(wood,vec3(.06,.085,.023),moss.mul(.87))
  const surface=mix(growth,vec3(.228,.239,.181),lichen)
  mat.colorNode=vec4(surface.mul(fissure.mul(-1.22).add(1.44)).mul(wet.mul(-.32).add(1))
    .mul(collar.mul(-.13).add(1)),1)
  const slopes=texture(mat.normalMap).rg.sub(.5).mul(.56).add(field.rg.sub(.5))
    .add(chips.rg.sub(.5).mul(.64))
  mat.normalNode=normalMap(vec3(slopes.add(.5),1),vec2(.94,.83))
  mat.roughnessNode=float(.83).add(field.b.mul(.14)).sub(wet.mul(.24)).add(moss.mul(.07)).min(1)
  mat.aoNode=fissure.mul(-.46).add(1)
}

// The opaque volume still seals the shadow. Layer the nursery's twig
// silhouettes over the baked boxwood, with cool gaps and umber stems.
export function shadeInterior(stage,mat){
  const base=texture(mat.map)
  mat.colorNode=Fn(()=>{
    const branch=texture(stage.woodland.sprays,uv().mul(3.2).fract().mul(.487).add(.006))
    const wood=mix(vec3(.021,.013,.007),branch.rgb.mul(vec3(.31,.44,.28)),branch.a)
    return vec4(base.rgb.mul(.42).add(wood.mul(.47)),1)
  })()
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
class Shoots {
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

const pigments={
  Troene:[.69,.89,.73],Charmille:[.96,.89,.56],
  Laurier:[.51,.74,.72],Abelia:[.72,.84,.68]
}

export function nursery(name,core,foliage,clipped){
  const rng=random(617+Object.keys(pigments).indexOf(name))
  const shoots=new Shoots(),tint=pigments[name]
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
    // Break the clipping line with a second, smaller lateral shoot.
    const flower=name==='Abelia'&&p.y>.77&&rng()<.095
    const tip=flower?size*.52:size*.74
    shoots.add(p,n,angle+1.23,.56+rng()*.68,tip*.93,tip,flower?2:name==='Laurier'?1:0,
      flower?[1,.86,.81]:tint.map(c=>c*(.82+.39*rng())),true)
  },!clipped)
  const {position}=core.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    // Identical offsets on both sides of UV splits. Keep the module ends
    // touching and the root collar seated on its surveyed grade.
    const k=.895+.024*Math.sin(8*x+5*y)*Math.cos(6*z-7*y)
    const radial=clipped?k:k-.15*clamp(1-y/.55,0,1)
    position.setXYZ(i,clipped?x:x*radial,y>0?y*k:y,z*radial)
  }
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

// Each clipped module is a graded 2.4 m run. The foundation exported by
// enclosures.py shares its centre and bearing. Inset that prism inside the
// root collar. Independent walls and piers instead stop the living run.
export function fitHedges({plants,batches}){
  const counts={footings:0,ends:0,splits:0,occluded:0}
  if(!plants)return counts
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
    const active=smoothstep(root.w.sub(6),root.w,distance).oneMinus()
    material.positionNode=mix(root.xyz,material.positionNode??positionLocal,active)
    this.mesh=woodland.batch(sprays.geometry(),material,16384,true)
    // Landmark boxwood is a separate growth layer. Account for the full
    // spun spray, including the 34 mm coping overhang and wind excursion.
    this.radius=0
    for(let i=0;i<sprays.position.length;i+=3)
      this.radius=Math.max(this.radius,p.fromArray(sprays.position,i).length())
    this.walls=new Grid(4)
    for(const q of woodland.net.map.quarters??[])for(const solid of q.solids){
      if(!['Muret','Pilier','Portail'].includes(solid.name))continue
      const {ring}=solid
      for(let i=0;i<ring.length;i++)
        this.walls.segment(lineSegment(...ring[i],...ring[(i+1)%ring.length],solid),this.radius*1.29+.08)
    }
  }
  seed(mesh,cedar){
    const rng=random(1367),{color}=mesh.geometry.attributes
    for(const {indices} of mesh.tiles){
      scatter(mesh.geometry,indices,21,rng,(p,n,i)=>{
        if(cedar.getX(i))return
        const x=Math.floor(p.x/8),z=Math.floor(p.z/8),key=x+z*65536
        let cell=this.cells.get(key)
        if(!cell)this.cells.set(key,cell={x:x*8+4,z:z*8+4,rows:[]})
        let s=.71+.58*rng()
        const c=.64+.48*color.getY(i),spin=rng()*TAU
        for(const wall of this.walls.at(p.x,p.z)){
          const t=project(wall,p.x,p.z),{base,top}=wall.feature
          const gap=Math.hypot(wall.x+t*wall.dx-p.x,wall.z+t*wall.dz-p.z,Math.max(0,base-p.y,p.y-top-.06))
          s=Math.min(s,(gap-.076)/this.radius)
        }
        if(s<.105)return
        cell.rows.push(p.x,p.y,p.z,n.x,n.y,n.z,spin,s,
          c*(.7+.29*color.getX(i)),c,c*(.78+.22*color.getZ(i)))
      })
    }
  }
  pack(){
    this.walls=null
    for(const cell of this.cells.values())cell.rows=new Float32Array(cell.rows)
  }
  update(focus){
    const m=this.mesh,cells=[]
    for(const cell of this.cells.values()){
      cell.d=(focus.x-cell.x)**2+(focus.z-cell.z)**2
      if(cell.d<34**2)cells.push(cell)
    }
    cells.sort((a,b)=>a.d-b.d)
    const origin=new T.Vector3(),normal=origin.clone(),size=origin.clone()
    const forward=new T.Vector3(0,0,1),rotation=new T.Quaternion(),spin=rotation.clone()
    const matrix=new T.Matrix4(),color=new T.Color()
    for(const {rows} of cells)for(let i=0;i<rows.length;i+=11){
      if(m.count===m.instanceMatrix.count)return
      origin.fromArray(rows,i)
      // Favour the near field in the dense parterres of Rue Gambetta.
      // A few whorls carry through to 24 m. Allow a full refresh margin.
      const end=14+10*(rows[i+6]/TAU)**2
      if((focus.x-origin.x)**2+(focus.z-origin.z)**2>(end+4)**2)continue
      rotation.setFromUnitVectors(forward,normal.fromArray(rows,i+3))
        .multiply(spin.setFromAxisAngle(forward,rows[i+6]))
      size.setScalar(rows[i+7])
      m.geometry.attributes.plantRange.setXYZW(m.count,origin.x,origin.y,origin.z,end)
      m.setMatrixAt(m.count,matrix.compose(origin,rotation,size))
      m.setColorAt(m.count++,color.fromArray(rows,i+8))
    }
  }
}
