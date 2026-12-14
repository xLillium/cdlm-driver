import {inspect} from './session.mjs'
import {RIVER_LEVEL,RIVER_SLOPE} from '../src/river-plane.js'
import {LAYER} from '../src/valley.js'
import {smooth} from '../src/math.js'
import assert from 'node:assert/strict'

// Shoot through the production fog shader at a black plane with known
// linear illumination. Compare the returned GPU pixel to a numerical
// integral, including the part of the virtual ray behind the reflector.
const cases=[
  ['driving', [0,47,520],[0,47,509]],
  ['driving', [0,47,520],[0,47,502]],
  ['rear',    [44,41,20],[132,42,38]],
  ['driving', [0,39.59,600],[0,39.59,200]],
  ['driving', [0,89.59,600],[0,89.59,200]],
  ['driving', [0,89.59,600],[0,39.59,200]],
  ['driving', [0,39.59,200],[0,89.59,600]],
  ['river',   [-118,23,575],[363,52,218],RIVER_LEVEL,RIVER_SLOPE],
  ['rear',    [13,43,20],[-110,44,13]],
  ['channel', [-188,35,111],[47,51,89],39.1,0],
  ['river',   [201,22,575],[-167,42,314],RIVER_LEVEL,RIVER_SLOPE],
  ['driving', [0,39.59,600],[0,39.59,200]]
]
await inspect('valley-paths',async({page,shot,log})=>{
  await shot('at335dusk')
  for(const name of ['at335dusk','at520nightrain','motte']){
    await shot(name)
    const {loss,pixels}=await page.evaluate(async list=>{
      const g=window.langeais,{stage,observation}=g
      const {renderer,air,water}=stage
      const camera=stage.camera.clone()
      const mirror=observation.mirrorCam
      const scene=new stage.scene.constructor()
      scene.fogNode=stage.scene.fogNode
      const pad=g.model.root.getObjectByName('Contact')
      const target=new observation.mirror.constructor(3,3)
      const plane=pad.clone()
      plane.material=new pad.material.constructor({color:0})
      plane.scale.setScalar(100)
      scene.add(plane)
      const coefficients=[air.tint,air.back,air.forward,air.flare]
      const original=coefficients.map(v=>v.clone())
      const prior=renderer.getRenderTarget()
      const restoreLevel=water.level.value.clone()
      const save=c=>({position:c.position.clone(),quaternion:c.quaternion.clone(),aspect:c.aspect,
        fov:c.fov,near:c.near,far:c.far})
      const cameras=[mirror,water.image.eye],state=cameras.map(save)
      const pixels=[]
      try{
        renderer.setRenderTarget(target)
        air.tint.set(.8,.41,.13)
        for(const v of coefficients.slice(1))v.setScalar(0)
        for(const [kind,origin,point,offset,slope] of list){
          const c=kind==='driving'?camera:kind==='rear'?mirror:water.image.eye
          if(c===water.image.eye)water.level.value.set(offset,slope)
          c.aspect=1;c.fov=35;c.near=.1;c.far=3500
          c.position.fromArray(origin);c.lookAt(...point)
          c.updateProjectionMatrix();c.updateMatrixWorld(true)
          plane.position.fromArray(point)
          plane.quaternion.copy(c.quaternion)
          plane.updateMatrixWorld(true)
          renderer.render(scene,c)
          const data=await renderer.readRenderTargetPixelsAsync(target,1,1,1,1)
          pixels.push(Array.from(data.slice(0,4)))
        }
      }finally{
        renderer.setRenderTarget(prior)
        target.dispose();plane.material.dispose()
        water.level.value.copy(restoreLevel)
        coefficients.forEach((v,i)=>v.copy(original[i]))
        cameras.forEach((c,i)=>{
          const s=state[i]
          c.position.copy(s.position);c.quaternion.copy(s.quaternion)
          c.aspect=s.aspect;c.fov=s.fov;c.near=s.near;c.far=s.far
          c.updateProjectionMatrix();c.updateMatrixWorld(true)
        })
        water.image.frame=-500
      }
      return {loss:air.loss.toArray(),pixels}
    },cases)
    const [ambient,damp,distant]=loss
    const paths=cases.map(([camera,a,b,zero,slope],i)=>{
      const [x,y,z]=b.map((v,k)=>v-a[k])
      let start=0
      if(zero!=null)start=(zero+slope*a[0]-a[1])/(y-slope*x)
      const length=(1-start)*Math.hypot(x,y,z),n=8192
      let column=0
      for(let j=0;j<n;j++){
        const t=start+(1-start)*(j+.5)/n
        const height=a[1]+y*t-RIVER_LEVEL-RIVER_SLOPE*(a[0]+x*t)
        column+=1/(1+Math.max(0,height)/LAYER)**2/n
      }
      const opticalDepth=(ambient+damp*column+distant*length)*length*smooth(18,138,length)
      const fraction=-Math.expm1(-opticalDepth)
      const expected=[.8,.41,.13].map(c=>Math.round(c*fraction*255))
      const read=pixels[i]
      const error=Math.max(...expected.map((v,j)=>Math.abs(read[j]-v)))
      assert.equal(read[3],255,'Coverage')
      assert.ok(error<=1,JSON.stringify({name,camera,a,b,length,fraction,expected,read,error}))
      return {camera,from:a,to:b,length,column,fraction,expected,read,error}
    })
    assert.deepEqual(pixels.at(-1),pixels[3])
    assert.deepEqual(pixels.at(5),pixels[6])
    assert.ok(pixels[3][0]>pixels[4][0])
    assert.deepEqual(pixels[0],[0,0,0,255])
    assert.deepEqual(pixels[1],[0,0,0,255])
    ;(log.captures??=[]).push({name,loss,paths})
    console.log(name,paths.length,'rays. Largest error',Math.max(...paths.map(p=>p.error)))
  }
})
