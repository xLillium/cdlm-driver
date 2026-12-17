import * as T from 'three/webgpu'
import {SurveySurface,STREET_LAYER,CAPTURE_LAYER} from './survey.js'
import {Fn,attribute,cameraPosition,positionGeometry,uniform,vec2,vec3,smoothstep,dot,
  screenCoordinate,interleavedGradientNoise,renderGroup} from 'three/tsl'
import {octahedralImpostor} from './impostor-craft.js'

// Upright fallback for the original WebGL atlas.
function across(root){
  const basis=cameraPosition.xz.sub(root)
  return vec2(basis.y,basis.x.negate()).div(dot(basis,basis).max(.001).sqrt())
}

// Coverage of the LOD is independent of the target's sample count. Shift
// the sequence per root so overlapping crowns never punch matching holes.
// Only the actual leaf cutout uses alpha-to-coverage on multisampled views.
function fadeSamples(mat,coverage,root,branches=false){
  const phase=dot(root,vec2(.7548777,.5698403)).fract().toVarying()
  const pixel=screenCoordinate.xy
  const jitter=interleavedGradientNoise(pixel.yx.mul(.5).floor()).mul(.46)
  const noise=interleavedGradientNoise(pixel).add(jitter).add(phase).fract()
  let amount=coverage.toVarying()
  if(branches){
    // Break up a handoff by branch depth. Most of the overlap then has
    // solid leaves, with stochastic coverage only along the moving fringe.
    const offset=dot(positionGeometry,vec3(.317,.241,.439)).fract().toVarying().mul(.79)
    amount=smoothstep(offset,offset.add(.21),amount)
  }
  mat.maskNode=mat.maskShadowNode=noise.lessThan(amount)
}

// Pack the geographic root and incoming/outgoing distances in one instance
// attribute. Fill the next silhouette completely before thinning the old
// one. Keep the last four metres for the district refresh.
export const FADE=6, MARGIN=4
const plant=attribute('plantRange','vec4')

// Tall coppice is clipped at 4.2 m in the inventory. Restore an uneven
// crown line, keeping the narrow outer shoots below the broad stools.
export function brushHeight(x,z,h,r){
  const mature=Math.min(1,Math.max(0,(h-2.6)/1.4))
  const spread=Math.min(1,r/2.5)
  const growth=Math.sin(x*.67+z*.31)*.127+Math.cos(x*2.71-z*1.17)*.095
  return h*(1+mature*(growth-.43*(1-spread)))
}

// Both nursery tiers and their projections share these exact survey values.
export function treeForm(row,id,tree,out={}){
  const x=row[0],z=row[1],w=row[4]/tree.r
  out.x=x;out.z=z;out.base=row[2]-.02;out.yaw=id*2.399963;out.w=w;out.sy=row[3]/tree.h
  out.depth=w*(.94+.08*Math.cos(x*16.36+z))
  out.shade=.771+.16*Math.sin(x*13.13+z*28.69)
  out.warmth=.063*Math.sin(x*1.35-z*.822+id)
  return out
}

// Far crowns have a fixed geographic anchor. The street and auxiliary
// cameras select their own index runs from the same immutable streams.
const CHUNK=240
export function crownTiles(stage,trees,map,palette,atlas){
  const groups=new Map(),sample=[]
  for(let i=0;i<trees.length;i++){
    const [x,z]=trees.at(i,sample),key=Math.floor(x/CHUNK)+Math.floor(z/CHUNK)*128
    let ids=groups.get(key)
    if(!ids)groups.set(key,ids=[])
    ids.push(i)
  }
  const viewer=uniform(new T.Vector2()),start=uniform(120),end=uniform(1590)
  const lit=stage.backend==='WebGPU'
  if(lit)for(const u of [viewer,start,end])u.setGroup(renderGroup)
  const dist=positionGeometry.xz.sub(viewer).length()
  const horizon=smoothstep(end.sub(215),end,dist).oneMinus()
  // Finish the handoff before the next 3.96 m instance refresh. With
  // start=0 the river and mirror always see the complete near silhouette.
  const coverage=smoothstep(start.sub(MARGIN+FADE*2),start.sub(MARGIN+FADE),dist).mul(horizon)
  const mat=lit?octahedralImpostor(stage,atlas,coverage.greaterThan(0)):
    new T.MeshBasicNodeMaterial({map,vertexColors:true,alphaTest:.315,alphaToCoverage:true,side:T.DoubleSide})
  mat.name='Bois · lisières et coteaux'
  if(lit)fadeSamples(mat,coverage,positionGeometry.xz)
  else mat.positionNode=Fn(()=>{
    const p=positionGeometry
    const active=smoothstep(start.sub(14),start,dist).mul(horizon)
    const lane=attribute('lateral','float')
    const off=across(p.xz).mul(lane).mul(active)
    return p.add(vec3(off.x,0,off.y))
  })()
  const items=[],count=trees.length
  const p=new Float32Array(12*count)
  const side=lit?null:new Float32Array(4*count),uv=lit?null:new Float32Array(8*count)
  const colors=new Uint8Array(16*count)
  const axis=lit?new Float32Array(16*count):null,size=lit?new Float32Array(16*count):null
  const point=new T.Vector3()
  let offset=0
  for(const ids of groups.values()){
    const indices=new Uint32Array(6*ids.length)
    const box=new T.Box3()
    for(let j=0;j<ids.length;j++){
      const id=ids[j],row=trees.at(id,sample),[x,z,y,h,r,kind]=row
      const i=offset+j
      const style=kind===5?3:kind
      const [a,b,c]=palette[style]
      if(lit){
        const species=atlas.species[style]
        const {base,yaw,w,sy,depth,shade,warmth}=treeForm(row,id,species)
        const cos=Math.cos(yaw),sin=Math.sin(yaw),amt=shade*255
        const span=species.bounds.y*Math.max(w,depth)+.65
        const red=a*amt*(1+warmth),green=b*amt,blue=Math.min(255,c*amt*(1-warmth))
        for(let v=0;v<4;v++){
          const j=i*4+v,k=4*j
          p[3*j]=x;p[3*j+1]=base;p[3*j+2]=z
          axis[k]=v===0||v===3?-1:1;axis[k+1]=v<2?-1:1;axis[k+2]=cos;axis[k+3]=sin
          size[k]=w;size[k+1]=sy;size[k+2]=depth;size[k+3]=style
          colors[k]=red;colors[k+1]=green;colors[k+2]=blue;colors[k+3]=255
        }
        box.expandByPoint(point.set(x-span,base-.5,z-span))
        box.expandByPoint(point.set(x+span,y+h+.65,z+span))
      }else{
        const u=(style%4)*.25,v=style>=4?0:.5
        const base=y-.05,top=y+h,span=r*(style===4?1.18:1.04)
        p.set([x,base,z, x,base,z, x,top,z, x,top,z],12*i)
        side.set([-span,span,span,-span],4*i)
        const u0=u+.0018,u1=u+.2482,v0=v+.0018,v1=v+.4982
        uv.set((id&1)?[u1,v0,u0,v0,u0,v1,u1,v1]:[u0,v0,u1,v0,u1,v1,u0,v1],8*i)
        const amt=(.68+.255*Math.sin(13.13*x+z*28.69))*238,d=.391*amt
        colors.set([d*a,d*b,d*c,255,d*a,d*b,d*c,255,amt*a,amt*b,amt*c,255,amt*a,amt*b,amt*c,255],16*i)
        box.expandByPoint(point.set(x-span,base,z-span))
        box.expandByPoint(point.set(x+span,top,z+span))
      }
      const k=i*4
      indices.set([k,k+1,k+2,k,k+2,k+3],6*j)
    }
    offset+=ids.length
    const sphere=box.getBoundingSphere(new T.Sphere())
    items.push({indices,box,c:sphere.center,r:sphere.radius,obj:{visible:false}})
  }
  const streams={
    position:new T.BufferAttribute(p,3),
    color:new T.BufferAttribute(colors,4,true)
  }
  if(lit){
    streams.treeAxis=new T.BufferAttribute(axis,4)
    streams.treeSize=new T.BufferAttribute(size,4)
  }else{
    streams.lateral=new T.BufferAttribute(side,1)
    streams.uv=new T.BufferAttribute(uv,2)
  }
  for(const layer of [STREET_LAYER,CAPTURE_LAYER]){
    const mesh=new SurveySurface('Canopée · vallée de la Loire',mat,items,streams,layer)
    mesh.receiveShadow=false
    // Let the town, near crowns and brush fill depth before the ridge.
    // The river contact film is the next opaque pass, at order 1.
    if(lit)mesh.renderOrder=.5
    stage.survey.add(mesh)
  }
  const sortedAt=new T.Vector3(Infinity,Infinity,Infinity)
  const update=(focus,limit,far)=>{
    viewer.value.set(focus.x,focus.z);start.value=limit;end.value=far
    if(!lit){
      const night=1-stage.hour*.913,rain=1-stage.rain*.43
      mat.color.setRGB(.628+.135*stage.dusk,.601-.11*stage.dusk,.611-.186*stage.dusk).multiplyScalar(night*rain)
    }
    // The survey archive is ordered north to south. On the bridge that
    // draws the entire ridge before a single riverside crown. Reorder
    // only the references, retaining the immutable GPU index ranges.
    const sort=lit&&sortedAt.distanceToSquared(focus)>(CHUNK*.35)**2
    for(const tile of items){
      const d=tile.c.distanceToSquared(focus)
      tile.obj.visible=d<(far+tile.r)**2
      if(sort)tile.distance=d
    }
    if(sort){
      sortedAt.copy(focus)
      items.sort((a,b)=>a.distance-b.distance)
    }
  }
  update.near=start
  if(lit){
    const distance=plant.xy.sub(viewer).length()
    const enter=smoothstep(plant.z,plant.z.add(FADE),distance)
    const exit=smoothstep(plant.w.sub(FADE),plant.w,distance)
    update.fadeDetail=(mat,branches)=>fadeSamples(mat,enter.mul(exit.oneMinus()),plant.xy,branches)
  }
  return update
}

export function sprays(style,grass){
  const pos=[],coords=[],color=[],index=[],norm=[]
  const x=grass?.5*(style%2):.25*((style+5)%4),y=grass&&style<2?.5:0
  const views=grass?3:2
  for(let i=0;i<views;i++){
    const a=i*Math.PI/views+.06
    const span=grass?.88:1.06,side=grass?.303:.091
    const u=span*Math.cos(a),v=span*Math.sin(a),s=Math.sin(a)*side,t=-Math.cos(a)*side
    pos.push(-u,-.084,-v,u,-.084,v,u+s,1,v+t,-u+s,1,-v+t)
    const right=x+(grass?.497:.247)
    coords.push(x+.003,y+.003,right,y+.003,right,y+.497,x+.003,y+.497)
    for(const k of [.33,.33,.978,.978]){color.push(k,k,k);norm.push(0,1,0)}
    const n=i*4;index.push(n,n+1,n+2,n,n+2,n+3)
  }
  const g=new T.BufferGeometry()
  const attr=(name,data,dim=3)=>g.setAttribute(name,new T.Float32BufferAttribute(data,dim))
  attr('position',pos);attr('uv',coords,2);attr('color',color);attr('normal',norm)
  g.setIndex(index)
  return g
}

// Packed rows are sorted by a 40 m cell in the exporter. Keep interval pairs
// for each occupied cell instead of making a JS object for every grass clump.
export class GroundLayer {
  constructor(buffer,extent){
    this.raw=new Uint16Array(buffer)
    this.west=extent[0];this.north=extent[1]
    this.cells=new Map()
    let last=null,row
    const a=this.raw
    for(let i=0;i<a.length;i+=6){
      const key=Math.floor((a[i]*.1+this.west)/40)+Math.floor((a[i+2]*.1+this.north)/40)*512
      if(key!==last){
        const ranges=this.cells.get(key)
        row=[i,i+6];last=key
        if(ranges)ranges.push(row)
        else this.cells.set(key,[row])
      }else row[1]=i+6
    }
    // Scan near cells first to keep closest plants when a cell is saturated.
    this.order=[]
    for(let j=-7;j<=7;j++)for(let i=-7;i<=7;i++)this.order.push([i,j,i*i+j*j])
    this.order.sort((a,b)=>a[2]-b[2])
  }
  // Split only the occupied ranges, once at load. Preserve the instance
  // IDs of the other shoots, including their colour and rotation seeds.
  clearPatch(eye,range,occupied){
    const remove=[]
    this.visit(eye,range,(x,y,z,h,r,style,b,d,id)=>{
      if(occupied(x,z))remove.push([Math.floor(x/40)+512*Math.floor(z/40),id])
    })
    for(const [key,id] of remove){
      const ranges=this.cells.get(key)
      const i=ranges.findIndex(([a,b])=>a<=id&&id<b)
      const [a,b]=ranges[i],pieces=[]
      if(a<id)pieces.push([a,id])
      if(id+6<b)pieces.push([id+6,b])
      ranges.splice(i,1,...pieces)
    }
  }
  visit(eye,range,fn){
    const limit=range*range,rad=(range/40+1.414)**2
    const u=Math.floor(eye.x/40),v=Math.floor(eye.z/40),raw=this.raw
    for(const [i,j,l] of this.order){
      if(l>rad)break
      const list=this.cells.get(u+i+512*(v+j))
      if(!list)continue
      for(const [start,end] of list)for(let k=start;k<end;k+=6){
        const x=raw[k]*.1+this.west,z=raw[k+2]*.1+this.north
        const squared=(x-eye.x)**2+(z-eye.z)**2
        if(squared>=limit)continue
        const bits=raw[k+5]
        fn(x,raw[k+1]*.01,z,raw[k+3]*.01,raw[k+4]*.01,bits>>8,(bits&255)/196,squared,k)
      }
    }
  }
}
