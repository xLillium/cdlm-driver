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

// A broad mineral wash crosses the roof proxies and the adjoining fields.
// Bake once into the existing copied colours. Matching world positions
// share the same tint across tiles, river captures and LOD boundaries.
function valleyTint({position,color},land){
  const c=color.array,p=position.array
  for(let i=0,k=0;i<p.length;i+=3,k+=4){
    const x=p[i],z=p[i+2]
    const sun=.63*Math.sin(.043*x-.021*z)+.37*Math.sin(.016*x+.057*z)
    if(land){
      c[k]=250+Math.round(4.5*sun)
      c[k+1]=252+Math.round(2.5*sun)
      c[k+2]=251-Math.round(3.5*sun)
    }else{
      c[k]=Math.round(c[k]*(1+.045*sun))
      c[k+1]=Math.round(c[k+1]*(1+.023*sun))
      c[k+2]=Math.round(c[k+2]*(1-.029*sun))
    }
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
    if(material.vertexColors&&(label==='houses / skyline'||label==='land / vista'))
      valleyTint(streams,label==='land / vista')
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
  constructor(surfaces,combined=[],rolling=false){
    const map=new Map()
    let phase=0
    for(const mesh of surfaces){
      if(mesh.castShadow)continue
      const {tiles}=mesh
      let row=map.get(tiles)
      if(!row){
        row={tiles,near:[],enabled:false,vista:tiles.some(t=>t.layer==='vista'),
          spans:surveySpans(tiles),flags:new Uint8Array(tiles.length),revision:0}
        if(rolling&&tiles.length>=64){
          row.blocks=[]
          // Stagger the first renewal so a straight drive does not need
          // to revisit the entire valley on the same simulation step.
          for(let first=0;first<tiles.length;first+=128){
            const end=Math.min(first+128,tiles.length)
            row.blocks.push({first,end,x:0,z:0,pad:0,initial:2+2*(phase++%8),
              edges:new Uint32Array(end-first),count:0})
          }
        }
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
    let shadows=false
    for(const row of this.rows){
      if(row.depth){
        if(!shadows&&row.enabled)continue
        const {tiles,near}=row
        let n=0
        for(let i=0;i<tiles.length;i++){
          const tile=tiles[i],obj=tile.obj
          // The high/detail switch of individual landmarks can change
          // between region updates. Keep their live test at draw time.
          if(obj.dynamic||obj.visible&&obj.castShadow)near[n++]=tile
        }
        near.length=n
      }else{
        const changes=batchVisibility(row,eye,factor)
        if(changes){
          row.revision++
          if(changes&2)shadows=true
        }
      }
      row.enabled=true
    }
  }
}

// Pack the immutable limits together, away from mesh data.
// Keep double precision for the exact LOD boundary on overlapping roofs.
// A negative transition is the complementary distant view of a block.
function surveySpans(tiles){
  const spans=new Float64Array(10*tiles.length)
  for(let i=0,k=0;i<tiles.length;i++,k+=10){
    const t=tiles[i]
    spans[k]=t.c.x;spans[k+1]=t.c.z
    spans[k+2]=t.d;spans[k+3]=t.r
    if(t.layer==='house'||t.layer==='street')spans[k+4]=(115+t.r)**2
    if(t.bounds){
      spans[k+5]=t.layer==='vista'?-t.transition:t.transition
      spans.set(t.bounds,k+6)
    }
  }
  return spans
}
function batchVisibility(row,eye,factor){
  const {tiles,flags,near,blocks}=row
  let changed=0
  if(blocks){
    for(let i=0;i<blocks.length;i++)changed|=scan(row,eye,factor,blocks[i])
    row.factor=factor
  }else changed=scan(row,eye,factor,null)
  if(changed){
    let n=0
    for(let i=0;i<tiles.length;i++)if(flags[i]&1)near[n++]=tiles[i]
    near.length=n
  }
  return changed
}

// Distance to a point or rectangle can change by at most the distance
// travelled. Inside this disk only tiles near a threshold need the exact
// tests. Apply the same strict comparisons on both paths, including the
// complementary skyline and the independent shadow boundary.
function scan(row,eye,factor,block){
  const {tiles,spans:a,flags}=row
  let first=0,end=tiles.length,pad=0,edges=null,changed=0
  if(block){
    const dx=eye.x-block.x,dz=eye.z-block.z
    if(row.enabled&&row.factor===factor&&dx*dx+dz*dz<block.pad*block.pad){
      edges=block.edges
      end=block.count
    }else{
      block.x=eye.x;block.z=eye.z
      block.pad=row.factor===factor&&dx*dx+dz*dz<32*32?16:block.initial
      pad=block.pad+.00001
      first=block.first;end=block.end
      block.count=0
    }
  }
  for(let j=first;j<end;j++){
    const i=edges?edges[j]:j,k=10*i
    const dx=eye.x-a[k],dz=eye.z-a[k+1],dd=dx*dx+dz*dz
    const radius=a[k+2]*factor+a[k+3]
    let visible=dd<radius*radius,edge=false
    const transition=a[k+5]
    if(visible&&transition){
      const x=Math.max(0,a[k+6]-eye.x,eye.x-a[k+8])
      const z=Math.max(0,a[k+7]-eye.z,eye.z-a[k+9])
      const d=x*x+z*z
      const close=d<(transition*factor)**2
      visible=transition<0?!close:close
      if(pad)edge=Math.abs(Math.sqrt(d)-Math.abs(transition*factor))<=pad
    }
    if(pad){
      const distance=Math.sqrt(dd)
      if(edge||Math.abs(distance-Math.abs(radius))<=pad||
         a[k+4]&&Math.abs(distance-Math.sqrt(a[k+4]))<=pad)
        block.edges[block.count++]=i
    }
    const cast=dd<a[k+4]
    const value=(visible?1:0)|(cast?2:0)
    if(row.enabled&&flags[i]===value)continue
    flags[i]=value
    const obj=tiles[i].obj
    const casting=obj.visible&&obj.castShadow
    obj.visible=visible
    if(a[k+4])obj.castShadow=cast
    changed|=1
    if(!block||casting!==(obj.visible&&obj.castShadow))changed|=2
  }
  return changed
}
