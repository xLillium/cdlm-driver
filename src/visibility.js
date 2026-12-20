import {Vector3,Box3,Frustum,Matrix4,DoubleSide,BackSide} from 'three'
import {surveySteps} from './survey-steps.js'
import {STREET_LAYER} from './survey.js'

const cell=48, radius=40, limit=9, travel=.46, lift=.17
const key=(x,z)=>Math.floor(x/cell)*65536+Math.floor(z/cell)
const margin=.065, turn=.015

// Find pairs of opaque triangles sharing a diagonal. Deriving coverage
// directly from the mesh keeps archways, balconies and recesses open.
export function rectangles(position,indices,transform,side,emit){
  const count=position.count,coords=position.array
  if(position.isInterleavedBufferAttribute||position.itemSize!==3)return
  if(transform){
    const e=transform.elements
    // A tilted column is not an upright occluder. Mirrored nodes would
    // also invert the front side without changing the triangle order.
    if(Math.hypot(e[1],e[4],e[6],e[9])>.000001||e[5]<=0||transform.determinant()<=0)return
  }
  const pairs=new Map()
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),normal=new Vector3()
  for(let i=0;i<indices.length;i+=3){
    const i0=indices[i],i1=indices[i+1],i2=indices[i+2]
    const y0=coords[i0*3+1],y1=coords[i1*3+1],y2=coords[i2*3+1]
    if(Math.max(y0,y1,y2)-Math.min(y0,y1,y2)<2)continue
    // Ordinary houses have a level base but often a pitched eave.
    // Inscribe a rectangle within the intersection of both vertical ends.
    let l,r,d
    if(coords[i0*3]===coords[i1*3]&&coords[i0*3+2]===coords[i1*3+2]){
      l=i2;r=i0;d=i1
    }else if(coords[i0*3]===coords[i2*3]&&coords[i0*3+2]===coords[i2*3+2]){
      l=i1;r=i0;d=i2
    }else if(coords[i1*3]===coords[i2*3]&&coords[i1*3+2]===coords[i2*3+2]){
      l=i0;r=i1;d=i2
    }else continue
    const y=coords[l*3+1]
    if(Math.abs(y-coords[r*3+1])>Math.abs(y-coords[d*3+1])){const t=d;d=r;r=t}
    const dx=coords[l*3]-coords[d*3],dz=coords[l*3+2]-coords[d*3+2]
    if(dx*dx+dz*dz<1.6*1.6)continue
    const diagonal=Math.min(l,d)*count+Math.max(l,d)
    const previous=pairs.get(diagonal)
    if(previous===undefined){
      pairs.set(diagonal,i)
      continue
    }
    const p0=indices[previous],p1=indices[previous+1],p2=indices[previous+2]
    const pivot=p0!==l&&p0!==d?p0:p1!==l&&p1!==d?p1:p2
    if(coords[pivot*3]!==coords[l*3]||coords[pivot*3+2]!==coords[l*3+2])continue
    pairs.delete(diagonal)
    const yr=coords[r*3+1],yd=coords[d*3+1],yp=coords[pivot*3+1]
    if((yp-y)*(yd-yr)<=0)continue
    const lo=Math.max(Math.min(y,yp),Math.min(yr,yd))
    const hi=Math.min(Math.max(y,yp),Math.max(yr,yd))
    if(hi-lo<2)continue
    a.set(coords[l*3],lo,coords[l*3+2])
    b.set(coords[d*3],hi,coords[d*3+2])
    if(transform){
      a.applyMatrix4(transform);b.applyMatrix4(transform)
    }
    let facing=0
    if(side!==DoubleSide){
      const winding=(j,k,m)=>{
        const x=coords[k*3]-coords[j*3],y=coords[k*3+1]-coords[j*3+1]
        const z=coords[k*3+2]-coords[j*3+2]
        const u=coords[m*3]-coords[j*3],v=coords[m*3+1]-coords[j*3+1]
        const w=coords[m*3+2]-coords[j*3+2]
        normal.set(y*w-z*v,0,x*v-y*u)
        if(transform)normal.transformDirection(transform)
        return Math.sign(normal.dot(c.set(a.z-b.z,0,b.x-a.x)))
      }
      facing=winding(i0,i1,i2)
      if(!facing||facing!==winding(p0,p1,p2))continue
      if(side===BackSide)facing=-facing
    }
    emit(a,b,facing)
  }
}

// Five half spaces enclose the region fully concealed by a wall. A box
// is rejected only when its nearest support point lies inside every plane.
// All planes are inset slightly to protect edge pixels and depth precision.
export class WallCone {
  planes=new Float64Array(20)
  set(w,eye,travel=0,lift=0){
    const dx=w.x-eye.x,dz=w.z-eye.z
    const {u,v}=w
    const distance=dz*u-dx*v
    if(distance*w.facing>=0&&w.facing!==0)return false
    const sign=Math.sign(distance),d=Math.abs(distance)
    if(d<travel+.32)return false
    this.owner=w.owner
    const nx=-v*sign,nz=u*sign
    // Pick the tightest slope for every eye in the reuse region. This
    // encloses horizontal movement in a square aligned with this wall.
    // The camera may rotate freely while inside the region.
    const steep=s=>s/(s>0?d-travel:d+travel)
    const shallow=s=>s/(s>0?d+travel:d-travel)
    const x=dx*u+dz*v
    const l=steep(x+margin+travel),r=shallow(x+w.length-margin-travel)
    const lo=steep(w.lo+margin-eye.y+lift),hi=shallow(w.hi-margin-eye.y-lift)
    this.plane(0,nx,0,nz,w,.04)
    this.plane(4,u-l*nx,0,v-l*nz,w,margin)
    this.plane(8,r*nx-u,0,r*nz-v,w,margin-w.length)
    this.plane(12,-lo*nx,1,-lo*nz,w,w.lo+margin)
    this.plane(16,hi*nx,-1,hi*nz,w,margin-w.hi)
    return true
  }
  plane(i,nx,ny,nz,p,offset){
    const a=this.planes
    a[i]=nx;a[i+1]=ny;a[i+2]=nz
    a[i+3]=nx*p.x+nz*p.z+offset
  }
  contains({min,max}){
    const a=this.planes
    for(let i=0;i<20;i+=4){
      const x=a[i],y=a[i+1],z=a[i+2]
      if(x*(x>=0?min.x:max.x)+y*(y>=0?min.y:max.y)+z*(z>=0?min.z:max.z)<=a[i+3])return false
    }
    return true
  }
}

export function asWall(a,b,facing,owner){
  const x=a.x,z=a.z,u=b.x-x,v=b.z-z
  const length=Math.hypot(u,v)
  const lo=Math.min(a.y,b.y),hi=Math.max(a.y,b.y)
  return {x,z,lo,hi,u:u/length,v:v/length,length,owner,facing,
    score:0,box:new Box3().setFromPoints([a,b])}
}

// The same conservative envelope used for sections also tells us when
// the parent cannot cross the edge of the image. Only the ambiguous band
// needs another exact box test until the eye leaves the envelope.
export function classifyBox(box,origin,planes){
  const {min,max}=box
  const x=Math.max(max.x-origin.x,origin.x-min.x)
  const y=Math.max(max.y-origin.y,origin.y-min.y)
  const z=Math.max(max.z-origin.z,origin.z-min.z)
  const pad=Math.sqrt(x*x+y*y+z*z)*turn+travel+lift+.002
  let inside=1
  for(let i=0;i<6;i++){
    const plane=planes[i],n=plane.normal
    const d=n.x*(n.x<0?min.x:max.x)+n.y*(n.y<0?min.y:max.y)+n.z*(n.z<0?min.z:max.z)+plane.constant
    if(d< -pad)return -1
    if(d<=pad)inside=0
  }
  return inside
}

export class StreetVisibility {
  sites=0
  enabled=true
  grid=new Map()
  count=0
  size=0
  origin=new Vector3(Infinity,Infinity,Infinity)
  revision=0
  candidates=[]
  cones=Array.from({length:limit},()=>new WallCone())
  frustum=new Frustum()
  current=new Frustum()
  eye=new Vector3()
  matrix=new Matrix4()
  constructor(stage,walls=null,yieldFrame){
    if(walls){
      this.grid=walls.grid
      this.size=walls.size
      this.occlusion=walls.occlusion
      return
    }
    this.ready=surveySteps(this.survey(stage),yieldFrame)
  }
  *survey(stage){
    // Thin triangles with interpolated log depth can cover stray horizon
    // samples at grazing angles. Keep frustum culling on that fallback,
    // but only use opaque walls as occluders with hardware depth.
    this.occlusion=!stage.renderer?.logarithmicDepthBuffer
    const read=(position,indices,material,owner,transform=null)=>{
      if(material.transparent||material.alphaTest>0||material.alphaMap||material.transmission)return
      rectangles(position,indices,transform,material.side,(a,b,facing)=>{
        const wall=asWall(a,b,facing,owner),{box}=wall
        this.size++
        const x1=Math.floor((box.min.x-radius)/cell),x2=Math.floor((box.max.x+radius)/cell)
        const z1=Math.floor((box.min.z-radius)/cell),z2=Math.floor((box.max.z+radius)/cell)
        for(let x=x1;x<=x2;x++)for(let z=z1;z<=z2;z++){
          const k=x*65536+z
          let row=this.grid.get(k)
          if(!row){row=[];this.grid.set(k,row)}
          row.push(wall)
        }
      })
    }
    const materials=new Set([stage.mats.render,stage.mats.stone,stage.mats.gables])
    for(const surface of [...stage.surfaces,...stage.architecture]){
      if(!surface.layers.isEnabled(STREET_LAYER))continue
      yield
      surface.visibility=this
      for(const tile of surface.tiles)partition(tile,surface.geometry.attributes.position)
      // Hidden reference batches in a material comparison duplicate the
      // same walls. Their visibility tests still use the real wall set.
      if(!this.occlusion||!surface.visible)continue
      if(!materials.has(surface.material)&&!surface.name.includes('Architecture'))continue
      const {geometry,tiles,material}=surface
      for(const tile of tiles)read(geometry.attributes.position,tile.indices,material,tile.obj)
    }
    if(!this.occlusion)return
    if(stage.backend==='WebGPU')for(const site of stage.landmarks){
      for(const root of [site.high,site.low])root?.traverse(o=>{
        if(o.worldBox&&o.layers.isEnabled(0)&&!o.material.positionNode)o.streetSight=this
      })
    }
    for(const {high} of stage.landmarks)high.traverse(o=>{
      if(!o.isMesh||!o.layers.isEnabled(0)||!o.visible||!o.geometry.index)return
      read(o.geometry.attributes.position,o.geometry.index.array,o.material,high,o.matrixWorld)
    })
  }
  update(camera){
    if(!this.enabled){
      this.count=0
      this.origin.x=Infinity
      return
    }
    // Do this even if all auxiliary views were skipped. The renderer
    // updates the camera later, after this list is already complete.
    camera.updateMatrixWorld()
    const eye=camera.position
    this.eye.copy(eye)
    this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const current=this.current.setFromProjectionMatrix(this.matrix,camera.coordinateSystem,camera.reversedDepth)
    const dx=this.origin.x-eye.x,dz=this.origin.z-eye.z
    if(dx*dx+dz*dz<travel*travel&&Math.abs(this.origin.y-eye.y)<lift){
      let ready=this.occluding===this.occlusion&&camera.near===this.near&&camera.far===this.far
      for(let i=0;i<6&&ready;i++){
        const a=current.planes[i],b=this.frustum.planes[i]
        if(a.normal.distanceToSquared(b.normal)>turn*turn||
          Math.abs(a.distanceToPoint(this.origin)-b.distanceToPoint(this.origin))>travel+lift)ready=false
      }
      for(let i=0;i<this.count;i++)if(!this.cones[i].owner.visible){ready=false;break}
      if(ready)return
    }
    this.origin.copy(eye)
    this.near=camera.near;this.far=camera.far
    const frustum=this.frustum.copy(current)
    this.revision++
    this.count=0
    this.candidates.length=0
    this.occluding=this.occlusion
    if(!this.occluding)return
    const walls=this.grid.get(key(eye.x,eye.z))
    if(!walls)return
    const list=this.candidates
    for(const w of walls){
      if(!w.owner.visible)continue
      const dx=w.x-eye.x,dz=w.z-eye.z
      const d=dz*w.u-dx*w.v
      if(Math.abs(d)>radius||Math.abs(d)<.32+travel||(w.facing&&w.facing*d>=0))continue
      if(!frustum.intersectsBox(w.box))continue
      const u=dx*w.u+dz*w.v
      const along=Math.max(u,-u-w.length,0)
      const dh=Math.max(w.lo-eye.y,eye.y-w.hi,0)
      const r2=d*d+along*along+dh*dh
      if(r2>radius*radius)continue
      w.score=Math.abs(d)*Math.min(w.length,22)*Math.min(w.hi-w.lo,12)/(r2*Math.sqrt(r2))
      list.push(w)
    }
    list.sort((a,b)=>b.score-a.score)
    for(let i=0;i<list.length&&this.count<limit;i++){
      if(this.cones[this.count].set(list[i],eye,travel,lift))this.count++
    }
  }
  // A camera move of e metres changes the signed plane distance by at
  // most e + |delta normal| * range. Pad each child conservatively. The
  // parent still uses the precise frustum for sorting and LOD changes.
  classify(box){
    return classifyBox(box,this.origin,this.frustum.planes)
  }
  sections(tile){
    if(tile.visibilityFrame===this.revision)return tile.sections
    tile.visibilityFrame=this.revision
    const active=tile.selection??=[]
    let count=0
    const origin=this.origin,planes=this.frustum.planes
    for(let i=0;i<tile.chunks.length;i++){
      const part=tile.chunks[i]
      if(classifyBox(part.box,origin,planes)>=0&&!this.hidden(part.box))active[count++]=part
    }
    active.length=count
    tile.sections=count===tile.chunks.length?null:active
    return tile.sections
  }
  // The driver, a mirror, a reflection and both sun cameras can all visit
  // the same mesh in one frame. Only perspective rays from the tested eye
  // share these occluders. Film jitter still leaves the four sides concurrent.
  covers(frustum){
    if(!this.enabled||!this.count||!this.current||!frustum.planes)return false
    for(let i=0;i<4;i++){
      if(Math.abs(frustum.planes[i].distanceToPoint(this.eye))>.001)return false
    }
    return true
  }
  hidden(box){
    if(!this.count)return false
    if(box.testedAt===this.revision)return box.concealed
    box.testedAt=this.revision
    for(let i=0;i<this.count;i++)if(this.cones[i].contains(box))return box.concealed=true
    return box.concealed=false
  }
}


// Preserve index order, UVs and vertex sharing. Only split a big tile where
// a run of triangles would take in another part of the street. Every piece
// retains all three vertices of a triangle, even across a block boundary.
export function partition(tile,position){
  const {indices,box,c}=tile,{min,max}=box
  if(indices.length<3*420||Math.max(max.x-min.x,max.z-min.z)<22)return
  const p=position.array,groups=[]
  // Keep the six extrema local to the inner loop. A closure over them
  // boxes the accumulator values on every triangle in large land tiles.
  let start=0
  while(start<indices.length){
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity
    let i=start
    for(;i<indices.length;i+=3){
      const a=indices[i]*3,b=indices[i+1]*3,d=indices[i+2]*3
      if(i-start>=3*156&&(
        p[a]<x1-20||p[a]>x0+20||p[a+2]<z1-20||p[a+2]>z0+20||i-start>=3*2592))break
      x0=Math.min(x0,p[a],p[b],p[d])
      x1=Math.max(x1,p[a],p[b],p[d])
      y0=Math.min(y0,p[a+1],p[b+1],p[d+1])
      y1=Math.max(y1,p[a+1],p[b+1],p[d+1])
      z0=Math.min(z0,p[a+2],p[b+2],p[d+2])
      z1=Math.max(z1,p[a+2],p[b+2],p[d+2])
    }
    const bounds=new Box3(new Vector3(x0,y0,z0),new Vector3(x1,y1,z1))
    groups.push({box:bounds,indices:indices.subarray(start,i),c})
    start=i
  }
  if(groups.length>1)tile.chunks=groups
}
