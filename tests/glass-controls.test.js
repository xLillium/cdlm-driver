import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Ray,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {vehicleAsset,vehicleFactory} from '../src/vehicles.js'
import {RainGlass} from '../src/rain-glass.js'

// Use both production cabins, including the actual moving glass buffers.
// Node only needs stand-ins for the canvas and embedded image decoder.
globalThis.self=globalThis
globalThis.createImageBitmap=async blob=>blob
const draw=new Proxy({},{get:(_,key)=>key==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}})
globalThis.document={createElement:()=>({getContext:()=>draw})}
const loader=new GLTFLoader(),models={}
for(const id of ['rive','rive_cabin','clio','driver']){
  const file=await readFile(new URL('../public/assets/'+vehicleAsset(id)+'.glb',import.meta.url))
  models[id]=(await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')).scene
}
const make=vehicleFactory(models)

for(const id of ['rive','clio']){
  test(id+' manual sweep, automatic rain sensing and power-off parking stay in sync',()=>{
    const model=make(id),glass=model.glass
    const state={rain:0,cockpit:true,wipers:'on'}
    model.update(state,.38)
    assert.ok(glass.swept>.45)
    const beads=model.native.getObjectByName('Windscreen beads')
    assert.equal(beads.visible,false)
    const moving=glass.swept
    state.wipers='off'
    state.rain=1
    model.update(state,.06)
    assert.ok(glass.swept>moving)
    assert.equal(beads.visible,true)
    model.update(state,.62)
    assert.equal(glass.phase,0)
    assert.equal(glass.frequency,0)
    const parked=glass.group.children[0].geometry.attributes.position.version
    model.update(state,2)
    assert.equal(glass.group.children[0].geometry.attributes.position.version,parked)
    assert.equal(glass.filmRate,0)
    state.wipers='auto'
    model.update(state,.15)
    assert.ok(glass.swept>0)
    state.ignition=false
    model.update(state,2)
    state.wipers='on'
    model.update(state,.2)
    assert.equal(glass.swept,0)
    assert.equal(glass.frequency,0)
    model.dispose()
  })

  test(id+' final sweep refills with rain and a new sweep clears only glass it has reached',()=>{
    const model=make(id),glass=model.glass
    glass.prepare(true)
    const rain=new RainGlass(model),{water}=rain
    const state={rain:1,cockpit:true,speed:0,wipers:'auto'}
    model.update(state,.4)
    state.wipers='off'
    model.update(state,.51)
    assert.equal(glass.frequency,0)
    assert.ok(glass.filmRate>0&&glass.rest>0&&glass.rest<.1)
    model.update(state,2)
    const at=water.lines[0][1][2]
    assert.equal(water.wipeAge(at.x,at.y),Infinity)
    state.wipers='on'
    model.update(state,.068)
    assert.ok(water.wipeAge(at.x,at.y)<.01)
    const ahead=water.lines[0][9][2]
    assert.ok(water.wipeAge(ahead.x,ahead.y)>2)
    model.update(state,1/glass.frequency)
    assert.ok(water.wipeAge(ahead.x,ahead.y)<1)
    model.dispose()
  })

  test(id+' wet film follows both door hinges and retracts with each window independently',()=>{
    const model=make(id)
    model.batchFinishes()
    model.glass.prepare(true)
    const rain=new RainGlass(model),{geometry}=rain
    const stage={rain:1,wetness:1,hour:0,shower:{roofs:[]},player:model.root}
    const state={rain:1,cockpit:true,speed:0}
    const {position:p,glassChart:chart}=geometry.attributes
    assert.equal(p,rain.glass.geometry.attributes.position)
    // Trace an actual sightline at the driver's eyes. A wet overlay at
    // the original height would still intercept this ray after opening.
    const {cockpit,shift}=model.spec
    const ray=new Ray(new Vector3(cockpit[2]-shift,cockpit[1],-cockpit[0]))
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3()
    const wetAtEye=side=>{
      ray.direction.set(0,0,side)
      const indices=geometry.index.array
      const end=Math.min(indices.length,geometry.drawRange.count)
      for(let k=0;k<end;k+=3){
        a.fromBufferAttribute(p,indices[k])
        b.fromBufferAttribute(p,indices[k+1])
        c.fromBufferAttribute(p,indices[k+2])
        if(ray.intersectTriangle(a,b,c,false,hit))return true
      }
      return false
    }
    const update=()=>{
      model.update(state,1/60)
      rain.update(1/60,stage,state)
    }
    const pane=side=>{
      const {start,count}=geometry.drawRange
      return [...geometry.index.array.subarray(start,start+count)]
        .filter(i=>chart.getZ(i)===side&&p.getX(i)<.52)
    }
    const roof=side=>Math.max(...pane(side).map(i=>p.getY(i)))
    update()
    const windshield=pane(0),driver=pane(1),passenger=pane(-1)
    const y=roof(1),initial=p.array.slice(),uv=chart.array.slice()
    assert.ok(windshield.length&&driver.length&&passenger.length)
    assert.ok(wetAtEye(1)&&wetAtEye(-1))
    state.windowOpen=.5
    update()
    assert.ok(y-roof(1)>.19&&y-roof(1)<.25)
    assert.ok(!wetAtEye(1)&&wetAtEye(-1))
    assert.equal(y,roof(-1))
    assert.ok(driver.some(i=>chart.getY(i)>uv[3*i+1]+.1))
    const version=chart.version
    update()
    assert.equal(chart.version,version)
    state.windowOpen=1
    update()
    assert.equal(pane(1).length,0)
    assert.deepEqual(pane(-1),passenger)
    state.passengerWindowOpen=1
    update()
    assert.equal(pane(-1).length,0)
    assert.deepEqual(pane(0),windshield)
    state.windowOpen=state.passengerWindowOpen=0
    state.doorOpen=state.passengerDoorOpen=1
    update()
    assert.ok(!wetAtEye(1)&&!wetAtEye(-1))
    for(const side of [driver,passenger])assert.ok(side.some(i=>Math.abs(p.getZ(i)-initial[3*i+2])>.5))
    for(const i of windshield)assert.equal(p.getZ(i),initial[3*i+2])
    state.doorOpen=state.passengerDoorOpen=0
    update()
    assert.deepEqual(chart.array,uv)
    assert.deepEqual(p.array,initial)
    model.dispose()
  })
}
