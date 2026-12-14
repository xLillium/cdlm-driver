import {inspect} from './session.mjs'
import assert from 'node:assert/strict'

// Input tests run through the live keyboard, mouse and emulated gamepad.
// Use QA_TOUR=1 with drivetime.mjs for the uninterrupted presentation test.
await inspect('promenade',async({page,out,log})=>{
  const key=k=>page.keyboard.press(k)
  const wait=f=>page.waitForFunction(f,null,{timeout:8500})
  const details=()=>page.evaluate(()=>window.langeais.diagnostics())
  const active=()=>wait(()=>window.langeais.promenade.active&&window.langeais.promenade.cut>=0)
  const manual=()=>wait(()=>!window.langeais.promenade.active&&window.langeais.state==='play')
  await page.screenshot({path:out+'/title.jpg',quality:94})
  for(const [width,height] of [[1280,720],[1024,720],[844,390],[390,844],[320,640]]){
    await page.setViewportSize({width,height})
    const rects=await page.locator('#welcome .intro-buttons button').evaluateAll(buttons=>buttons.map(b=>{
      const r=b.getBoundingClientRect()
      return [r.left,r.right,r.top,r.bottom,b.scrollWidth-b.clientWidth]
    }))
    assert.ok(rects.every(([a,b,c,d,over])=>a>=0&&b<=width&&c>=0&&d<=height&&over<2),JSON.stringify({width,height,rects}))
    if(width===390)await page.screenshot({path:out+'/portrait.jpg',quality:93})
  }
  await page.setViewportSize({width:1920,height:1080})
  await key('j')
  await active()
  await wait(()=>window.langeais.car.speed>5)
  assert.ok(!await page.locator('#hud').isVisible())
  assert.equal((await details()).camera,'Tour')
  await key('Escape')
  const paused=await details()
  assert.equal(paused.screen,'pause')
  await page.screenshot({path:out+'/menu.jpg',quality:92})
  await page.waitForTimeout(140)
  assert.equal((await details()).scenic.s,paused.scenic.s)
  await key('Escape')
  await wait(()=>window.langeais.state==='play')
  await key('o')
  assert.equal((await details()).screen,'photo')
  await key('o')
  await active()
  const before=await details()
  await key('j')
  await manual()
  const after=await details()
  log.handover={before,after}
  assert.ok(Math.hypot(after.x-before.x,after.z-before.z)<4)
  assert.ok(after.speed>before.speed-4)
  assert.ok(after.camera==='Chase'&&await page.locator('#hud').isVisible())
  await key('c');await key('c')
  await wait(()=>window.langeais.car.cockpit)
  await key('j');await active()
  await page.keyboard.down('a')
  await manual()
  await page.keyboard.up('a')
  await wait(()=>window.langeais.car.cockpit)
  assert.equal((await details()).camera,'Cockpit')
  await key('Escape')
  await page.locator('#menu [data-do=promenade]').click()
  await active()
  await key('m')
  await wait(()=>window.langeais.state==='map')
  await key('m')
  await active()
  await key('r')
  await manual()
  await key('f')
  await wait(()=>window.langeais.walk.active)
  await key('j')
  await active()
  assert.equal((await details()).walking,false)
  await key('Escape')
  await page.locator('#menu [data-do=promenade]').click()
  await manual()
  assert.equal((await details()).collisions,0)
  console.log('Title sizes, J, pause, photo, steering, reset, walk and retained cockpit passed')
  await page.evaluate(()=>{
    window.pad={connected:true,axes:[0,0,0,0],buttons:Array.from({length:16},()=>({value:0}))}
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.pad]})
  })
  const pad=async id=>{
    await page.evaluate(i=>window.pad.buttons[i].value=1,id)
    await page.waitForTimeout(99)
    await page.evaluate(i=>window.pad.buttons[i].value=0,id)
    await page.waitForTimeout(99)
  }
  await pad(9);await pad(13);await pad(13);await pad(0)
  await active()
  await pad(7);await manual()
  assert.equal((await details()).camera,'Cockpit')
  console.log('Controller menu launch and throttle takeover passed')
  // Resolve the handoff entirely inside one event. An intervening game
  // frame must not be required for the restored controls to become visible.
  const states=await page.evaluate(()=>{
    const g=window.langeais,hud=document.querySelector('#hud')
    const visible=()=>getComputedStyle(hud).display!=='none'
    const result=[]
    for(const enabled of [true,false,true]){
      g.settings.hud=enabled
      g.action('promenade')
      result.push(visible())
      g.action('promenade')
      result.push(visible())
    }
    return result
  })
  assert.deepEqual(states,[false,true,false,false,false,true])
  console.log('Same-event HUD handoff respects the visibility preference')
})
