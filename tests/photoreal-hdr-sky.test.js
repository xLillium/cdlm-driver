import test from 'node:test'
import assert from 'node:assert/strict'
import {Daylight,DAY,GOLD,NIGHT} from '../src/daylight.js'
import {ColourScript} from '../src/colour-script.js'
import {filmCurve,GREY} from '../src/camera-craft.js'
import {SKY_KNEE,SKY_PEAK} from '../src/sky-craft.js'
import {SPECULAR_PEAK,DIFFUSE_PEAK,OPEN_SHADE,lobePeak,skyLevels} from '../src/sky-ibl.js'

// Three's ACES fit on the neutral axis at the stage exposure, in sRGB codes.
const display=y=>{
  const v=y*1.04/.6
  const t=Math.max(0,Math.min((v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081),1))
  return 255*(t<=.0031308?12.92*t:1.055*t**(1/2.4)-.055)
}
const print=y=>display(filmCurve(y))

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
  assert.ok(filmCurve(0)>0)
  assert.ok(print(.006)>8)
  assert.ok(print(0)<8)
  const gamma=Math.log2(filmCurve(GREY*Math.SQRT2)/filmCurve(GREY/Math.SQRT2))
  assert.ok(gamma>1.08&&gamma<1.4)
})

test('polished lobes receive HDR while masonry and irradiance keep the diffuse bound',()=>{
  const peaks=skyLevels.slice(1).map(level=>lobePeak(level.roughness))
  assert.ok(SPECULAR_PEAK>=3.5&&SPECULAR_PEAK<=4.5)
  assert.equal(peaks[0],SPECULAR_PEAK)
  assert.equal(peaks.at(-1),DIFFUSE_PEAK)
  for(let i=1;i<peaks.length;i++)assert.ok(peaks[i]<=peaks[i-1])
  assert.ok(DIFFUSE_PEAK<1.1)
  assert.ok(OPEN_SHADE>.5&&OPEN_SHADE<1)
})

test('clear shade is close to neutral, and cloud, dusk and night keep their own exposure',()=>{
  const at=(time,cover=0)=>new ColourScript().at(new Daylight().at(time),cover)
  const day=at(DAY),storm=at(DAY,1),gold=at(GOLD),night=at(NIGHT)
  assert.ok(day.shade.x>.9&&day.shade.z<1.08)
  assert.ok(day.shade.x<day.shade.y&&day.shade.y<day.shade.z)
  assert.ok(day.exposure>storm.exposure&&day.exposure>gold.exposure)
  assert.ok(Math.abs(storm.exposure-1.071)<.01)
  assert.ok(night.exposure>1.6)
  assert.ok(storm.fill>2*day.fill)
})
