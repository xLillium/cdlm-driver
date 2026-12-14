import test from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight,HemisphereLight} from 'three'
import {Daylight,DAY,GOLD,NIGHT} from '../src/daylight.js'
import {ColourScript} from '../src/colour-script.js'

const y=(r,g,b)=>.2126*r+.7152*g+.0722*b
const key=({beam,red,green,blue})=>beam*y(red,green,blue)
const fill=({fill,overhead})=>fill*y(...overhead.toArray())

test('sunlit limestone stays warm against cool skylight and loses contrast under cloud',()=>{
  const sky=new Daylight()
  for(const time of [DAY,12,GOLD]){
    sky.at(time)
    const sun=new ColourScript().at(sky,0),storm=new ColourScript().at(sky,1)
    assert.ok(sun.red>sun.green&&sun.green>sun.blue)
    assert.ok(sun.overhead.x<sun.overhead.y&&sun.overhead.y<sun.overhead.z)
    assert.ok(key(sun)>5*fill(sun))
    assert.ok(key(storm)<fill(storm))
    assert.ok(fill(storm)>fill(sun))
    assert.ok(sun.saturation>storm.saturation)
    assert.ok(sun.enamel.y>sun.enamel.z)
  }
  const moon=new ColourScript().at(sky.at(NIGHT),0)
  assert.ok(moon.blue>moon.green&&moon.green>moon.red)
  assert.ok(key(moon)<.24)
  assert.ok(moon.enamel.y<new ColourScript().at(sky.at(DAY),0).enamel.y/4)
})

test('blending weather and moving through the Sun and Moon handoff do not flash the clearcoat',()=>{
  const sky=new Daylight(),script=new ColourScript()
  let previous
  for(let second=7*3600;second<=23*3600;second+=5){
    const t=second/3600
    script.at(sky.at(t),.5+.5*Math.sin(t*7))
    const row=[key(script),fill(script),script.environment,script.exposure,script.saturation,
      ...script.shoulder.toArray(),...script.enamel.toArray(),...script.asphalt.toArray(),
      ...script.key.toArray(),...script.shade.toArray()]
    for(let i=0;i<row.length;i++){
      assert.ok(row[i]>=0&&Number.isFinite(row[i]))
      if(previous)assert.ok(Math.abs(row[i]-previous[i])<.04,'colour step at '+t)
    }
    previous=row
  }
})

test('both light rigs share the clock and reuse their render uniforms after fast travel',()=>{
  const sun=new DirectionalLight(),sky=new HemisphereLight(),gain={value:0}
  const time=new Daylight(),script=new ColourScript().at(time,0)
  const {shade,key,asphalt,shoulder,enamel}=script
  const clear=JSON.stringify(script)
  for(const t of [NIGHT,GOLD,19,DAY]){
    script.at(time.at(t),t===GOLD?1:0).apply(sun,sky,gain)
    assert.equal(sun.intensity,script.beam)
    assert.deepEqual(sun.color.toArray(),[script.red,script.green,script.blue])
    assert.equal(gain.value,script.environment)
    assert.equal(sky.intensity,script.fill)
    assert.deepEqual(sky.color.toArray(),script.overhead.toArray())
    assert.deepEqual(sky.groundColor.toArray(),script.underfoot.toArray())
    assert.equal(script.shade,shade)
    assert.equal(script.key,key)
    assert.equal(script.shoulder,shoulder)
    assert.equal(script.asphalt,asphalt)
    assert.equal(script.enamel,enamel)
  }
  assert.equal(JSON.stringify(script),clear)
})

test('the strongest direct key stays inside the sky budget between presets',()=>{
  const sky=new Daylight(),script=new ColourScript()
  let strongest=0,previous
  for(let second=7*3600;second<=23*3600;second+=5){
    const light=script.at(sky.at(second/3600),0)
    assert.ok(light.beam>=0&&light.beam<5)
    strongest=Math.max(strongest,light.beam)
    if(previous!==undefined)assert.ok(Math.abs(light.beam-previous)<.06)
    previous=light.beam
  }
  assert.ok(strongest>4.9)
  for(const time of [DAY,GOLD]){
    script.at(sky.at(time),0)
    assert.ok(Math.abs(script.beam-4.65*sky.direct.x*1.1*(1+sky.warm*.295))<1e-8)
  }
})
