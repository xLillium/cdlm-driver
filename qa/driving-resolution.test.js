import test from 'node:test'
import assert from 'node:assert/strict'
import {DrivingResolution} from '../src/driving-resolution.js'

function display(w=1920,h=1080){
  const scale=new DrivingResolution()
  let now=0
  scale.record(0,w,h)
  function show(count,...pattern){
    for(let i=0;i<count;i++)scale.record(now+=pattern[i%pattern.length],w,h)
    return scale.scale
  }
  return {scale,show}
}

test('High stays native on quantized 60 Hz and during isolated frame drops',()=>{
  const {scale,show}=display()
  assert.equal(show(720,16.7,16.7,16.6),1)
  for(let i=0;i<20;i++){
    show(44,13.8)
    show(2,26)
    show(44,13.8)
    show(1,175)
  }
  assert.equal(scale.changes,0)
})
test('repeat misses ease the scene in steps and let queued frames finish',()=>{
  const {scale,show}=display(3840,2160)
  assert.equal(show(20,14,14,21,14),1)
  assert.equal(show(5,14,14,21,14),.875)
  assert.equal(show(12,21),.875)
  assert.equal(show(20,21),.625)
  assert.equal(show(100,33),.625)
  assert.equal(scale.changes,2)
})
test('keep the short axis readable and reserve 62.5% for 1440p and above',()=>{
  for(const [h,expect] of [[720,1],[822,1],[823,.875],[900,.875],[959,.875],[960,.75],[1080,.75],[1440,.625],[2160,.625]]){
    assert.equal(display(2560,h).show(120,25),expect)
    assert.equal(display(h,2560).show(100,38),expect)
    assert.ok(Math.floor(h*expect)>=720)
  }
})
test('no change during breaks, native output after fresh sustained headroom',()=>{
  const {show,scale}=display()
  assert.equal(show(16,25),.75)
  scale.resume()
  assert.equal(show(1,87000),.75)
  assert.equal(show(220,9),.75)
  assert.equal(show(130,9),.875)
  assert.equal(show(360,9),1)
  scale.reset()
  assert.equal(scale.changes,0)
  assert.equal(show(900,8),1)
})
test('an unsuccessful recovery backs off but a smooth 60 Hz display can recover',()=>{
  const {show,scale}=display()
  assert.equal(show(18,20),.875)
  for(let i=0;i<380&&scale.level>0;i++)show(2,16.7,16.6)
  assert.equal(scale.scale,1)
  assert.equal(show(31,20),.875)
  assert.equal(scale.backoff,2)
  assert.equal(show(380,9),.875)
  assert.equal(show(290,9),1)
})
test('repeated missed refreshes on a large display skip the first reduction',()=>{
  const {show,scale}=display(5120,2880)
  assert.equal(show(23,14,21),.75)
  assert.equal(scale.changes,1)
})
test('partial pressure before a menu or hidden tab cannot complete a window',()=>{
  const {show,scale}=display()
  show(12,26)
  scale.resume()
  show(1,60000)
  show(12,26)
  show(1,550)
  assert.equal(show(10,26),1)
  assert.equal(show(6,26),.75)
})

test('raw high-refresh callbacks select a 120 Hz budget despite slow game submissions',()=>{
  const {show,scale}=display()
  for(let i=0;i<80;i++)scale.refresh(i*1000/144)
  assert.equal(show(100,8.3,8.4),1)
  assert.equal(show(180,13.9),2/3)
  assert.equal(show(2000,6.94),1)
  scale.reset()
  assert.equal(show(200,20.8),2/3)
  assert.equal(scale.scale*1080,720)
})

test('a steady lower refresh rate or sparse jitter does not force the faster target',()=>{
  const {show,scale}=display()
  for(let i=0;i<180;i++)scale.refresh(i*1000/60)
  scale.refresh(3001)
  scale.refresh(3008)
  for(let i=1;i<=30;i++){
    scale.refresh(3008+300*i)
    scale.refresh(3015+300*i)
  }
  assert.equal(scale.fast,false)
  assert.equal(show(300,16.7,16.6),1)
})

test('fast callbacks can straddle misses on a busy display',()=>{
  for(const hz of [120,144,240,360,480]){
    const {scale}=display()
    for(const i of [0,1,2,4,5,7,9,10,11])scale.refresh(i*1000/hz)
    assert.equal(scale.fast,true)
  }
})

test('only a persistently late chase on a fast panel changes the initial scale',()=>{
  const {scale}=display()
  const misses=[15,15,7.5,15]
  scale.prime(misses,1920,1080)
  assert.equal(scale.scale,1)
  for(let i=0;i<8;i++)scale.refresh(i*1000/144)
  for(const frame of [[15,15,15],[7,7,21,28],[7,7,7,250]]){
    scale.prime(frame,1920,1080)
    assert.equal(scale.scale,1)
  }
  for(const [h,expected] of [[720,1],[900,.875],[960,.75],[1080,.75],[2160,.75]]){
    scale.reset()
    scale.prime(misses,1920,h)
    scale.resume()
    assert.equal(scale.scale,expected)
    assert.ok(scale.scale*h>=720)
  }
  for(const [late,expected] of [[1,1],[2,.875],[3,.75]]){
    scale.reset()
    scale.prime(Array.from({length:8},(_,i)=>i<late?15:7.5),1920,1080)
    assert.equal(scale.scale,expected)
  }
})
