import test from 'node:test'
import assert from 'node:assert/strict'
import {compileFunction} from 'node:vm'
import * as T from 'three/webgpu'
import {smooth,clamp,mix} from '../src/math.js'
import {air,shaftRadiance} from '../src/volumetric-light.js'
import {recession,veil} from '../src/valley-mist.js'
import {Upstairs} from '../src/interiors.js'
import {boutiqueRoom} from '../src/boutique-rooms.js'
import {Daylight,DAY,GOLD,NIGHT} from '../src/daylight.js'
import {ColourScript} from '../src/colour-script.js'

// Execute the scalar WGSL arithmetic with its own constants.
function scalar(shader,...names){
  const {code}=shader().functionNode
  const body=code.slice(code.indexOf('{')+1,code.lastIndexOf('}'))
  const ops={smoothstep:smooth,max:Math.max,clamp,mix,vec2f:(x,y)=>[x,y]}
  return compileFunction(body,[...Object.keys(ops),...names]).bind(null,...Object.values(ops))
}
const radiance=scalar(shaftRadiance,'lit','around','veil','beam','knee')
const shaft=(lit,around,{veil,beam,knee})=>radiance(lit,around,veil,beam,knee)

test('a beam separates from even air, blocked air stays black and the shoulder bounds both',()=>{
  for(const state of Object.values(air)){
    assert.equal(shaft(0,0,state),0)
    assert.equal(shaft(0,.05,state),0)
    let last=0
    for(let i=1;i<=40;i++){
      const value=shaft(i*.004,.02,state)
      assert.ok(value>last&&value<1/state.knee)
      last=value
    }
  }
  for(const key of ['clear','gold']){
    const even=shaft(.03,.03,air[key]),beam=shaft(.03,.015,air[key]),shade=shaft(.008,.03,air[key])
    assert.ok(beam>even*3,key+' beam contrast')
    assert.ok(shade<even*.3,key+' shadowed air')
  }
})

test('gold-hour shafts brighten over the damp column while clear-day shafts stay restrained',()=>{
  assert.ok(shaft(.03,.018,air.gold)>shaft(.03,.018,air.damp)*1.4)
  assert.ok(shaft(.03,.018,air.clear)<=shaft(.03,.018,air.damp))
  for(const key of ['clear','gold']){
    assert.ok(air[key].veil<air.damp.veil)
    // Never remove more of the scene than the air column really absorbs.
    assert.ok(air[key].dim>0&&air[key].dim<=1)
  }
})

test('the valley veil deepens with distance and spares the near bank',()=>{
  const weight=scalar(recession,'z')
  assert.ok(weight(30)<.5)
  let last=0
  for(let z=0;z<=520;z+=10){
    assert.ok(weight(z)>=last)
    last=weight(z)
  }
  assert.ok(weight(400)>3*weight(40))
})

test('distance changes the depth of the valley veil but never extrapolates its colour',()=>{
  const weight=scalar(recession,'z'),column=scalar(veil,'vapour','dust','weight')
  // Dust alone at 70 m, where the recession thins the column to .42.
  const [share,depth]=column(0,.08,weight(70))
  assert.equal(share,1)
  assert.ok(Math.abs(depth-.08*.42)<1e-9)
  for(const z of [20,70,155,340,520])for(const vapour of [0,1e-7,.02,.6])for(const dust of [0,1e-7,.02,.6]){
    const [mixture,tau]=column(vapour,dust,weight(z))
    assert.ok(mixture>=0&&mixture<=1&&tau>=0)
    assert.equal(mixture,column(vapour,dust,1)[0])
  }
})

function windows(utc,weather={}){
  const daylight=new Daylight().at(utc),{rain=0,overcast=0}=weather
  const upstairs=new Upstairs()
  const stage={hour:daylight.hour,dusk:daylight.dusk,rain,overcast,daylight,
    colour:new ColourScript().at(daylight,overcast),sunVector:daylight.lunar?daylight.moon:daylight.sun}
  upstairs.update(stage,Math.min(1,stage.hour+.36*stage.dusk+.28*rain))
  return upstairs
}

test('window glass follows bright sky and low sun, and neither survives after dark or under cloud',()=>{
  const day=windows(DAY),gold=windows(GOLD),night=windows(NIGHT),wet=windows(DAY,{rain:1,overcast:1})
  assert.ok(day.power.value.z>.95&&gold.power.value.z>.7)
  assert.ok(night.power.value.z<.02)
  assert.ok(wet.power.value.z<day.power.value.z*.6)
  assert.ok(gold.power.value.y>day.power.value.y+.4)
  assert.ok(gold.glow.value.x>gold.glow.value.z*3)
  assert.ok(wet.glow.value.x<day.glow.value.x*.12)
  assert.equal(night.glow.value.x,0)
})

test('shop lamps take over from daylight at golden hour and share one wash per display',()=>{
  for(const id of ['bakery','optician']){
    const room=boutiqueRoom(id),lamps=[],washes=new Set()
    room.scene.traverse(o=>{
      if(o.name==='Pendant')lamps.push(o)
      if(o.material?.blending===T.AdditiveBlending)washes.add(o)
    })
    assert.equal(lamps.length,3)
    assert.equal(washes.size,1)
    const [wash]=washes
    assert.ok(!wash.material.map&&wash.geometry.attributes.color)
    const read=weather=>{room.update(0,weather);return [lamps[0].intensity,wash.material.color.r]}
    const noon=read({utc:DAY}),gold=read({utc:GOLD}),night=read({utc:NIGHT,night:1})
    assert.ok(gold[0]>noon[0]*1.3&&gold[1]>noon[1]*1.5)
    assert.ok(night[0]>=gold[0]&&night[1]>=gold[1])
    // Hours of frames under one sky must settle on one exposure.
    for(let i=0;i<240;i++)room.update(1/60,{utc:DAY})
    assert.deepEqual([lamps[0].intensity,wash.material.color.r],noon)
    assert.ok(noon[0]>2&&night[0]<8,'pendant intensity '+noon[0])
  }
})
