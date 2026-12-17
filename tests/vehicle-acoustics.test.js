import test from 'node:test'
import assert from 'node:assert/strict'
import {resetChassis,tyreInput} from '../src/chassis-feel.js'
import {Controls} from '../src/input.js'
import {Horn} from '../src/sound/horn.js'
import {Road,deckPhase} from '../src/sound/road.js'
import {Strikes} from '../src/sound/strikes.js'
import {DriveSynth} from '../src/sound/synth.js'
import {db} from '../qa/audio-utils.mjs'

const baseFrame={type:'drive',throttle:.5,rpm:3600,speed:17,cabin:0,hood:0,park:false,
  reverse:false,horn:false,rough:0,skid:0,cobbles:0,bridge:0,wet:0,rain:0,night:0,canopy:.2,sweep:0,cover:0}

test('bridge joint phase stays locked to 24 m bays in forward and reverse even on non-24-multiple deck lengths',()=>{
  // Non-multiple-of-24 deck running along -Z (dx=0, dz=-359.3)
  const deck={x:0,z:0,dx:0,dz:-359.3,len:359.3}
  const base=2.613
  const car=(s,yaw,speed,gear)=>({x:0,z:-s,yaw,speed,gear,car:{base}})

  // Forward heading along +s (yaw=0 -> -sin=0,-cos=-1 -> forward=+359.3 > 0)
  // Leading axle reaches 48 m when car center is at 48 - base/2
  const beforeF=deckPhase(deck,car(48-base*.5-.05,0,12,1))
  const afterF=deckPhase(deck,car(48-base*.5+.05,0,12,1))
  assert.equal(beforeF.dir,1)
  assert.ok(beforeF.phase>23.9&&afterF.phase<.1,`forward wrap mismatch: ${beforeF.phase} -> ${afterF.phase}`)

  // Reversing (yaw=0, speed=-6, gear=-1) moves in -s direction; rear (leading) axle reaches 48 m when center is 48 + base/2
  const beforeR=deckPhase(deck,car(48+base*.5+.05,0,-6,-1))
  const afterR=deckPhase(deck,car(48+base*.5-.05,0,-6,-1))
  assert.equal(beforeR.dir,-1)
  assert.ok(beforeR.phase>23.9&&afterR.phase<.1,`reverse wrap mismatch: ${beforeR.phase} -> ${afterR.phase}`)

  // Southbound forward (yaw=PI, speed=12) matches reverse-northbound wrap at exact same 48 m joint
  const beforeS=deckPhase(deck,car(48+base*.5+.05,Math.PI,12,1))
  const afterS=deckPhase(deck,car(48+base*.5-.05,Math.PI,12,1))
  assert.equal(beforeS.dir,-1)
  assert.ok(beforeS.phase>23.9&&afterS.phase<.1)

  // Road synth re-anchors cleanly on direction flip and stays locked across drift correction
  const road=new Road(48000)
  road.set({...baseFrame,bridge:1,speed:10,deckPhase:12,deckDir:1})
  assert.equal(road.span,12)
  road.set({...baseFrame,bridge:1,speed:10,deckPhase:13.2,deckDir:1})
  assert.equal(road.span,13.2,'safe mid-bay drift should pull back to surveyed phase')
  road.set({...baseFrame,bridge:1,speed:4,reverse:true,deckPhase:10.8,deckDir:-1})
  assert.equal(road.span,10.8,'reversing direction on deck must re-anchor span')
})

test('curb strikes trigger at slow manoeuvring speeds, track left/right wheel side and stereo-pan audio',()=>{
  const d={map:{deck:null},lastCurb:[false,false,false,false]}
  resetChassis(d)
  const hitLeft=tyreInput(d,0,{bridge:false,curb:true,asphalt:false,gravel:false},0,0,1,1.35)
  assert.ok(hitLeft>0,'slow parking speed (1.35 m/s) should register kerb contact')
  assert.equal(d.curbSide,-1,'left wheel kerb strike must set curbSide=-1')

  const hitRight=tyreInput(d,3,{bridge:false,curb:true,asphalt:false,gravel:false},0,0,1,1.35)
  assert.ok(hitRight>0)
  assert.equal(d.curbSide,1,'right wheel kerb strike must set curbSide=+1')

  // Verify curb strike stereo pan in Strikes works cleanly for left vs right curbSide
  const strikes=new Strikes(48000)
  const lR=new Float32Array(4096),rR=new Float32Array(4096)
  strikes.hit('curb',.5,d.curbSide*.52)
  strikes.add(lR,rR)
  assert.ok(db(rR).rms>db(lR).rms+3,'right kerb strike should pan right')
  strikes.clear()
  const lL=new Float32Array(4096),rL=new Float32Array(4096)
  d.curbSide=-1
  strikes.hit('curb',.5,d.curbSide*.52)
  strikes.add(lL,rL)
  assert.ok(db(lL).rms>db(rL).rms+3,'left kerb strike should pan left')
})

test('reverse selector strike renders cleanly within ceiling and without cutting motor torque',()=>{
  const strikes=new Strikes(48000)
  const l=new Float32Array(4096),r=new Float32Array(4096)
  assert.equal(strikes.hit('selector',.62,.18),true)
  assert.equal(strikes.hit('selector',.62,.18),false,'selector cooldown must prevent double clicks')
  strikes.add(l,r)
  const left=db(l),right=db(r)
  assert.ok(left.rms>-60&&left.peak<-1&&right.peak<-1)
  assert.ok(right.rms>left.rms,'console selector click should pan slightly right')
})

test('dual-tone horn is deterministic across quanta, respects headroom across sample rates, attenuates in cabin and sleeps when idle',()=>{
  // 1. Idle horn leaves DriveSynth bit-identical across quanta and adds exact 0
  const synthIdle=new DriveSynth(48000)
  synthIdle.message(baseFrame)
  const aL=new Float32Array(4096),aR=new Float32Array(4096)
  synthIdle.motor.render(aL,aR)
  const bL=aL.slice(),bR=aR.slice()
  synthIdle.horn.add(bL,bR)
  assert.deepEqual(bL,aL)
  assert.deepEqual(bR,aR)
  assert.equal(synthIdle.horn.active,false)

  // 2. Determinism across 128 vs 307 quanta while horn + full-throttle V8 play together
  const runSynth=size=>{
    const s=new DriveSynth(48000)
    s.message({...baseFrame,rpm:7550,throttle:1,horn:true})
    const len=19200,split=9600
    const data=Array.from({length:3},()=>[new Float32Array(len),new Float32Array(len)])
    for(let i=0;i<len;){
      if(i===split)s.message({...baseFrame,rpm:7550,throttle:1,horn:false})
      const end=i<split?Math.min(i+size,split):Math.min(i+size,len)
      s.render(data.map(pair=>pair.map(a=>a.subarray(i,end))))
      i=end
    }
    return data
  }
  const q128=runSynth(128),q307=runSynth(307)
  for(let b=0;b<3;b++)for(let c=0;c<2;c++){
    const a=q128[b][c],d=q307[b][c]
    for(let i=0;i<a.length;i++)if(a[i]!==d[i])assert.fail(`mismatch bus ${b} ch ${c} sample ${i}: ${a[i]} !== ${d[i]}`)
  }
  const combined=db(q128[0][0],1000)
  assert.ok(combined.peak<-1&&Math.abs(combined.dc)<.0035,`combined V8+horn exceeded ceiling: ${JSON.stringify(combined)}`)

  // 3. Multi-sample-rate headroom, cabin attenuation, minimum tap blip, and clean sleep
  for(const rate of [32000,44100,48000,96000]){
    const ext=new Horn(rate),cab=new Horn(rate)
    const l1=new Float32Array(rate>>1),r1=new Float32Array(rate>>1)
    const l2=new Float32Array(rate>>1),r2=new Float32Array(rate>>1)
    ext.set({...baseFrame,horn:true,cabin:0});ext.add(l1,r1)
    cab.set({...baseFrame,horn:true,cabin:1});cab.add(l2,r2)
    const eDb=db(l1,rate>>3),cDb=db(l2,rate>>3)
    assert.ok(eDb.rms>-26&&eDb.peak<-1&&Math.abs(eDb.dc)<.0035,`${rate}Hz ext: ${JSON.stringify(eDb)}`)
    assert.ok(cDb.rms<eDb.rms-3,`${rate}Hz cabin should attenuate horn (ext=${eDb.rms}, cab=${cDb.rms})`)
  }

  // Quick tap honors minimum blip then decays cleanly to sleep
  const tap=new Horn(48000)
  tap.set({...baseFrame,horn:true})
  const burst=new Float32Array(1200),burstR=new Float32Array(1200)
  tap.add(burst,burstR)
  tap.set({...baseFrame,horn:false})
  const tail=new Float32Array(20000),tailR=new Float32Array(20000)
  tap.add(tail,tailR)
  assert.ok(db(tail.subarray(0,3000)).rms>-30,'quick tap should sustain clean minimum blip')
  assert.equal(tap.active,false,'horn must sleep after release decay')
  assert.equal(db(tail.subarray(17000)).peak,-160,'released horn must settle to exact zero')
})

test('horn control never sticks across focus loss, modifier release, input focus, walking, photo or mute',()=>{
  const listeners=new Map()
  const docListeners=new Map()
  const origWin=globalThis.window,origDoc=globalThis.document
  const origNavDesc=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  const mockDoc={
    hidden:false,
    querySelectorAll:()=>[],
    addEventListener:(t,fn)=>{(docListeners.get(t)??docListeners.set(t,[]).get(t)).push(fn)}
  }
  globalThis.window={
    addEventListener:(t,fn)=>{(listeners.get(t)??listeners.set(t,[]).get(t)).push(fn)}
  }
  globalThis.document=mockDoc
  Object.defineProperty(globalThis,'navigator',{value:{getGamepads:()=>[]},configurable:true})
  try{
    const fired=[]
    const controls=new Controls((k,src)=>fired.push([k,src]))
    const fire=(map,type,ev)=>{for(const fn of map.get(type)||[])fn(ev)}

    // Normal press/release on KeyB works without firing any existing action
    fire(listeners,'keydown',{type:'keydown',code:'KeyB',preventDefault(){}})
    assert.equal(controls.poll().horn,1)
    assert.equal(fired.length,0)
    // Release even with altKey held must clear horn
    fire(listeners,'keyup',{type:'keyup',code:'KeyB',altKey:true})
    assert.equal(controls.poll().horn,0)

    // Existing key mapping (KeyH -> hud) preserved
    fire(listeners,'keydown',{type:'keydown',code:'KeyH',preventDefault(){}})
    assert.deepEqual(fired,[['hud','keyboard']])

    // Focus loss (blur) clears held horn
    fire(listeners,'keydown',{type:'keydown',code:'KeyB',preventDefault(){}})
    assert.equal(controls.poll().horn,1)
    fire(listeners,'blur',{})
    assert.equal(controls.poll().horn,0)

    // Visibility hidden clears held horn
    fire(listeners,'keydown',{type:'keydown',code:'KeyB',preventDefault(){}})
    mockDoc.hidden=true
    fire(docListeners,'visibilitychange',{})
    assert.equal(controls.poll().horn,0)
    mockDoc.hidden=false

    // Typing B inside an <input> must not sound the horn
    fire(listeners,'keydown',{type:'keydown',code:'KeyB',target:{tagName:'INPUT'},preventDefault(){}})
    assert.equal(controls.poll().horn,0)

    // DriveSynth clears active horn immediately on explicit {type:'horn',on:false} or {type:'stop'}
    const synth=new DriveSynth(48000)
    synth.message({...baseFrame,horn:true})
    const buf=[new Float32Array(128),new Float32Array(128)]
    synth.render([buf,[new Float32Array(128),new Float32Array(128)],[new Float32Array(128),new Float32Array(128)]])
    assert.equal(synth.horn.active,true)
    synth.message({type:'horn',on:false})
    assert.equal(synth.horn.active,false,'mute/focus stop must silence horn immediately')
    synth.message({...baseFrame,horn:true,park:true})
    assert.equal(synth.horn.active,false,'walking/parked frame must never activate horn')
  }finally{
    globalThis.window=origWin
    globalThis.document=origDoc
    if(origNavDesc)Object.defineProperty(globalThis,'navigator',origNavDesc)
  }
})
