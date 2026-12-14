import * as T from 'three'
import {SUN_LAYER} from './shadows.js'

export const STREET_LAYER=2, CAPTURE_LAYER=3

// Each terrain or building tile owns a slice of the shared vertex stream.
// The main camera selects resident ranges. Shadows, auxiliary views and
// the generic fallback update just the changed tail of a packed index.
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
    const {tiles,active,geometry,castShadow,visibility,runs}=this
    if(runs)runs.clear()
    const index=geometry.index
    let count=0,n=0,dirty=-1,first=null
    for(let i=0;i<tiles.length;i++){
      const tile=tiles[i]
      if(!tile.obj.visible||(castShadow&&!tile.obj.castShadow)||!frustum.intersectsBox(tile.box))continue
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
