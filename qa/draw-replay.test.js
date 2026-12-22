import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,DynamicDrawUsage,Mesh,MeshStandardMaterial,PerspectiveCamera,RenderObjectRefreshType} from 'three'
import {MaterialReferenceNode,Node,NodeFrame,UniformNode} from 'three/webgpu'
import {drawReplay} from '../src/draw-replay.js'

const {NONE,SHARED,FULL}=RenderObjectRefreshType

// The smallest renderer that answers what the replay asks of Three r187.
// `three` lists the meshes that took Three's own path, `gpu` the commands.
function rig({nodes=()=>[],refresh=()=>NONE,after=[],write=()=>{}}={}){
  const data=new Map(),three=[],gpu=[],uploads=[],forgotten=[]
  const get=key=>data.get(key)??(data.set(key,{}),data.get(key))
  const frame=new NodeFrame()
  const encoder={}
  for(const name of ['setPipeline','setBindGroup','setIndexBuffer','setVertexBuffer','draw','drawIndexed'])
    encoder[name]=(...args)=>gpu.push([name,...args])
  const context={occlusionQueryCount:0},scene={fog:{},overrideMaterial:null}
  const objects=new Map(),states=new Map()
  const updateBinding=b=>uploads.push(b)
  const backend={isWebGPUBackend:true,get,draw(){},_draw(){},getBufferAttribute:a=>a,updateBinding}
  const renderer={
    backend,_currentRenderContext:context,_currentRenderBundle:null,contextNode:{id:1,version:0},
    info:{calls:1,update(){}},shadowMap:{type:1},
    _nodes:{nodeFrame:frame,updateForRender(){},updateBefore(){},getCacheKey:()=>7,updateGroup:()=>true,
      getNodeFrameForRender(ro){frame.object=ro.object;frame.material=ro.material;return frame},
      needsRefresh:ro=>refresh(ro)},
    _bindings:{backend:{updateBinding},updateForRender(ro){write();uploads.push(['all',ro.object.name])},
      updateSharedForRender(){},_update(group){write();uploads.push(['local',group.name])}},
    _geometries:{attributes:{disposeVersion:0},updateForRender(ro){uploads.push(['geometry',ro.object.name])}},
    _pipelines:{isReady:()=>true},
    _renderObjects(list){for(const item of list)three.push(item.object.name)},
    renderObject(object,_scene,camera,geometry,material,group,lights,clippingContext){
      three.push(object.name)
      renderer._pipelines.isReady(renderObject(object,geometry,material,lights,clippingContext,camera))
    },
    _renderObjectDirect(){}
  }
  renderer._handleObjectFunction=renderer._renderObjectDirect
  renderer._currentRenderObjectFunction=renderer.renderObject
  get(context).currentPass=encoder
  function renderObject(object,geometry,source,lights,clippingContext,camera){
    const material=scene.overrideMaterial??source,key=object.name+material.uuid
    if(objects.has(key))return objects.get(key)
    const ro={object,geometry,material,_sourceMaterial:source,lightsNode:lights,clippingContext,camera,context,
      clippingContextCacheKey:null,attributesId:{position:1,normal:2},pipeline:{},_geometries:renderer._geometries,
      getNodeBuilderState(){
        if(!states.has(material))states.set(material,{updateBeforeNodes:[],updateNodes:nodes(material),updateAfterNodes:after})
        return states.get(material)
      },
      getBindings:()=>groups,getAttributes:()=>[geometry.attributes.position,geometry.attributes.normal],
      getVertexBuffers:()=>[geometry.attributes.position,geometry.attributes.normal],
      getMonitor:()=>({renderObjects:{delete:o=>forgotten.push(o.object.name)}}),onDispose(){}}
    const groups=[{name:object.name,bindings:[{}]}]
    get(ro.pipeline).pipeline='pipeline '+material.uuid
    get(groups[0]).group='group '+object.name
    objects.set(key,ro)
    return ro
  }
  const stage={renderer,scene,sun:{shadow:{}}}
  const replay=drawReplay(stage),camera=new PerspectiveCamera(),lights={}
  const list=Array.from({length:6},(_,i)=>{
    const object=new Mesh(new BoxGeometry(),new MeshStandardMaterial())
    object.name='m'+i;object.castShadow=true
    return {object,geometry:object.geometry,material:object.material,group:null,clippingContext:null}
  })
  // One render pass, returning what each side did.
  const render=()=>{
    three.length=gpu.length=uploads.length=forgotten.length=0
    get(context).currentSets={attributes:{},bindingGroups:[],pipeline:null,index:null}
    renderer.info.calls++;frame.renderId++
    renderer._renderObjects(list,camera,scene,lights)
    return {three:[...three],gpu:[...gpu],uploads:[...uploads],forgotten:[...forgotten]}
  }
  return {renderer,scene,stage,replay,list,render,objects,encoder}
}
const names=['m0','m1','m2','m3','m4','m5']

test('a second visit issues the same draws without asking Three',()=>{
  const {render,list}=rig()
  assert.deepEqual(render().three,names)
  const {three,gpu}=render()
  assert.deepEqual(three,[])
  assert.deepEqual(gpu.filter(c=>c[0]==='drawIndexed'),list.map(()=>['drawIndexed',36,1,0,0,0]))
  assert.deepEqual(gpu.filter(c=>c[0]==='setBindGroup').map(c=>c[2]),names.map(n=>'group '+n))
  assert.equal(gpu.filter(c=>c[0]==='setPipeline').length,6)
})

test('a hidden instance count and an empty draw range issue nothing',()=>{
  const {render,list}=rig()
  render()
  list[0].object.count=0
  list[1].object.geometry.setDrawRange(0,0)
  list[2].object.geometry.setDrawRange(6,12)
  const draws=render().gpu.filter(c=>c[0]==='drawIndexed')
  assert.equal(draws.length,5)
  assert.deepEqual(draws[0],['drawIndexed',0,1,0,0,0])
  assert.deepEqual(draws[1],['drawIndexed',12,1,6,0,0])
})

test('any changed input sends that one mesh back to Three and is recorded again',()=>{
  const changes={
    material:o=>{o.material.needsUpdate=true},
    culling:o=>{o.material.side=2},
    blending:o=>{o.material.depthWrite=false},
    receiver:o=>{o.receiveShadow=true},
    stream:o=>{o.geometry.setAttribute('position',o.geometry.attributes.position.clone())},
    index:o=>{o.geometry.setIndex(o.geometry.index.clone())},
    mirror:o=>{o.matrixWorld.makeScale(-1,1,1)}
  }
  for(const [name,change] of Object.entries(changes)){
    const {render,list}=rig()
    render()
    change(list[3].object)
    assert.deepEqual(render().three,['m3'],name)
  }
})

test('a disposed render object is never drawn again from its record',()=>{
  const {render,objects}=rig()
  render()
  for(const ro of objects.values())if(ro.object.name==='m2')ro.onDispose()
  assert.deepEqual(render().three,['m2'])
})

test('a moved mesh writes its own fields and a changed vertex buffer is uploaded first',()=>{
  let type=NONE
  const local=new UniformNode(1).onObjectUpdate(()=>2)
  const {render,list}=rig({nodes:()=>[local],refresh:ro=>ro.object.name==='m1'?type:NONE})
  render()
  type=FULL
  assert.equal(render().three.length,0)
  assert.deepEqual(render().uploads.map(u=>u[1]),['m1'])
  list[1].geometry.attributes.position.needsUpdate=true
  const {uploads,three}=render()
  assert.deepEqual(three,[])
  assert.deepEqual(uploads[0],['geometry','m1'])
  assert.deepEqual(render().uploads.filter(u=>u[0]==='geometry'),[])
})

// The survey answers a refresh only once: it notes the new values, and the
// next question finds nothing to do. Freeing a room anywhere in the street
// must not turn that one answer into a lost update.
test('a change seen after other geometry was freed is still written',()=>{
  const seen=new Map(),tint={m4:1}
  const {render,renderer}=rig({nodes:()=>[new UniformNode(1).onObjectUpdate(()=>2)],refresh:ro=>{
    const {name}=ro.object,now=(tint[name]??0)+':'+renderer._geometries.attributes.disposeVersion
    if(seen.get(name)===now)return SHARED
    seen.set(name,now)
    return FULL
  }})
  render();render()
  assert.deepEqual(render().uploads.filter(u=>u[0]!=='geometry'),[])
  renderer._geometries.attributes.disposeVersion++
  tint.m4=2
  const {three,uploads}=render()
  assert.deepEqual(three,[])
  assert.deepEqual(uploads.filter(u=>u[1]==='m4').map(u=>u[0]),['geometry','all'])
  assert.deepEqual(render().uploads.filter(u=>u[0]==='geometry'),[],'Settled again')
})

test('a stream uploaded again by another mesh is bound from its new buffer',()=>{
  const {render,renderer,list}=rig()
  const {position}=list[2].geometry.attributes,{index}=list[2].geometry,{backend}=renderer
  render()
  const old=backend.get(position).buffer='old stream'
  backend.get(index).buffer='old index'
  const bound=name=>render().gpu.filter(c=>c[0]===name).map(c=>c[name==='setIndexBuffer'?1:2])
  assert.ok(bound('setVertexBuffer').includes(old))
  const fresh={buffer:'new stream'},indices={buffer:'new index'},{get}=backend
  backend.get=key=>key===position?fresh:key===index?indices:get(key)
  renderer._geometries.attributes.disposeVersion++
  const streams=bound('setVertexBuffer')
  assert.ok(streams.includes('new stream')&&!streams.includes(old))
  assert.ok(bound('setIndexBuffer').includes('new index'))
})

test('recording a mesh again adds no second dispose hook',()=>{
  const {render,list,objects}=rig()
  render()
  const ro=[...objects.values()].find(ro=>ro.object.name==='m1'),hook=ro.onDispose
  for(let i=0;i<3;i++){
    list[1].material.needsUpdate=true
    assert.deepEqual(render().three,['m1'])
  }
  assert.equal(ro.onDispose,hook)
  hook()
  assert.deepEqual(render().three,['m1'])
})

// Every caster shares the sun's material. Its cut-out, displacement and side
// have to be in place when the refresh test and the uniforms read them.
test('each shadow caster is tested and written with its own cut-out',()=>{
  const shadow=new MeshStandardMaterial({side:2})
  shadow.isShadowPassMaterial=true
  const reads=[],written=[]
  const threshold=new MaterialReferenceNode('alphaTest','float',shadow)
  threshold.setNodeType('float')
  const {scene,render,list}=rig({nodes:()=>[threshold],refresh:ro=>{
    reads.push([ro.object.name,shadow.alphaTest,shadow.alphaMap?.name,shadow.side,shadow.displacementScale])
    return FULL
  },write:()=>written.push(threshold.node.value)})
  scene.overrideMaterial=shadow
  const map={name:'leaves',isTexture:true}
  list[0].material.alphaTest=.4;list[0].material.alphaMap=map
  list[1].material.shadowSide=1;list[1].material.displacementScale=3
  list[5].object.castShadow=false
  render()
  reads.length=written.length=0
  const {three,gpu}=render()
  assert.deepEqual(three,[])
  assert.equal(gpu.filter(c=>c[0]==='drawIndexed').length,5)
  assert.deepEqual(reads,[['m0',.4,'leaves',1,1],['m1',0,undefined,1,3],
    ['m2',0,undefined,1,1],['m3',0,undefined,1,1],['m4',0,undefined,1,1]])
  assert.deepEqual(written,[.4,0,0,0,0])
  assert.equal(shadow.side,2)
  assert.equal(shadow.displacementScale,1)
})

test('two-pass glass, wireframes, after-draw callbacks and update-after nodes are not recorded',()=>{
  const cases={
    transparent:o=>{o.material.transparent=true;o.material.side=2},
    wireframe:o=>{o.material.wireframe=true},
    after:o=>{o.onAfterRender=()=>{}}
  }
  for(const [name,change] of Object.entries(cases)){
    const {render,list}=rig()
    change(list[0].object)
    render()
    assert.deepEqual(render().three,['m0'],name)
  }
  const late=rig({after:[new Node()]})
  late.render()
  assert.deepEqual(late.render().three,names)
})

test('a full refresh of a dynamic stream always passes through the upload',()=>{
  const moving=rig({refresh:()=>FULL})
  moving.list[0].geometry.attributes.position.setUsage(DynamicDrawUsage)
  moving.render()
  assert.deepEqual(moving.render().uploads.filter(u=>u[0]==='geometry'),[['geometry','m0']])
})

test('an instrumented renderer, another scene, a bundle and an unknown revision keep the stock path',()=>{
  const {renderer,render,replay,list,scene}=rig()
  render()
  const all=()=>render().three.length
  assert.equal(all(),0)
  replay.enabled=false
  assert.equal(all(),6)
  replay.enabled=true
  const {draw}=renderer.backend
  renderer.backend.draw=()=>{}
  assert.equal(all(),6)
  renderer.backend.draw=draw
  renderer._currentRenderBundle={}
  assert.equal(all(),6)
  renderer._currentRenderBundle=null
  scene.overrideMaterial=new MeshStandardMaterial()
  assert.equal(all(),6)
  scene.overrideMaterial=null
  assert.equal(all(),0)
  assert.equal(replay.accepts(list,new PerspectiveCamera(),{},null),false)
  assert.equal(drawReplay({renderer:{backend:{isWebGPUBackend:false}}}),null)
})
