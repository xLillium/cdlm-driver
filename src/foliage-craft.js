import * as T from 'three/webgpu'
import {Fn,attribute,float,mix,normalMap,positionGeometry,positionLocal,renderGroup,
  smoothstep,texture,uniform,uv,vec2,vec3,vec4} from 'three/tsl'
import {clamp,mix as lerp,random,TAU} from './math.js'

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
  if(name==='Abelia'){
    // Reserve blossoms for the short terminal sprays. On a full-size
    // nursery card the same painted flowers would be nearly 15 cm wide.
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
  return shoots.geometry(foliage,wax)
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
  }
  seed(mesh,cedar){
    const rng=random(1367),{color}=mesh.geometry.attributes
    for(const {indices} of mesh.tiles){
      scatter(mesh.geometry,indices,21,rng,(p,n,i)=>{
        if(cedar.getX(i))return
        const x=Math.floor(p.x/8),z=Math.floor(p.z/8),key=x+z*65536
        let cell=this.cells.get(key)
        if(!cell)this.cells.set(key,cell={x:x*8+4,z:z*8+4,rows:[]})
        const s=.71+.58*rng(),c=.64+.48*color.getY(i)
        cell.rows.push(p.x,p.y,p.z,n.x,n.y,n.z,rng()*TAU,s,
          c*(.7+.29*color.getX(i)),c,c*(.78+.22*color.getZ(i)))
      })
    }
  }
  pack(){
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
