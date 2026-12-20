import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {MeshPhysicalNodeMaterial,PlaneGeometry,Texture} from 'three/webgpu'
import {uniform,vec3} from 'three/tsl'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {playerSpecs} from '../src/vehicles.js'
import {separateClioWipers,wetWindscreen} from '../src/vehicle_glass.js'
import {RainGlass} from '../src/rain-glass.js'
import {PaintRain} from '../src/vernis.js'
import {Coachwork} from '../src/coachwork.js'

const file=await readFile(new URL('../public/assets/vehicle_clio_chipie.glb',import.meta.url))
async function clio(){
  // Keep the shipped material factors, geometry and sparse wiper IDs.
  // Only embedded image decoding needs a browser.
  const loader=new GLTFLoader().register(()=>({
    name:'skip image decoding',loadTexture:()=>Promise.resolve(new Texture())
  }))
  const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')
  return scene
}

async function windscreen(){
  const native=await clio()
  separateClioWipers(native)
  const glass=wetWindscreen(native,[],'clio')
  glass.prepare(true)
  const rain=new RainGlass({native,glass,spec:playerSpecs.clio})
  return {native,glass,rain}
}

test('Clio water follows the passenger blade across the centre line and leaves the rear glass alone',async()=>{
  const {glass,rain:{geometry,water}}=await windscreen()
  const {glassChart:chart,position,normal}=geometry.attributes
  for(const i of geometry.index.array){
    const door=chart.getZ(i)
    if(door){
      assert.equal(Math.sign(position.getZ(i)),door)
      assert.ok(position.getX(i)<.48)
      assert.ok(Math.abs(chart.getX(i))<.8)
      assert.ok(Math.abs(chart.getY(i)-(door>0?1.32:1.89))<.246)
    }else{
      assert.ok(normal.getX(i)<-.4)
      assert.equal(chart.getX(i),position.getZ(i))
      assert.ok(chart.getY(i)>.05&&chart.getY(i)<.95)
    }
  }
  const passenger=water.lines.findIndex(poses=>poses[0][0].x<0)
  const parked=water.lines[passenger][0]
  assert.ok(parked.at(-1).x>0)
  for(const i of [0,parked.length-1]){
    water.collect({x:parked[i].x,y:parked[i].y,r:.004})
    assert.ok(water.lips[passenger][i]>0)
  }
  assert.ok(water.lips[1-passenger].every(v=>v===0))
  glass.update({rain:1},0)
  // Sample the middle of each blade just after half extension.
  glass.pose(.252)
  for(const poses of water.lines){
    const spot=poses[9][3]
    assert.ok(water.wipeAge(spot.x,spot.y)<.004)
  }
})

test('runnel cuts match live blade queries at the stored float coordinates throughout a sweep',async()=>{
  const {glass,rain:{water}}=await windscreen()
  glass.update({rain:1},0)
  const p=water.drops[0]
  Object.assign(p,{delay:0,age:1,life:5,r:.004,head:0,door:0})
  water.amount=1
  const field={clear(){},mark(){},finish(){}}
  let cleared=0,kept=0
  for(const poses of water.lines)for(const {x,y} of [poses[9][3],poses[0][0],{x:.71,y:.5}]){
    water.leave(p,0,x,y)
    for(let i=0;i<64;i++){
      glass.pose(i/64)
      p.n=1
      water.deposit(field)
      const swept=water.wipeAge(p.tail[0],p.tail[1])<.055
      assert.equal(p.n,swept?0:1)
      if(swept)cleared++
      else kept++
    }
  }
  assert.ok(cleared&&kept)
})

test('Clio runoff reverses on all three panes and reuses the upload range',async()=>{
  const {native,glass,rain}=await windscreen()
  const {water}=rain
  glass.update({rain:1},0)
  const stage={rain:1,wetness:1,hour:0,shower:{roofs:[]},player:native}
  const field=rain.field.mesh.geometry
  const {stroke,shape}=field.attributes
  let range
  for(const speed of [16,-16]){
    rain.reset(true)
    rain.update(0,stage,{speed,cockpit:true})
    for(const door of [-1,0,1]){
      const beads=water.drops.filter(p=>p.door===door&&p.r>.0037&&p.delay<=0&&p.age<p.life)
      assert.ok(beads.length>10)
      assert.ok(beads.every(p=>Math.sign(door?p.vx:p.vy)===Math.sign(speed)))
    }
    if(range)assert.equal(stroke.updateRanges[0],range)
    range=stroke.updateRanges[0]
    assert.equal(range.count,4*field.instanceCount)
    assert.equal(shape.updateRanges[0].count,range.count)
    stroke.clearUpdateRanges()
    shape.clearUpdateRanges()
  }
})

test('Clio red paint keeps its baked shade and signed bonnet flow with and without local reflections',async()=>{
  for(const local of [false,true]){
    const player=await clio()
    const parts=player.getObjectByName('Chassis').children
    const paint=parts.find(o=>o.material?.name==='Paint')
    const glass=parts.find(o=>o.material?.name==='Glass')
    const colour=paint.material.color,shade=paint.geometry.getAttribute('color')
    // Exercise the stage's material promotion order without a GPU.
    const fromMaterial=m=>m.isNodeMaterial?m:Object.assign(new MeshPhysicalNodeMaterial(),m)
    const stage={player,renderer:{library:{fromMaterial}},shower:{roofs:[]},rain:1,hour:0,
      quality:'high',reflections:{glass:true},optics:{night:uniform(0),dusk:uniform(0)},
      skyIBL:{environment:vec3(1),specular:()=>vec3(1)}}
    if(local){
      stage.coach=new Coachwork(stage,{geometry:new PlaneGeometry(),tiles:[]})
      assert.ok(glass.material.opacityNode&&glass.material.outputNode)
      assert.ok(paint.material.envNode)
    }
    const paintRain=new PaintRain({stride:.406})
    paintRain.install(stage)
    const finish=paint.material
    assert.equal(finish.color,colour)
    assert.equal(finish.color.getHex(),0xa3191d)
    assert.ok(finish.vertexColors&&shade&&finish.userData.solidPaint)
    assert.equal(paint.geometry.getAttribute('color'),shade)
    assert.equal(paint.geometry.hasAttribute('enamel'),false)
    assert.ok(finish.normalNode&&finish.clearcoatNormalNode&&finish.roughnessNode)
    if(local)assert.equal(finish.envNode,glass.material.envNode)
    assert.ok(!glass.material.userData.polishedPaint)
    paintRain.reset(1)
    paintRain.update(1/60,stage,12)
    const forward=paintRain.water.value.clone()
    paintRain.reset(1)
    paintRain.update(1/60,stage,-12)
    assert.ok(forward.z>0&&forward.w>0)
    const reverse=paintRain.water.value
    assert.equal(reverse.x,forward.x)
    assert.equal(reverse.y,forward.y)
    assert.equal(reverse.z,-forward.z)
    assert.equal(reverse.w,-forward.w)
  }
})
