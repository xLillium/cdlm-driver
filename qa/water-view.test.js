import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {behindLevee,channelBounds,WaterView} from '../src/water-view.js'

test('the levee needs to screen both banks of the reflection cell',()=>{
  const net={index:(x,z)=>Math.round(x/2)+128*(64+Math.round(z/2)),
    ground:new Int16Array(128*128).fill(3559),water:new Uint8Array(128*128)}
  const eye={x:0,y:44,z:0},row={x:172,h:35.59,z:0,r:24}
  assert.equal(behindLevee(net,eye,row),false)
  for(let i=72;i<=108;i+=2)for(let k=-35;k<=35;k++)net.ground[net.index(i,k)]=4300
  assert.ok(behindLevee(net,eye,row))
  assert.equal(behindLevee(net,{...eye,y:58},row),false)
  assert.equal(behindLevee(net,eye,{...row,x:80}),false)
  for(let i=70;i<=110;i+=2)net.ground[net.index(i,10)]=3600
  assert.equal(behindLevee(net,eye,row),false)
})

test('a near embankment must hide the entire distant cell, including its off-axis edges',()=>{
  const net={index:(x,z)=>Math.round(x/2)+128*(64+Math.round(z/2)),
    ground:new Int16Array(128*128).fill(3559),water:new Uint8Array(128*128)}
  const eye={x:0,y:42,z:0},row={x:232,h:35.59,z:0,r:24}
  for(let i=40;i<=52;i+=2)for(let k=-10;k<=10;k++)net.ground[net.index(i,k)]=4275
  assert.ok(behindLevee(net,eye,row))
  for(let i=40;i<=52;i+=2)net.ground[net.index(i,-6)]=3560
  assert.equal(behindLevee(net,eye,row),false)
})

test('the Roumer is visible facing the channel and hidden facing up the street',()=>{
  const view=new WaterView(null)
  const camera=new T.PerspectiveCamera(58,16/9,.12,3800)
  camera.position.set(128,43,-42)
  const bounds=channelBounds({outer:[[136.793,-40.163],[138.442,-35.833],
    [138.949,-31.974],[141.77,-31.953],[139.395,-40.471],[136.793,-40.163]],h:39.64})
  for(const [j,system] of [T.WebGLCoordinateSystem,T.WebGPUCoordinateSystem].entries()){
    camera.coordinateSystem=system
    camera.updateProjectionMatrix()
    camera.lookAt(138,40,-37)
    assert.ok(view.visible(camera,j*2,{bounds}))
    camera.lookAt(113,41,-39)
    assert.equal(view.visible(camera,j*2+1,{bounds}),false)
  }
})

test('the first river capture clips the river bed in every depth convention',async()=>{
  const {PlanarImage}=await import('../src/planar.js')
  for(const coordinateSystem of [T.WebGLCoordinateSystem,T.WebGPUCoordinateSystem]){
    for(const reversedDepthBuffer of [false,true]){
      const camera=new T.PerspectiveCamera(58,16/9,.13,3800)
      camera.position.set(1,45,2)
      camera.lookAt(0,39,-27)
      let active=null,draws=0
      const renderer={coordinateSystem,reversedDepthBuffer,
        initRenderTarget(){},getRenderTarget:()=>active,setRenderTarget:t=>active=t,render:()=>draws++}
      const stage={renderer,camera,sun:{shadow:{autoUpdate:true}},frame:12}
      const surface=new PlanarImage(stage,'test')
      const waterLevel=35.59
      surface.render(new T.Vector3(0,1,0),-waterLevel,768,()=>{})
      assert.equal(draws,1)
      assert.equal(active,null)
      assert.ok(stage.sun.shadow.autoUpdate)
      assert.equal(surface.eye.reversedDepth,reversedDepthBuffer)
      const depth=y=>new T.Vector3(0,waterLevel+y,-50).applyMatrix4(surface.projection.value).z
      const near=reversedDepthBuffer?1:coordinateSystem===T.WebGPUCoordinateSystem?0:-1
      const sign=reversedDepthBuffer?-1:1
      assert.ok(Math.abs(depth(-.031)-near)<1e-6)
      assert.ok((depth(-1)-near)*sign<0)
      assert.ok((depth(2)-near)*sign>0)
      surface.target.dispose()
    }
  }
})
