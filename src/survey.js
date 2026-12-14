import * as T from 'three'
import {SUN_LAYER} from './shadows.js'

export const STREET_LAYER=2, CAPTURE_LAYER=3

// Each terrain or building tile owns a slice of the shared vertex stream.
// The main and auxiliary cameras select immutable ranges. The generic
// fallback updates just the changed tail of a packed index.
export class SurveySurface extends T.Mesh {
  constructor(name,material,tiles,streams,layer){
    const geometry=new T.BufferGeometry()
    for(const key in streams)geometry.setAttribute(key,streams[key])
    const capacity=tiles.reduce((sum,t)=>sum+t.indices.length,0)
    geometry.setIndex(new T.BufferAttribute(new Uint32Array(capacity),1))
    geometry.setDrawRange(0,0)
    geometry.boundingSphere=new T.Sphere(new T.Vector3(),0)
    super(geometry,material)
    this.name='Survey / '+name
    this.userData.layer=name
    this.layers.set(layer)
    this.castShadow=layer===SUN_LAYER
    this.receiveShadow=!this.castShadow
    this.tiles=tiles
    this.active=[]
    this.matrixAutoUpdate=false
  }
  intersectsFrustum(frustum){
    const {active,geometry,castShadow,visibility,runs,region}=this
    const tiles=region?.enabled?region.near:this.tiles
    const sight=runs?.sight
    if(sight?.reuse(frustum,visibility,region?.revision??visibility.sites))return runs.count>0
    if(runs)runs.clear()
    const index=geometry.index
    let count=0,n=0,dirty=-1,first=null
    for(let i=0;i<tiles.length;i++){
      const tile=tiles[i]
      if(!tile.obj.visible||(castShadow&&!tile.obj.castShadow))continue
      const inFrame=sight?sight.sees(tile.box,frustum,visibility):frustum.intersectsBox(tile.box)
      if(!inFrame)continue
      // Keep the original material sort origin when a doorway or a whole
      // block leaves the index list. Coplanar trim must retain draw order.
      first??=tile
      if(visibility?.hidden(tile.box))continue
      const chunks=visibility?.enabled&&tile.chunks&&visibility.sections(tile)
      const length=chunks?chunks.length:1
      for(let j=0;j<length;j++){
        const part=chunks?chunks[j]:tile
        if(runs){runs.append(part);continue}
        if(dirty<0&&active[n]!==part)dirty=count
        if(dirty>=0){
          index.array.set(part.indices,count)
          active[n]=part
        }
        n++
        count+=part.indices.length
      }
    }
    if(runs){
      if(!runs.finish(geometry.drawRange))return false
      geometry.boundingSphere.center.copy(first.c)
      return true
    }
    active.length=n
    if(dirty>=0){
      index.clearUpdateRanges()
      index.addUpdateRange(dirty,count-dirty)
      index.needsUpdate=true
    }
    geometry.drawRange.start=0
    geometry.drawRange.count=count
    if(!n)return false
    geometry.boundingSphere.center.copy(first.c)
    return true
  }
}

// Map buffers are in the same Lambert-93 frame as the contact grid. Preserve
// the exact source positions and winding, including overlapping road decals.
// The original array views of drivable triangles stay in the contact grid.
export function assembleSurvey(scene,tiles){
  const families=new Map()
  for(const t of tiles){
    let family=families.get(t.obj.material)
    if(!family)families.set(t.obj.material,family=[])
    family.push(t)
  }
  const surfaces=[]
  for(const [material,family] of families){
    const size=family.reduce((sum,t)=>sum+t.part.g.v,0)
    const streams={
      position:new T.BufferAttribute(new Float32Array(3*size),3),
      uv:new T.BufferAttribute(new Float32Array(2*size),2),
      normal:new T.BufferAttribute(new Int8Array(4*size),4,true),
      color:new T.BufferAttribute(new Uint8Array(4*size),4,true)
    }
    let base=0
    const casters=[]
    for(const t of family){
      const {g,pos,uv,normal,color,index}=t.part
      streams.position.array.set(pos,base*3)
      streams.uv.array.set(uv,base*2)
      streams.normal.array.set(normal,base*4)
      streams.color.array.set(color,base*4)
      const indices=t.indices=new Uint32Array(index.length)
      for(let j=0;j<index.length;j++)indices[j]=index[j]+base
      base+=g.v
      if(t.obj.castShadow)casters.push(t)
      t.part=null
    }
    const label=family[0].obj.name
    const add=(members,layer)=>{
      const mesh=new SurveySurface(label,material,members,streams,layer)
      scene.add(mesh)
      surfaces.push(mesh)
    }
    add(family,STREET_LAYER)
    add(family,CAPTURE_LAYER)
    if(casters.length)add(casters,SUN_LAYER)
  }
  return surfaces
}

// A tile's distance and LOD selection is shared by all material passes
// between movements of the focus. Preserve paint order in a short list.
// Shadows have their own ordering. The river can also promote a distant
// skyline tile for a single capture, so leave that camera's vistas intact.
export class SurveyRegion {
  constructor(surfaces,combined=[]){
    const map=new Map()
    for(const mesh of surfaces){
      if(mesh.castShadow)continue
      const {tiles}=mesh
      let row=map.get(tiles)
      if(!row){
        row={tiles,near:[],enabled:false,vista:tiles.some(t=>t.layer==='vista')}
        map.set(tiles,row)
      }
      if(!row.vista||mesh.layers.isEnabled(STREET_LAYER))mesh.region=row
    }
    this.rows=Array.from(map.values())
    // Depth ranges have a different index order to favour contiguous runs.
    // Append them last, once all the colour tiles have updated their flags.
    for(const mesh of [...surfaces,...combined]){
      if(!mesh.castShadow||mesh.tiles.length<8)continue
      mesh.region={tiles:mesh.tiles,near:[],enabled:false,depth:true}
      this.rows.push(mesh.region)
    }
  }
  update(eye,factor){
    for(const row of this.rows){
      if(row.depth){
        const {tiles,near}=row
        let n=0
        for(let i=0;i<tiles.length;i++){
          const tile=tiles[i],obj=tile.obj
          // The high/detail switch of individual landmarks can change
          // between region updates. Keep their live test at draw time.
          if(obj.dynamic||obj.visible&&obj.castShadow)near[n++]=tile
        }
        near.length=n
      }else batchVisibility(row.tiles,eye,factor,row.near)
      row.enabled=true
      row.revision=(row.revision??0)+1
    }
  }
}

function batchVisibility(batch,eye,factor,near){
  let count=0
  for(let i=0;i<batch.length;i++){
    const b=batch[i]
    const dx=eye.x-b.c.x,dz=eye.z-b.c.z,dd=dx*dx+dz*dz
    const radius=b.d*factor+b.r
    if(b.bounds){
      const [x0,z0,x1,z1]=b.bounds
      const x=Math.max(0,x0-eye.x,eye.x-x1),z=Math.max(0,z0-eye.z,eye.z-z1)
      const close=x*x+z*z<(b.transition*factor)**2
      b.obj.visible=dd<radius*radius&&(b.layer==='vista'?!close:close)
    }else b.obj.visible=dd<radius*radius
    if(b.obj.visible)near[count++]=b
    if(b.layer==='house'||b.layer==='street')b.obj.castShadow=dd<(115+b.r)**2
  }
  near.length=count
}
