import test from 'node:test'
import assert from 'node:assert/strict'
import {Daylight,DAY,GOLD,NIGHT} from '../src/daylight.js'
import {DataUtils} from 'three'
import {ColourScript} from '../src/colour-script.js'
import {filmCurve,GREY,stock} from '../src/camera-craft.js'
import {balance} from '../src/photography.js'
import {SKY_KNEE,SKY_PEAK} from '../src/sky-craft.js'
import {SPECULAR_PEAK,DIFFUSE_PEAK,OPEN_SHADE,SHADE_DYE,ZENITH_DYE,lobePeak,skyLevels} from '../src/sky-ibl.js'

// Three's ACES fit on the neutral axis at the stage exposure, in sRGB codes.
const display=y=>{
  const v=y*1.04/.6
  const t=Math.max(0,Math.min((v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081),1))
  return 255*(t<=.0031308?12.92*t:1.055*t**(1/2.4)-.055)
}
const print=y=>display(filmCurve(y))

// Read the shipped half-float lattice as the sampler does, then apply the
// still lens and Three's full ACES transform, including its colour matrices.
const lut=stock().image
const span=Math.log2(1+64*32)
const develop=(rgb,night=0)=>{
  const n=lut.width,{data}=lut
  const at=rgb.map(x=>Math.min(Math.log2(1+64*x)/span,1)*(n-1))
  const cell=at.map(x=>Math.min(Math.floor(x),n-2))
  const film=[0,1,2,3].map(channel=>{
    let sum=0
    for(let corner=0;corner<8;corner++){
      const step=[corner&1,corner>>1&1,corner>>2]
      const weight=step.reduce((w,s,j)=>w*(s?at[j]-cell[j]:1-at[j]+cell[j]),1)
      const [r,g,b]=cell.map((c,j)=>c+step[j])
      sum+=weight*DataUtils.fromHalfFloat(data[4*(r+n*(g+n*b))+channel])
    }
    return sum
  })
  return film.slice(0,3).map(x=>(2**Math.max(x-film[3]*night,0)-1)/64)
}
const input=[[.59719,.35458,.04823],[.076,.90834,.01566],[.0284,.13383,.83777]]
const output=[[1.60475,-.53108,-.07367],[-.10208,1.10813,-.00605],[-.00327,-.07276,1.07602]]
const apply=(m,v)=>m.map(row=>row.reduce((sum,x,j)=>sum+x*v[j],0))
const still=(rgb,ev=0,night=0)=>{
  const tint=balance(5500,ev)
  const lit=apply(input,develop(rgb,night).map((x,j)=>x*tint[j]*1.04/.6))
  const fit=lit.map(v=>(v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081))
  return apply(output,fit).map(x=>{
    const t=Math.max(0,Math.min(x,1))
    return 255*(t<=.0031308?12.92*t:1.055*t**(1/2.4)-.055)
  })
}

test('the sky keeps two stops above a lit wall and the print carries them to paper white',()=>{
  assert.ok(SKY_KNEE<1&&SKY_PEAK>=3.5&&SKY_PEAK<=4.5)
  // The old 1.09 ceiling stopped near code 230, whatever the cloud did.
  assert.ok(display(1.09)<232)
  assert.ok(print(2.2)>=248)
  assert.ok(print(SKY_PEAK)>=252&&print(SKY_PEAK)<=255)
  // Pale stone in full sun stays bright without joining the clouds.
  assert.ok(print(.7)>205&&print(.7)<240)
})

test('the print is monotone, steeper than the negative, and never crushes the toe',()=>{
  let previous=-1
  for(let stops=-16;stops<=8;stops+=1/16){
    const y=filmCurve(2**stops)
    assert.ok(Number.isFinite(y)&&y>previous,'density reversed at '+stops)
    previous=y
  }
  assert.equal(filmCurve(0),0)
  assert.ok(print(.006)>8)
  assert.ok(print(0)<8)
  const gamma=Math.log2(filmCurve(GREY*Math.SQRT2)/filmCurve(GREY/Math.SQRT2))
  assert.ok(gamma>1.08&&gamma<1.4)
})

test('the sampled lattice keeps near black neutral and monotone, even pushed two stops',()=>{
  for(const ev of [0,2]){
    let previous=[-1,-1,-1]
    for(let y=.0005;y<=.0101;y+=.00005){
      const linear=develop([y,y,y]),code=still([y,y,y],ev)
      assert.ok(Math.max(...code)-Math.min(...code)<=1,`cast at ${y}, ${ev} EV: ${code}`)
      for(let j=0;j<3;j++)assert.ok(linear[j]>previous[j],`channel ${j} dips at ${y}`)
      previous=linear
    }
  }
  // The neutral toe must not bleach a dim tail light or the night vault.
  const [red,green]=still([.03,.003,.002]),night=still([.004,.007,.016])
  assert.ok(red>2*green)
  assert.ok(night[2]>night[1]&&night[1]>night[0]&&night[2]>1.3*night[0])
})

test('the base fog leaves after dark without a cast or a step in the ramp',()=>{
  for(const night of [.25,.5,1]){
    let previous=[-1,-1,-1]
    for(let y=.0002;y<=.0201;y+=.00005){
      const linear=develop([y,y,y],night),code=still([y,y,y],0,night)
      assert.ok(Math.max(...code)-Math.min(...code)<=1,`cast at ${y}, night ${night}: ${code}`)
      for(let j=0;j<3;j++)assert.ok(linear[j]>previous[j],`channel ${j} dips at ${y}, night ${night}`)
      previous=linear
    }
  }
  // Unlit asphalt reaches black, while a lamp is printed exactly as by day.
  const day=develop([.002,.002,.002])[1],dark=develop([.002,.002,.002],1)[1]
  assert.ok(dark<.35*day)
  const lamp=develop([2,1.4,.7]),lit=develop([2,1.4,.7],1)
  lamp.forEach((x,j)=>assert.ok(Math.abs(lit[j]/x-1)<.005))
  assert.ok(develop([.03,.003,.002],1).every(x=>x>=0))
})

test('polished lobes receive HDR while masonry and irradiance keep the diffuse bound',()=>{
  const peaks=skyLevels.slice(1).map(level=>lobePeak(level.roughness))
  assert.ok(SPECULAR_PEAK>=3.5&&SPECULAR_PEAK<=4.5)
  assert.equal(peaks[0],SPECULAR_PEAK)
  assert.equal(peaks.at(-1),DIFFUSE_PEAK)
  for(let i=1;i<peaks.length;i++)assert.ok(peaks[i]<=peaks[i-1])
  assert.ok(DIFFUSE_PEAK<1.1)
  assert.ok(OPEN_SHADE>.5&&OPEN_SHADE<1)
  // Walls keep the blue of the sky. Floors give up more of the zenith.
  assert.ok(SHADE_DYE<=.15&&ZENITH_DYE>SHADE_DYE&&ZENITH_DYE<.6)
})

test('clear shade is close to neutral, and cloud, dusk and night keep their own exposure',()=>{
  const at=(time,cover=0)=>new ColourScript().at(new Daylight().at(time),cover)
  const day=at(DAY),storm=at(DAY,1),gold=at(GOLD),night=at(NIGHT)
  // Cooler than neutral, but well short of the old navy cue (1.176/.724).
  assert.ok(day.shade.x>.8&&day.shade.z<1.13)
  assert.ok(day.shade.z/day.shade.x>1.2&&day.shade.z/day.shade.x<1.42)
  assert.ok(day.shade.x<day.shade.y&&day.shade.y<day.shade.z)
  assert.ok(day.exposure>storm.exposure&&day.exposure>gold.exposure)
  assert.ok(Math.abs(storm.exposure-1.071)<.01)
  assert.ok(night.exposure>2&&night.exposure<2.4)
  assert.ok(storm.fill>2*day.fill)
})
