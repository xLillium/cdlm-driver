import {inspect} from './session.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PNG} from 'pngjs'

await inspect('viewfinder',async({page,out,shot,log,width,height})=>{
  const key=k=>page.keyboard.press(k)
  const touch=process.env.QA_TOUCH==='1'
  const tap=target=>touch?target.tap():target.click()
  const capture=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:94})
  const frame=(count=1)=>page.evaluate(async count=>{
    const g=window.langeais,{stage,observation:o}=g
    const input={steer:0,lookX:0,lookY:0,gas:0,brake:0}
    for(let i=0;i<count;i++){
      await new Promise(resolve=>requestAnimationFrame(resolve))
      g.render(.0167,input)
    }
    const {position,quaternion,near,fov}=stage.camera
    const {mm,stop,kelvin,focus,grid,ev,roll,locked,panX,panY,phi}=o.still
    return {pose:[...position.toArray(),...quaternion.toArray(),near,fov],time:stage.time,screen:g.state,
      index:o.viewfinder.index,active:stage.optics.lens.active,mm,stop,kelvin,focus,grid,ev,roll,locked,panX,panY,phi,
      w:stage.canvas.width,h:stage.canvas.height}
  },count)
  await shot('at335photo')
  const before=log.initial=await frame(4)
  assert.equal(before.active,true)
  assert.equal(before.locked,false)
  await key('ArrowRight')
  await key('ArrowUp')
  const next=await frame(4)
  assert.equal(next.index,1)
  assert.equal(next.stop,1)
  assert.deepEqual(next.pose,before.pose,'Arrow keys moved the car camera')
  assert.equal(next.time,before.time)
  await key('r')
  await (touch?page.touchscreen.tap(width*.5,height*.64):page.mouse.click(width*.5,height*.64))
  await page.waitForFunction(()=>window.langeais.observation.still.focus>0,null,{timeout:3500})
  const picked=log.picked=await frame(4)
  assert.ok(picked.focus>4&&picked.focus<11)
  assert.ok(picked.stop>0&&picked.index===2)
  await capture('picked')
  await tap(page.locator('#dials button').nth(3))
  await tap(page.locator('#dial [data-do=up]'))
  const exposed=await frame()
  assert.equal(exposed.ev,.1)
  await tap(page.locator('#dials button').nth(4))
  const track=page.locator('#stillRange')
  const r=await track.boundingBox()
  await page.mouse.click(r.x+.75*r.width,r.y+r.height*.5)
  assert.ok((await frame()).kelvin>6100)
  await key('ArrowRight')
  await key('ArrowDown')
  assert.equal((await frame()).roll,-.5)
  await key('c')
  await page.mouse.move(width*.51,height*.41)
  await page.mouse.down()
  await page.mouse.move(width*.6,height*.43,{steps:4})
  await page.mouse.up()
  const dragged=await frame(4)
  assert.ok(Math.abs(dragged.phi-picked.phi)>.12)
  await page.mouse.down({button:'right'})
  await page.mouse.move(width*.57,height*.41,{steps:3})
  await page.mouse.up({button:'right'})
  const pan=log.pan=await frame(4)
  assert.ok(pan.panX>.02&&pan.panY>.01)
  assert.equal(pan.focus,picked.focus)
  assert.ok(pan.grid)
  await page.mouse.wheel(0,-95)
  await frame(3)
  await key('r')
  await key('c')
  await frame(32)
  await capture('grid')
  const save=async(name,action)=>{
    const done=page.waitForEvent('download',{timeout:15000})
    await action()
    const download=await done
    assert.match(download.suggestedFilename(),/^Langeais-.*\.png$/)
    const file=out+'/'+name+'.png'
    await download.saveAs(file)
    const image=PNG.sync.read(readFileSync(file))
    assert.equal(image.width,pan.w);assert.equal(image.height,pan.h)
    return image.data
  }
  const visible=await save('visible',()=>tap(page.locator('#stillHead [data-do=save]')))
  await key('h')
  assert.equal(await page.locator('#photoStrip').isVisible(),false)
  const clean=await save('clean',()=>key('Enter'))
  let changed=0
  for(let i=0;i<clean.length;i++)if(Math.abs(clean[i]-visible[i])>3)changed++
  assert.ok(changed<80,'Saved frame depends on interface visibility, '+changed+' channels changed')
  if(touch)await page.touchscreen.tap(width*.5,height*.56)
  else await key('h')
  assert.ok(await page.locator('#photoStrip').isVisible())
  console.log('Point focus',picked.focus,'m, exported',pan.w,pan.h,'changed channels',changed)
  await key('o')
  assert.ok(!(await frame()).active)
  await key('j')
  const rollIn=await frame()
  await key('o')
  const paused=await frame(8)
  assert.ok(paused.locked)
  assert.equal(paused.time,rollIn.time)
  const matches=(a,b)=>a.pose.every((x,i)=>Math.abs(x-b.pose[i])<1e-6)
  assert.ok(matches(rollIn,paused),'Tour framing changed when pausing for a shot')
  await key('f')
  assert.equal((await frame()).locked,false)
  await tap(page.locator('#stillSwap'))
  assert.ok(matches(rollIn,await frame()))
  await key('o')
  assert.equal(await page.evaluate(()=>window.langeais.promenade.active),true)
  await key('j')
  await shot('at1466')
  await page.evaluate(()=>{
    window.pad={connected:true,axes:[0,0,0,0],buttons:Array.from({length:16},()=>({value:0}))}
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.pad]})
  })
  const pad=async id=>page.evaluate(id=>{
    const {controls}=window.langeais
    window.pad.buttons[id].value=1
    controls.poll()
    window.pad.buttons[id].value=0
    controls.poll()
  },id)
  await pad(5);await pad(15);await pad(12);await pad(3)
  const gamepad=log.gamepad=await frame()
  assert.equal(gamepad.screen,'photo')
  assert.ok(gamepad.stop===1&&gamepad.grid)
  await pad(2)
  assert.equal((await frame()).stop,0)
  await pad(1)
  assert.equal((await frame()).screen,'play')
  console.log('Tour pose, point focus, camera, guides and controller passed')
})
