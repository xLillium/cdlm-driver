import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {DataUtils,Vector3} from 'three'
import {Daylight,DAY,GOLD,NIGHT} from '../src/daylight.js'
import data from '../src/ephemeris.json' with {type:'json'}

const deg=180/Math.PI
const azimuth=d=>(Math.atan2(d.x,-d.z)*deg-data.north*deg+360)%360

test('Langeais grid north and horizon samples agree with the UT observer',()=>{
  const sky=new Daylight()
  assert.equal(sky.utc,DAY)
  assert.ok(Math.abs(data.north*deg-1.882328)<.00001)
  assert.equal(data.samples.length,97)
  assert.equal(sky.hour,0)
  assert.equal(sky.dusk,0)
  sky.reset({dusk:true})
  assert.equal(sky.utc,GOLD)
  assert.equal(sky.dusk,1)
  sky.at(18)
  assert.ok(Math.abs(azimuth(sky.sun)-277.128678)<.00001)
  assert.ok(Math.abs(sky.altitude-7.812629)<.00001)
  assert.ok(Math.abs(azimuth(sky.moon)-123.836145)<.00001)
  sky.reset({night:true})
  assert.equal(sky.utc,NIGHT)
  assert.equal(sky.hour,1)
  assert.ok(Math.abs(azimuth(sky.moon)-167.748124)<.00001)
  assert.ok(Math.abs(Math.asin(sky.moon.y)*deg-20.202749)<.00001)
  assert.ok(Math.abs(sky.illumination-.9473458)<.00001)
  assert.ok(Math.abs(sky.moonRadius*deg*7200-1809.513)<.001)
})

test('the direct beam dies before the single shadow map changes direction',()=>{
  const sky=new Daylight()
  let previous=sky.sun.clone(),moon=sky.moon.clone(),switches=0
  for(let second=7*3600;second<=23*3600;second+=5){
    const was=sky.lunar
    sky.at(second/3600)
    if(sky.lunar!==was){
      switches++
      assert.equal(sky.beam,0)
    }
    for(const n of [sky.beam,sky.hour,sky.dusk,sky.red,sky.blue,sky.illumination])assert.ok(n>=0&&n<=1)
    assert.ok(sky.dusk+sky.hour<=1)
    assert.ok(Math.abs(sky.vault.determinant()-1)<1e-10)
    if(second>7*3600){
      assert.ok(sky.sun.angleTo(previous)*deg<.023)
      assert.ok(sky.moon.angleTo(moon)*deg<.023)
    }
    previous.copy(sky.sun);moon.copy(sky.moon)
  }
  assert.equal(switches,1)
})

test('manual time controls remain continuous and frame-rate independent through a second input',()=>{
  const run=fps=>{
    const time=new Daylight(),sample=[]
    for(const [state,duration] of [[{dusk:true},2],[{night:true},4],[{},5]]){
      for(let s=0;s<duration;s++){
        for(let i=0;i<fps;i++)time.step(1/fps,state)
        sample.push(time.utc)
      }
    }
    return sample
  }
  const ref=run(60)
  assert.equal(ref[5],NIGHT)
  assert.ok(Math.abs(ref.at(-1)-DAY)<1e-10)
  for(const fps of [30,90,120,144])run(fps).forEach((n,i)=>assert.ok(Math.abs(ref[i]-n)<1e-10))
})

test('the stellar atlas preserves the pole, Arcturus and the Summer Triangle',()=>{
  const bytes=gunzipSync(readFileSync(new URL('../public/textures/voute.bin.gz',import.meta.url)))
  const n=bytes.readUInt32LE(4),r=bytes.readFloatLE(12)
  assert.equal(bytes.readUInt32LE(0),0x31525453)
  assert.equal(bytes.length,n*n*2+16)
  assert.ok(bytes.readUInt32LE(8)>3000)
  const time=new Daylight().at(20.5)
  for(const [hip,x,y,z] of data.controls){
    const d=new Vector3(x,y,z).applyMatrix3(time.vault)
    assert.ok(d.distanceTo(new Vector3(x,y,z))<1e-8)
    const center=v=>Math.floor((v/Math.sqrt(1+d.y)/r+1)*n/2)
    const i=center(d.x),j=center(d.z)
    let energy=0
    for(let b=j-1;b<=j+1;b++)for(let a=i-1;a<=i+1;a++)energy+=bytes[16+2*(n*b+a)]
    assert.ok(energy>60,'Missing HIP '+hip)
    if(hip===11767)assert.ok(Math.abs(Math.asin(d.y)*deg-data.site[1])<1)
  }
  const zenith=new Vector3(0,1,0).applyMatrix3(time.at(21.5).vault.clone().invert())
  assert.ok(zenith.x<-.16&&zenith.x>-.19,'Stars must move west')
})

test('the clear-sky volume and the beam use the same angular grid and spectral extinction',()=>{
  const bytes=gunzipSync(readFileSync(new URL('../public/textures/diffusion.bin.gz',import.meta.url)))
  assert.equal(bytes.readUInt32LE(0),0x314d5441)
  const w=bytes.readUInt32LE(4),h=bytes.readUInt32LE(8),d=bytes.readUInt32LE(12)
  assert.equal(bytes.length,16+w*h*d*8)
  const value=(i,j,k,c)=>DataUtils.fromHalfFloat(bytes.readUInt16LE(16+2*(4*(i+w*(j+h*k))+c)))
  for(let offset=16;offset<bytes.length;offset+=2){
    if(bytes.readUInt16LE(offset)>=0x7c00)assert.fail('Negative or non-finite sky radiance')
  }
  // At zenith all relative azimuths refer to the same point.
  for(let k=0;k<d;k++)for(let c=0;c<3;c++){
    assert.equal(value(0,h-1,k,c),value(w-1,h-1,k,c))
  }
  const sky=new Daylight()
  for(let s=0;s<600;s++){
    sky.at(7+16*s/600)
    const x=sky.solarIndex*(d-1),k=Math.min(Math.floor(x),d-2),t=x-k
    const extinction=(1-t)*value(0,0,k,3)+t*value(0,0,k+1,3)
    const {direct:v}=sky
    assert.ok(Math.abs((v.x+v.y+v.z)/3-extinction)<.0004)
    assert.ok(v.x>=v.y&&v.y>=v.z&&v.x<=1)
    assert.ok(sky.fill>=0&&sky.fill<=1.09)
  }
  assert.ok(sky.at(DAY).fill>.95)
  assert.ok(sky.at(GOLD).fill>.68&&sky.fill<.9)
  assert.ok(sky.at(18.5).direct.x>5*sky.direct.z)
  assert.equal(sky.at(NIGHT).direct.length(),0)
  assert.ok(sky.fill<.01)
})
