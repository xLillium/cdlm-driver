import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {loadMap} from '../qa/map.mjs'
import {LifeEvents,LifeCueTracker,lifeRanges} from '../src/sound/life.js'
import {DriveSynth} from '../src/sound/synth.js'
import {Acoustics} from '../src/sound/acoustics.js'

const ALL_KINDS=['cup','crate','racket','bounce']

function renderLife(rate,quantum,events,totalSamples){
  const life=new LifeEvents(rate)
  const L=new Float32Array(totalSamples),R=new Float32Array(totalSamples)
  let evIdx=0
  for(let pos=0;pos<totalSamples;){
    while(evIdx<events.length&&events[evIdx].at<=pos){
      const e=events[evIdx++]
      life.trigger(e.kind,e.power,e.pan,e.gain,e.cutoff)
    }
    const nextEv=evIdx<events.length?events[evIdx].at:totalSamples
    const n=Math.min(quantum,totalSamples-pos,nextEv-pos)
    const sl=L.subarray(pos,pos+n),sr=R.subarray(pos,pos+n)
    life.add(sl,sr)
    pos+=n
  }
  return {L,R,life}
}

function stats(L,R,rate){
  let peak=0,energy=0,diffEnergy=0
  for(let i=0;i<L.length;i++){
    const a=Math.abs(L[i]),b=Math.abs(R[i])
    assert.ok(Number.isFinite(a)&&Number.isFinite(b),'non-finite sample')
    if(a>peak)peak=a
    if(b>peak)peak=b
    energy+=L[i]*L[i]+R[i]*R[i]
    if(i>0){
      const dl=L[i]-L[i-1],dr=R[i]-R[i-1]
      diffEnergy+=dl*dl+dr*dr
    }
  }
  const centroidHz=(rate/(2*Math.PI))*Math.sqrt(diffEnergy/(energy||1))
  return {peak,rms:Math.sqrt(energy/(2*L.length)),centroidHz}
}

test('life cues are bit-exact across render quanta, stay within headroom across sample rates, and sleep cleanly when idle',()=>{
  const events=[
    {at:0,kind:'cup',power:.9,pan:-.45,gain:.85,cutoff:.95},
    {at:4800,kind:'crate',power:.8,pan:.5,gain:.8,cutoff:.85},
    {at:16000,kind:'racket',power:1,pan:-.6,gain:.9,cutoff:.9},
    {at:28000,kind:'bounce',power:.75,pan:.6,gain:.85,cutoff:.85}
  ]
  const ref=renderLife(48000,128,events,48000)
  for(const q of [64,256,307]){
    const alt=renderLife(48000,q,events,48000)
    assert.deepEqual(alt.L,ref.L,`left channel must be bit-identical at quantum ${q}`)
    assert.deepEqual(alt.R,ref.R,`right channel must be bit-identical at quantum ${q}`)
  }

  // Headroom, spectral separation, sample-rate invariance, and silence after decay across 44.1 / 48 / 96 kHz.
  const rmsByKind={}
  for(const rate of [44100,48000,96000]){
    const measured={}
    for(const kind of ALL_KINDS){
      const n=Math.ceil(rate*.6)
      const {L,R,life}=renderLife(rate,128,[{at:0,kind,power:1,pan:0,gain:1,cutoff:1}],n)
      const s=stats(L,R,rate)
      measured[kind]=s
      ;(rmsByKind[kind]??=[]).push(s.rms)
      assert.ok(s.peak>.01&&s.peak<.32,`${kind}@${rate} peak out of restrained range: ${s.peak}`)
      assert.ok(life.pool.every(v=>v.life===0),`${kind}@${rate} must finish and sleep within 0.6s`)
      // Verify trailing silence produces exact 0.
      const tailL=new Float32Array(128),tailR=new Float32Array(128)
      life.add(tailL,tailR)
      assert.ok(tailL.every(x=>x===0)&&tailR.every(x=>x===0),`${kind}@${rate} idle voice must add exact 0`)
    }
    // Porcelain cup clink (~2.6 kHz) is distinctly brighter than wooden crate/cloth (~600 Hz).
    assert.ok(measured.cup.centroidHz>2000&&measured.crate.centroidHz<900,`cup vs crate centroid mismatch at ${rate} Hz`)
    // Tennis racket strike (~525 Hz) is brighter and higher-energy than ball bounce (~290 Hz).
    assert.ok(measured.racket.rms>measured.bounce.rms&&measured.racket.centroidHz>measured.bounce.centroidHz*1.4,
      `racket vs bounce separation mismatch at ${rate} Hz`)
  }
  for(const kind of ALL_KINDS){
    const vals=rmsByKind[kind],lo=Math.min(...vals),hi=Math.max(...vals)
    assert.ok(hi/lo<1.08,`${kind} RMS drifted across sample rates: ${vals.join(', ')}`)
  }
})

test('DriveSynth keeps idle world bus bit-exact, routes life cues to world bus, and clears immediately on stop',()=>{
  const makeOut=n=>[
    [new Float32Array(n),new Float32Array(n)],
    [new Float32Array(n),new Float32Array(n)],
    [new Float32Array(n),new Float32Array(n)],
    ...Array.from({length:8},()=>[new Float32Array(n)])
  ]
  const driveMsg={type:'drive',car:'rive',speed:0,wheelbase:2.6,throttle:0,rpm:850,reverse:false,
    cabin:0,hood:0,park:true,horn:false,skid:0,rough:0,cobbles:0,bridge:0,rain:0,night:0,wet:0,cover:0,canopy:0}

  const idle=new DriveSynth(48000),active=new DriveSynth(48000)
  idle.message(driveMsg);active.message(driveMsg)

  // Before any life message, world bus is bit-exact.
  const o0=makeOut(128),o1=makeOut(128)
  idle.render(o0);active.render(o1)
  assert.deepEqual(o1[2][0],o0[2][0])
  assert.deepEqual(o1[2][1],o0[2][1])

  // Trigger a right-panned life cue: motor/tyres untouched, world bus receives right-biased signal.
  active.message({type:'life',kind:'cup',power:1,pan:.75,gain:.9,cutoff:1})
  const o2=makeOut(512),o3=makeOut(512)
  idle.render(o2);active.render(o3)
  assert.deepEqual(o3[0][0],o2[0][0],'motor bus must stay untouched')
  assert.deepEqual(o3[1][0],o2[1][0],'tyres bus must stay untouched')
  let diffL=0,diffR=0
  for(let i=0;i<512;i++){
    diffL+=Math.abs(o3[2][0][i]-o2[2][0][i])
    diffR+=Math.abs(o3[2][1][i]-o2[2][1][i])
  }
  assert.ok(diffR>diffL*1.8&&diffR>.5,'right-panned life cue must bias right world channel')

  // Stop clears all active life voices immediately.
  active.message({type:'stop'})
  assert.ok(active.life.pool.every(v=>v.life===0))
})

test('Acoustics.cue applies stereo camera panning, range cutoff, cabin attenuation and real Langeais wall occlusion',()=>{
  const net=loadMap()
  const ac=new Acoustics(net)
  const cam=new PerspectiveCamera(55,16/9,.1,1000)
  // Place listener on Rue Gambetta looking north (-Z), right is +X.
  cam.position.set(140,42,-44)
  cam.lookAt(140,42,-64)
  cam.updateMatrixWorld(true)

  const rightOut={},leftOut={},cabinOut={},farOut={}
  assert.equal(ac.cue(cam,148,42,-44,lifeRanges.cup.near,lifeRanges.cup.range,false,rightOut),true)
  assert.equal(ac.cue(cam,132,42,-44,lifeRanges.cup.near,lifeRanges.cup.range,false,leftOut),true)
  assert.ok(rightOut.pan>.7,`expected positive pan on right, got ${rightOut.pan}`)
  assert.ok(leftOut.pan<-.7,`expected negative pan on left, got ${leftOut.pan}`)

  // Cabin attenuates gain and muffles high frequencies.
  assert.equal(ac.cue(cam,148,42,-44,lifeRanges.cup.near,lifeRanges.cup.range,true,cabinOut),true)
  assert.ok(cabinOut.gain<rightOut.gain*.5)
  assert.ok(cabinOut.cutoff<rightOut.cutoff*.3)

  // Beyond range returns false and gain 0.
  assert.equal(ac.cue(cam,140+35,42,-44,lifeRanges.cup.near,lifeRanges.cup.range,false,farOut),false)
  assert.equal(farOut.gain,0)

  // Real wall occlusion on a building in Langeais reduces both gain and cutoff vs open street.
  const b=net.map.buildings.find(x=>x.pts.length>=4&&x.h>5&&Math.hypot(x.pts[0][0]-150,x.pts[0][1]+40)<180)
  assert.ok(b)
  let bx=0,bz=0
  for(const p of b.pts){bx+=p[0];bz+=p[1]}
  bx/=b.pts.length;bz/=b.pts.length
  const by=net.groundAt(bx,bz)+1.5
  cam.position.set(bx-14,by,bz)
  cam.lookAt(bx,by,bz)
  cam.updateMatrixWorld(true)
  const occOut={}
  ac.cue(cam,bx+14,by,bz,11,72,false,occOut)
  // Compare with open-air unobstructed gain at identical 28 m distance.
  const openGain=(1-0)/Math.sqrt(1+(28/11)**2)
  assert.ok(occOut.gain<openGain*.75,`wall between ear and source must attenuate gain (${occOut.gain} vs ${openGain})`)
  assert.ok(occOut.cutoff<.4,`wall occlusion must lower cutoff (${occOut.cutoff})`)
})

test('LifeCueTracker enforces no pre-unlock/reset replay, obeys traffic/mute/pause, and mutates message in place',()=>{
  const net=loadMap()
  const settings={mute:false,traffic:true,quality:'high',audio:{master:90,motor:100,tyres:95,world:100}}
  const tracker=new LifeCueTracker()
  const acoustics=new Acoustics(net)
  const sent=[]
  const port={postMessage(m){sent.push({...m,ref:m})}}
  const cam=new PerspectiveCamera(55,16/9,.1,1000)
  cam.position.set(180,42,-72)
  cam.lookAt(180,42,-92)
  cam.updateMatrixWorld(true)

  const sounds={serial:0,kind:'',x:185,y:41.5,z:-76,power:.85}
  const game={
    state:'play',settings,car:{cockpit:false},
    stage:{camera:cam},
    residents:{sounds}
  }

  // 1. Before unlock (live=false): events must never fire or queue.
  sounds.serial=1;sounds.kind='cup'
  assert.equal(tracker.poll(game,acoustics,null,false),false)
  assert.equal(sent.length,0)

  // Unlock audio: first live tick arms on current serial without replaying pre-unlock serial=1!
  assert.equal(tracker.poll(game,acoustics,port,true),false)
  assert.equal(sent.length,0,'must NOT replay pre-unlock event on first live tick')

  // 2. Genuine new event after unlock emits immediately with reused message object.
  sounds.serial=2;sounds.kind='cup'
  assert.equal(tracker.poll(game,acoustics,port,true),true)
  assert.equal(sent.length,1)
  assert.equal(sent[0].type,'life')
  assert.equal(sent[0].kind,'cup')
  assert.equal(sent[0].ref,tracker.msg)
  assert.ok(sent[0].pan>0&&sent[0].gain>0)

  // Repeated tick with unchanged serial emits nothing.
  assert.equal(tracker.poll(game,acoustics,port,true),false)
  assert.equal(sent.length,1)

  // 3. Pause / traffic-off / mute suppress events AND never replay on resume.
  game.state='pause'
  sounds.serial=3;sounds.kind='crate'
  assert.equal(tracker.poll(game,acoustics,port,true),false)
  game.state='play'
  assert.equal(tracker.poll(game,acoustics,port,true),false,'must NOT replay event emitted while paused')

  settings.traffic=false
  sounds.serial=4;sounds.kind='cup'
  assert.equal(tracker.poll(game,acoustics,port,true),false)
  settings.traffic=true
  assert.equal(tracker.poll(game,acoustics,port,true),false,'must NOT replay event emitted while traffic off')

  settings.mute=true
  sounds.serial=5;sounds.kind='crate'
  assert.equal(tracker.poll(game,acoustics,port,true),false)
  settings.mute=false
  assert.equal(tracker.poll(game,acoustics,port,true),false,'must NOT replay event emitted while muted')

  // 4. Reset also disarms so stale serial is not replayed; next fresh event plays.
  tracker.reset()
  sounds.serial=6;sounds.kind='crate'
  assert.equal(tracker.poll(game,acoustics,port,true),false)
  sounds.serial=7;sounds.kind='crate'
  assert.equal(tracker.poll(game,acoustics,port,true),true)
  assert.equal(sent.length,2)
  assert.equal(sent[1].kind,'crate')
  assert.equal(sent[1].ref,tracker.msg,'message object must be reused with zero allocation')

  // 5. Tennis cues (v0.9.44) are supported by the same engine only when explicitly emitted.
  sounds.serial=8;sounds.kind='racket'
  assert.equal(tracker.poll(game,acoustics,port,true),true)
  sounds.serial=9;sounds.kind='bounce'
  assert.equal(tracker.poll(game,acoustics,port,true),true)
  assert.equal(sent.length,4)
  assert.equal(sent[2].kind,'racket')
  assert.equal(sent[3].kind,'bounce')

  // 6. Unknown kind or serial===0 emits nothing.
  sounds.serial=10;sounds.kind='chatter'
  assert.equal(tracker.poll(game,acoustics,port,true),false)
  sounds.serial=0;sounds.kind='cup'
  assert.equal(tracker.poll(game,acoustics,port,true),false)
  assert.equal(sent.length,4)
})
