// Exercise the real key bindings, focus queries, character rig and renderer.
// Pause only the browser clock, so both vehicles get the same inspection poses.
import {inspect} from './session.mjs'
import {doorways} from '../src/doorways.js'
import assert from 'node:assert/strict'

const params=new URLSearchParams(process.env.QA_PARAM)
const car=params.get('car')??'clio'
params.set('car',car)
params.set('place','guinguette')
process.env.QA_PARAM=params.toString()
await inspect('immersion-'+car,async({page,out,log})=>{
  const key=k=>page.keyboard.press(k)
  const advance=async (seconds,name)=>{
    const state=await page.evaluate(seconds=>{
      const g=window.langeais
      const input=g.controls.poll()
      g.ui.timer=Math.max(0,g.ui.timer-seconds)
      // The fixed tick owns every latch, spring, heel strike and room crossing.
      for(let i=0;i<Math.round(120*seconds);i++){
        g.interactions.step(1/120,input)
        g.playTime+=1/120
      }
      for(let i=0;i<6;i++)g.render(1/60,{...input})
      const d=g.diagnostics()
      return {ignition:d.ignition,window:d.window,door:d.door,seated:d.seated,room:d.room,
        walk:d.walking,boarding:d.boarding,passengerDoor:d.passengerDoor,passengerWindow:d.passengerWindow,
        wipers:d.wipers,hazards:d.hazards,label:g.interactions.target()?.label,note:g.ui.message.data}
    },seconds)
    if(name){
      log[name]=state
      console.log(name,state.label??state.note)
      await page.screenshot({path:out+'/'+name+'.jpg',quality:94})
    }
    return state
  }
  await page.evaluate(()=>{
    const g=window.langeais
    g.hold=true
    g.playTime=10
    g.ui.timer=0
  })
  await key('Tab')
  await advance(0,'controls')
  await key('Enter')
  await key('Tab')
  assert.equal((await advance(.55)).ignition,false)
  await key('u')
  await key('3');await key('4');await key('5');await key('6')
  const windows=await advance(1.6)
  assert.ok(windows.ignition&&windows.hazards&&windows.wipers==='on')
  assert.equal(windows.window,1)
  assert.equal(windows.passengerWindow,1)
  await key('1');await key('2')
  const opened=await advance(.85,'doors')
  assert.equal(opened.door,1)
  assert.equal(opened.passengerDoor,1)
  await key('1');await key('2');await key('3');await key('4');await key('5')
  await key('c');await key('c')
  await page.keyboard.down('i')
  await page.evaluate(()=>{
    const g=window.langeais
    for(let i=0;i<18;i++)g.arrange(.045,g.controls.poll())
    g.ui.timer=0
  })
  await advance(1.6,'console')
  const switchPoint=await page.evaluate(()=>{
    const g=window.langeais
    const button=g.cockpit.panel.targets.find(t=>t.id==='hazards')
    const p=g.model.body.localToWorld(button.centre.clone()).project(g.stage.camera)
    return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2]
  })
  await page.mouse.click(...switchPoint)
  await advance(.1)
  assert.ok((await advance(.1,'switch')).hazards)
  for(let i=0;i<5;i++)await advance(.1)
  await key('5')
  await page.keyboard.up('i')
  await key('c');await key('c');await key('u')
  await page.evaluate(()=>{window.langeais.ui.timer=0})
  await advance(.1)
  await key('f')
  assert.ok((await advance(.8,'latch')).boarding)
  await advance(.51,'threshold')
  await advance(.47,'rise')
  const outside=await advance(1,'outside')
  assert.ok(outside.walk&&!outside.boarding&&!outside.ignition&&outside.door===0)
  await key('f')
  assert.ok((await advance(1.2,'return')).boarding)
  const inCar=await advance(2)
  assert.ok(!inCar.walk&&!inCar.ignition)
  await key('u')
  assert.ok((await advance(.6)).ignition)
  await key('f')
  await advance(3)
  await page.evaluate(()=>{
    const g=window.langeais,w=g.walk
    const table=g.nav.places.find(p=>p.id==='guinguette').onFoot.at(-1)
    const y=g.net.height(table.x,table.z)
    Object.assign(w,{x:table.x,y,viewY:y,z:table.z,yaw:2.02802,heading:2.02802})
    w.stop()
  })
  assert.equal((await advance(.3,'table')).label,'Sit at the guinguette')
  await key('Enter')
  assert.ok((await advance(2.2,'seated')).seated)
  await key('c')
  await advance(.15,'view')
  await key('Enter')
  assert.ok(!(await advance(2)).seated)
  for(const d of doorways){
    // The survey traversal tests cover the approach. Here, frame the
    // actual entrance and exercise the two directions of its transition.
    await page.evaluate(d=>{
      const g=window.langeais,w=g.walk
      Object.assign(w,{x:d.x,y:d.y,z:d.z,viewY:d.y,yaw:d.yaw,heading:d.yaw,pitch:.08,first:true})
      w.stop()
      g.ui.timer=0
    },d)
    assert.match((await advance(.1,d.id+'-entrance')).label,/Enter/)
    await page.mouse.click(log.width/2,log.height/2)
    assert.equal((await advance(.95,d.id)).room,d.id)
    const focus=await page.evaluate(()=>{
      const g=window.langeais,v=g.visits
      const o=v.room.objects[v.room.id==='gare'||v.room.id==='bakery'?1:0]
      const z=o.z+1.12,x=o.x
      const before={...v.position}
      Object.assign(v.position,{x,z})
      g.walk.heading=0;g.walk.pitch=Math.atan2(1.61-o.y,z-o.z)
      v.pose()
      return {before,object:v.target(0,0)?.label}
    })
    assert.ok(focus.object,d.id+' interaction')
    await page.mouse.click(log.width/2,log.height/2)
    for(let i=0;i<6;i++)await advance(.1)
    if(d.id==='gare'){
      assert.equal((await advance(.1)).label,'Take the ticket')
      await key('Enter')
      for(let i=0;i<8;i++)await advance(.1)
    }
    const object=await advance(.1,d.id+'-object')
    if(d.id==='chateau')assert.equal(object.label,'Close the coffer')
    if(d.id==='bakery')assert.equal(object.label,'Return the loaf')
    if(d.id==='gare'||d.id==='optician'){
      assert.ok(await page.locator('#aimDot').isHidden())
      assert.equal(object.label,d.id==='gare'?'Put the ticket away':'Put the glasses back')
      await key('Enter')
      for(let i=0;i<8;i++)await advance(.1)
      assert.notEqual((await advance(.1)).label,object.label)
    }
    await page.evaluate(before=>{const g=window.langeais;Object.assign(g.visits.position,before);g.walk.pitch=.08},focus.before)
    await page.evaluate(()=>{window.langeais.walk.heading=Math.PI})
    assert.match((await advance(.1)).label,/Leave/)
    await key('Enter')
    assert.equal((await advance(.95)).room,null)
  }
  await key('r')
  const recovered=await advance(.1)
  assert.ok(!recovered.walk&&recovered.ignition&&recovered.door===0)
  // Run the production presentation loop, including an interruption, a
  // real pause and the automatic restart. No manual rendering on this leg.
  await page.evaluate(()=>{
    const g=window.langeais
    g.travel(g.nav.places.find(p=>p.id==='south'))
    g.hold=false
  })
  await key('f')
  await page.waitForFunction(()=>window.langeais.car.doorOpen>.5)
  await key('Escape')
  const phase=()=>page.evaluate(()=>window.langeais.boarding.phase)
  const paused=await phase()
  await page.waitForTimeout(140)
  assert.equal(await phase(),paused)
  await key('Escape')
  await page.waitForFunction(()=>!window.langeais.boarding.active&&window.langeais.walk.active)
  await key('f')
  await page.waitForFunction(()=>!window.langeais.walk.active&&!window.langeais.cabin.locked)
  await page.keyboard.down('w')
  await page.waitForFunction(()=>window.langeais.car.speed>1)
  await page.keyboard.up('w')
  log.live=await page.evaluate(()=>{
    const g=window.langeais
    return {speed:g.car.speed,audio:g.diagnostics().audio,collisions:g.car.collisions}
  })
  console.log('Live restart',log.live)
})
