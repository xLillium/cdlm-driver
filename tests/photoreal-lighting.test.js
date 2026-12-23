import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Daylight,DAY,GOLD,NIGHT} from '../src/daylight.js'
import {ColourScript} from '../src/colour-script.js'

const luma=({x,y,z})=>.2126*x+.7152*y+.0722*z
const at=(time,cover=0)=>new ColourScript().at(new Daylight().at(time),cover)

test('clear-sky shade is a small fraction of the key and cloud returns the fill',()=>{
  for(const time of [DAY,12,GOLD]){
    const clear=at(time),storm=at(time,1)
    const key=clear.beam*luma({x:clear.red,y:clear.green,z:clear.blue})
    assert.ok(key>8*clear.fill*luma(clear.overhead))
    // Deep shade still has a floor, it never falls to black.
    assert.ok(clear.fill>.3&&clear.environment>.3)
    assert.ok(storm.fill>1.5*clear.fill&&storm.environment>clear.environment)
  }
})

test('shade is cooler than the key at every hour and separates most at golden hour',()=>{
  const split=({shade,key})=>shade.z/shade.x-key.z/key.x
  for(const time of [DAY,GOLD,19,NIGHT])assert.ok(split(at(time))>0)
  assert.ok(split(at(GOLD))>split(at(DAY)))
  assert.ok(split(at(GOLD))>split(at(GOLD,1)))
})

test('the grade adds no camera pass and aerial depth no texture',()=>{
  const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8')
  assert.equal(read('camera-craft.js').match(/^    add\('/gm).length,6)
  assert.doesNotMatch(read('valley.js'),/\btexture(?:3D|Level|Load)?\(|rtt\(/)
})
