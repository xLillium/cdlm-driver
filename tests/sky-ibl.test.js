import test from 'node:test'
import assert from 'node:assert/strict'
import {Data3DTexture,DataTexture,DirectionalLight,Vector3} from 'three/webgpu'
import {Atmosphere} from '../src/atmosphere.js'
import {Daylight,GOLD} from '../src/daylight.js'
import {EveningDrive} from '../src/weather.js'
import {SkyIBL,SkyCadence,skyLevels,ggxSamples} from '../src/sky-ibl.js'

function scene(){
  const atmosphere={phase:{value:0},cover:{value:1},flowTime:0,revision:1}
  return {daylight:new Daylight(),hour:0,dusk:0,overcast:0,rain:0,optics:{atmosphere}}
}

test('octahedral levels have a private bilinear border at both roughness endpoints and every stop',()=>{
  let end=0
  for(const [i,{width,top,roughness}] of skyLevels.entries()){
    assert.equal(top,end)
    assert.equal(roughness,i/(skyLevels.length-1))
    assert.equal(width%2,0)
    assert.ok(width>=12)
    if(i>0)assert.ok(width<=skyLevels[i-1].width)
    end+=width+2
  }
  assert.equal(skyLevels[0].samples,0)
  assert.equal(skyLevels[0].width%16,0)
})

test('GGX convolution preserves a constant dome and broadens monotonically to Lambert at roughness one',()=>{
  let previous=1
  for(const {samples,roughness} of skyLevels.slice(1)){
    const taps=ggxSamples(roughness,samples)
    assert.equal(taps.length,samples)
    assert.deepEqual(taps,ggxSamples(roughness,samples))
    let flux=0,moment=0
    for(const [x,y,z,weight] of taps){
      assert.ok(Math.abs(Math.hypot(x,y,z)-1)<1e-12)
      assert.ok(z>0&&z<=1&&weight>0)
      flux+=weight
      moment+=weight*z
    }
    assert.ok(Math.abs(flux-1)<1e-12)
    assert.ok(moment<previous)
    previous=moment
  }
  assert.ok(Math.abs(previous-2/3)<1e-4)
})

test('static skies never resubmit and individually small changes accumulate from the last capture',()=>{
  for(const key of ['hour','dusk','rain','overcast','phase','cover','flowTime','sun','moon']){
    const stage=scene(),clock=new SkyCadence(),air=stage.optics.atmosphere
    const tick=()=>clock.due(stage,1/60)
    assert.ok(tick())
    for(let i=0;i<240;i++)assert.equal(tick(),false)
    const move=()=>{
      if(key==='phase'||key==='cover')air[key].value+=key==='phase'?.01:-.001
      else if(key==='flowTime')air.flowTime+=.02
      else if(key==='sun'||key==='moon')stage.daylight[key].x+=.0002
      else stage[key]+=.001
    }
    move()
    assert.equal(tick(),false,key)
    for(let i=0;i<9;i++)move()
    assert.equal(tick(),true,key)
    assert.equal(tick(),false,key)
  }
})

test('cuts and stills snap immediately, then keep the same probe across repeated draws',()=>{
  const stage=scene(),clock=new SkyCadence()
  assert.ok(clock.due(stage,1/60))
  stage.overcast=.00001
  assert.equal(clock.due(stage,1/60),false)
  assert.ok(clock.due(stage,0))
  for(let i=0;i<96;i++)assert.equal(clock.due(stage,0),false)
  stage.optics.atmosphere.revision++
  assert.ok(clock.due(stage,0))
  assert.equal(clock.due(stage,0),false)
  stage.daylight.at(GOLD)
  assert.ok(clock.due(stage,0))
})

test('sky capture follows cuts, precedes the next cloud stripe, and stops on a still',()=>{
  const stage=scene(),calls=[]
  const renderer={contextNode:{value:{}},initRenderTarget(){},compute(nodes){
    if(nodes===stage.skyIBL?.passes)calls.push('probe')
  }}
  Object.assign(stage,{backend:'WebGPU',renderer,scene:{},time:14,camera:{position:new Vector3()},
    sunVector:stage.daylight.sun.clone(),sun:new DirectionalLight(),hemisphere:{intensity:.5}})
  const volume={lut:new Data3DTexture(),vault:{stars:new DataTexture(),radius:1},
    paths:{map:new Data3DTexture(),width:64,level:1000,start:0,count:2,step:1}}
  const air=stage.optics.atmosphere=new Atmosphere(stage,volume,stage.optics)
  const ibl=stage.skyIBL=new SkyIBL(stage)
  air.renderClouds=target=>{
    if(target===air.maps[0])calls.push('full')
    else{
      if(target===air.maps[1])assert.equal(air.phase.value,0)
      calls.push('stripe')
    }
  }
  const step=dt=>{
    stage.time+=dt
    air.update()
    return calls.splice(0)
  }
  assert.deepEqual(step(0),['full','probe'])
  assert.deepEqual(step(0),[])
  const first=air.maps[0]
  assert.deepEqual(step(1/60),['stripe'])
  for(let i=1;i<air.stripes;i++)step(1/60)
  assert.equal(air.maps[0],first)
  const next=air.maps[1]
  assert.deepEqual(step(1/60),['stripe'])
  assert.deepEqual(step(0),['probe'])
  assert.deepEqual(step(0),[])
  assert.equal(air.progress,1)
  let updates=0
  for(let i=1;i<air.stripes;i++){
    const order=step(1/60)
    assert.equal(order.at(-1),'stripe')
    if(order.length>1){
      assert.equal(order[0],'probe')
      updates++
    }
  }
  assert.ok(updates>0&&updates<air.stripes)
  assert.equal(air.maps[0],next)
  assert.equal(ibl.cadence.phase,0)
  stage.camera.position.x+=80
  assert.deepEqual(step(0),['full','probe'])
  assert.deepEqual(step(0),[])
})

test('the continuous evening crosses the lunar handoff with bounded lighting lag',()=>{
  const stage=scene(),clock=new SkyCadence(),drive=new EveningDrive()
  const weather={rain:0},dt=1/60
  drive.begin(weather,GOLD)
  let updates=0,frames=0
  while(drive.active){
    drive.step(weather,dt)
    const {hour,dusk}=stage.daylight.step(dt,weather)
    Object.assign(stage,{hour,dusk,rain:weather.rain,overcast:weather.overcast??weather.rain})
    if(clock.due(stage,dt))updates++
    assert.ok(stage.daylight.sun.distanceTo(clock.sun)<.002)
    assert.ok(stage.daylight.moon.distanceTo(clock.moon)<.002)
    for(const key of ['hour','dusk','rain','overcast'])assert.ok(Math.abs(stage[key]-clock[key])<.005)
    frames++
  }
  assert.ok(updates>100&&updates<frames/3)
})
