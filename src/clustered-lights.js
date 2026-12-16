import {Matrix4,Vector2,StorageBufferAttribute,Group,Mesh,MeshBasicNodeMaterial} from 'three/webgpu'
import {Fn,If,Loop,Break,storage,uniform,renderGroup,wgslFn,instanceIndex,positionView,positionWorld,
  cameraPosition,cameraWorldMatrix,cameraProjectionMatrix,normalWorld,roughness,diffuseContribution,specularColorBlended,
  clearcoat,clearcoatNormalView,clearcoatRoughness,vec2,vec3,vec4,uint,float,dot,mix,smoothstep,fwidth} from 'three/tsl'
import {spectrum} from './practical-survey.js'
import {appendShadows,sectors,chassisHalfHeight} from './practical-shadows.js'
import {ltcFrame,rectangle,punctual} from './ltc-lights.js'
import {STREET_LAYER} from './survey.js'

// 3 slices per octave to 128 m. Zero to the end of slice 0 is one
// continuous near cell, including the close-focus photographic camera.
const nx=16,ny=9,nz=21,tiles=nx*ny
export const active=(night,dusk)=>night>.0001||dusk>.0001
export function clusterIndex(x,y,depth){
  const cell=(x,n)=>Math.max(0,Math.min(n-1,Math.floor((x*.5+.5)*n)))
  return cell(x,nx)+cell(y,ny)*nx+Math.min(nz-1,Math.floor(Math.log2(Math.max(1,depth))*3))*tiles
}

const bounds=wgslFn(`
fn clusterBounds(id:u32,focal:vec2f)->mat3x3f{
  let tile=vec2f(f32(id%${nx}u),f32(id/${nx}u%${ny}u));
  let scale=2./vec2f(${nx},${ny});
  let lo=(tile*scale-1.)/focal;
  let hi=((tile+1.)*scale-1.)/focal;
  let slice=f32(id/${tiles}u);
  let z0=select(exp2(slice/3.),0.,slice==0.);
  let z1=exp2((slice+1.)/3.);
  let a=vec3f(min(lo*z0,lo*z1),-z1);
  let b=vec3f(max(hi*z0,hi*z1),-z0);
  return mat3x3f(a,b,(b-a)*.5);
}`)

// Every cluster owns a disjoint list sized for the complete survey. No
// atomics, overflow fallback or nondeterministic light order. Reject the
// back half of a panel's bounding sphere before the fragment workload.
function culling(buffer,offset,count,view,focal){
  const records=storage(buffer,'vec4',buffer.count)
  return Fn(()=>{
    const cell=instanceIndex
    const box=bounds(cell,focal).toVar()
    const lo=box[0],hi=box[1],size=box[2]
    const head=cell.mul(count+1).add(offset),total=uint(0).toVar()
    const areas=uint(0).toVar()
    Loop({start:uint(0),end:uint(count),type:'uint',condition:'<'},({i})=>{
      const id=i.mul(4)
      const light=records.element(id).toVar()
      const p=view.mul(vec4(light.xyz,1)).xyz
      const gap=p.sub(p.clamp(lo,hi))
      If(dot(gap,gap).lessThanEqual(light.w.pow2()),()=>{
        const axis=records.element(id.add(1)).toVar()
        const n=view.mul(vec4(axis.xyz,0)).xyz
        const reach=dot(n,lo.add(size).sub(p)).add(dot(n.abs(),size))
        // The cone lies inside the forward half-space too. Use the
        // closest possible distance for a conservative cone-plane test.
        If(reach.greaterThan(axis.w.negate().max(0).mul(gap.length())).or(axis.w.equal(0)),()=>{
          // One vector fetch suffices for the fragment's sphere test.
          // Reserve 64 metres per index. At this survey's size the
          // fractional range retains sub-two-millimetre precision.
          records.element(head.add(1).add(total)).assign(vec4(light.xyz,float(i).mul(64).add(light.w)))
          total.addAssign(1)
          If(axis.w.greaterThan(0),()=>{areas.addAssign(1)})
        })
      })
    })
    records.element(head).assign(vec4(float(total),float(areas),0,0))
  })().compute(tiles*nz,[64]).setName('Langeais clusters')
}

const bucket=wgslFn(`
fn shadowSector(q:vec2f)->u32{
  let u=q.x/max(1e-8,abs(q.x)+abs(q.y));
  return min(${sectors-1}u,u32(select(1.-u,3.+u,q.y<0.)*${sectors/4}.));
}`)
const intercept=wgslFn(`
fn practicalBlock(ray:vec3f,b:vec4f,face:vec4f)->bool{
  if(face.w< -1.){
    // Clip the segment in the parked car's frame. Extrude through the
    // contact patch so even a ray arriving under the sill is rejected.
    let side=vec2f(face.y,-face.x);
    let code=-face.w-2.;
    let high=floor(code/2048.);
    let slope=vec2f(code-2048.*high,high)/2048.-.5;
    let centre=vec2f(dot(b.xz,side),dot(b.xz,face.xy));
    let direction=vec2f(dot(ray.xz,side),dot(ray.xz,face.xy));
    let p=vec3f(centre.x,b.y-dot(centre,slope),centre.y);
    let d=vec3f(direction.x,ray.y-dot(direction,slope),direction.y);
    let extent=vec3f(b.w,${chassisHalfHeight},face.z);
    let inv=1./select(d,vec3f(1e-7),abs(d)<vec3f(1e-7));
    let a=(p-extent)*inv; let c=(p+extent)*inv;
    let lo=min(a,c); let hi=max(a,c);
    return max(0.,max(lo.x,max(lo.y,lo.z)))<min(1.,min(hi.x,min(hi.y,hi.z)));
  }
  if(face.w<0.){
    // Conservatively enclose the sagging canvas from hem to vent cap.
    let dy=select(ray.y,1e-7,abs(ray.y)<1e-7);
    let a=(b.y-b.w*.347)/dy; let c=b.y/dy;
    let lo=max(.001,min(a,c)); let hi=min(.999,max(a,c));
    if(lo>hi){return false;}
    let t=clamp(dot(b.xz,ray.xz)/max(1e-8,dot(ray.xz,ray.xz)),lo,hi);
    let r=b.xz-ray.xz*t;
    return dot(r,r)<=b.w*b.w;
  }
  let roof=face.w==0.;
  let nr=dot(ray.xz,face.xy);
  let divisor=select(nr,ray.y,roof);
  if(abs(divisor)<1e-7){return false;}
  let t=select(dot(b.xz,face.xy),b.y,roof)/divisor;
  if(t<=0.||t>=1.){return false;}
  let q=ray*t-b.xyz;
  if(abs(dot(q.xz,vec2f(face.y,-face.x)))>b.w){return false;}
  if(roof){return abs(dot(q.xz,face.xy))<=face.z;}
  return abs(q.y)<=face.z && abs(nr)*(1.-t)>face.w;
}`)

function visible(data,meta,ray,d2){
  const range=data.element(uint(meta.x).add(bucket(ray.xz))).toVar()
  const lit=float(1).toVar()
  const end=d2.lessThan(range.z).select(range.x,range.y)
  Loop({start:uint(range.x),end:uint(end),type:'uint',condition:'<',update:2},({i})=>{
    If(intercept(ray,data.element(i),data.element(i.add(1))),()=>{
      lit.assign(0)
      Break()
    })
  })
  return lit
}

// Hardware bilinear equivalent in storage, including Hill's two Fresnel
// coefficients. Evaluate once per receiver, not per rectangular emitter.
function lookup(table,base,r,mu){
  const xy=vec2(r,mu.oneMinus().sqrt()).mul(63).min(62.9999)
  const cell=xy.floor(),f=xy.fract(),index=uint(cell.x.add(cell.y.mul(64)))
  const read=offset=>table.element(index.add(base+offset))
  const row=offset=>mix(read(offset),read(offset+1),f.x)
  return [mix(row(0),row(64),f.y).toVar(),mix(row(4096),row(4160),f.y).xy.toVar()]
}

function pack({lights,walls,screens}){
  // Stable across network completion order and across frozen photographs.
  lights.sort((a,b)=>Number(b.kind==='rect')-Number(a.kind==='rect')||
    a.site.localeCompare(b.site)||a.p.x-b.p.x||a.p.z-b.p.z||a.p.y-b.p.y)
  const used=new Set(),faces=[...screens,...walls]
  const data=Array(lights.length*16).fill(0)
  for(const [i,l] of lights.entries()){
    const {p,range,peak,kind}=l
    if(!(range>0&&range<64))throw new RangeError('Practical range exceeds the cluster entry format')
    const axis=l.n??l.axis
    const base=appendShadows(data,l,faces,used)
    const ceiling=l.ceiling??1e4
    const rgb=(l.tint??spectrum(l.k)).map(x=>x*peak)
    const record=[p.x,p.y,p.z,range,axis?.x??0,axis?.y??-1,axis?.z??0,
      kind==='rect'?l.w*.5:kind==='spot'?-l.cos:0,...rgb,l.h?l.h*.5:l.radius??.12,
      base,ceiling,l.tread??0,l.role==='shop'?5:0]
    for(let k=0;k<16;k++)data[i*16+k]=record[k]
  }
  const counts={}
  for(const {kind} of [...lights,...used])counts[kind]=(counts[kind]??0)+1
  return {data:new Float32Array(data),counts}
}

export class ClusteredLights {
  view=uniform(new Matrix4())
  focal=uniform(new Vector2())
  strength=uniform(0).setGroup(renderGroup)
  constructor(stage,survey,coefficients){
    const {data,counts}=pack(survey)
    this.counts=counts
    this.size=survey.lights.length+1
    // The highest-detail street already binds seven storage buffers.
    // Static records, LTC fit and disjoint writable cluster rows share
    // the eighth. The compute pass never writes into the static prefix.
    this.fit=data.length/4
    this.offset=this.fit+coefficients.length/4
    const values=new Float32Array(4*(this.offset+tiles*nz*this.size))
    values.set(data)
    values.set(coefficients,data.length)
    const buffer=new StorageBufferAttribute(values,4)
    this.data=storage(buffer,'vec4',buffer.count).toReadOnly()
    this.pass=culling(buffer,this.offset,survey.lights.length,this.view,this.focal)
    this.stage=stage
    const context=stage.renderer.contextNode.value
    const {getGI}=context
    context.getGI=(value,builder)=>{
      const gi=getGI(value,builder),m=builder.material
      if(!gi||builder.camera!==stage.camera||m.lights===false||m.roughness===undefined||
        m.alphaToCoverage||m.name.endsWith(' | Lampes'))return gi
      return Fn(({context})=>this.shade(context,gi))()
    }
  }
  // Prime the main view's existing multisampled depth attachment with
  // the same solid survey triangles, in the same render pass. The colour
  // draws retain their native depth test and all coplanar finish order.
  occluders(surfaces){
    const group=new Group(),materials=new Map()
    group.name='Langeais · profondeur des façades'
    group.renderOrder=-.5
    for(const surface of surfaces){
      const m=surface.material
      if(!surface.layers.isEnabled(STREET_LAYER)||!surface.visible||!surface.runs||
        m===this.stage.water?.material||m.transparent||m.alphaTest||m.alphaMap||m.alphaToCoverage||
        m.alphaTestNode||m.maskNode||m.positionNode||m.depthNode||m.vertexNode||m.displacementMap||
        m.polygonOffset||!m.depthWrite||!m.depthTest)continue
      if(!materials.has(m.side))materials.set(m.side,new MeshBasicNodeMaterial({
        side:m.side,colorWrite:false,fog:false
      }))
      const depth=new Mesh(surface.geometry,materials.get(m.side))
      depth.matrixAutoUpdate=false
      depth.layers.set(STREET_LAYER)
      depth.runs=surface.runs
      // This group is appended after the survey. During traversal the
      // source has already selected runs. Only draw order is reversed.
      // The first woodland update replaces some survey materials with
      // masked cedar boughs. Never occlude behind those discarded fans.
      depth.intersectsFrustum=()=>surface.visible&&surface.material===m&&m.visible&&
        !m.alphaToCoverage&&!m.maskNode&&surface.runs.count>0
      group.add(depth)
    }
    this.stage.survey.add(group)
  }
  update(){
    const {camera,renderer,optics}=this.stage
    const night=optics.night.value,dusk=optics.dusk.value
    const enabled=active(night,dusk)
    if(!enabled){this.strength.value=0;return}
    this.strength.value=Math.min(1,night+.68*dusk)
    camera.updateMatrixWorld()
    this.view.value.copy(camera.matrixWorldInverse)
    const p=camera.projectionMatrix.elements
    this.focal.value.set(p[0],p[5])
    renderer.compute(this.pass)
  }
  // This executes in the native PBR lighting context, before the fog,
  // contact decals and lens passes. The baked irradiance passes through
  // unchanged. Only direct accumulators receive the additional light.
  shade(context,gi){
    const {strength,data}=this
    const {lightingModel,reflectedLight}=context
    If(strength.greaterThan(0),()=>{
      // Take derivatives in uniform control flow, before the cluster
      // lookup. Both the base finish and the outer varnish have their
      // own normals, filtered roughness, Fresnel and energy partition.
      const filter=(n,r)=>r.max(.09).pow2().add(fwidth(n).length().mul(.36).min(.26).pow2()).sqrt().min(1).toVar()
      const base={n:normalWorld,r:filter(normalWorld,roughness),f0:specularColorBlended}
      let coat
      if(lightingModel.clearcoat===true){
        const n=cameraWorldMatrix.mul(vec4(clearcoatNormalView,0)).xyz.toVar()
        coat={n,r:filter(n,clearcoatRoughness),f0:vec3(.04)}
      }
      const depth=positionView.z.negate().max(.001)
      const focal=vec2(cameraProjectionMatrix[0].x,cameraProjectionMatrix[1].y)
      const clip=positionView.xy.mul(focal).div(depth)
      const tile=clip.mul(.5).add(.5).mul(vec2(nx,ny)).clamp(0,vec2(nx-1,ny-1)).floor()
      const slice=depth.max(1).log2().mul(3).floor().min(nz-1)
      const head=uint(tile.x.add(tile.y.mul(nx)).add(slice.mul(tiles))).mul(this.size).add(this.offset)
      const row=data.element(head).toVar(),count=uint(row.x)
      If(count.greaterThan(0).and(depth.lessThan(128)),()=>{
        const v=cameraPosition.sub(positionWorld).normalize().toVar()
        const diffuse=vec3(0).toVar(),specular=vec3(0).toVar(),varnish=vec3(0).toVar()
        const areas=uint(row.y)
        const each=(start,end,visit)=>Loop({start,end,type:'uint',condition:'<'},({i})=>{
          const entry=data.element(head.add(1).add(i)).toVar()
          const index=entry.w.div(64).floor()
          const id=uint(index).mul(4),delta=entry.xyz.sub(positionWorld).toVar()
          const d2=dot(delta,delta),radius2=entry.w.sub(index.mul(64)).pow2()
          If(d2.lessThan(radius2),()=>{
            const axis=data.element(id.add(1)).toVar(),meta=data.element(id.add(3)).toVar()
            const front=dot(axis.xyz,delta).negate()
            const whenVisible=(incident,illuminate)=>If(incident,()=>{
              const lit=visible(data,meta,delta.negate(),d2)
              If(lit.greaterThan(0),()=>{illuminate(data.element(id.add(2)).toVar())})
            })
            visit({axis,delta,d2,meta,front,radius2,whenVisible})
          })
        })
        // The culler preserves source order. Finish the rectangular
        // lights first so the LTC frame is dead in the bulb loop.
        If(areas.greaterThan(0),()=>{
          for(const layer of coat?[base,coat]:[base]){
            const [m,a]=lookup(data,this.fit,layer.r,dot(layer.n,v).clamp())
            layer.matrix=m
            layer.basis=ltcFrame(layer.n,v).toVar()
            layer.spec=layer.f0.mul(a.x).add(layer.f0.oneMinus().mul(a.y)).clamp().toVar()
          }
          each(uint(0),areas,({axis,delta,d2,meta,front,radius2,whenVisible})=>{
            // The recessed jambs limit the throw beyond each edge of
            // the display. Preserve the full frontal aperture.
            const across=delta.x.mul(axis.z).sub(delta.z.mul(axis.x)).abs().sub(axis.w).max(0)
            const distance=d2.add(across.pow2().mul(meta.w))
            const inFront=front.greaterThan(.008).and(positionWorld.y.lessThan(meta.y))
            whenVisible(inFront.and(distance.lessThan(radius2)),rgb=>{
              // A tighter edge rolloff keeps the central display and
              // its reflection bright without overlapping the next bay.
              const t=distance.div(radius2).pow2()
              const fall=meta.w.greaterThan(0).select(t.pow2(),t).oneMinus().pow2()
              const panel=s=>rectangle(delta,axis,rgb.w,s.basis,s.matrix,s.spec)
              const energy=rgb.rgb.mul(fall).mul(smoothstep(.008,.065,front))
              const response=panel(base).toVar()
              diffuse.addAssign(energy.mul(response.w))
              // At the cinema most visible stone is vertical riser,
              // facing away from the aperture. The horizontal treads
              // return light onto them. Project the finite door onto
              // that plane and allow a half-space of limestone bounce.
              If(meta.z.greaterThan(0).and(delta.y.greaterThan(rgb.w)),()=>{
                const area=axis.w.mul(rgb.w).mul(4/Math.PI)
                const incident=front.mul(delta.y).mul(area).div(d2.add(area.mul(.5)).pow2())
                const riser=dot(base.n,axis.xyz).clamp()
                diffuse.addAssign(energy.mul(incident).mul(riser).mul(meta.z))
              })
              specular.addAssign(energy.mul(response.rgb))
              if(coat)If(clearcoat.greaterThan(0),()=>{varnish.addAssign(energy.mul(panel(coat).rgb))})
            })
          })
        })
        each(areas,count,({axis,delta,d2,front,radius2,whenVisible})=>{
          const fall=d2.div(radius2).pow2().oneMinus().pow2()
          const inv=d2.max(.0001).inverseSqrt()
          const l=delta.mul(inv)
          const beam=axis.w.lessThan(0).select(
            smoothstep(axis.w.negate(),axis.w.mul(-.14).add(.86),front.mul(inv)),
            l.y.add(.37).mul(1.44).clamp().mul(.86).add(.14))
          const nl=dot(l,base.n)
          const facing=coat?nl.max(dot(l,coat.n)):nl
          whenVisible(facing.greaterThan(0).and(beam.greaterThan(0)),rgb=>{
            const bulb=s=>punctual(l,s.n,v,s.r,rgb.w.mul(inv),s.f0)
            const flux=rgb.rgb.mul(beam.mul(fall).mul(.64).div(d2.add(1.52)))
            // Only the close, directional detail is absent from the lamp
            // volume. Keep the full finite-source glint.
            const detail=nl.clamp().oneMinus().pow2().mul(.14).add(.045).div(d2.mul(.048).add(1))
            diffuse.addAssign(flux.mul(nl.max(0)).mul(detail).div(Math.PI))
            specular.addAssign(flux.mul(bulb(base)))
            if(coat)If(clearcoat.greaterThan(0),()=>{varnish.addAssign(flux.mul(bulb(coat)))})
          })
        })
        diffuse.mulAssign(diffuseContribution)
        const sum=diffuse.add(specular)
        const total=coat?sum.add(varnish.mul(clearcoat)):sum
        const peak=total.r.max(total.g).max(total.b).max(.38)
        const excess=peak.sub(.38)
        const shoulder=excess.mul(.37).div(excess.add(.37)).add(.38).div(peak)
        const gain=smoothstep(90,128,depth).oneMinus().mul(strength).mul(shoulder)
        reflectedLight.directDiffuse.addAssign(diffuse.mul(gain))
        reflectedLight.directSpecular.addAssign(specular.mul(gain))
        if(coat)lightingModel.clearcoatSpecularDirect.addAssign(varnish.mul(gain))
      })
    })
    return gi
  }
}
