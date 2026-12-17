import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {separateWipers,wetWindscreen} from '../src/vehicle_glass.js'
import {vehicleSpecs} from '../src/vehicles.js'
import {RainGlass} from '../src/rain-glass.js'
import {PaintRain} from '../src/vernis.js'

const stage={rain:1,wetness:1,hour:0,quality:'high',shower:{roofs:[]},player:{position:{x:0,y:0,z:0}}}

test('airflow reverses on both door charts and assists gravity on the windscreen',async()=>{
  const file=await readFile(new URL('../public/assets/Rive37.glb',import.meta.url))
  const {scene:native}=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')
  separateWipers(native)
  const glass=wetWindscreen(native,[])
  glass.prepare(true)
  const rain=new RainGlass({native,glass,spec:vehicleSpecs.rive})
  const {water}=rain
  function sample(speed){
    rain.reset(true)
    rain.update(0,stage,{speed,cockpit:true})
    const active=water.drops.filter(p=>p.r>.0037&&p.delay<=0&&p.age<p.life)
    for(const door of [-1,0,1]){
      const beads=active.filter(p=>p.door===door)
      assert.ok(beads.length>10)
      for(const p of beads){
        if(door&&speed)assert.equal(Math.sign(p.vx),Math.sign(speed))
        if(!door)assert.equal(Math.sign(p.vy),speed>0?1:-1)
      }
    }
    const clock=water.clock
    rain.update(0,stage,{speed:-speed,cockpit:true},true)
    assert.ok(rain.locked)
    assert.equal(water.clock,clock)
    water.advance(.1,1,water.air,true)
    return water.amount
  }
  const still=sample(0),forward=sample(12),reverse=sample(-12)
  assert.equal(reverse,forward)
  assert.ok(reverse<still)
})

test('bonnet runners fade through zero while pinned beads and gravity are independent of direction',()=>{
  const run=speed=>{
    const paint=new PaintRain({stride:.406})
    paint.reset(1)
    paint.update(1/60,stage,speed)
    return paint
  }
  const a=run(12),b=run(-12)
  assert.equal(a.amount,b.amount)
  assert.equal(a.down,b.down)
  assert.ok(a.down>0&&a.back>0&&a.sweep>0)
  assert.equal(a.back,-b.back)
  assert.equal(a.water.value.w,-b.water.value.w)
  assert.equal(run(0).back,0)
  assert.ok(Math.abs(run(-.0001).back)<1e-7)
  const stopped=b.water.value.clone()
  b.update(0,stage,12)
  assert.deepEqual(b.water.value,stopped)
  b.update(1/60,stage,0)
  assert.equal(b.water.value.w,0)
  const phase=b.back
  b.update(1/60,stage,.1)
  assert.ok(b.back>phase&&b.water.value.w>0&&b.water.value.w<.01)
})
