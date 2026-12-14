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
