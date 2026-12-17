import * as T from 'three/webgpu'

// Only rebuild instance buffers when the viewer has crossed the margin.
// Sort front to back so a saturated detail budget falls back to the next
// model at the far end of the range, never in front of the car.
export class District {
  constructor(stage,range=260,spacing=50){
    this.stage=stage;this.range=range;this.spacing=spacing
    this.groups=[]
    this.cells=new Map();this.meshes=[]
    this.origin=new T.Vector3(Infinity,Infinity,Infinity)
    this.candidates=[];this.visible=0
  }
  batch(geometry,material,capacity,shadow=true,receive=true,tint=true){
    const m=new T.InstancedMesh(geometry,material,capacity)
    m.name='Langeais · '+(geometry.name||material.name||'District')
    m.castShadow=shadow;m.receiveShadow=receive
    m.matrixAutoUpdate=false;m.frustumCulled=false
    if(tint)m.setColorAt(0,new T.Color())
    m.count=0;m.visible=false
    this.stage.scene.add(m)
    this.meshes.push(m)
    return m
  }
  define(tiers){
    // Each tier shares an instance transform across its constituent meshes.
    this.groups.push(tiers.map(([radius,...meshes])=>({limit:radius*radius,meshes})))
    return this.groups.length-1
  }
  add(group,matrix,color=null,source=null){
    const x=matrix.elements[12],z=matrix.elements[14]
    const key=Math.floor(x/this.spacing)+Math.floor(z/this.spacing)*65536
    let cell=this.cells.get(key)
    if(!cell)this.cells.set(key,cell=[])
    cell.push({x,z,group,matrix:matrix.clone(),color:color?.clone(),source,d:0})
  }
  update(focus,scale,force=false){
    if(scale==null)scale=this.stage.quality==='performance'?.65:this.stage.quality==='ultra'?1.26:1
    if(!force&&this.previousScale===scale&&this.origin.distanceToSquared(focus)<19)return false
    this.previousScale=scale;this.origin.copy(focus)
    const {x,z}=focus
    const radius=this.range*scale
    const span=Math.ceil(radius/this.spacing),max=radius*radius
    const xmin=Math.floor(x/this.spacing),zmin=Math.floor(z/this.spacing)
    for(const m of this.meshes)m.count=0
    const candidates=this.candidates
    let used=0
    for(let i=-span;i<=span;i++)for(let j=-span;j<=span;j++){
      const rows=this.cells.get(xmin+j+(zmin+i)*65536)
      if(!rows)continue
      for(const row of rows){
        row.d=(x-row.x)**2+(z-row.z)**2
        if(row.d<max)candidates[used++]=row
      }
    }
    candidates.length=used
    candidates.sort(byDistance)
    this.visible=0
    const s=scale*scale
    for(const row of candidates){
      for(const {limit,meshes} of this.groups[row.group]){
        if(row.d>limit*s||full(meshes))continue
        for(const m of meshes){
          m.setMatrixAt(m.count,row.matrix)
          if(m.instanceColor&&row.color)m.setColorAt(m.count,row.color)
          m.count++
        }
        this.visible++
        break
      }
    }
    for(const m of this.meshes){
      m.visible=!!m.count
      if(!m.visible)continue
      for(const data of [m.instanceMatrix,m.instanceColor]){
        if(!data)continue
        data.clearUpdateRanges()
        data.addUpdateRange(0,m.count*data.itemSize)
        data.needsUpdate=true
      }
    }
    return true
  }
}

const byDistance=(a,b)=>a.d-b.d
function full(meshes){
  for(let i=0;i<meshes.length;i++)if(meshes[i].count>=meshes[i].instanceMatrix.count)return true
  return false
}
