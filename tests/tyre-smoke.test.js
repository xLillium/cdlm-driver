import test from 'node:test'
import assert from 'node:assert/strict'
import {TyrePlumes,maxPuffs,SMOKE,SPRAY,DUST} from '../src/tyre-plumes.js'

function run(fps=60){
  const pool=new TyrePlumes()
  const wheels=[0,1,2,3].map(i=>({gap:0,contact:{x:i%2?.8:-.8,y:0,z:i<2?-1:1}}))
  const driver={speed:18,v:0,x:0,z:0,yaw:0,wheels:wheels.map(()=>({asphalt:true}))}
  const points=new Float32Array(maxPuffs*4),props=points.slice(),legacy=points.slice(),wakes=points.slice()
  function advance(frames,skid,water=0){
    driver.skid=skid
    for(let i=0;i<frames;i++){
      for(const wheel of wheels)wheel.contact.z-=driver.speed/fps
      pool.step(1/fps,driver,wheels,water)
    }
    const n=pool.pack(points,props,0,0,wakes)
    assert.equal(pool.pack(points,legacy,0,0),n)
    let total=0,base=0
    for(let i=0;i<n*4;i+=4){
      total+=props[i+1]
      base+=legacy[i+1]
    }
    return {n,total,ratio:total/base}
  }
  return {advance,driver,wheels,pool,props,legacy,wakes}
}

test('a correction leaves a wisp, a held lock builds smoke and the wake clears',()=>{
  for(const fps of [30,60,120]){
    const {advance,pool}=run(fps)
    const brief=advance(fps/5,.34)
    assert.ok(brief.total>0&&brief.ratio<.35)
    pool.reset()
    const first=advance(fps/5,1)
    const sustained=advance(fps*4/5,1)
    assert.ok(first.total>brief.total&&first.ratio<.65)
    assert.ok(sustained.ratio>.75&&sustained.ratio<=1)
    const tail=advance(fps/2,0)
    assert.ok(tail.total>0&&tail.total<sustained.total)
    assert.equal(advance(2*fps,0).n,0)
  }
})

test('broken contact cools one tyre without dimming the smoke already in flight',()=>{
  const {advance,wheels,props,legacy,wakes}=run()
  advance(60,1)
  wheels[2].gap=.2
  advance(6,1)
  wheels[2].gap=0
  const {n}=advance(5,1)
  let cold=0,hot=0,older=0
  for(let i=0;i<n*4;i+=4){
    if(Math.abs(wakes[i+3])<.5||props[i+1]===0)continue // rear axle only
    assert.equal(props[i+2],SMOKE)
    if(wakes[i+2]>.2&&wakes[i+2]<.4){
      assert.equal(props[i+1],legacy[i+1])
      older++
    }else if(wakes[i+2]<.08){
      if(wakes[i]<0){
        assert.ok(props[i+1]<legacy[i+1]*.6)
        cold++
      }else{
        assert.equal(props[i+1],legacy[i+1])
        hot++
      }
    }
  }
  assert.ok(cold&&hot&&older)
})

test('a dry lock never attenuates spray or dust when particle slots are reused',()=>{
  for(const type of [SPRAY,DUST]){
    const {advance,driver,props,legacy}=run()
    advance(60,1)
    for(const wheel of driver.wheels)wheel.asphalt=type===SPRAY
    const {n}=advance(210,1,type===SPRAY?1:0)
    assert.ok(n>0)
    for(let i=0;i<n*4;i+=4)assert.equal(props[i+2],type)
    assert.deepEqual(props.slice(0,n*4),legacy.slice(0,n*4))
  }
})
