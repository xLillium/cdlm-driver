import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {chipFacets,chipMeans} from '../src/plaza-craft.js'
import {surfaceRasters} from '../src/surface-rasters.js'

// Node has no canvas. Only the painted shop counters need one.
globalThis.OffscreenCanvas??=class{
  getContext(){
    const ramp={addColorStop(){}}
    return new Proxy({},{set:()=>true,get:(_,key)=>key==='getImageData'?
      (x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}):()=>ramp})
  }
}
const {rock,road}=surfaceRasters()
const smooth=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)}
// Same blend of two chip layers as aggregate(), at independent texels.
const chips=Float64Array.from({length:rock.length/4},(_,i)=>{
  const t=smooth(.22,.8,road[16*i+1]/255)*.4+.24
  return (1-t)*rock[4*i+2]/255+t*rock[4*((i*7919+31)%(rock.length/4))+2]/255-.5
})
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length

test('resolved stone and binder leave the mean carriageway tone unchanged',()=>{
  const [[a,b],[c,d]]=[chipFacets.stone,chipFacets.bitumen]
  assert.ok(Math.abs(mean(chips)-chipMeans.chip)<.01)
  assert.ok(Math.abs(mean(chips.map(x=>smooth(a,b,x)))-chipMeans.stone)<.01)
  assert.ok(Math.abs(mean(chips.map(x=>1-smooth(c,d,x)))-chipMeans.bitumen)<.01)
  // A chip is never counted as both exposed stone and bitumen.
  assert.ok(d<a)
})

test('the paving rasters are deterministic between the worker and its fallback',()=>{
  const digest=a=>createHash('sha256').update(a).digest('hex')
  const again=surfaceRasters()
  assert.equal(digest(again.rock),digest(rock))
  assert.equal(digest(again.road),digest(road))
})
