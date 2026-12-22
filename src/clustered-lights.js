import {Matrix4,Vector2,StorageBufferAttribute,Group,Mesh,MeshBasicNodeMaterial} from 'three/webgpu'
import {Fn,If,Loop,storage,uniform,buffer as uniformBuffer,renderGroup,wgslFn,instanceIndex,positionView,positionWorld,
  cameraPosition,cameraWorldMatrix,cameraProjectionMatrix,normalWorld,roughness,diffuseContribution,specularColorBlended,
  clearcoat,clearcoatNormalView,clearcoatRoughness,vec2,vec3,vec4,uint,float,dot,smoothstep,fwidth} from 'three/tsl'
import {spectrum} from './practical-survey.js'
import {appendShadows,blockerGrid,sectors,chassisHalfHeight} from './practical-shadows.js'
import {ltcFrame,rectangle,punctual} from './ltc-lights.js'
import {posterFooting} from './poster-spill.js'
import {lanternGobo} from './light-gobos.js'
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

// Reject unreachable survey lights once per camera change instead of in
// every one of the 3,024 cluster loops. A sphere crossing a slice may reach
// the full width of its far plane, even at depth zero in the first slice.
// Round the slice ratio up and pad for the GPU's float32 view transform.
// Three adjacent depth slices span one octave. Give each octave its
// own conservative list, with the original survey order and room for
// every light. The first octave starts at the eye, the last ends at 128 m.
const slicesPerBand=3,bands=nz/slicesPerBand
export function lightBands(count){
  const stride=count+1
  return new Uint32Array(4*Math.ceil(bands*stride/4))
}

export function lightCandidates(entries,view,focal,indices,rows=null){
  const m=view.elements
  const stride=entries.length/16+1
  if(rows)for(let i=0;i<bands;i++)rows[i*stride]=0
  let count=0
  for(let i=0;i<entries.length;i+=16){
    const x=entries[i],y=entries[i+1],z=entries[i+2],radius=entries[i+3]+.025
    const depth=-(m[2]*x+m[6]*y+m[10]*z+m[14])
    if(depth+radius<0||depth-radius>128)continue
    const far=Math.min(128,Math.max(1,depth+radius)*1.26)
    if(Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])>far/focal.x+radius)continue
    if(Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])>far/focal.y+radius)continue
    const source=i/16
    if(indices)indices[count]=source
    count++
    if(rows){
      const near=depth-radius,end=depth+radius
      for(let band=0;band<bands;band++){
        const boundary=2<<band
        if(near<=boundary){
          const base=band*stride
          const index=++rows[base]
          rows[base+index]=source
        }
        if(end<boundary)break
      }
    }
  }
  return count
}

// Every cluster owns a disjoint list sized for the complete survey. No
// atomics, overflow fallback or nondeterministic light order. Reject the
// back half of a panel's bounding sphere before the fragment workload.
function culling(buffer,offset,count,view,focal,rows){
  const records=storage(buffer,'vec4',buffer.count)
  // Four ordinals per 16-byte uniform slot. The existing compute pass
  // still owns the final sphere, facing and cone tests for every tile.
  const indices=uniformBuffer(rows,'uvec4',rows.length/4)
  const read=i=>indices.element(i.shiftRight(2)).element(i.bitAnd(3))
  return Fn(()=>{
    const cell=instanceIndex
    const box=bounds(cell,focal).toVar()
    const lo=box[0],hi=box[1],size=box[2]
    const head=cell.mul(count+1).add(offset),total=uint(0).toVar()
    const areas=uint(0).toVar()
    const row=cell.div(uint(tiles*slicesPerBand)).mul(uint(count+1)).toVar()
    const live=read(row).toVar()
    Loop({start:uint(0),end:live,type:'uint',condition:'<'},({i})=>{
      const source=read(row.add(i).add(uint(1))).toVar()
      const id=source.mul(4)
      const light=records.element(id).toVar()
      const p=view.mul(vec4(light.xyz,1)).xyz
      const gap=p.sub(p.clamp(lo,hi))
      If(dot(gap,gap).lessThanEqual(light.w.pow2()),()=>{
        const axis=records.element(id.add(1)).toVar()
        const n=view.mul(vec4(axis.xyz,0)).xyz
        const reveal=records.element(id.add(3)).w.min(0)
        const reach=dot(n,lo.add(size).sub(p)).add(dot(n.abs(),size)).sub(reveal)
        // The cone lies inside the forward half-space too. Use the
        // closest possible distance for a conservative cone-plane test.
        If(reach.greaterThan(axis.w.negate().max(0).mul(gap.length())).or(axis.w.equal(0)),()=>{
          // One vector fetch suffices for the fragment's sphere test.
          // Reserve 64 metres per index. At this survey's size the
          // fractional range retains sub-two-millimetre precision.
          records.element(head.add(1).add(total)).assign(vec4(light.xyz,float(source).mul(64).add(light.w)))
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

// The same read-only storage binding backs the lookup tables, light
// lists and blocker sectors. Use its explicit TSL name in the WGSL helpers
// so no array copy, extra buffer, or non-portable storage pointer is needed.
const visible=wgslFn(`
fn practicalVisible(base:f32,ray:vec3f,d2:f32)->bool{
  let span=practicals.value[u32(base)+shadowSector(ray.xz)];
  if(d2<span.z){return true;}
  for(var i=u32(span.x);i<u32(span.y);i+=2u){
    if(practicalBlock(ray,practicals.value[i],practicals.value[i+1u])){return false;}
  }
  return true;
}`,[bucket,intercept])
const posterReturn=posterFooting(visible)

// Hardware bilinear equivalent in storage, including Hill's two Fresnel
// coefficients. Evaluate once per receiver, not per rectangular emitter.
const lookup=wgslFn(`
fn practicalFit(base:u32,rough:f32,mu:f32)->vec4f{
  let xy=min(vec2f(rough,sqrt(1.-saturate(mu)))*63.,vec2f(62.9999));
  let cell=floor(xy);
  let i=base+u32(cell.x+cell.y*64.);
  let f=fract(xy);
  return mix(mix(practicals.value[i],practicals.value[i+1u],f.x),
             mix(practicals.value[i+64u],practicals.value[i+65u],f.x),f.y);
}`)

// Separate the two programs so a matte receiver has no coat state at
// all. The columns return diffuse, base specular and varnish respectively.
function lighting(coated){
  return wgslFn(`
fn ${coated?'coatedLights':'streetLights'}(head:u32,row:vec4f,fit:u32,P:vec3f,V:vec3f,
  N:vec3f,rough:f32,F0:vec3f${coated?',C:vec3f,coatRough:f32,coat:f32':''})->mat3x3f{
  var diffuse=vec3f(0);
  var specular=vec3f(0);
  var varnish=vec3f(0);
  let areas=u32(row.y);
  if(areas>0u){
    let frame=ltcFrame(N,V);
    let matrix=practicalFit(fit,rough,dot(N,V));
    let a=practicalFit(fit+4096u,rough,dot(N,V));
    let spec=saturate(F0*a.x+(1.-F0)*a.y);
    ${coated?`
    var coatFrame:mat3x3f;
    var coatMatrix:vec4f;
    var coatSpec:vec3f;
    if(coat>0.){
      coatFrame=ltcFrame(C,V);
      coatMatrix=practicalFit(fit,coatRough,dot(C,V));
      let b=practicalFit(fit+4096u,coatRough,dot(C,V));
      coatSpec=saturate(vec3f(.04)*b.x+(1.-vec3f(.04))*b.y);
    }`:''}
    for(var i=0u;i<areas;i++){
      let entry=practicals.value[head+1u+i];
      let index=floor(entry.w/64.);
      let id=u32(index)*4u;
      let delta=entry.xyz-P;
      let d2=dot(delta,delta);
      let radius=entry.w-index*64.;
      let r2=radius*radius;
      if(d2>=r2){continue;}
      let axis=practicals.value[id+1u];
      let lampInfo=practicals.value[id+3u];
      let front=-dot(axis.xyz,delta);
      // The recessed jambs limit the throw beyond each edge.
      let across=max(0.,abs(delta.x*axis.z-delta.z*axis.x)-axis.w);
      let distance=d2+across*across*max(0.,lampInfo.w);
      let mounted=lampInfo.w<0. && lampInfo.w> -1.;
      if(front<=select(.008,lampInfo.w,mounted)||P.y>=lampInfo.y||distance>=r2){continue;}
      if(!practicalVisible(lampInfo.x,-delta,d2)){continue;}
      let rgb=practicals.value[id+2u];
      // Narrow diffuse return around the rim of a wall-mounted lightbox.
      // Keep the forward LTC lobe on its actual side of the glass.
      if(mounted && front<.08){
        let edge=length(vec2f(across,max(0.,abs(delta.y)-rgb.w)));
        let facing=smoothstep(.45,.94,dot(N,axis.xyz));
        let rim=smoothstep(.01,.13,edge)*(1.-smoothstep(.12,1.14,edge));
        diffuse+=rgb.rgb*(.046*rim*facing*(1.-smoothstep(-.09,.08,front)));
      }
      if(front<=.008){continue;}
      let ratio=distance/r2;
      let t=ratio*ratio;
      let fall=1.-select(t,t*t,lampInfo.w>0.);
      let energy=rgb.rgb*(fall*fall)*smoothstep(.008,.065,front);
      let response=practicalRect(delta,axis,rgb.w,frame,matrix,spec);
      diffuse+=energy*response.w;
      // The limestone cinema treads return light onto vertical risers.
      if(lampInfo.z>0.&&delta.y>rgb.w){
        let area=axis.w*rgb.w*${4/Math.PI};
        let denom=d2+area*.5;
        let incident=front*delta.y*area/(denom*denom);
        diffuse+=energy*incident*saturate(dot(N,axis.xyz))*lampInfo.z;
      }
      specular+=energy*response.rgb;
      ${coated?'if(coat>0.){varnish+=energy*practicalRect(delta,axis,rgb.w,coatFrame,coatMatrix,coatSpec).rgb;}':''}
    }
  }
  // The culler preserves source order. Finish the rectangular lights
  // first so the LTC frame is dead in the bulb loop.
  for(var i=areas;i<u32(row.x);i++){
    let entry=practicals.value[head+1u+i];
    let index=floor(entry.w/64.);
    let id=u32(index)*4u;
    let delta=entry.xyz-P;
    let d2=dot(delta,delta);
    let radius=entry.w-index*64.;
    let r2=radius*radius;
    if(d2>=r2){continue;}
    let axis=practicals.value[id+1u];
    let inv=inverseSqrt(max(d2,.0001));
    let L=delta*inv;
    let beam=select(saturate((L.y+.37)*1.44)*.86+.14,
      smoothstep(-axis.w,axis.w*(-.14)+.86,-dot(axis.xyz,delta)*inv),axis.w<0.);
    let nl=dot(L,N);
    if(${coated?'(nl<=0.&&(coat<=0.||dot(L,C)<=0.))':'nl<=0.'}||beam<=0.){continue;}
    let lampInfo=practicals.value[id+3u];
    if(!practicalVisible(lampInfo.x,-delta,d2)){continue;}
    let rgb=practicals.value[id+2u];
    let ratio=d2/r2;
    let fall=1.-ratio*ratio;
    let diffuser=lampInfo.z*(1.-smoothstep(.42,6.25,d2));
    var flux=rgb.rgb*(beam*(fall*fall)*.64/(d2+1.52+diffuser));
    if(axis.w>=0. && d2<68.){flux*=lanternGobo(delta,d2);}
    let rim=1.-saturate(nl);
    let detail=(rim*rim*.14+.045)/(d2*.048+1.);
    diffuse+=flux*max(nl,0.)*detail/${Math.PI};
    specular+=flux*practicalBulb(L,N,V,rough,rgb.w*inv,F0);
    ${coated?'if(coat>0.){varnish+=flux*practicalBulb(L,C,V,coatRough,rgb.w*inv,vec3f(.04));}':''}
  }
  return mat3x3f(diffuse,specular,varnish);
}`,[visible,lookup,ltcFrame,rectangle,punctual,lanternGobo])
}
const streetLights=lighting(false),coatedLights=lighting(true)

function pack({lights,walls,screens}){
  // Stable across network completion order and across frozen photographs.
  lights.sort((a,b)=>Number(b.kind==='rect')-Number(a.kind==='rect')||
    a.site.localeCompare(b.site)||a.p.x-b.p.x||a.p.z-b.p.z||a.p.y-b.p.y)
  const used=new Set(),faces=blockerGrid(lights,[...screens,...walls])
  const data=Array(lights.length*16).fill(0)
  for(const [i,l] of lights.entries()){
    const {p,range,peak,kind}=l
    if(!(range>0&&range<64))throw new RangeError('Practical range exceeds the cluster entry format')
    const axis=l.n??l.axis
    const base=appendShadows(data,l,faces.at(p.x,p.z),used)
    const ceiling=l.ceiling??1e4
    const rgb=(l.tint??spectrum(l.k)).map(x=>x*peak)
    const record=[p.x,p.y,p.z,range,axis?.x??0,axis?.y??-1,axis?.z??0,
      kind==='rect'?l.w*.5:kind==='spot'?-l.cos:0,...rgb,l.h?l.h*.5:l.radius??.12,
      base,ceiling,l.tread??l.diffuser??0,l.role==='shop'?5:-(l.reveal??l.footing??0)]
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
    this.diffusers=survey.lights.filter(l=>l.diffuser).map(l=>l.p)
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
    this.data=storage(buffer,'vec4',buffer.count).setName('practicals').toReadOnly()
    this.entries=values.subarray(0,survey.lights.length*16)
    this.candidates=lightBands(survey.lights.length)
    this.pass=culling(buffer,this.offset,survey.lights.length,this.view,this.focal,this.candidates)
    this.stage=stage
    const context=stage.renderer.contextNode.value
    const {getGI}=context
    context.getGI=(value,builder)=>{
      const gi=getGI(value,builder),m=builder.material
      if(!gi||builder.camera!==stage.camera||m.lights===false||m.roughness===undefined||
        m.name.endsWith(' | Lampes'))return gi
      if(m.alphaToCoverage&&m.name!=='Val de Loire | Rameaux')return gi
      return Fn(({context})=>this.shade(context,gi,m.alphaToCoverage))()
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
    this.depthGroup=group
  }
  update(){
    const {camera,renderer,optics}=this.stage
    const night=optics.night.value,dusk=optics.dusk.value
    const enabled=active(night,dusk)
    if(!enabled){this.strength.value=0;this.populated=false;return}
    this.strength.value=Math.min(1,night+.68*dusk)
    camera.updateMatrixWorld()
    const p=camera.projectionMatrix.elements
    // The survey and blocker records are immutable. Rain, lamp intensity
    // and subpixel jitter do not enter the cluster bounds. A parked view
    // can keep its lists while the forward shader animates their strength.
    if(this.populated&&this.focal.value.x===p[0]&&this.focal.value.y===p[5]&&
      this.view.value.equals(camera.matrixWorldInverse))return
    this.view.value.copy(camera.matrixWorldInverse)
    this.focal.value.set(p[0],p[5])
    lightCandidates(this.entries,this.view.value,this.focal.value,null,this.candidates)
    renderer.compute(this.pass)
    this.populated=true
  }
  // This executes in the native PBR lighting context, before the fog,
  // contact decals and lens passes. The baked irradiance passes through
  // unchanged. Only direct accumulators receive the additional light.
  shade(context,gi,planting){
    const {strength,data}=this
    const {lightingModel,reflectedLight}=context
    If(strength.greaterThan(0),()=>{
      const depth=positionView.z.negate().max(.001)
      const focal=vec2(cameraProjectionMatrix[0].x,cameraProjectionMatrix[1].y)
      const clip=positionView.xy.mul(focal).div(depth)
      const tile=clip.mul(.5).add(.5).mul(vec2(nx,ny)).clamp(0,vec2(nx-1,ny-1)).floor()
      const slice=depth.max(1).log2().mul(3).floor().min(nz-1)
      const head=uint(tile.x.add(tile.y.mul(nx)).add(slice.mul(tiles))).mul(this.size).add(this.offset)
      const row=data.element(head).toVar(),count=uint(row.x)
      if(planting){
        If(row.y.greaterThan(0).and(depth.lessThan(128)),()=>{
          const light=posterReturn(head,uint(row.y),positionWorld,normalWorld)
          reflectedLight.directDiffuse.addAssign(diffuseContribution.mul(light).mul(strength))
        })
        return
      }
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
      If(count.greaterThan(0).and(depth.lessThan(128)),()=>{
        const v=cameraPosition.sub(positionWorld).normalize().toVar()
        const args=[head,row,uint(this.fit),positionWorld,v,base.n,base.r,base.f0]
        const light=(coat?coatedLights(...args,coat.n,coat.r,clearcoat):streetLights(...args)).toVar()
        const diffuse=light[0].mul(diffuseContribution),specular=light[1],varnish=light[2]
        const sum=diffuse.add(specular)
        const total=coat?sum.add(varnish.mul(clearcoat)):sum
        // Meter the hot core partly before albedo. A shoulder driven
        // solely by the reflected colour equalises pale slabs and grout.
        const incident=light[0].r.max(light[0].g).max(light[0].b)
        const pale=smoothstep(.18,.48,diffuseContribution.r)
        const peak=total.r.max(total.g).max(total.b).max(incident.mul(.53).mul(pale)).max(.38)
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
