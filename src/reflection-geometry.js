import * as T from 'three'
import {IndexRuns} from './ranges.js'

export const captureDistance=104
const step=24,margin=4
// A second bin keeps small, nearby faces out of distant cube views.
const localOffset=2**32,localReach=24+margin
const district=96,reach=captureDistance+margin
const block=x=>Math.floor(x/district)
// Mean linear colours of our own tileable maps and Blender library. Keep
// the authored vertex colours on top of these, including shopfront paint.
// Captures span only 90 degrees per small face. Individual brick joints
// and engraved letters would be below the sampling interval at that scale.
const tint={
  render:[.86,.82,.72],gables:[.86,.82,.72],stone:[.72,.65,.51],
  slate:[.10,.12,.16],tiles:[.10,.12,.16],facades:[.11,.11,.10],
  river:[.16,.22,.21],kerb:[.36,.34,.31],road:[.09,.08,.08],parking:[.09,.08,.08],sidewalk:[.25,.24,.21],
  fonte:[.29,.23,.188],ruban:[.17,.145,.12],calade:[.58,.42,.29],paving:[.57,.41,.24],cobbles:[.57,.41,.24],sheet:[.42,.48,.55],
  gardenWall:[.86,.82,.72],rubble:[.47,.41,.30],
  Chene:[.30,.17,.08],Buis:[.06,.13,.02],Soubassement:[.39,.35,.28],
  Mineral:[.58,.52,.43],Taille:[.66,.58,.46],Patine:[.64,.57,.45],Tuffeau:[.63,.57,.43],Ardoise:[.04,.06,.08],
  Enduit:[.53,.47,.39],Brique:[.41,.15,.08],Parement:[.71,.68,.62],
  Bacacier:[.42,.48,.55],Enrobe:[.19,.19,.18],Prairie:[.14,.20,.04],
  Moellon:[.47,.41,.30],Plomb:[.05,.07,.09],Falun:[.60,.48,.29],
  Cellules:[.01,.02,.04],Beton:[.47,.43,.36],Crepi:[.74,.71,.65],
  Pelouse:[.17,.23,.05],Fibre:[.09,.08,.08],Tuile:[.30,.11,.05],Muret:[.48,.44,.35]
}
const white=[1,1,1]
const key=(x,z)=>Math.floor(x/step)+65536*Math.floor(z/step)
const byte=c=>Math.min(255,Math.round(255*Math.sqrt(Math.max(0,c))))

// Build an indexed, untextured copy of large faces from the actual streets
// and architecture. The original source buffers and all collision data are
// read-only. Reuse a source vertex regardless of its triangle's spatial bin.
export class ReflectionGeometry {
  cells=new Map()
  size=0
  elements=0
  vertices=new Float32Array(3*131072)
  colors=new Uint8Array(4*131072)
  grow(n){
    if(n<=this.vertices.length/3)return
    const capacity=Math.max(n,this.vertices.length/3*2)
    const v=new Float32Array(3*capacity),c=new Uint8Array(4*capacity)
    v.set(this.vertices);c.set(this.colors)
    this.vertices=v;this.colors=c
  }
  source(label,position,indices,attribute,base,matrix,minimum,close=minimum){
    const xyz=position.array
    if(position.isInterleavedBufferAttribute||position.itemSize!==3)throw Error('Unexpected survey positions')
    const m=matrix?.elements
    const n=position.count
    const map=new Uint32Array(n)
    this.grow(this.size+n)
    const v=this.vertices,c=this.colors
    const rgb=tint[label]||white
    const r=base.r*rgb[0],g=base.g*rgb[1],b=base.b*rgb[2]
    const glow=label==='river'?48:label==='Lampes'?255:(label==='Nuit'||label==='Veille')?149:label==='Vitrine'?96:0
    const convert=i=>{
      if(map[i])return map[i]-1
      const x=xyz[3*i],y=xyz[3*i+1],z=xyz[3*i+2]
      const index=this.size++
      const j=3*index,k=4*index
      v[j]=m?m[0]*x+m[4]*y+m[8]*z+m[12]:x
      v[j+1]=m?m[1]*x+m[5]*y+m[9]*z+m[13]:y
      v[j+2]=m?m[2]*x+m[6]*y+m[10]*z+m[14]:z
      c[k]=byte(r*(attribute?attribute.getX(i):1))
      c[k+1]=byte(g*(attribute?attribute.getY(i):1))
      c[k+2]=byte(b*(attribute?attribute.getZ(i):1))
      c[k+3]=glow
      map[i]=index+1
      return index
    }
    const limit=4*minimum*minimum,small=4*close*close
    let current=null,last=Infinity
    for(let i=0;i<indices.length;i+=3){
      const a=3*indices[i],b=3*indices[i+1],d=3*indices[i+2]
      const x=xyz[a],y=xyz[a+1],z=xyz[a+2]
      const u=xyz[b]-x,w=xyz[b+1]-y,q=xyz[b+2]-z
      const l=xyz[d]-x,t=xyz[d+1]-y,h=xyz[d+2]-z
      const nx=w*h-t*q,ny=q*l-h*u,nz=u*t-l*w
      const area=nx*nx+ny*ny+nz*nz
      if(area<small)continue
      const p=convert(indices[i]),r=convert(indices[i+1]),s=convert(indices[i+2])
      const id=(area<limit?localOffset:0)+key((v[p*3]+v[r*3]+v[s*3])/3,(v[p*3+2]+v[r*3+2]+v[s*3+2])/3)
      if(id!==last){
        current=this.cells.get(id)
        if(!current)this.cells.set(id,current=[])
        last=id
      }
      current.push(p,r,s)
      this.elements+=3
    }
  }
  pack(){
    const pos=this.vertices.slice(0,3*this.size)
    const dye=this.colors.slice(0,4*this.size)
    const all=new Uint32Array(this.elements)
    const bounds=new Float64Array(8*this.cells.size)
    let cursor=0,k=0
    for(const id of [...this.cells.keys()].sort((a,b)=>a-b)){
      const list=this.cells.get(id)
      all.set(list,cursor)
      cursor+=list.length
      let x=Infinity,y=Infinity,z=Infinity,u=-Infinity,v=-Infinity,w=-Infinity
      for(const i of list){
        const a=pos[i*3],b=pos[i*3+1],c=pos[i*3+2]
        x=Math.min(x,a);y=Math.min(y,b);z=Math.min(z,c)
        u=Math.max(u,a);v=Math.max(v,b);w=Math.max(w,c)
      }
      bounds.set([x,y,z,u,v,w,cursor,+(id>localOffset*.5)],k)
      k+=8
    }
    return {pos,dye,all,bounds}
  }
  finish(){return unpackReflections(this.pack())}
}

export function unpackReflections({pos,dye,all,bounds}){
  const geometry=new T.BufferGeometry(),tiles=[]
  geometry.setAttribute('position',new T.BufferAttribute(pos,3))
  geometry.setAttribute('pigment',new T.BufferAttribute(dye,4,true))
  geometry.setIndex(new T.BufferAttribute(all,1))
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),1)
  let cursor=0
  for(let i=0;i<bounds.length;i+=8){
    const box=new T.Box3()
    box.min.fromArray(bounds,i)
    box.max.fromArray(bounds,i+3)
    const end=bounds[i+6],indices=all.subarray(cursor,end)
    tiles.push({indices,box,c:box.getCenter(new T.Vector3()),local:!!bounds[i+7]})
    cursor=end
  }
  return {geometry,tiles}
}

// Retain the original typed views while the main survey is assembled.
// The source order, per-material thresholds and transforms are the same
// for the worker and the local fallback.
export function reflectionSources(stage){
  const rows=[],detail=stage.reflections.detail
  for(const row of stage.batches){
    const {g,pos,index,color}=row.part
    const label=g.finish??g.m
    if(!tint[label]||row.obj.name.startsWith('valley /'))continue
    const wall=row.obj.name.startsWith('houses /')
    const paving=label==='sidewalk'||label==='paving'||label==='kerb'||label==='cobbles'||label==='calade'||label==='ruban'||label==='fonte'
    rows.push([label,new T.BufferAttribute(pos,3),index,new T.BufferAttribute(color,4,true),
      row.obj.material.color?.clone()||new T.Color(),null,paving?.022:wall?.065:.18,
      detail?(paving||label==='road'?.0008:.014):undefined])
  }
  for(const {high} of stage.landmarks){
    high.traverse(o=>{
      if(!o.isMesh||!o.layers.isEnabled(0)||!o.geometry.index)return
      const label=o.material.name.split(' | ').at(-1)
      // Cutout tree cards have a separate, direction-facing representation.
      if(o.material.alphaTest||label==='Type'||label==='Mailles'||label==='Rameaux')return
      const min=label==='Lampes'?.001:label==='Iron'||label==='Paint'?.051:(label==='Glass'||label==='Logis')?.034:.13
      const a=o.geometry.attributes
      const threshold=label==='Iron'||label==='Paint'?.0035:.012
      rows.push([label,a.position,o.geometry.index.array,a.color,o.material.color.clone(),o.matrixWorld.clone(),min,
        detail?Math.min(min,threshold):undefined])
    })
  }
  return rows
}

export async function localReflections(rows,yieldFrame){
  const field=new ReflectionGeometry()
  for(const args of rows){
    field.source(...args)
    await yieldFrame()
  }
  return field.finish()
}

// All six views share the same resident indices. Keep a conservative
// neighbourhood as the car moves, then clip against each face separately.
export class ReflectionMesh extends T.Mesh {
  origin=new T.Vector3(Infinity,0,Infinity)
  nearby=[]
  constructor(data,material){
    super(data.geometry,material)
    this.tiles=data.tiles
    // Index by all possible camera blocks, using the full bounds. A long
    // roof or viaduct can reach well beyond its triangle centroids.
    this.blocks=new Map()
    for(const t of this.tiles){
      const {min,max}=t.box
      for(let x=block(min.x-reach);x<=block(max.x+reach);x++){
        for(let z=block(min.z-reach);z<=block(max.z+reach);z++){
          const id=x+z*65536
          let row=this.blocks.get(id)
          if(!row)this.blocks.set(id,row=[])
          row.push(t)
        }
      }
    }
    this.runs=new IndexRuns(this)
    this.matrixAutoUpdate=false
    this.name='RIVE · façades réfléchies'
  }
  select(centre){
    if(centre.distanceToSquared(this.origin)<margin*margin)return false
    this.origin.copy(centre);this.nearby.length=0
    const group=this.blocks.get(block(centre.x)+block(centre.z)*65536)
    if(group)for(const tile of group){
      if(tile.box.distanceToPoint(centre)<(tile.local?localReach:reach))this.nearby.push(tile)
    }
    return true
  }
  intersectsFrustum(f){
    const {runs}=this
    runs.clear()
    for(const t of this.nearby)if(f.intersectsBox(t.box))runs.append(t)
    return runs.finish(this.geometry.drawRange)
  }
}
