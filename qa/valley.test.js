import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {PerspectiveCamera,Vector2,Vector3,Vector4} from 'three'
import {Daylight,GOLD,DAY,NIGHT} from '../src/daylight.js'
import {RIVER_LEVEL,RIVER_SLOPE} from '../src/river-plane.js'
import {RoadNetwork} from '../src/network.js'
import {SkyAccess} from '../src/sky-access.js'
import {ValleyLight,airOrigin,LAYER} from '../src/valley.js'
import {smooth} from '../src/math.js'

const raw=path=>{
  const buf=gunzipSync(readFileSync(new URL('../public/'+path+'.gz',import.meta.url)))
  return buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength)
}
const table=raw('textures/diffusion.bin')
const [,width,height,depth]=new Uint32Array(table,0,4)
const lut={image:{width,height,depth,data:new Uint16Array(table,16)}}
const at=(air,mu)=>air.tint.clone().addScaledVector(air.back,mu*mu)
  .addScaledVector(air.forward,Math.max(0,mu)**4).addScaledVector(air.flare,Math.max(0,mu)**32)

test('horizon light stays finite through twilight, follows solar azimuth and goes diffuse in rain',()=>{
  const sky=new Daylight(),air=new ValleyLight(lut)
  const before=new Vector3()
  for(let i=0;i<1801;i++){
    sky.at(7+i/120)
    air.update(sky,0,0)
    for(const mu of [-1,-.55,0,.4,.82,.98,1]){
      const {x,y,z}=at(air,mu)
      assert.ok(Math.min(x,y,z)>=0&&Math.max(x,y,z)<10)
    }
    const now=at(air,0)
    assert.ok(!i||now.distanceTo(before)<.05)
    before.copy(now)
  }
  air.update(sky.at(GOLD),0,0)
  assert.ok(air.sun.x<-.98&&at(air,1).x>3*at(air,-1).x)
  air.update(sky,1,1)
  assert.deepEqual(at(air,1),at(air,-1))
  air.update(sky.at(NIGHT),0,0)
  assert.deepEqual(at(air,0),at(air,.98))
  assert.ok(air.tint.z>air.tint.x)
})

test('shallow layer separates the valley from the heights and keeps driving controls free of haze',()=>{
  const air=new ValleyLight(lut),clock=new Daylight()
  const fraction=(metres,y,z=y)=>{
    const {x:a,y:b,z:c}=air.loss
    const extinction=a+b/((1+y/LAYER)*(1+z/LAYER))+c*metres
    return -Math.expm1(-extinction*metres*smooth(18,138,metres))
  }
  air.update(clock.at(DAY),0,0)
  assert.equal(fraction(12,0),0)
  const dry=fraction(400,4)
  assert.ok(dry>.18&&dry<.32)
  assert.ok(dry>2*fraction(400,54))
  assert.ok(fraction(400,54,4)<dry)
  assert.equal(fraction(400,54,4),fraction(400,4,54))
  air.update(clock.at(GOLD),0,0)
  const evening=fraction(400,4)
  assert.ok(evening>dry)
  air.update(clock,1,1)
  assert.ok(fraction(400,4)>evening&&fraction(40,0)<.02)
  assert.equal(fraction(18,0),0)
})

test('bank reflections start at the sloping waterline and do not clip the cabin mirror',()=>{
  const eye=new PerspectiveCamera(),other=new PerspectiveCamera()
  const out=new Vector4(),level={value:new Vector2(RIVER_LEVEL,RIVER_SLOPE)}
  const water={image:{eye},level}
  for(const [x,y,z] of [[255,24,714],[-430,31,560]]){
    eye.position.set(x,y,z)
    eye.updateMatrixWorld()
    other.position.copy(eye.position);other.updateMatrixWorld()
    airOrigin(eye,water,out)
    assert.ok(out.y>0&&Math.abs(out.x+out.y)<1e-10)
    const endpoint=new Vector3(-230,49,323)
    const t=out.y/(endpoint.y-out.z-endpoint.x*out.w+out.y)
    const surface=eye.position.clone().lerp(endpoint,t)
    assert.ok(Math.abs(surface.y-RIVER_SLOPE*surface.x-RIVER_LEVEL)<1e-10)
    assert.equal(airOrigin(other,water,out).y,0)
  }
  level.value.set(39.1,0)
  assert.ok(Math.abs(airOrigin(eye,water,out).y-8.1)<1e-10)
  assert.equal(airOrigin(eye,undefined,out).y,0)
})

test('the mapped ridge hides the low sun and the château approach admits less light than the open bridge',()=>{
  const ground=raw('map/ground.bin')
  const {extent:[west,north,east,south]}=JSON.parse(new TextDecoder().decode(raw('map/world.json')))
  const net={ox:west+.5,oz:north+.5,width:(east-west)/2,depth:(south-north)/2,
    ground:new Int16Array(ground,0,ground.byteLength/4),groundAt:RoadNetwork.prototype.groundAt}
  const access=new SkyAccess(net,raw('map/skyfield.bin'))
  const sky=new Daylight(),air=new ValleyLight(lut)
  const bridge=new Vector3(-172,49,470)
  air.update(sky.at(GOLD),0,0,access,bridge)
  assert.ok(air.opening>.93&&air.ridge>.98)
  air.update(sky,0,0,access,new Vector3(124,43,-42))
  assert.ok(air.opening<.34)
  air.update(sky.at(18.5),0,0,access,bridge)
  assert.ok(air.ridge<.42)
  air.update(sky,0,0,access,new Vector3(-172,109,470))
  assert.ok(air.ridge>.98)
  assert.equal(access.opening(-3000,70,-3000,0,1),1)
})
