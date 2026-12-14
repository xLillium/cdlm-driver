import test from 'node:test'
import assert from 'node:assert/strict'
import {Grid,lineSegment} from '../src/math.js'
import {firstWall,enclosure,radialPitch,trafficPair,voiceFrame,Acoustics} from '../src/sound/acoustics.js'
import {spatialVoices} from '../src/sound/sources.js'
import {streetResponse} from '../src/sound/reflections.js'
import {db} from './audio-utils.mjs'

const p = (x,y,z) => ({x,y,z})
const ear = p(0,43,0)
const wall = (grid,x,z,dx,dz,feature) => grid.segment(lineSegment(x,z,x+dx,z+dz,feature),3.8)

test('Only walls crossing the sound ray at the right height obstruct it',()=>{
  const walls=new Grid(12)
  wall(walls,8,-3,0,9,{id:'Clôture',base:40,top:50})
  wall(walls,11,-4,0,9,{id:'bridge',base:40,top:50})
  wall(walls,13,-4,0,9,{base:40,top:42.55})
  wall(walls,14,-4,0,9,{base:45,top:55})
  wall(walls,20,-7,0,9,{base:40,h:8.1})
  assert.equal(firstWall(walls,ear,0,4,0),1)
  assert.equal(firstWall(walls,ear,17,0,0),1)
  assert.equal(firstWall(walls,ear,40,0,0),.5)
  assert.equal(firstWall(walls,ear,14,-1,0),13/14)
  assert.equal(firstWall(walls,ear,30,9,0),14/30)
  assert.equal(firstWall(walls,ear,30,0,8),1)
  assert.equal(firstWall(walls,ear,-40,0,0),1)
})

test('Street reflections depend on building geometry and underpasses',()=>{
  const walls=new Grid(12), net={walls,headroom:()=>Infinity}
  assert.equal(enclosure(net,ear),0)
  wall(walls,-3,-30,0,60,{base:41,h:5})
  wall(walls,3,-30,0,60,{base:41,h:5})
  assert.ok(enclosure(net,ear)>.67)
  net.headroom=()=>45.1
  assert.equal(enclosure(net,ear),1)
  for(const rate of [44100,48000,96000]){
    const response=side=>streetResponse(new Float32Array(Math.ceil(.727*rate)),rate,side)
    const a=response(0),b=response(1)
    assert.notDeepEqual(a,b)
    assert.equal(a.subarray(0,rate*.01).some(v=>v!==0),false)
    const energy=a.reduce((s,v)=>s+v*v,0)
    assert.ok(energy>.36&&energy<.78)
    assert.ok(db(a,Math.floor(.61*rate)).rms < -78)
  }
})

test('Doppler depends on radial velocity, independent of listener rotation',()=>{
  assert.equal(radialPitch(5,2,-1,10,0,4,10,4),1)
  assert.equal(radialPitch(5,2,0,0,0,14,0,-12),1)
  assert.ok(radialPitch(10,0,0,10,0,0,-21,0)>1.09)
  assert.ok(radialPitch(-10,0,0,10,0,0,-21,0)<.93)
})

test('A pair of approaching cars keeps its panner assignments as distances swap',()=>{
  const row=x=>({...p(x,42,0),active:true})
  const a=row(9), b=row(-11), c=row(13), d=row(1)
  d.active=false
  const pair=[null,null]
  trafficPair([b,c,d,a],ear,pair)
  assert.deepEqual(pair,[a,b])
  a.x=12
  trafficPair([b,c,d,a],ear,pair)
  assert.deepEqual(pair,[a,b])
  b.active=false;c.x=2
  trafficPair([b,c,d,a],ear,pair)
  assert.deepEqual(pair,[a,c])
  trafficPair(null,ear,pair)
  assert.deepEqual(pair,[null,null])
})

test('Source orientation tracks the actual camera, including look behind',()=>{
  const acoustics=new Acoustics({map:{waters:[]},walls:new Grid(12)})
  acoustics.basis=[1,0,0,0, 0,1,0,0, 0,0,1,0]
  acoustics.ear=ear
  const voice=acoustics.source(0,2,44,-4,5,100)
  assert.deepEqual([voice.x,voice.y,voice.z],[2,1,-4])
  const gain=voice.gain
  acoustics.basis=[-1,0,0,0, 0,1,0,0, 0,0,-1,0]
  acoustics.source(0,2,44,-4,5,100)
  assert.deepEqual([voice.x,voice.y,voice.z],[-2,1,4])
  assert.equal(voice.gain,gain)
})

test('Inactive spatial voices sleep and a departing source decays to silence',()=>{
  const rate=48000
  for(const v of spatialVoices(rate)){
    const controls=voiceFrame(), samples=new Float32Array(rate)
    v.set(controls)
    v.render(samples)
    assert.equal(db(samples).peak,-160)
    v.set({...controls,gain:.81,active:true,power:.91,speed:25,variant:.93})
    v.render(samples)
    const level=db(samples)
    assert.ok(level.rms>-45&&level.peak<-1,JSON.stringify(level))
    v.set(controls)
    v.render(samples)
    assert.ok(db(samples,Math.floor(.71*rate)).peak<-123)
    v.render(samples)
    assert.equal(v.enabled,false)
  }
})
