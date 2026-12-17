import test from 'node:test'
import assert from 'node:assert/strict'
import {Data3DTexture,DataTexture,DirectionalLight,PerspectiveCamera,Vector3} from 'three'
import {Atmosphere} from '../src/atmosphere.js'
import {Daylight} from '../src/daylight.js'
import {SkyIBL} from '../src/sky-ibl.js'
import {FrameBudget} from '../src/frame-budget.js'
import {Loire} from '../src/loire.js'

function makeAtmosphereHarness(){
  const calls=[]
  const stage={
    backend:'WebGPU',streaming:false,time:14,hour:0,dusk:0,overcast:0,rain:0,
    daylight:new Daylight(),
    camera:{position:new Vector3()},
    sun:new DirectionalLight(),
    hemisphere:{intensity:.5},
    scene:{},
    optics:{},
    renderer:{
      contextNode:{value:{}},
      initRenderTarget(){},
      compute(nodes){if(nodes===stage.skyIBL?.passes)calls.push('probe')}
    }
  }
  stage.sunVector=stage.daylight.sun.clone()
  const volume={
    lut:new Data3DTexture(),
    vault:{stars:new DataTexture(),radius:1},
    paths:{map:new Data3DTexture(),width:64,level:1000,start:0,count:2,step:1}
  }
  const air=stage.optics.atmosphere=new Atmosphere(stage,volume,stage.optics)
  stage.skyIBL=new SkyIBL(stage)
  air.renderClouds=target=>{calls.push(target===air.maps[0]?'full':'stripe')}
  const step=dt=>{
    stage.time+=dt
    air.update()
    return calls.splice(0)
  }
  return {stage,air,step}
}

test('live spatial teleports stream clouds progressively without a full-hemisphere stall, while stills and weather cuts snap',()=>{
  const {stage,air,step}=makeAtmosphereHarness()
  // Initial cold bake always runs full + probe.
  assert.deepEqual(step(0),['full','probe'])
  assert.equal(air.stale,0)

  // Warm into streaming so maps[0] and maps[1] are both valid.
  stage.streaming=true
  for(let i=0;i<air.stripes+10;i++)step(1/60)
  assert.equal(air.valid,true)
  const phaseBefore=air.phase.value

  // Pure 500 m spatial teleport during live driving: must NOT trigger a full 96-stripe reset.
  stage.camera.position.x+=500
  const onCut=step(1/60)
  assert.ok(!onCut.includes('full'),`expected stripe-only on live spatial teleport, got ${onCut}`)
  assert.ok(onCut.includes('stripe'))
  assert.ok(air.phase.value>=phaseBefore,'phase must remain monotonic across a live spatial jump')
  assert.equal(air.stale,3)

  // Advancing into the next cycle updates focus to the new location while still streaming.
  for(let i=0;i<air.stripes;i++){
    const events=step(1/60)
    assert.ok(!events.includes('full'))
  }
  assert.equal(air.focus.x,stage.camera.position.x)
  assert.ok(air.stale>0&&air.stale<3,'stale must remain positive until both buffers reflect the new focus')

  // Opening Photo Mode / a still mid-catchup must snap immediately even though focus already updated.
  stage.streaming=false
  assert.deepEqual(step(0),['full','probe'])
  assert.equal(air.stale,0)
  assert.deepEqual(step(0),[])

  // After full convergence (3 rotations) during live driving, stale clears to 0 and Photo Mode needs no full reset.
  stage.streaming=true
  stage.camera.position.z-=420
  assert.ok(!step(1/60).includes('full'))
  for(let i=0;i<air.stripes*3+5;i++)assert.ok(!step(1/60).includes('full'))
  assert.equal(air.stale,0)
  stage.streaming=false
  assert.ok(!step(0).includes('full'))

  // A live weather or sun cut must still snap immediately even during streaming.
  stage.streaming=true
  stage.rain=.8
  const weatherCut=step(1/60)
  assert.ok(weatherCut.includes('full'),'weather cut must still trigger immediate full hemisphere reset')
  assert.equal(air.stale,0)
})

test('planar water reflection cadence follows elapsed simulation time under live high-refresh driving',()=>{
  const camera=new PerspectiveCamera(55,16/9,.1,2000)
  camera.position.set(950,43,-580)
  camera.lookAt(950,40,-530)
  camera.updateMatrixWorld(true)
  const budget=new FrameBudget()
  const stage={
    backend:'WebGPU',quality:'high',time:0,frame:0,
    dusk:0,rain:0,overcast:0,hour:0,
    daylight:{utc:14},camera,budget,mirrorFrame:-1,
    landmarks:[],
    woodland:{far:{near:{value:1}},brush:[],parts:[]},
    renderer:{initRenderTarget(){}}
  }
  // Minimal Loire shell around update() with stubbed PlanarImage & single visible station.
  const loire=Object.create(Loire.prototype)
  let renders=0
  const image={
    frame:-500,time:-Infinity,
    strength:{value:0},
    moved:()=>false,
    render(){
      renders++
      this.frame=stage.frame
      this.time=stage.time
      this.strength.value=1
    }
  }
  Object.assign(loire,{
    stage,image,
    time:{value:0},
    level:{value:{x:40,y:0,set(x,y){this.x=x;this.y=y}}},
    stations:[{x:950,z:-550,h:40,d:200,r:30,main:false}],
    view:{visible:()=>true},
    omit:[],brush:[],vista:[],
    lastWeather:0,lastSun:14
  })

  // First cut renders immediately.
  budget.begin(true,true)
  loire.update()
  assert.equal(renders,1)

  // At 120 fps (120 frames = 1.0 s) on High (period 3/60 = 50 ms), expect ~20 renders, not 40.
  renders=0
  for(let i=1;i<=120;i++){
    stage.frame=i
    stage.time=i/120
    budget.begin(true,false)
    loire.update()
  }
  assert.ok(renders>=19&&renders<=21,`expected ~20 Hz live water cadence at 120 fps, got ${renders}`)

  // A cut or large camera move still refreshes immediately inside the 50 ms window.
  renders=0
  stage.frame++;stage.time+=1/120
  budget.begin(true,true)
  loire.update()
  assert.equal(renders,1,'cut must refresh planar reflection immediately')

  renders=0
  stage.frame++;stage.time+=1/120
  image.moved=()=>true
  budget.begin(true,false)
  loire.update()
  assert.equal(renders,1,'large camera movement must refresh planar reflection immediately')

  // WebGL2 remains frozen on the original frame-counted interval.
  image.moved=()=>false
  stage.backend='WebGL2'
  renders=0
  for(let i=1;i<=12;i++){
    stage.frame++
    stage.time+=1/120
    budget.begin(true,false)
    loire.update()
  }
  assert.equal(renders,4,'WebGL2 must preserve the original 3-frame interval')
})
