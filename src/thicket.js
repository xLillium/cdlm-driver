import * as T from 'three/webgpu'
import {SurveySurface,STREET_LAYER,CAPTURE_LAYER} from './survey.js'
import {Fn,attribute,cameraPosition,positionGeometry,uniform,vec2,vec3,smoothstep,dot,
  positionLocal,screenCoordinate,interleavedGradientNoise,renderGroup} from 'three/tsl'
import {canopyImpostor} from './foliage-shading.js'

// Only the horizontal axis turns toward the current camera, including
// the cockpit mirror and river reflection.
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
export function brushImpostor(stage,map){
  const root=plant.xy,right=across(root)
  const mat=canopyImpostor(stage,map,right,true)
  mat.positionNode=Fn(()=>{
    const span=positionLocal.xz.sub(root).length()
    const p=root.add(right.mul(span).mul(attribute('crownCoord','vec2').x))
    return vec3(p.x,positionLocal.y,p.y)
  })()
  return mat
}

// Far crowns have a fixed geographic anchor. The street and auxiliary
// cameras select their own index runs from the same immutable streams.
const CHUNK=240
export function crownTiles(stage,trees,map,palette){
  const groups=new Map()
  for(let i=0;i<trees.length;i++){
    const [x,z]=trees[i],key=Math.floor(x/CHUNK)+Math.floor(z/CHUNK)*128
    let ids=groups.get(key)
    if(!ids)groups.set(key,ids=[])
    ids.push(i)
  }
  const viewer=uniform(new T.Vector2()),start=uniform(120),end=uniform(1590)
  const lit=stage.backend==='WebGPU'
  if(lit)for(const u of [viewer,start,end])u.setGroup(renderGroup)
  const right=across(positionGeometry.xz)
  const mat=lit?canopyImpostor(stage,map,right):
    new T.MeshBasicNodeMaterial({map,vertexColors:true,alphaTest:.315,alphaToCoverage:true,side:T.DoubleSide})
  mat.name='Bois · lisières et coteaux'
  const dist=positionGeometry.xz.sub(viewer).length()
  const horizon=smoothstep(end.sub(215),end,dist).oneMinus()
  // Finish the handoff before the next 3.96 m instance refresh. With
  // start=0 the river and mirror always see the complete near silhouette.
  const coverage=smoothstep(start.sub(MARGIN+FADE*2),start.sub(MARGIN+FADE),dist).mul(horizon)
  if(lit)fadeSamples(mat,coverage,positionGeometry.xz)
  mat.positionNode=Fn(()=>{
    const p=positionGeometry
    // Cull wholly inactive quads in the vertex stage without squeezing
    // any visible crown. Keep the existing fallback path separate.
    const active=lit?coverage.greaterThan(0).select(1,0):smoothstep(start.sub(14),start,dist).mul(horizon)
    const lane=attribute('lateral','float')
    const off=right.mul(lane).mul(active)
    return p.add(vec3(off.x,0,off.y))
  })()
  const items=[],count=trees.length
  const p=new Float32Array(12*count),side=new Float32Array(4*count),uv=new Float32Array(8*count)
  const colors=new Uint8Array(16*count)
  const coords=lit?new Int8Array(8*count):null
  const point=new T.Vector3()
  let offset=0
  for(const ids of groups.values()){
    const indices=new Uint32Array(6*ids.length)
    const box=new T.Box3()
    for(let j=0;j<ids.length;j++){
      const id=ids[j],[x,z,y,h,r,kind]=trees[id]
      const i=offset+j
      const style=kind===5?3:kind
      const u=(style%4)*.25,v=style>=4?0:.5
      const tone=Math.sin(13.13*x+z*28.69)
      const [a,b,c]=palette[style]
      const base=y-.05,top=y+h,span=r*(style===4?1.18:1.04)
      p.set([x,base,z, x,base,z, x,top,z, x,top,z],12*i)
      side.set([-span,span,span,-span],4*i)
      coords?.set([-127,-127,127,-127,127,127,-127,127],8*i)
      const u0=u+.0018,u1=u+.2482,v0=v+.0018,v1=v+.4982
      uv.set((id&1)?[u1,v0,u0,v0,u0,v1,u1,v1]:[u0,v0,u1,v0,u1,v1,u0,v1],8*i)
      const amt=lit?255*(.771+.16*tone):(.68+.255*tone)*238
      const d=(lit ? .68 : .391)*amt
      colors.set([d*a,d*b,d*c,255,d*a,d*b,d*c,255,amt*a,amt*b,amt*c,255,amt*a,amt*b,amt*c,255],16*i)
      box.expandByPoint(point.set(x-span,base,z-span))
      box.expandByPoint(point.set(x+span,top,z+span))
      const k=i*4
      indices.set([k,k+1,k+2,k,k+2,k+3],6*j)
    }
    offset+=ids.length
    const sphere=box.getBoundingSphere(new T.Sphere())
    items.push({indices,box,c:sphere.center,r:sphere.radius,obj:{visible:false}})
  }
  const streams={
    position:new T.BufferAttribute(p,3),
    lateral:new T.BufferAttribute(side,1),
    uv:new T.BufferAttribute(uv,2),
    color:new T.BufferAttribute(colors,4,true)
  }
  if(lit)streams.crownCoord=new T.BufferAttribute(coords,2,true)
  for(const layer of [STREET_LAYER,CAPTURE_LAYER]){
    const mesh=new SurveySurface('Canopée · vallée de la Loire',mat,items,streams,layer)
    mesh.receiveShadow=false
    stage.survey.add(mesh)
  }
  const update=(focus,limit,far)=>{
    viewer.value.set(focus.x,focus.z);start.value=limit;end.value=far
    if(!lit){
      const night=1-stage.hour*.913,rain=1-stage.rain*.43
      mat.color.setRGB(.628+.135*stage.dusk,.601-.11*stage.dusk,.611-.186*stage.dusk).multiplyScalar(night*rain)
    }
    for(const tile of items){
      tile.obj.visible=tile.c.distanceToSquared(focus)<(far+tile.r)**2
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

export function sprays(style,grass,lit=false){
  const pos=[],coords=[],color=[],index=[],norm=[],quad=[]
  const x=grass?.5*(style%2):.25*((style+5)%4),y=grass&&style<2?.5:0
  const views=grass?3:lit?1:2
  for(let i=0;i<views;i++){
    const a=i*Math.PI/views+.06
    const span=grass?.88:1.06,side=grass?.303:lit?0:.091
    const u=span*Math.cos(a),v=span*Math.sin(a),s=Math.sin(a)*side,t=-Math.cos(a)*side
    pos.push(-u,-.084,-v,u,-.084,v,u+s,1,v+t,-u+s,1,-v+t)
    const right=x+(grass?.497:.247)
    coords.push(x+.003,y+.003,right,y+.003,right,y+.497,x+.003,y+.497)
    const soil=lit&&!grass ? .78 : .33
    for(const k of [soil,soil,.978,.978]){color.push(k,k,k);norm.push(0,1,0)}
    if(lit&&!grass)quad.push(-1,-1,1,-1,1,1,-1,1)
    const n=i*4;index.push(n,n+1,n+2,n,n+2,n+3)
  }
  const g=new T.BufferGeometry()
  const attr=(name,data,dim=3)=>g.setAttribute(name,new T.Float32BufferAttribute(data,dim))
  attr('position',pos);attr('uv',coords,2);attr('color',color);attr('normal',norm)
  if(quad.length){
    attr('crownCoord',quad,2)
    // Conservative bounds for all view-facing rotations.
    g.boundingBox=new T.Box3(new T.Vector3(-1.06,-.084,-1.06),new T.Vector3(1.06,1,1.06))
  }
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
