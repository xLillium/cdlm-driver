import assert from 'node:assert/strict'
import {inspect} from './session.mjs'
import {beginCapture,finishCapture} from './capture-audio.mjs'

await inspect('spatial',async({page,out,log})=>{
  await page.keyboard.press('Enter')
  await page.waitForFunction(()=>window.langeais.sound.ctx?.state==='running'&&window.langeais.sound.frame.voices)
  const survey=log.survey=await page.evaluate(async()=>{
    const g=window.langeais, {sound:s,rail,stage}=g, {camera}=stage
    const readings=[]
    const first=s.ctx.createChannelSplitter(2)
    s.mix.panners[0].connect(first)
    const meters=[0,1].map(i=>{
      const a=s.ctx.createAnalyser();a.fftSize=8192
      first.connect(a,i)
      return a
    })
    async function read(name){
      s.update(g,.2)
      await new Promise(resolve=>setTimeout(resolve,295))
      const rms=meters.map(a=>{
        const values=new Float32Array(a.fftSize)
        a.getFloatTimeDomainData(values)
        return Math.sqrt(values.reduce((sum,v)=>sum+v*v,0)/values.length)
      })
      const f=structuredClone(s.frame)
      readings.push({name,room:f.room,canopy:f.canopy,voices:f.voices,rms})
    }
    for (const name of ['at335','river','thiers','motte','gare']){
      await g.setShot(name)
      if(name==='gare')rail.step(91)
      await read(name)
    }
    const p=rail.point
    // Listen from the platform side and rotate through 180 degrees in
    // place. The same rail source should change ears without changing pitch.
    const nx=Math.cos(p.yaw),nz=-Math.sin(p.yaw)
    camera.position.set(p.x+nx*8,p.y+2,p.z+nz*8)
    for (const side of [-1,1]){
      camera.rotation.set(0,p.yaw+(side<0?0:Math.PI),0,'YXZ')
      camera.updateMatrixWorld(true)
      await read(side<0?'left':'right')
    }
    rail.step(34)
    const stop=rail.crossing
    camera.position.set(stop.x+2,stop.y+1.5,stop.z+7)
    camera.lookAt(stop.x,stop.y+1.4,stop.z)
    camera.updateMatrixWorld(true)
    await read('crossing')
    rail.step(42)
    await read('closed')
    const busy=g.traffic.cars.find(c=>c.active&&c.speed>4)
    if(busy){
      const front=busy.route.at(busy.s+14)
      g.car.place(front)
      g.traffic.frame=0
      g.traffic.step(g.car,0,true)
      camera.position.set(front.x,front.y+2,front.z)
      camera.lookAt(busy.x,busy.y+.7,busy.z)
      camera.updateMatrixWorld(true)
      await read('passing')
    }
    s.mix.panners[0].disconnect(first)
    return {readings,quality:stage.quality,model:s.mix.panners[0].panningModel}
  })
  const {readings:r}=survey
  const get=name=>r.find(row=>row.name===name)
  for(const a of r)console.log(a.name,a.room.toFixed(2),a.voices.map(v=>v.gain.toFixed(2)).join(' '),a.rms.map(x=>Math.round(x*10000)))
  assert.equal(survey.model,survey.quality==='performance'?'equalpower':'HRTF')
  assert.ok(get('at335').voices[2].gain>.22)
  assert.ok(get('river').voices[2].variant>.5&&get('river').voices[2].gain>.15)
  assert.ok(get('thiers').room>get('at335').room+.19)
  assert.equal(get('motte').voices[2].gain,0)
  assert.ok(get('gare').voices[0].gain>0)
  const l=get('left'),q=get('right')
  assert.ok(l.voices[0].x<0&&q.voices[0].x>0)
  assert.equal(l.voices[0].pitch,q.voices[0].pitch)
  assert.ok(l.rms[0]>l.rms[1]*1.18&&q.rms[1]>q.rms[0]*1.18)
  assert.ok(get('crossing').voices[1].gain>0)
  assert.equal(get('closed').voices[1].gain,0)
  assert.ok(get('passing').voices.slice(-2).some(v=>v.gain>0&&v.pitch>1))
  if(process.env.QA_CAPTURE==='1'){
    await page.evaluate(async()=>{
      const g=window.langeais
      await g.setShot('garewalk')
      g.playTime=88
      g.hold=false;g.last=performance.now()
    })
    await beginCapture(page)
    await page.waitForTimeout(10200)
    log.audio=await finishCapture(page,out+'/rail.wav')
    console.log(log.audio)
  }
})
