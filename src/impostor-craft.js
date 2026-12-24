import * as T from 'three/webgpu'
import {Fn,attribute,cameraPosition,cross,dot,mix,positionGeometry,referenceAttribute,
  sampler,smoothstep,texture,uniformArray,vec2,vec3,vec4,wgslFn} from 'three/tsl'
import {canopyLight,standTint} from './foliage-shading.js'

// Four species across, two down. Each tile has its own orthographic camera.
// The 28 perimeter views lie exactly on the horizon. The two diagonals of
// the square map to the X and Z axes of the upper octahedron.
const CELL=192, GRID=8, WIDTH=CELL*GRID*4, HEIGHT=CELL*GRID*2
const LAST_MIP=4 // 12 × 12 independent samples per camera
const basis=`
fn viewBasis(cell: vec2f) -> mat3x3f {
  let x = cell.x+cell.y-7.;
  let z = cell.x-cell.y;
  let eye = normalize(vec3f(x,7.-abs(x)-abs(z),z));
  let right = normalize(vec3f(z,0.,-x));
  return mat3x3f(right,cross(eye,right),eye);
}`

// Fit the projected cylinder inside the cell. Slender poplars need the
// horizontal texels and low shrubs need the vertical ones. The depth
// coordinate remains in bounding-sphere units for every direction.
const frameScale=`
fn viewScale(eye: vec3f, extent: vec2f) -> vec2f {
  let vertical = dot(extent,vec2f(abs(eye.y),length(eye.xz)));
  return 1./min(vec2f(1.),vec2f(extent.x,vertical)*1.06);
}`

// Render the full nursery in one depth pass, independently of the live
// camera, tone mapper, shadow maps and reversed-Z convention of the street.
const nursery=basis+frameScale+`
@group(0) @binding(0) var leaves: texture_2d<f32>;
@group(0) @binding(1) var bark: texture_2d<f32>;
@group(0) @binding(2) var linearTap: sampler;
struct Plant {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,
  @location(1) surface: vec4f,
  @location(2) pigment: vec4f,
  @location(3) local: vec3f,
}
@vertex fn project(@location(0) p: vec4f, @location(1) shell: vec4f,
                   @location(2) dye: vec4f, @location(3) spray: vec4f,
                   @builtin(instance_index) i: u32) -> Plant {
  let cell = vec2f(f32(i%8u),f32(i/8u));
  let slot = vec2f(p.w%4.,floor(p.w*.25))*8.+cell;
  let axes = viewBasis(cell);
  let q = p.xyz*axes;
  let at = (slot+.5+q.xy*viewScale(axes[2],spray.zw)*vec2f(.5,-.5))/vec2f(32.,16.);
  return Plant(vec4f(at*vec2f(2.,-2.)+vec2f(-1.,1.),.5-.5*q.z,1.),spray.xy,shell,dye,p.xyz);
}
struct Capture {
  @location(0) color: vec4f,
  @location(1) shape: vec4f,
}
@fragment fn capture(v: Plant) -> Capture {
  let spray = textureSampleBias(leaves,linearTap,v.uv,-.85);
  let wood = textureSample(bark,linearTap,v.uv).rgb;
  let fold = normalize(cross(dpdx(v.local),dpdy(v.local)));
  let leaf = v.surface.w>=0.;
  // The detailed oak has 365 overlapping sprays. One binary sample per
  // ray otherwise seals the gaps that survive MSAA on the real geometry.
  let coverage = select(1.,smoothstep(.61,.84,spray.a),leaf);
  if (coverage<.31) { discard; }
  // Match the near material in linear light. Store sqrt reflectance to
  // retain detail in the blue channel of very dark green leaf clusters.
  let collar = smoothstep(-.05,.34,v.pigment.w);
  let trunk = (wood*vec3f(.91,.89,.83)+vec3f(.132,.126,.118))*.96;
  let color = select(trunk,spray.rgb,leaf)*v.pigment.rgb;
  // Full-sphere oct encoding, with the seam under the crown. The low
  // range of the visibility channel is reserved for opaque wood.
  let envelope = v.surface.xyz;
  let lobe = fold*sign(dot(fold,envelope));
  let normal = select(envelope,mix(envelope,lobe,.29),leaf);
  let n = normal/dot(abs(normal),vec3f(1.));
  let folded = (1.-abs(n.zx))*select(vec2f(-1.),vec2f(1.),n.xz>=vec2f(0.));
  let oct = select(folded,n.xz,n.y>=0.)*.5+.5;
  let overhead = .64+.36*smoothstep(-.4,.62,v.local.y);
  // Packed wood [.19,.29] decodes to [.64,.94] visibility.
  let ao = select(.19+.10*collar,.44+.56*smoothstep(.13,1.,v.surface.w*overhead),leaf);
  return Capture(vec4f(sqrt(max(color,vec3f(0.))),coverage),vec4f(oct,ao,1.-v.clip.z));
}`

// Dilation is local to a single view. Never inflate coverage into empty
// pixels. Filter the interior with a short depth horizon to retain fork
// cavities and overlapping leaf sprays even when the light moves.
const filter=`
@group(0) @binding(0) var colors: texture_2d<f32>;
@group(0) @binding(1) var shapes: texture_2d<f32>;
@group(0) @binding(2) var dye: texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(3) var form: texture_storage_2d<rgba8unorm,write>;
@compute @workgroup_size(8,8) fn bleed(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  let lo = (p / vec2i(${CELL})) * ${CELL};
  let hi = lo+${CELL-1};
  var a = textureLoad(colors,p,0);
  var s = textureLoad(shapes,p,0);
  let steps = array<vec2i,8>(vec2i(1,0),vec2i(-1,0),vec2i(0,1),vec2i(0,-1),
                              vec2i(1,1),vec2i(-1,-1),vec2i(1,-1),vec2i(-1,1));
  if (a.a==0.) {
    s.a = .5;
    for (var k=0;k<8;k++) {
      let q = clamp(p+steps[k],lo,hi);
      let near = textureLoad(colors,q,0);
      if (near.a>0.) {
        a = vec4f(near.rgb,0.);
        s = textureLoad(shapes,q,0);
        break;
      }
    }
  } else if (s.b>.36) {
    var occlusion = 0.;
    for (var k=0;k<8;k++) {
      let z = textureLoad(shapes,clamp(p+steps[k]*4,lo,hi),0).a;
      occlusion += smoothstep(.016,.14,z-s.a);
    }
    s.b = .44+(s.b-.44)*(1.-occlusion*.078);
  }
  textureStore(dye,p,a);
  textureStore(form,p,s);
}
@compute @workgroup_size(8,8) fn reduce(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  var a = vec3f(0.);
  var s = vec4f(0.);
  var alpha = 0.;
  var weight = 0.;
  for (var k=0;k<4;k++) {
    let q = p*2+vec2i(k&1,k>>1u);
    let c = textureLoad(colors,q,0);
    let n = textureLoad(shapes,q,0);
    // Keep a valid colour and depth in the transparent ring at every mip.
    let w = select(0.,max(.004,c.a),n.b>0.);
    a += c.rgb*w;
    s += n*w;
    alpha += c.a;
    weight += w;
  }
  let inv = 1./max(weight,.001);
  textureStore(dye,p,vec4f(a*inv,alpha*.25));
  textureStore(form,p,select(vec4f(0.,0.,0.,.5),s*inv,weight>0.));
}`

// Preserve the same root, scale and vertex pigments used by plantTree.
// Only the capture coordinates are normalised, about the measured centre
// on the trunk axis. Keep the actual radial extent for tighter quads.
function pack(species){
  const meshes=species.flatMap(s=>s.meshes)
  const vertices=new Float32Array(meshes.reduce((n,g)=>n+g.attributes.position.count*16,0))
  const indices=new Uint32Array(meshes.reduce((n,g)=>n+g.index.count,0))
  let at=0,k=0
  for(const [slot,s] of species.entries()){
    const box=new T.Box3()
    for(const g of s.meshes){
      if(!g.boundingBox)g.computeBoundingBox()
      box.union(g.boundingBox)
    }
    const y=(box.min.y+box.max.y)*.5
    let radius=0,width=0
    for(const g of s.meshes){
      const {position:p}=g.attributes
      for(let i=0;i<p.count;i++){
        const r=p.getX(i)**2+p.getZ(i)**2
        width=Math.max(width,r)
        radius=Math.max(radius,r+(p.getY(i)-y)**2)
      }
    }
    radius=Math.sqrt(radius)*1.055
    s.bounds=new T.Vector4(y,Math.sqrt(width),(box.max.y-box.min.y)*.5,radius)
    for(const g of s.meshes){
      const {position:p,normal:n,leafShell:shell,color:c,uv}=g.attributes
      const base=at/16
      for(let i=0;i<g.index.count;i++)indices[k++]=base+g.index.getX(i)
      const tint=shell?s.tint:new T.Color()
      for(let i=0;i<p.count;i++){
        vertices[at++]=p.getX(i)/radius;vertices[at++]=(p.getY(i)-y)/radius
        vertices[at++]=p.getZ(i)/radius;vertices[at++]=slot
        vertices[at++]=n.getX(i);vertices[at++]=n.getY(i);vertices[at++]=n.getZ(i)
        vertices[at++]=shell?shell.getX(i):-1
        vertices[at++]=c.getX(i)*tint.r;vertices[at++]=c.getY(i)*tint.g;vertices[at++]=c.getZ(i)*tint.b
        vertices[at++]=p.getY(i);vertices[at++]=uv.getX(i);vertices[at++]=uv.getY(i)
        vertices[at++]=s.bounds.y/radius;vertices[at++]=s.bounds.z/radius
      }
    }
  }
  return {vertices,indices}
}

// Three owns the two final textures, their lifetime and all street bindings.
// Record the private depth pass and the mip chain in one command buffer.
// No scene state changes, per-view draws, image readbacks or frame stalls.
export function bakeImpostors(renderer,species,leaves,bark){
  const begin=performance.now()
  const {backend}=renderer,{device}=backend
  const {vertices,indices}=pack(species)
  const size=[WIDTH,HEIGHT],format='rgba8unorm'
  const scratch=(format,usage=0)=>device.createTexture({size,format,usage:GPUTextureUsage.RENDER_ATTACHMENT|usage})
  const src=[scratch(format,GPUTextureUsage.TEXTURE_BINDING),scratch(format,GPUTextureUsage.TEXTURE_BINDING)]
  const depth=scratch('depth24plus')
  const upload=(array,usage)=>{
    const buffer=device.createBuffer({size:array.byteLength,usage,mappedAtCreation:true})
    new array.constructor(buffer.getMappedRange()).set(array)
    buffer.unmap()
    return buffer
  }
  const positions=upload(vertices,GPUBufferUsage.VERTEX),faces=upload(indices,GPUBufferUsage.INDEX)
  const target=name=>{
    const t=new T.StorageTexture(WIDTH,HEIGHT)
    t.name='Bois · '+name
    // Three uses the explicit level count for storage allocation. The
    // coverage kernel fills every level, including the base, on the GPU.
    t.generateMipmaps=false
    t.mipmaps=Array.from({length:LAST_MIP+1},(_,i)=>({width:WIDTH>>i,height:HEIGHT>>i}))
    t.mipmapsAutoUpdate=false
    t.minFilter=T.LinearMipmapLinearFilter
    renderer.initTexture(t)
    return t
  }
  const color=target('pigments'),shape=target('relief')
  const dst=[color,shape].map(t=>backend.get(t).texture)
  const module=device.createShaderModule({label:'Woodland · nursery',code:nursery})
  const pipeline=device.createRenderPipeline({layout:'auto',
    vertex:{module,entryPoint:'project',buffers:[{arrayStride:64,attributes:[0,1,2,3].map(i=>({
      shaderLocation:i,offset:i*16,format:'float32x4'
    }))}]},
    fragment:{module,entryPoint:'capture',targets:[{format},{format}]},
    depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'}
  })
  const bind=(pipeline,resources)=>device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
    entries:resources.map((resource,binding)=>({binding,resource}))})
  const maps=[leaves,bark].map(t=>{
    renderer.initTexture(t)
    return backend.get(t).texture.createView()
  })
  const tap=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',
    minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'})
  const encoder=device.createCommandEncoder({label:'Woodland · 512 projections'})
  const querySet=backend.trackTimestamp&&device.features.has('timestamp-query')
    ?device.createQuerySet({type:'timestamp',count:2}):null
  const pass=encoder.beginRenderPass({
    timestampWrites:querySet?{querySet,beginningOfPassWriteIndex:0}:undefined,
    colorAttachments:src.map(t=>({view:t.createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]})),
    depthStencilAttachment:{view:depth.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}
  })
  pass.setPipeline(pipeline)
  pass.setBindGroup(0,bind(pipeline,[...maps,tap]))
  pass.setVertexBuffer(0,positions)
  pass.setIndexBuffer(faces,'uint32')
  pass.drawIndexed(indices.length,GRID*GRID)
  pass.end()
  const code=device.createShaderModule({label:'Woodland · coverage',code:filter})
  const kernel=entryPoint=>device.createComputePipeline({layout:'auto',compute:{module:code,entryPoint}})
  const bleed=kernel('bleed'),reduce=kernel('reduce')
  const views=(textures,baseMipLevel)=>textures.map(t=>t.createView({baseMipLevel,mipLevelCount:1}))
  let from=views(src,0)
  for(let level=0;level<=LAST_MIP;level++){
    const to=views(dst,level),operation=level?reduce:bleed
    const pass=encoder.beginComputePass(querySet&&level===LAST_MIP?{timestampWrites:{querySet,endOfPassWriteIndex:1}}:{})
    pass.setPipeline(operation)
    pass.setBindGroup(0,bind(operation,[...from,...to]))
    pass.dispatchWorkgroups(WIDTH>>(3+level),HEIGHT>>(3+level))
    pass.end()
    from=to
  }
  let times,read
  if(querySet){
    times=device.createBuffer({size:16,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC})
    read=device.createBuffer({size:16,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
    encoder.resolveQuerySet(querySet,0,2,times,0)
    encoder.copyBufferToBuffer(times,0,read,0,16)
  }
  device.queue.submit([encoder.finish()])
  for(const resource of [positions,faces,depth,...src])resource.destroy()
  const atlas={color,shape,species,bounds:uniformArray(species.map(s=>s.bounds))}
  if(querySet){
    atlas.submitMs=performance.now()-begin
    // The survey can be assembled immediately. Later draws are ordered
    // after the bake on the same queue, even with timing queries enabled.
    read.mapAsync(GPUMapMode.READ).then(()=>{
      const [start,end]=new BigUint64Array(read.getMappedRange())
      atlas.gpuMs=Number(end-start)/1e6
      console.info('Woodland bake · CPU submit / GPU (ms)',atlas.submitMs,atlas.gpuMs)
    },error=>console.warn('Woodland bake timing unavailable',error))
      .finally(()=>{read.destroy();times.destroy();querySet.destroy()})
  }
  return atlas
}

// Project a direction or offset into a camera's centred (u,v,depth)
// coordinates. The nursery writes depth = .5 + .5 * dot(point,eye).
const reproject=wgslFn(`
fn projectCrown(cell: vec2f, p: vec3f, extent: vec2f) -> vec3f {
  let axes = viewBasis(cell);
  let scale = viewScale(axes[2],extent)*vec2f(1.,-1.);
  return (p*axes)*vec3f(scale,1.)*.5;
}`,[wgslFn(basis),wgslFn(frameScale)])

const cellUV=wgslFn(`
fn crownUV(tile: vec2f,uv: vec2f,edge: f32) -> vec2f {
  let limit = vec2f(.5-edge);
  return (tile+.5+clamp(uv,-limit,limit))*vec2f(1./32.,1./16.);
}`)

// Solve the residual in radius units along the *same* local-space ray.
// Empty texels have neutral depth but must not pull a neighbouring hit
// back to the middle of the tree. The one-texel dilation has valid depth.
const advance=wgslFn(`
fn crownStep(p: vec3f,ray: vec3f,plane: bool,tile: vec2f,w: f32,lod: f32,edge: f32,
             shape: texture_2d<f32>,tap: sampler) -> vec2f {
  if (w<.001) { return vec2f(0.); }
  let inv = 1./max(.18,ray.z);
  let uv = select(p.xy,p.xy-ray.xy*(p.z*inv),plane);
  let s = textureSampleLevel(shape,tap,crownUV(tile,uv,edge),lod);
  let weight = w*smoothstep(.02,.18,s.b);
  return vec2f(clamp((s.a-.5-p.z)*inv,-1.,1.),1.)*weight;
}`,[cellUV])

const candidate=wgslFn(`
fn crownSample(p: vec3f,tile: vec2f,w: f32,lod: f32,edge: f32,
               dye: texture_2d<f32>,shape: texture_2d<f32>,tap: sampler) -> mat3x4f {
  if (w<.001) { return mat3x4f(); }
  let hit = crownUV(tile,p.xy,edge);
  let albedo = textureSampleLevel(dye,tap,hit,lod);
  let surface = textureSampleLevel(shape,tap,hit,lod);
  let oct = surface.rg*2.-1.;
  let y = 1.-abs(oct.x)-abs(oct.y);
  let xz = oct+sign(oct)*min(0.,y);
  let coverage = w*albedo.a;
  let miss = surface.a-.5-p.z;
  let weight = coverage/(1.+min(8.,miss*miss*180.));
  let leaf = smoothstep(.31,.43,surface.b);
  let ao = mix(.07+surface.b*3.,surface.b,leaf);
  return mat3x4f(vec4f(albedo.rgb*albedo.rgb*weight,weight),
                 vec4f(vec3f(xz.x,y,xz.y)*weight,coverage),
                 vec4f(ao*weight,leaf*weight,0.,0.));
}`,[cellUV])

// Use the original footprint, independent of branch depth. Step first
// from each frame's central plane, then refine only when leaf depth is
// resolved. Project a single hit back into all three views so a fork
// cannot slide laterally between them at the octahedron's seams.
const resolve=wgslFn(`
fn resolveCrown(a: vec3f,b: vec3f,c: vec3f,da: vec3f,db: vec3f,dc: vec3f,
                cells: vec4f,weights: vec3f,dye: texture_2d<f32>,
                shape: texture_2d<f32>,tap: sampler) -> mat3x3f {
  let dx = dpdx(a.xy);
  let dy = dpdy(a.xy);
  let footprint = max(abs(dx.x*dy.y-dy.x*dx.y),max(dot(dx,dx),dot(dy,dy))*.33);
  let lod = clamp(.5*log2(footprint*${CELL*CELL}+.0001)-.55,0.,${LAST_MIP}.);
  let edge = exp2(ceil(lod))*(.5/${CELL}.);
  let i = cells.xy;
  let j = i+cells.zw;
  let k = i+1.;
  let influence = weights*(.46+weights);
  let w = influence/dot(influence,vec3f(1.));
  let seed = crownStep(a,da,true,i,w.x,lod,edge,shape,tap)
           + crownStep(b,db,true,j,w.y,lod,edge,shape,tap)
           + crownStep(c,dc,true,k,w.z,lod,edge,shape,tap);
  var t = seed.x/max(.08,seed.y);
  if (lod<2.6 && seed.y>.05) {
    let residual = crownStep(a+da*t,da,false,i,w.x,lod,edge,shape,tap)
                 + crownStep(b+db*t,db,false,j,w.y,lod,edge,shape,tap)
                 + crownStep(c+dc*t,dc,false,k,w.z,lod,edge,shape,tap);
    t += clamp(residual.x/max(.08,residual.y),-.19,.19)*(1.-smoothstep(1.4,2.6,lod));
  }
  let sum = crownSample(a+da*t,i,w.x,lod,edge,dye,shape,tap)
          + crownSample(b+db*t,j,w.y,lod,edge,dye,shape,tap)
          + crownSample(c+dc*t,k,w.z,lod,edge,dye,shape,tap);
  let inv = 1./max(.0001,sum[0].w);
  let alpha = clamp((sum[1].w-.4)*1.28+.4,0.,1.);
  return mat3x3f(sum[0].rgb*inv,sum[1].xyz,vec3f(sum[2].xy*inv,alpha));
}`,[advance,candidate])

export function brushQuad(atlas,style){
  const slot=5+style,{x:y,y:r,z:h}=atlas.species[slot].bounds
  const g=new T.PlaneGeometry(2,2)
  g.deleteAttribute('normal').deleteAttribute('uv')
  for(let i=0;i<4;i++)g.attributes.position.setZ(i,slot)
  g.boundingBox=new T.Box3(new T.Vector3(-r,y-h,-r),new T.Vector3(r,y+h,r))
  return g
}

export function octahedralImpostor(stage,atlas,active,brush=false){
  const mat=new T.NodeMaterial()
  Object.assign(mat,{side:T.DoubleSide,alphaToCoverage:true,alphaTest:brush?.32:.365})
  const axis=attribute('treeAxis','vec4'),dimensions=attribute('treeSize','vec4')
  const matrix=referenceAttribute('instanceMatrix','mat4')
  const corner=brush?positionGeometry.xy:axis.xy
  const root=brush?matrix.element(3).xyz:positionGeometry
  const size=brush?vec3(matrix.element(0).xyz.length(),matrix.element(1).y,matrix.element(0).xyz.length()):dimensions.xyz
  const spin=dot(root.xz,vec2(.71,1.77)).sin().mul(.86)
  const yaw=brush?matrix.element(0).xz.mul(vec2(1,-1)).div(size.x)
    :axis.zw.mul(spin.cos()).add(vec2(axis.w.negate(),axis.z).mul(spin.sin()))
  const slot=brush?positionGeometry.z:dimensions.w
  const bounds=atlas.bounds.element(slot.toInt())
  const center=root.add(vec3(0,bounds.x.mul(size.y),0))
  const rotate=p=>vec3(dot(p.xz,yaw),p.y,dot(p.xz,vec2(yaw.y.negate(),yaw.x)))
  const delta=cameraPosition.sub(center)
  const local=vec3(dot(delta.xz,vec2(yaw.x,yaw.y.negate())),delta.y,dot(delta.xz,yaw.yx)).div(size)
  // Below the ridge (including the reflected eye) use the horizon ring,
  // retaining the signed view slope for the actual ray reprojection.
  const v=local.normalize()
  const horizontal=v.xz.length().max(.00001)
  const right=horizontal.greaterThan(.00001).select(vec3(v.z,0,v.x.negate()).div(horizontal),vec3(1,0,0))
  const up=cross(v,right)
  const halfHeight=horizontal.mul(bounds.z).add(v.y.abs().mul(bounds.y)).min(bounds.w)
  const p=right.mul(corner.x.mul(bounds.y)).add(up.mul(corner.y.mul(halfHeight)))
  mat.positionNode=Fn(()=>{
    const world=center.add(rotate(p.mul(size)))
    const {speed,force}=stage.wind
    const hold=smoothstep(brush?0:1.08,brush?1:10,p.y.add(bounds.x))
    const along=world.x.mul(.093).sub(world.z.mul(.033))
    const front=along.sub(speed.mul(1.09)).add(hold.mul(.42))
    const gust=front.sin().mul(.5).add(.5).pow2()
    const bend=front.mul(.53).sin().mul(.38).add(.29).add(gust.mul(.59))
      .add(world.z.mul(.15).add(along).sub(speed.mul(1.83)).sin().mul(.17))
    const drift=front.mul(.77).add(speed.mul(.39)).cos().mul(.23).sub(bend.mul(.32))
    const wind=vec3(bend,bend.mul(-.073),drift).mul(hold).mul(force).mul(brush?.123:.194)
    return active?active.select(world.add(wind),root):world.add(wind)
  })()

  const unit=v.x.abs().add(v.z.abs()).add(v.y.max(0)).max(.00001)
  const grid=vec2(v.x.add(v.z),v.x.sub(v.z)).div(unit).add(1).mul(3.5).clamp(0,7)
  const base=grid.floor().min(6),f=grid.sub(base)
  const side=f.x.greaterThan(f.y).select(vec2(1,0),vec2(0,1))
  const weights=vec3(f.x.max(f.y).oneMinus(),f.x.sub(f.y).abs(),f.x.min(f.y))
  const origin=vec2(slot.mod(4),slot.div(4).floor()).mul(GRID)
  const flat=node=>node.toVarying().setInterpolation('flat')
  // The unnormalised eye ray is affine over the quad. Perspective-correct
  // interpolation keeps t in the same units across the three projections.
  const ray=local.sub(p).div(local.length().max(.0001))
  const views=[base,base.add(side),base.add(1)]
  const project=q=>views.map(cell=>reproject(cell,q,bounds.yz.div(bounds.w)).toVarying())
  const surface=resolve(...project(p.div(bounds.w)),...project(ray),
    flat(vec4(origin.add(base),side)),flat(weights),texture(atlas.color),texture(atlas.shape),sampler(texture(atlas.color)))
  const data=surface.element(2)
  const pigment=brush?surface.element(0):surface.element(0).mul(
    mix(vec3(.98),flat(attribute('color','vec4').rgb.mul(standTint(root.xz))),data.y))
  mat.colorNode=vec4(pigment,data.z)
  // Apply the inverse transpose of the very same nonuniform instance
  // transform that projected the nursery mesh. Rotate into world space.
  const transform=flat(vec4(yaw,size.x.div(size.y),size.x.div(size.z)))
  const n=surface.element(1).mul(vec3(1,transform.zw))
  const normal=vec3(dot(n.xz,transform.xy),n.y,dot(n.xz,vec2(transform.y.negate(),transform.x))).normalize()
  const light=canopyLight(stage,normal,data.x,data.y)
  mat.setupOutgoingLight=()=>light
  return mat
}
