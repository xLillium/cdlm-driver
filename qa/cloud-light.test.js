import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {Data3DTexture} from 'three'
import {Daylight} from '../src/daylight.js'
import {CloudLight} from '../src/cloud-light.js'

function field(name){
  return gunzipSync(readFileSync(new URL('../public/textures/'+name+'.bin.gz',import.meta.url)))
}
const clouds=field('nuages'),shade=field('ombrage')
const w=shade.readUInt32LE(4),count=shade.readUInt32LE(8),cell=shade.readUInt32LE(12)
const mid=shade.readFloatLE(16),start=shade.readFloatLE(20),step=shade.readFloatLE(24)
const depth=clouds.readUInt32LE(4)
const paths={map:new Data3DTexture(shade.subarray(28),w,w,count),width:w*cell,count,start,step,level:mid+1285}

function ray(x,z,dir){
  const k=1/Math.sqrt(dir.y*dir.y+.0035)
  let water=0
  for(let h=0;h<depth;h++){
    const t=(h+.5-mid/cell)*k
    const u=x+t*dir.x,v=z+t*dir.z
    const a=Math.floor(u),b=Math.floor(v)
    // OpenCV's bilinear grid rounds fractions to the closest 1/32.
    const f=Math.round(32*(u-a))/32,g=Math.round(32*(v-b))/32
    const at=(i,j)=>clouds[16+4*((h*w+((b+j+2*w)%w))*w+(a+i+2*w)%w)]
    water+=(at(0,0)*(1-f)+at(1,0)*f)*(1-g)+(at(0,1)*(1-f)+at(1,1)*f)*g
  }
  return 1-Math.exp(-.85*water/(255*Math.max(.118,dir.y)))
}

test('projected shade follows the same rays through the height slices as the sky',()=>{
  assert.equal(clouds.readUInt32LE(0),w)
  assert.equal(clouds.readUInt32LE(12),cell)
  assert.equal(shade.length,28+w*w*count)
  const clock=new Daylight()
  let bright=0,partial=0,full=0
  for(const k of [14,36,64,70,87]){
    clock.at(start+step*k)
    const source=clock.lunar?clock.moon:clock.sun
    for(let i=0;i<32;i++){
      const x=(39*i+k)%w,z=(93*i+49*k)%w
      let light=0,total=0
      for(let v=-4;v<=4;v++)for(let u=-4;u<=4;u++){
        const f=Math.exp(-.5*(u*u+v*v)/1.08**2)
        light+=ray(x+u,z+v,source)*f;total+=f
      }
      const actual=shade[28+(k*w+z)*w+x]/255
      assert.ok(Math.abs(light/total-actual)<.019,'Optical path shifted')
      if(actual<.02)bright++
      else if(actual>.97)full++
      else partial++
    }
  }
  assert.ok(bright>15&&partial>15&&full>8)
})

test('cloud projection is continuous over roofs, ground, wind and shadow handoff',()=>{
  const stage={daylight:new Daylight(),overcast:0,renderer:{contextNode:{value:{}}}}
  const shade=new CloudLight(stage,paths)
  for(const utc of [9.5,17.625,21.5]){
    const sky=stage.daylight.at(utc)
    stage.sunVector=sky.lunar?sky.moon:sky.sun
    const s=stage.sunVector
    const sample=(x,y,z,at)=>{
      shade.update(stage,at,1)
      const shift=shade.offset.value
      return [(shift.x+shift.z*y)*paths.width+x,(shift.y+shift.w*y)*paths.width+z]
    }
    const original=sample(230,33,-120,0)
    const span=55/Math.sqrt(s.y*s.y+.0035)
    const roof=sample(230+span*s.x,88,-120+span*s.z,0)
    const drift=sample(230-shade.wind.x*30,33,-120-shade.wind.y*30,30)
    for(const row of [roof,drift])for(let i=0;i<2;i++)assert.ok(Math.abs(row[i]-original[i])<1e-8)
    assert.ok(shade.weight.value.y>0)
  }
  stage.overcast=1
  shade.update(stage,30,1)
  assert.equal(shade.weight.value.y,0)
  stage.overcast=0
  shade.update(stage,0,0)
  assert.equal(shade.weight.value.y,0)
})
