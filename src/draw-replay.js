import {REVISION,RenderObjectRefreshType,Object3D,DynamicDrawUsage,CustomBlending,VSMShadowMap,FrontSide,BackSide,DoubleSide} from 'three'
import {Node,ReferenceNode} from 'three/webgpu'
import {renderGroup} from 'three/tsl'
import {localField,sharedUniforms} from './site-bindings.js'

// Three r187 looks every draw up again from scratch: a five-level weak map,
// two hashes, the list of update nodes, thirty pipeline fields and a weak
// lookup for each buffer. In the street that costs more than the native
// commands. Keep the answers of the last complete visit beside the mesh,
// check the inputs they were derived from, and issue the same commands.
// Anything unfamiliar or changed goes through Three, which leaves a new
// record. No command is replayed for an object the camera did not select.
const {NONE,SHARED}=RenderObjectRefreshType
const hooks=Object3D.prototype
// The sun draws every caster with one shadow material. Three lends it these
// properties of the caster for the length of the draw, and both the refresh
// test and the uniforms read them from there.
const opposite={[FrontSide]:BackSide,[BackSide]:FrontSide,[DoubleSide]:DoubleSide}
export function lend(shadow,m){
  shadow._alphaTest=m.alphaTest // bypass the setter, which bumps the version
  shadow.alphaMap=m.alphaMap
  shadow.displacementMap=m.displacementMap
  shadow.displacementScale=m.displacementScale
  shadow.displacementBias=m.displacementBias
  shadow.transparent=m.transparent||m.transmission>0||
    m.transmissionNode&&m.transmissionNode.isNode||m.backdropNode&&m.backdropNode.isNode
  shadow.side=m.shadowSide!==null?m.shadowSide:opposite[m.side]
}

// One compiled shader within one render context. Its camera, fog, sun and
// lamp fields are the same for every mesh, so one visit per view is enough.
// A nested shadow or mirror render overwrites them. Three numbers renders
// and compute passes as they begin, which dates each visit exactly.
export class ViewPlan {
  call=-1
  render=-1
  constructor(state,groups,sources){
    const {updateBeforeNodes,updateNodes,updateAfterNodes}=state
    this.before=updateBeforeNodes
    this.after=updateAfterNodes.length>0
    // A callback that depends on the mesh cannot be taken once per view.
    this.steady=updateBeforeNodes.every(node=>node.getUpdateBeforeType===Node.prototype.getUpdateBeforeType&&
      node.updateReference===Node.prototype.updateReference&&(node.updateBeforeType==='render'||node.updateBeforeType==='frame'))
    // A plain field needs nothing but its callback. A reference first has
    // to find its material or mesh. Neither depends on when it last ran.
    this.view=[];this.fields=[];this.references=[];this.custom=[]
    for(const node of updateNodes){
      if(perView(node,sources))this.view.push(node)
      else if(!localField(node))this.custom.push(node)
      else if(node.updateReference===Node.prototype.updateReference)this.fields.push(node)
      else this.references.push(node)
    }
    this.shared=sharedUniforms(groups)
    this.local=groups.map((group,i)=>group.bindings.some(b=>!b.groupNode?.shared)?i:-1).filter(i=>i>=0)
  }
}

export function perView(node,sources){
  if(node.getUpdateType!==Node.prototype.getUpdateType)return false
  const type=node.updateType
  if(type==='render'||type==='frame')return node.updateReference===Node.prototype.updateReference
  // Three calls these per object, but the source is the scene's own fog
  // or sun and the destination is the block shared by the whole view.
  return type==='object'&&node.constructor===ReferenceNode&&node.node?.groupNode===renderGroup&&
    !!node.object&&sources.includes(node.object)
}

// The resources of one mesh under one camera. Data rows belong to Three.
// Their buffer and bind group fields are read at submission, never copied.
class DrawRecord {
  constructor(ro,pass,backend,plan,life){
    const {object,geometry,material}=ro
    this.ro=ro
    this.plan=plan
    this.life=life
    this.backend=backend
    this.geometry=geometry
    this.source=pass.override?ro._sourceMaterial:material
    this.version=this.source.version
    this.override=pass.override?.version
    this.lights=ro.lightsNode
    this.environment=pass.environment
    this.context=pass.context;this.contextVersion=pass.contextVersion
    this.receive=object.receiveShadow
    this.clip=ro.clippingContextCacheKey
    this.finish(this.source)
    this.names=Object.keys(ro.attributesId)
    this.attributes=this.names.map(name=>geometry.attributes[name])
    this.matrix=object.instanceMatrix;this.dye=object.instanceColor
    this.index=geometry.index
    this.bindings=ro.getBindings()
    this.groups=this.bindings.map(group=>backend.get(group))
    this.disposed=ro._geometries.attributes.disposeVersion
    this.connect(this.disposed)
    this.format=this.index?.array instanceof Uint16Array?'uint16':'uint32'
    this.pipeline=backend.get(ro.pipeline).pipeline
    // A complete refresh has to notice new vertices. Storage and streams
    // marked dynamic always take Three's upload path.
    const sources=[...ro.getAttributes().map(a=>backend.getBufferAttribute(a)),...(this.index?[this.index]:[])]
    this.fixed=sources.every(a=>a.usage!==DynamicDrawUsage&&!a.isStorageBufferAttribute&&!a.isStorageInstancedBufferAttribute)
    this.uploads=sources
    this.versions=sources.map(a=>a.version)
    // The sign of the transform chooses the winding of the pipeline.
    this.mirrored=object.matrixWorld.determinantAffine()<0
  }
  // Freeing any geometry can free a stream that this mesh shares. Another
  // mesh may since have uploaded it again, into a different buffer.
  connect(version){
    const {ro,backend}=this
    this.connected=version
    this.streams=ro.getVertexBuffers()
    this.buffers=this.streams.map(stream=>backend.get(stream))
    this.indices=this.index&&backend.get(this.index)
  }
  // The fixed-function state is part of the compiled pipeline. Most of it
  // never moves without a new version. Compare it rather than assume so.
  finish(m){
    this.side=m.side;this.shadowSide=m.shadowSide
    this.transparent=m.transparent;this.coverage=m.alphaToCoverage
    this.depthWrite=m.depthWrite;this.depthTest=m.depthTest;this.depthFunc=m.depthFunc
    this.colorWrite=m.colorWrite;this.blending=m.blending
    this.offset=m.polygonOffset
  }
  same(m){
    return this.side===m.side&&this.shadowSide===m.shadowSide&&
      this.transparent===m.transparent&&this.coverage===m.alphaToCoverage&&
      this.depthWrite===m.depthWrite&&this.depthTest===m.depthTest&&this.depthFunc===m.depthFunc&&
      this.colorWrite===m.colorWrite&&this.blending===m.blending&&this.offset===m.polygonOffset
  }
  valid(pass,item){
    const {object,geometry,material,clippingContext}=item
    if(!this.life.live||this.geometry!==geometry||this.source!==material||this.version!==material.version||
      this.override!==pass.override?.version||this.lights!==pass.lights||this.environment!==pass.environment||
      this.context!==pass.context||this.contextVersion!==pass.contextVersion||
      this.receive!==object.receiveShadow||this.matrix!==object.instanceMatrix||this.dye!==object.instanceColor||
      this.index!==geometry.index||!this.same(material)||
      this.mirrored!==object.matrixWorld.determinantAffine()<0)return false
    if(this.ro.clippingContext!==clippingContext||clippingContext!==null&&clippingContext.cacheKey!==this.clip)return false
    const {names,attributes}=this,streams=geometry.attributes
    for(let i=0;i<names.length;i++)if(streams[names[i]]!==attributes[i])return false
    return true
  }
  uploaded(version){
    if(!this.fixed||this.disposed!==version)return false
    const {uploads,versions}=this
    for(let i=0;i<uploads.length;i++)if(uploads[i].version!==versions[i])return false
    return true
  }
}

export class DrawReplay {
  enabled=true
  records=new WeakMap()
  plans=new WeakMap()
  lives=new WeakMap()
  constructor(stage){
    this.stage=stage
    const {renderer,scene,sun}=stage,{backend}=renderer
    this.renderer=renderer
    this.sources=[scene.fog,sun.shadow,stage.splits?.far.shadow].filter(Boolean)
    const nodes=this.nodes=renderer._nodes,bindings=this.bindings=renderer._bindings
    this.geometries=renderer._geometries
    // A diagnostic that replaces any of these stages sees every draw.
    this.stock=[[backend,'draw'],[backend,'_draw'],[nodes,'updateForRender'],[nodes,'updateBefore'],
      [bindings,'updateForRender'],[bindings,'updateSharedForRender'],[this.geometries,'updateForRender'],
      [renderer,'renderObject'],[renderer,'_renderObjectDirect']].map(([owner,key])=>[owner,key,owner[key]])
    const all=renderer._renderObjects,ready=renderer._pipelines.isReady
    this.standard=all
    const replay=this
    // This is the last question Three asks before the command. By then any
    // nested render has finished and every resource of the draw exists.
    renderer._pipelines.isReady=function(ro){
      const ok=ready.call(this,ro)
      replay.last=ok?ro:null
      return ok
    }
    renderer._renderObjects=function(list,camera,from,lights,id=null){
      if(!replay.accepts(list,camera,from,id))return all.call(this,list,camera,from,lights,id)
      replay.draw(list,camera,from,lights)
    }
  }
  accepts(list,camera,scene,id){
    const {renderer,stage,stock}=this
    if(!this.enabled||scene!==stage.scene||id!==null||list.length<6||camera.isArrayCamera||
      renderer._currentRenderBundle!==null||renderer._handleObjectFunction!==renderer._renderObjectDirect||
      renderer._currentRenderContext.occlusionQueryCount>0)return false
    const override=scene.overrideMaterial
    // The only custom object function in the game is the sun's caster test.
    if(override===null?renderer._currentRenderObjectFunction!==renderer.renderObject:
      !override.isShadowPassMaterial||renderer.shadowMap.type===VSMShadowMap)return false
    for(let i=0;i<stock.length;i++)if(stock[i][0][stock[i][1]]!==stock[i][2])return false
    return true
  }
  table(camera,context,override){
    let contexts=this.records.get(camera)
    if(!contexts)this.records.set(camera,contexts=new WeakMap())
    let materials=contexts.get(context)
    if(!materials)contexts.set(context,materials=new Map())
    let table=materials.get(override)
    if(!table)materials.set(override,table=new WeakMap())
    return table
  }
  begin(camera,scene,lights){
    const {renderer,nodes}=this,{contextNode}=renderer
    const override=scene.overrideMaterial
    // The sun maps are drawn from inside the first lit mesh of the street.
    // Each level of nesting needs its own answers.
    return {override,lights,environment:override?0:nodes.getCacheKey(scene,lights),
      context:contextNode.id,contextVersion:contextNode.version,
      table:this.table(camera,renderer._currentRenderContext,override)}
  }
  draw(list,camera,scene,lights){
    const {renderer,nodes}=this,{backend}=renderer
    const pass=this.begin(camera,scene,lights),{override,table}=pass
    const target=backend.get(renderer._currentRenderContext)
    const {attributes}=this.geometries
    // Three puts these back after each draw. Once per map is enough here.
    const side=override?.side,map=override?.displacementMap,scale=override?.displacementScale,bias=override?.displacementBias
    for(let i=0,n=list.length;i<n;i++){
      const item=list[i],{object}=item
      if(override&&object.castShadow!==true)continue
      const row=table.get(object)
      if(row!==undefined&&item.group===null&&row.valid(pass,item)){
        const {ro,plan}=row
        // Lamps and moving batches write their own uniforms here. Run it
        // ahead of the refresh test, which has to see the new values.
        if(object.onBeforeRender!==hooks.onBeforeRender)object.onBeforeRender(renderer,scene,camera,item.geometry,item.material,null)
        ro.camera=camera
        if(override)lend(override,item.material)
        // Asking marks the change as seen, by Three and by the survey. The
        // draw cannot go back to Three from here: it would find nothing new.
        const type=nodes.needsRefresh(ro)
        if(type===SHARED)this.shared(ro,plan)
        else if(type!==NONE){
          if(!row.uploaded(attributes.disposeVersion))this.upload(row,attributes)
          this.full(ro,plan)
        }
        if(row.connected!==attributes.disposeVersion)row.connect(attributes.disposeVersion)
        this.submit(row,target)
        continue
      }
      this.complete(item,camera,scene,pass)
    }
    if(override){
      override.side=side
      override.displacementMap=map;override.displacementScale=scale;override.displacementBias=bias
    }
  }
  // Same uploads as Geometries.updateForRender, without a new record.
  upload(row,attributes){
    this.geometries.updateForRender(row.ro)
    for(let i=0;i<row.uploads.length;i++)row.versions[i]=row.uploads[i].version
    row.disposed=attributes.disposeVersion
  }
  // One hook per render object, however often it is recorded.
  life(ro){
    let life=this.lives.get(ro)
    if(!life){
      const dispose=ro.onDispose,fresh=life={live:true}
      ro.onDispose=()=>{fresh.live=false;dispose()}
      this.lives.set(ro,life)
    }
    return life
  }
  complete({object,geometry,material,group,clippingContext},camera,scene,pass){
    const {renderer}=this,{lights,table}=pass
    this.last=null
    renderer._currentRenderObjectFunction(object,scene,camera,geometry,material,group,lights,clippingContext,null)
    const ro=this.last
    if(ro?.object!==object||!this.eligible(ro,material,group)){
      table.delete(object)
      return
    }
    const {backend}=renderer
    const state=ro.getNodeBuilderState(),{context}=ro
    let plans=this.plans.get(context)
    if(!plans)this.plans.set(context,plans=new WeakMap())
    let plan=plans.get(state)
    if(!plan)plans.set(state,plan=new ViewPlan(state,ro.getBindings(),this.sources))
    // A callback that depends on the individual mesh stays with Three.
    if(!plan.steady||plan.after)table.delete(object)
    else table.set(object,new DrawRecord(ro,pass,backend,plan,this.life(ro)))
  }
  eligible(ro,material,group){
    const {object,geometry}=ro,m=ro.material
    return group===null&&object.isMesh&&!object.isBatchedMesh&&!geometry.indirect&&
      object.onAfterRender===hooks.onAfterRender&&object.onBeforeShadow===hooks.onBeforeShadow&&
      object.onAfterShadow===hooks.onAfterShadow&&
      !m.wireframe&&!m.stencilWrite&&m.blending!==CustomBlending&&
      !(m.transparent&&m.side===DoubleSide&&!m.forceSinglePass)&&
      !(material.transparent&&material.side===DoubleSide&&!material.forceSinglePass)
  }
  // True when this shader has not been visited since the last render or
  // compute pass began. Shadow maps are rendered from inside this visit.
  visit(ro,plan){
    const {nodes,renderer}=this,frame=nodes.nodeFrame,{info}=renderer
    if(plan.call===info.calls&&plan.render===frame.renderId)return false
    for(const node of plan.before)nodes.getNodeFrameForRender(ro).updateBeforeNode(node)
    nodes.getNodeFrameForRender(ro)
    for(const node of plan.view)frame.updateNode(node)
    plan.call=info.calls;plan.render=frame.renderId
    return true
  }
  shared(ro,plan){
    const fresh=this.visit(ro,plan),{custom,shared}=plan
    if(!fresh&&!custom.length)return
    const {nodes,bindings}=this,frame=nodes.nodeFrame
    for(let i=0;i<custom.length;i++)frame.updateNode(custom[i])
    for(let i=0;i<shared.length;i++){
      const b=shared[i]
      if(nodes.updateGroup(b)===false)continue
      if(b.update())bindings.backend.updateBinding(b)
      if(b.updateRanges.length)b.clearUpdateRanges()
    }
  }
  full(ro,plan){
    const fresh=this.visit(ro,plan),{custom,fields,references,local}=plan
    const {nodes,bindings}=this,frame=nodes.nodeFrame
    for(let i=0;i<fields.length;i++)fields[i].update(frame)
    for(let i=0;i<references.length;i++){
      references[i].updateReference(frame)
      references[i].update(frame)
    }
    for(let i=0;i<custom.length;i++)frame.updateNode(custom[i])
    if(fresh||custom.length)return bindings.updateForRender(ro)
    const groups=ro.getBindings()
    for(let i=0;i<local.length;i++)bindings._update(groups[local[i]],groups)
  }
  submit(row,target){
    const {ro,geometry,groups,streams,buffers,index,pipeline}=row,{object}=ro,{info}=this.renderer
    const encoder=target.currentPass,sets=target.currentSets
    let instances=1
    if(geometry.isInstancedBufferGeometry===true)instances=geometry.instanceCount
    else if(object.count!==undefined)instances=Math.max(0,object.count)
    if(instances===0)return
    const range=ro.drawRange=geometry.drawRange
    const first=Math.max(0,range.start)
    const count=Math.min(range.start+range.count,index!==null?index.count:geometry.attributes.position?.count??Infinity)-first
    if(count<0||count===Infinity)return
    if(sets.pipeline!==pipeline){
      encoder.setPipeline(pipeline)
      sets.pipeline=pipeline
    }
    const bound=sets.bindingGroups
    for(let i=0;i<groups.length;i++){
      const {group}=groups[i]
      if(bound[i]!==group){
        encoder.setBindGroup(i,group)
        bound[i]=group
      }
    }
    if(index!==null&&sets.index!==index){
      encoder.setIndexBuffer(row.indices.buffer,row.format)
      sets.index=index
    }
    const current=sets.attributes
    for(let i=0;i<streams.length;i++)if(current[i]!==streams[i]){
      encoder.setVertexBuffer(i,buffers[i].buffer)
      current[i]=streams[i]
    }
    if(object.instanceSpans?.draw(encoder,info,ro,count,instances,first,index!==null))return
    if(index===null){
      encoder.draw(count,instances,first,0)
      info.update(object,count,instances)
      return
    }
    encoder.drawIndexed(count,instances,first,0,0)
    info.update(object,count,instances)
    const {runs}=object
    if(!runs||runs.count<2||!object.frustumCulled)return
    const {starts,counts}=runs
    for(let i=1;i<runs.count;i++){
      encoder.drawIndexed(counts[i],1,starts[i]/4,0,0)
      info.update(object,counts[i],1)
    }
  }
}

export function drawReplay(stage){
  const {renderer}=stage
  if(REVISION!=='187'||!renderer.backend?.isWebGPUBackend||typeof renderer._renderObjects!=='function'||
    typeof renderer._pipelines?.isReady!=='function'||typeof renderer._bindings?._update!=='function')return null
  return new DrawReplay(stage)
}
