import test from 'node:test'
import assert from 'node:assert/strict'
import {DepthTexture,EventDispatcher,PerspectiveCamera,Vector3,Vector4} from 'three'
import {WaterView} from '../src/water-view.js'
import {inShutter} from '../src/road-shutter.js'
import {WetDepth} from '../src/wet-depth.js'
import {ClusteredLights} from '../src/clustered-lights.js'
import {FrameTimes,presentationLoop} from '../src/pacing.js'

test('a saturated WebGPU queue preserves real elapsed time and leaves idle and WebGL frames alone',async()=>{
  const ticks=[],fences=[],times=new FrameTimes()
  const queue={onSubmittedWorkDone:()=>new Promise((resolve,reject)=>fences.push({resolve,reject}))}
  const game={frame:0,stage:{backend:'WebGPU',renderer:{backend:{device:{queue}}}},
    loop(t){if(!this.hold){ticks.push(t);times.record(t);this.frame++}}}
  const draw=presentationLoop(game)
  for(const time of [0,8,16,24,32])draw(time)
  assert.deepEqual(ticks,[0,8,16])
  assert.equal(fences.length,3)
  fences[0].resolve()
  await Promise.resolve()
  draw(48)
  assert.equal(times.worst,32)
  fences[1].reject(new Error('device lost'))
  await Promise.resolve()
  game.hold=true
  draw(56)
  assert.equal(fences.length,4)
  game.hold=false
  draw(64)
  assert.equal(fences.length,5)
  game.stage={backend:'WebGL2'}
  presentationLoop(game)(72)
  assert.deepEqual(ticks,[0,8,16,48,64,72])
})

test('a cut and a developing photograph reserve one presentation slot without changing the game clock',async()=>{
  const times=[],retire=[]
  const queue={onSubmittedWorkDone:()=>new Promise(resolve=>retire.push(resolve))}
  const stage={backend:'WebGPU',renderer:{backend:{device:{queue}}},budget:{cut:true},optics:{taa:{locked:false}}}
  const game={state:'play',frame:0,stage,loop(t){times.push(t);this.frame++}}
  const draw=presentationLoop(game)
  draw(0);stage.budget.cut=false;draw(8);draw(16)
  assert.deepEqual(times,[0,8])
  for(const time of [24,32]){
    retire.shift()()
    await Promise.resolve()
    draw(time)
  }
  draw(40)
  assert.deepEqual(times,[0,8,24,32,40])
  retire.shift()()
  await Promise.resolve()
  game.state='photo';draw(48)
  assert.equal(times.at(-1),40)
  stage.optics.taa.locked=true;draw(56)
  assert.equal(times.at(-1),56)
})

test('a parked camera reuses practical lists across rain and lamp strength changes, but never a pan or zoom',()=>{
  let dispatches=0
  const stage={renderer:{contextNode:{value:{}},compute(){dispatches++}},
    camera:new PerspectiveCamera(60,16/9,.13,3800),optics:{night:{value:1},dusk:{value:0}}}
  const lights=new ClusteredLights(stage,{lights:[],walls:[],screens:[]},new Float32Array())
  lights.update()
  stage.optics.night.value=.6
  stage.camera.projectionMatrix.elements[8]+=.00003
  lights.update()
  assert.equal(lights.strength.value,.6)
  assert.equal(dispatches,1)
  stage.camera.rotation.y+=.001
  lights.update()
  stage.camera.fov++
  stage.camera.updateProjectionMatrix()
  lights.update()
  assert.equal(dispatches,3)
  stage.optics.night.value=0
  lights.update()
  assert.equal(lights.strength.value,0)
  assert.equal(dispatches,3)
  stage.optics.night.value=1
  lights.update()
  assert.equal(dispatches,4)
})

test('street depth reductions share one compute pass and submit nothing while dry after preparation',()=>{
  const submitted=[],kernels=[]
  const stage={renderer:{compute:list=>submitted.push(list),reversedDepthBuffer:true},
    camera:new PerspectiveCamera(),optics:{kernels},wetness:0}
  const image=new EventDispatcher()
  let streets=0
  image.updateBefore=()=>streets++
  image.renderTarget={width:1920,height:1080,depthTexture:new DepthTexture()}
  const wet=new WetDepth(stage,image,image.renderTarget)
  image.updateBefore()
  assert.equal(submitted.length,1)
  assert.deepEqual([...submitted[0]],kernels)
  assert.equal(kernels.length,2)
  assert.ok(!wet.a.generateMipmaps&&!wet.b.generateMipmaps)
  assert.deepEqual([wet.a.image.width,wet.a.image.height,wet.b.image.width,wet.b.image.height],[480,270,120,68])
  stage.wetness=.0005
  image.updateBefore()
  assert.equal(submitted.length,1)
  stage.wetness=.001
  image.renderTarget.width=1921
  image.updateBefore()
  assert.equal(submitted.length,2)
  assert.equal(wet.b.image.width,121)
  assert.equal(streets,3)
  image.dispatchEvent({type:'dispose'})
})

test('main channel rejects cells behind the lens and a full embankment, retaining edge and gap views',()=>{
  const camera=new PerspectiveCamera(60,1,.1,3800)
  camera.position.set(0,44,0)
  const net={index:(x,z)=>Math.abs(z+90)<3?Math.abs(x)<1?1:2:0,
    ground:[3500,3500,4600],water:[0,0,0]}
  const view=new WaterView(net,true)
  const main={x:0,z:-200,h:35.59,main:true,r:24}
  assert.ok(view.visible(camera,1,main))
  assert.equal(view.visible(camera,1,{...main,z:100}),false)
  assert.ok(view.visible(camera,1,{...main,x:120}))
  net.ground[1]=4600
  assert.equal(view.visible(camera,2,main),false)
  assert.ok(view.visible(camera,2,{...main,z:-50}))
  camera.rotation.y=Math.PI
  assert.ok(view.visible(camera,3,{...main,z:100}))
})

test('offscreen motion does not open the shutter and a vehicle straddling a frustum edge still does',()=>{
  const camera=new PerspectiveCamera(60,16/9,.13,3800)
  const box=new Vector4(1,2.55,2.6,-1)
  const visible=(x,y,z)=>inShutter(camera,new Vector3(x,y,z),box)
  assert.ok(visible(0,0,-12))
  assert.ok(visible(13,0,-12))
  assert.ok(visible(0,8,-12))
  assert.ok(visible(0,0,1))
  assert.ok(!visible(0,0,16))
  assert.ok(!visible(22,0,-12))
  assert.ok(!visible(0,18,-12))
  assert.ok(!visible(0,0,-4000))
})
