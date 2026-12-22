import test from 'node:test'
import assert from 'node:assert/strict'

// The real WebGPURenderer of this checkout on a device that only takes notes.
// Two of them are driven through the same frames, one with the remembered
// light keys, and every command they send has to be the same.
globalThis.GPUShaderStage={VERTEX:1,FRAGMENT:2,COMPUTE:4}
globalThis.GPUBufferUsage={MAP_READ:1,MAP_WRITE:2,COPY_SRC:4,COPY_DST:8,INDEX:16,VERTEX:32,UNIFORM:64,STORAGE:128,INDIRECT:256,QUERY_RESOLVE:512}
globalThis.GPUTextureUsage={COPY_SRC:1,COPY_DST:2,TEXTURE_BINDING:4,STORAGE_BINDING:8,RENDER_ATTACHMENT:16}
globalThis.GPUMapMode={READ:1,WRITE:2}
globalThis.GPUColorWrite={RED:1,GREEN:2,BLUE:4,ALPHA:8,ALL:15}
globalThis.GPURenderBundleEncoder=class {}
globalThis.self={requestAnimationFrame:()=>1,cancelAnimationFrame(){}}
Object.defineProperty(globalThis.navigator,'gpu',{configurable:true,value:{getPreferredCanvasFormat:()=>'bgra8unorm'}})

const T=await import('three/webgpu')
const TSL=await import('three/tsl')
const {lightKeys}=await import('../src/light-keys.js')
const {drawReplay}=await import('../src/draw-replay.js')
const {renderStorage}=await import('../src/render-storage.js')
const {demandLights}=await import('../src/shader-demand.js')

// `record:false` keeps the calls and drops the notes, for timing.
function fakeGPU({record=true,timestamps=false}={}){
  const log=[]
  let ids=0
  const thing=(kind,extra)=>Object.assign({kind,id:++ids},extra)
  const say=value=>{
    if(value===null||typeof value!=='object')return value
    if(value.kind)return value.kind+value.id
    if(ArrayBuffer.isView(value))return Buffer.from(value.buffer,value.byteOffset,value.byteLength).toString('base64')
    if(Array.isArray(value))return value.map(say)
    const out={}
    // Labels carry global node and context numbers, which differ between
    // two renderers in one process.
    for(const key of Object.keys(value))if(value[key]!==undefined)
      out[key]=key==='label'?String(value[key]).replace(/\d+/g,'#'):say(value[key])
    return out
  }
  const note=record?(on,what,args)=>log.push(JSON.stringify([on,what,...args.map(say)])):()=>{}
  const methods=(on,names)=>Object.fromEntries(names.map(name=>[name,record?(...args)=>note(on.kind+on.id,name,args):()=>{}]))
  const encoder=(kind,names)=>{const on=thing(kind);return Object.assign(on,methods(on,names))}
  const make=(kind,extra)=>descriptor=>{
    const made=thing(kind,extra?.(descriptor))
    note('device','create '+made.kind+made.id,kind==='module'||kind==='rp'||kind==='cp'?[{label:descriptor.label??''}]:[descriptor??null])
    return made
  }
  const texture=make('texture',({size,format,sampleCount=1,mipLevelCount=1,dimension='2d',usage})=>({
    width:size.width??size[0],height:size.height??size[1],depthOrArrayLayers:size.depthOrArrayLayers??size[2]??1,
    format,sampleCount,mipLevelCount,dimension,usage,destroy(){note('texture','destroy',[])}}))
  const layout=make('bgl')
  const pipeline=()=>({getBindGroupLayout:()=>layout({})})
  const features=new Set(['core-features-and-limits'])
  if(timestamps)features.add('timestamp-query')
  const device={
    features,lost:new Promise(()=>{}),
    limits:{minUniformBufferOffsetAlignment:256,maxComputeWorkgroupsPerDimension:65535,maxTextureDimension2D:8192,maxUniformBufferBindingSize:65536},
    createShaderModule:make('module',()=>({getCompilationInfo:async()=>({messages:[]})})),
    createBuffer:make('buffer',({size,usage})=>({size,usage,destroy(){},getMappedRange:()=>new ArrayBuffer(size),unmap(){}})),
    createTexture(descriptor){
      const made=texture(descriptor)
      made.createView=view=>{const out=thing('view');note('texture'+made.id,'createView '+out.id,[view??null]);return out}
      return made
    },
    createSampler:make('sampler'),createBindGroupLayout:layout,createPipelineLayout:make('layout'),
    createBindGroup:make('group'),createRenderPipeline:make('rp',pipeline),createComputePipeline:make('cp',pipeline),
    createQuerySet:make('queries',()=>({destroy(){}})),
    createCommandEncoder(descriptor){
      const on=encoder('commands',['copyTextureToTexture','copyBufferToBuffer','copyTextureToBuffer','resolveQuerySet'])
      note('device','create '+on.kind+on.id,[descriptor??null])
      on.beginRenderPass=pass=>{
        const made=encoder('render',['setPipeline','setBindGroup','setVertexBuffer','setIndexBuffer','draw','drawIndexed',
          'setViewport','setScissorRect','executeBundles','setStencilReference','setBlendConstant','end'])
        note(on.kind+on.id,'beginRenderPass '+made.id,[pass])
        return made
      }
      on.beginComputePass=pass=>{
        const made=encoder('compute',['setPipeline','setBindGroup','dispatchWorkgroups','end'])
        note(on.kind+on.id,'beginComputePass '+made.id,[pass])
        return made
      }
      on.finish=()=>thing('buffers')
      return on
    },
    createRenderBundleEncoder(descriptor){
      const on=encoder('bundle',['setPipeline','setBindGroup','setVertexBuffer','setIndexBuffer','draw','drawIndexed'])
      note('device','create '+on.kind+on.id,[descriptor??null])
      on.finish=()=>thing('bundled')
      return on
    },
    pushErrorScope(){},popErrorScope:async()=>null,
    queue:{
      submit:list=>note('queue','submit',[list]),
      writeBuffer(buffer,offset,data,from=0,size){
        if(!record)return
        const view=ArrayBuffer.isView(data),unit=view?data.BYTES_PER_ELEMENT:1
        const bytes=size===undefined?data.byteLength-from*unit:size*unit
        note('queue','writeBuffer',[buffer,offset,new Uint8Array(view?data.buffer:data,(view?data.byteOffset:0)+from*unit,bytes)])
      },
      writeTexture:(to,data,layout,size)=>note('queue','writeTexture',[to,data,layout,size]),
      copyExternalImageToTexture:()=>note('queue','copyExternalImageToTexture',[])
    }
  }
  const context={configure(){},unconfigure(){},
    getCurrentTexture:()=>device.createTexture({size:{width:canvas.width,height:canvas.height},format:'bgra8unorm',usage:16})}
  const canvas={width:300,height:150,style:{},getContext:()=>context,setAttribute(){},addEventListener(){},removeEventListener(){}}
  return {device,canvas,log}
}

// A small version of the game's frame: a lit, shadowed street inside a pass
// node, render-to-texture quads that update from inside the output quad,
// a reprojection with swapped histories, cloud stripes, two tiny windscreen
// scenes, and compute lists with a ping-pong of its own.
async function world({keep=false,record=true,timestamps=false}={}){
  const gpu=fakeGPU({record,timestamps})
  const renderer=new T.WebGPURenderer({canvas:gpu.canvas,device:gpu.device,antialias:true,alpha:false,
    reversedDepthBuffer:true,trackTimestamp:timestamps})
  demandLights(renderer)
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.shadowMap.enabled=true
  renderer.info.autoReset=false
  await renderer.init()
  renderStorage(renderer.backend)
  renderer.setSize(640,360,false)
  const {Fn,texture,uv,vec2,vec3,vec4,float,uniform,rtt,storageTexture,textureStore,instanceIndex,instancedArray,uvec2,ivec2,pass}=TSL

  const scene=new T.Scene()
  scene.fog=new T.Fog(0x8899aa,2,60)
  const camera=new T.PerspectiveCamera(60,16/9,.1,100)
  camera.position.set(0,3,9);camera.lookAt(0,0,0)
  const sun=new T.DirectionalLight(0xffffff,2)
  sun.position.set(3,6,2);sun.castShadow=true;sun.shadow.mapSize.set(64,64)
  scene.add(sun)
  const box=new T.BoxGeometry()
  const meshes=Array.from({length:7},(_,i)=>{
    const mesh=new T.Mesh(box,new T.MeshStandardMaterial({color:0x334455+i*999}))
    mesh.position.x=i-3;mesh.castShadow=mesh.receiveShadow=true
    scene.add(mesh)
    return mesh
  })
  renderer.setRenderTarget(null)

  const data=(seed,size=4)=>{
    const map=new T.DataTexture(new Uint8Array(size*size*4).map((_,i)=>(i*seed)&255),size,size)
    map.needsUpdate=true
    return map
  }
  const noise=data(7),other=data(11,8)
  const source=texture(noise)
  const strength=uniform(.5),gain=uniform(.25),drift=uniform(new T.Vector2(.1,.2))
  let frames=0
  const counted=uniform(0).onRenderUpdate(()=>frames+.5)
  const perObject=uniform(0).onObjectUpdate(()=>frames+.25)

  const view=pass(scene,camera)
  const color=view.getTextureNode('output'),depth=view.getTextureNode('depth')
  const ao=rtt(vec4(depth.sample(uv()).r.mul(strength),source.sample(uv().add(drift)).gb,counted),null,null,{depthBuffer:false})
  ao.setResolutionScale(.5)
  const blur=rtt(ao.sample(uv()).add(color.mul(gain)).add(perObject.mul(.001)),null,null,{depthBuffer:false})

  const lookup=new T.StorageTexture(64,64),ping=new T.StorageTexture(64,64),pong=new T.StorageTexture(64,64)
  const store=storageTexture(ping),previous=texture(pong)
  const cells=instancedArray(256,'vec4')
  const step=uniform(.125)
  const kernels=[
    Fn(()=>{textureStore(lookup,uvec2(instanceIndex,0),source.sample(vec2(.5)).level(0).mul(strength))})().compute(64,[64]).setName('seed'),
    Fn(()=>{textureStore(store,uvec2(instanceIndex,1),previous.level(0).add(step))})().compute(64,[64]).setName('history'),
    Fn(()=>{cells.element(instanceIndex).assign(vec4(step,strength,0,1))})().compute(256,[64]).setName('clusters')
  ]
  const single=Fn(()=>{textureStore(lookup,uvec2(instanceIndex,2),vec4(gain))})().compute(64,[64]).setName('single')

  const quadOf=(node,name)=>{
    const material=new T.NodeMaterial()
    material.fragmentNode=node;material.name=name
    const quad=new T.QuadMesh(material)
    quad.name=name
    return quad
  }
  const target=(w,h,options)=>new T.RenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false,...options})

  // Reprojection with two histories that trade places every frame.
  let write=target(320,180),read=target(320,180)
  const past=texture(read.texture)
  const bounce=quadOf(past.sample(uv()).mul(.82).add(source.sample(uv())).add(gain),'bounce')
  const jobs=[target(128,64),target(128,64)]
  const clouds=quadOf(source.sample(uv().mul(drift)).add(counted),'clouds')
  const blend=quadOf(vec4(strength),'blend')
  blend.material.transparent=true;blend.material.blending=T.AdditiveBlending
  const deep=target(64,64,{depthBuffer:true}),solid=target(64,64)
  const shared=quadOf(vec4(gain,strength,0,1),'first')
  const first=shared.material,second=quadOf(source.sample(uv()).bgra,'second').material
  const lens=quadOf(source.sample(uv()).add(strength),'lens')

  const eye=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const film=target(64,64),negative=target(640,360)
  const drop=new T.MeshBasicNodeMaterial();drop.colorNode=vec4(uv(),gain,1)
  const pane=new T.MeshBasicNodeMaterial();pane.colorNode=texture(film.texture).add(strength)
  const atlas=new T.Scene(),glass=new T.Scene()
  atlas.add(new T.Mesh(new T.PlaneGeometry(1,1),drop))
  const windows=new T.Mesh(new T.PlaneGeometry(1.5,1.5),pane)
  glass.add(new T.Mesh(new T.PlaneGeometry(2,2),drop),windows)

  const pipeline=new T.RenderPipeline(renderer)
  pipeline.outputColorTransform=false
  pipeline.outputNode=color.mul(blur.r).add(texture(lookup).mul(.1)).add(texture(write.texture).mul(gain))

  const stage={renderer,scene,sun}
  const draws=drawReplay(stage)
  const keys=keep?lightKeys(renderer):null

  const into=(quad,to)=>{
    renderer.setRenderTarget(to)
    quad.render(renderer)
  }
  const mrt=TSL.mrt({output:TSL.output})
  const it={gpu,renderer,scene,camera,sun,meshes,keys,draws,noise,other,source,strength,gain,drift,step,kernels,single,
    mrt,useMRT:false,early:false,fresh:false,
    ao,blur,pipeline,bounce,clouds,blend,shared,first,second,lens,jobs,deep,solid,film,negative,atlas,glass,windows,store,previous,
    bounceFrame(){
      const to=write,from=read
      past.value=from.texture
      into(bounce,to)
      read=to;write=from
    },
    frame(){
      renderer._nodes.nodeFrame.frameId++
      renderer.info.reset()
      frames++
      // Ping-pong of the compute history.
      const front=frames&1?ping:pong,back=frames&1?pong:ping
      store.value=front;previous.value=back
      renderer.compute(kernels)
      renderer.compute(single)
      const old=renderer.getRenderTarget(),clear=renderer.autoClear
      renderer.autoClear=false
      const job=jobs[frames>>1&1]
      job.scissorTest=true
      job.scissor.set(frames*4%96,0,32,64)
      job.viewport.set(0,0,128,frames&4?32:64)
      renderer.setMRT(it.useMRT?mrt:null)
      into(clouds,job)
      renderer.setMRT(null)
      renderer.autoClear=clear
      it.bounceFrame()
      renderer.setClearColor(0,0)
      renderer.setRenderTarget(film)
      renderer.render(atlas,eye)
      renderer.setRenderTarget(negative)
      renderer.render(glass,eye)
      renderer.setClearColor(0x000000,1)
      into(blend,solid)
      into(shared,deep)
      // A re-created depth target needs one clear of its own when the pass
      // does not clear it.
      if(it.fresh){
        deep.dispose()
        renderer.autoClear=false
        into(shared,deep)
        renderer.autoClear=true
      }
      shared.material=frames&1?second:first
      into(shared,solid)
      shared.material=first
      into(lens,null)
      renderer.setRenderTarget(old)
      // The same quad outside the output quad, one level less deep.
      if(it.early)ao.updateBefore({renderer})
      pipeline.render()
    },
    state(){
      const {info}=renderer,{nodeFrame}=renderer._nodes
      return JSON.stringify({calls:info.calls,render:info.render,compute:info.compute,memory:info.memory,
        renderId:nodeFrame.renderId,depth:renderer._callDepth,context:renderer._currentRenderContext===null,
        autoClear:renderer.autoClear,target:renderer.getRenderTarget()===null,frames})
    }
  }
  return it
}

// What changes on which frame. Both worlds see all of it, except the switch.
const script={
  4:w=>{w.strength.value=.75;w.gain.value=.5;w.drift.value.set(.3,.4);w.step.value=.5},
  6:w=>w.renderer.setSize(800,450,false),
  8:w=>w.source.value=w.other,
  9:w=>w.clouds.material.dispose(),
  10:w=>w.lens.material.needsUpdate=true,
  11:w=>w.other.needsUpdate=true,
  12:w=>w.keys&&(w.keys.enabled=false),
  14:w=>w.keys&&(w.keys.enabled=true),
  15:w=>w.renderer.lighting.enabled=false,
  17:w=>w.renderer.lighting.enabled=true,
  18:w=>w.renderer.shadowMap.enabled=false,
  19:w=>{w.renderer.shadowMap.enabled=true;w.renderer.setClearColor(0x102030,.5)},
  20:w=>{w.solid.dispose();w.deep.dispose()},
  21:w=>{w.jobs[0].texture.type=T.FloatType;w.jobs[0].texture.needsUpdate=true;w.jobs[0].dispose()},
  22:w=>{w.bounce.material.side=T.DoubleSide;w.shared.receiveShadow=true},
  24:w=>{for(const kernel of w.kernels)kernel.dispose()},
  25:w=>w.first.dispose(),
  26:w=>w.ao.setResolutionScale(.25),
  27:w=>{w.deep.setSize(32,48);w.negative.setSize(320,200);w.meshes[2].visible=false},
  29:w=>w.lens.material.transparent=true,
  30:w=>w.lens.material.transparent=false,
  31:w=>w.windows.material.dispose(),
  32:w=>w.clouds.material.needsUpdate=true,
  34:w=>w.early=true,
  37:w=>w.early=false,
  38:w=>{w.clouds.material.transparent=true;w.clouds.material.side=T.DoubleSide},
  40:w=>{w.clouds.material.transparent=false;w.clouds.material.side=T.FrontSide},
  42:w=>w.useMRT=true,
  44:w=>w.useMRT=false,
  46:w=>w.renderer.setClearDepth(.5),
  48:w=>w.clouds.geometry=w.clouds.geometry.clone(),
  50:w=>w.clouds.geometry.setAttribute('uv',w.clouds.geometry.attributes.uv.clone()),
  55:w=>w.bounce.material.needsUpdate=true,
  57:w=>{w.jobs[1].samples=4;w.jobs[1].dispose()},
  62:w=>w.clouds.layers.set(3),
  65:w=>w.clouds.layers.set(0),
  67:w=>w.fresh=true,
  69:w=>w.fresh=false
}

async function compare(options){
  // Three builds some nodes on first use and lays uniforms out by node
  // number. Build them all before the two worlds that are compared.
  const spare=await world(options)
  for(let i=0;i<2;i++)spare.frame()
  const stock=await world(options),mine=await world({...options,keep:true})
  let commands=0
  for(let i=1;i<=72;i++){
    for(const w of [stock,mine]){
      w.gpu.log.length=0
      script[i]?.(w)
      w.frame()
    }
    const a=stock.gpu.log,b=mine.gpu.log
    const at=a.findIndex((line,j)=>line!==b[j])
    assert.equal(at,-1,`frame ${i}, command ${at}:\n stock ${a[at]?.slice(0,300)}\n kept ${b[at]?.slice(0,300)}`)
    assert.equal(b.length,a.length,'frame '+i)
    assert.equal(mine.state(),stock.state(),'frame '+i)
    commands+=a.length
  }
  return {stock,mine,commands}
}

test('every command of quads and compute is the same, through resizes, swaps, disposals and the switch',async()=>{
  const {mine,commands}=await compare()
  assert.ok(commands>8000,String(commands))
  assert.ok(mine.keys.reused>700,String(mine.keys.reused))
})

test('lights, fog and each switch of the renderer give their own answer',()=>{
  let asked=0
  const {LightsNode}=T
  const renderer={_nodes:{getCacheKey(){return ++asked}},getOutputRenderTarget:()=>null,
    lighting:{enabled:true},shadowMap:{enabled:true,type:1}}
  const keys=lightKeys(renderer),nodes=renderer._nodes,scene={},list=new LightsNode(),other=new LightsNode()
  const first=nodes.getCacheKey(scene,list)
  assert.equal(nodes.getCacheKey(scene,list),first)
  assert.notEqual(nodes.getCacheKey(scene,other),first)
  renderer.lighting.enabled=false
  const dark=nodes.getCacheKey(scene,list)
  assert.notEqual(dark,first)
  renderer.lighting.enabled=true
  renderer.shadowMap.type=2
  assert.ok(![first,dark].includes(nodes.getCacheKey(scene,list)))
  renderer.shadowMap.type=1
  assert.equal(nodes.getCacheKey(scene,list),first)
  // Everything with a light, a fog or another kind of list is asked anew.
  for(const [where,what] of [[{fog:{}},list],[{environment:{}},list],[scene,new LightsNode().setLights([new T.PointLight()])]])
    assert.notEqual(nodes.getCacheKey(where,what),nodes.getCacheKey(where,what))
  keys.enabled=false
  assert.notEqual(nodes.getCacheKey(scene,list),first)
})
