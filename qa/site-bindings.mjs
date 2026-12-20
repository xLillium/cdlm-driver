import assert from 'node:assert/strict'
import {inspect} from './session.mjs'

// Replay Three's full update on every proposed reuse. Compare device buffer
// contents, texture identities and resource generations after node updates,
// including changes made while an entire district was offscreen.
await inspect('site-bindings',async({page,log})=>{
  const cases=process.argv.slice(2)
  log.result=await page.evaluate(async list=>{
    const game=window.langeais,{stage}=game,{renderer}=stage
    if(!stage.siteBindings)throw Error('Site bindings unavailable')
    const {backend,_bindings:bindings,_geometries:geometry}=renderer
    const saved=bindings.updateSharedForRender,errors=[],views=[]
    const uploads=['updateBinding','updateAttribute','updateTexture','updateBindings']
    const previous=uploads.map(key=>backend[key])
    const uploaded=new WeakMap()
    const bytes=v=>new Uint8Array(v.buffer.buffer,v.buffer.byteOffset,v.buffer.byteLength)
    let test=null,view=null
    for(const [i,key] of uploads.entries()){
      backend[key]=function(v,...args){
        // Changes to the camera, light and other shared globals are intentional.
        let identical=false
        if(key==='updateBinding'&&!v.groupNode?.shared){
          // Three refreshes local matrix arrays even when an entire block
          // of buildings has stayed fixed. Compare the actual upload bytes.
          const now=bytes(v),last=uploaded.get(v)
          identical=last?.length===now.length&&now.every((x,j)=>x===last[j])
          uploaded.set(v,now.slice())
          if(test&&identical)view.identical++
        }
        if(test&&!identical&&!(key==='updateBinding'&&v.groupNode?.shared)){
          view.divergent++
          // Show distinct failing draws, even if a single façade misses
          // the same moving uniform on every frame of the first view.
          if(errors.length<24&&!errors.some(r=>r[1]===test.object.name&&r[2]===key&&r[3]===v.name))
            errors.push([view.name,test.object.name,key,v.name])
        }
        return previous[i].call(this,v,...args)
      }
    }
    const unique=new Set()
    bindings.updateSharedForRender=function(ro){
      const o=ro.object
      const matches=o.tiles||o.isInstancedMesh
      if(!matches||!view)return saved.call(this,ro)
      unique.add(o)
      view.reused++
      if(ro.camera===stage.sun.shadow.camera)view.shadows++
      if(ro.camera===stage.splits?.far.shadow.camera)view.valley++
      if(ro.camera===stage.water.image.eye)view.river++
      if(ro.camera===game.observation.mirrorCam)view.rear++
      if(o.isInstancedMesh)view.instances++
      for(const set of ro.getBindings())for(const b of set.bindings){
        if(b.isUniformBuffer&&!b.groupNode?.shared&&!uploaded.has(b))uploaded.set(b,bytes(b).slice())
      }
      test=ro
      try{
        // The fixed-site path also omits local node updates. Recompute
        // every node with the stock traversal before trying a full write.
        const nodes=renderer._nodes,frame=nodes.getNodeFrameForRender(ro)
        for(const node of ro.getNodeBuilderState().updateNodes)frame.updateNode(node)
        geometry.updateForRender(ro)
        return this.updateForRender(ro)
      }finally{test=null}
    }
    window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true)
    const input={steer:0,lookX:0,lookY:0,brake:0,gas:0}
    const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    try{
      for(const name of list){
        view={name,valley:0,river:0,rear:0,reused:0,instances:0,shadows:0,divergent:0,identical:0}
        views.push(view)
        await game.setShot(name)
        for(let i=0;i<20;i++){
          await tick()
          game.weather.utc=15.4+i*.324
          game.weather.rain=i>5&&i<14?1:0
          if(i===9||i===15){
            stage.quality=i===9?'performance':'high'
            stage.resize()
          }
          game.render(.037,input)
          stage.camera.position.x+=i*.06
          stage.camera.rotation.y+=i*.012
          stage.draw()
        }
      }
    }finally{
      bindings.updateSharedForRender=saved
      for(const [i,key] of uploads.entries())backend[key]=previous[i]
    }
    return {views,objects:unique.size,errors}
  },cases.length?cases:['at0','at335','at520raincockpit','at750dusk','at1280','at1426nightrain',
    'at1466','thiersnightrain','cinema','mairie','motte','mottewalk','at517rainphoto','at1485'])
  const {views,objects,errors}=log.result
  const sum=k=>views.reduce((s,v)=>s+v[k],0)
  console.log(views.length,'views',objects,'objects',sum('reused'),'full rechecks',sum('shadows'),
    'shadow draws',sum('instances'),'instance draws',sum('identical'),'identical uploads',sum('divergent'),'unexpected updates')
  assert.ok(sum('reused')>1000&&sum('instances')&&sum('shadows'))
  if(new URLSearchParams(process.env.QA_PARAM).get('reflect')?.split(',').includes('cache')){
    console.log('Auxiliary checks',sum('valley'),sum('river'),sum('rear'))
    assert.ok(sum('valley')&&sum('river')&&sum('rear'))
  }
  assert.deepEqual(errors,[])
})
