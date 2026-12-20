import test from 'node:test'
import assert from 'node:assert/strict'
import {compileFunction} from 'node:vm'
import {smooth,clamp} from '../src/math.js'
import {RIVER_LEVEL,RIVER_SLOPE} from '../src/river-plane.js'
import {mistStrength,mistBed,mistGate,stratification,airlight} from '../src/valley-mist.js'
import {moistureInput,moistureField} from '../src/valley-raster.js'
import {surfaceRasters} from '../src/surface-rasters.js'

test('a terrain raster job shares one input buffer and preserves the surveyed stream levels',()=>{
  const buffer=new ArrayBuffer(12)
  const ground=new Int16Array(buffer,0,3),water=new Uint8Array(buffer,6,3),surface=new Uint8Array(buffer,9,3)
  water.set([3,0,4])
  surface[1]=2
  const terrain=moistureInput({width:3,depth:1,ox:0,ground,water,surface,map:{
    waters:[{name:'La Roumer',h:RIVER_LEVEL+1}],channelLevel:RIVER_LEVEL+2+4*RIVER_SLOPE
  }})
  const copy=structuredClone(terrain)
  assert.equal(copy.ground.buffer,copy.surface.buffer)
  assert.equal(copy.ground.buffer,copy.water.buffer)
  assert.deepEqual([...moistureField(terrain)],[27,64,54,64])
  assert.deepEqual(surfaceRasters({terrain:copy}).moisture,moistureField(terrain))
})

// Execute the scalar WGSL arithmetic with its own constants and gates.
function scalar(shader,...names){
  const {code}=shader().functionNode
  const body=code.slice(code.indexOf('{')+1,code.lastIndexOf('}'))
  const ops={smoothstep:smooth,exp:Math.exp,max:Math.max,clamp,vec3f:x=>x}
  return compileFunction(body,[...Object.keys(ops),...names]).bind(null,...Object.values(ops))
}

test('sloping water, permeable hollows and paved town ground have distinct humidity',()=>{
  assert.equal(mistBed(0,1,5),1)
  assert.equal(mistBed(4.05,3,5),1)
  assert.equal(mistBed(5,0,2),0)
  assert.equal(mistBed(9.5,0,4),0)
  assert.ok(mistBed(3,0,4)>mistBed(6,0,4))
  assert.ok(mistBed(6,0,4)>mistBed(8,0,4))
  assert.ok(mistBed(8,0,4)>0)
})

test('the inversion lifts independently above the exponential layer and tapers below 9.5 m',()=>{
  const profile=scalar(stratification,'h','above','roll','thread')
  assert.equal(profile(4,0,.5,.5),0)
  assert.equal(profile(0,0,0,0),0)
  assert.ok(profile(.15,.15,0,0)>profile(1,1,0,0))
  assert.ok(profile(2.38,2.38,0,0)>profile(1,1,0,0))
  assert.ok(profile(5,5,.4,.1)>profile(5,5,0,0))
  assert.ok(profile(6,1,0,0)>profile(6,6,0,0))
  for(const noise of [-.53,0,.47]){
    assert.equal(profile(9.5,1,noise,noise),0)
    for(let i=0;i<100;i++)assert.ok(profile(i/10,i/10,noise,noise)>=0)
  }
})

test('the clear deck stays outside the column and the far bank has no shadow-range cut',()=>{
  const weight=scalar(mistGate,'t')
  for(const t of [0,18,20])assert.equal(weight(t),0)
  assert.ok(weight(21)>0&&weight(21)<weight(34))
  for(const t of [38,154,155,156,390])assert.equal(weight(t),1)
  assert.ok(weight(450)>weight(500)&&weight(500)>0)
  assert.equal(weight(520),0)
})

test('golden hour dominates moonlit and midday mist, storms and high ground retire it',()=>{
  const gain=(dusk,hour,rain=0,height=13,x=0)=>mistStrength({
    dusk,hour,rain,overcast:rain,camera:{position:{x,y:RIVER_LEVEL+x*RIVER_SLOPE+height}}
  })
  assert.ok(gain(0,0)<.06&&gain(0,0)>0)
  assert.ok(gain(1,0)>gain(0,1)&&gain(0,1)>gain(0,0))
  assert.ok(gain(1,0,.3)>gain(1,0,.7))
  assert.equal(gain(0,1,1),0)
  assert.equal(gain(1,0,0,36),0)
  assert.ok(Math.abs(gain(1,0,0,26,2200)-gain(1,0,0,26,-2200))<1e-10)
})

test('smoke and aerosol source radiance share the same sub-bloom clamp',()=>{
  const bound=scalar(airlight,'rgb')
  assert.equal(bound(-.2),0)
  assert.equal(bound(.83),.83)
  assert.ok(bound(60)>=1&&bound(60)<1.05)
})
