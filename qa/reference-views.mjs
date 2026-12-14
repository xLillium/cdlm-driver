import {inspect} from './session.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {PNG} from 'pngjs'
import assert from 'node:assert/strict'

const args=process.argv.slice(2)
if(args[0]==='--diff'){
  const [,before,after]=args
  const report=key=>JSON.parse(readFileSync(join(key,'report.json'),'utf8'))
  const a=report(before),b=report(after)
  assert.equal(a.backend,b.backend)
  assert.ok(a.names.length)
  assert.deepEqual(a.names,b.names)
  const shots=[]
  for(const name of a.names){
    const read=dir=>PNG.sync.read(readFileSync(join(dir,name+'.png')))
    const s=read(before),t=read(after),pixels=s.width*s.height
    assert.deepEqual([s.width,s.height],[t.width,t.height])
    let peak=0,overThreeLevels=0,overOneLevel=0,sum=0,changed=0
    for(let i=0;i<4*pixels;i+=4){
      const diff=Math.max(Math.abs(s.data[i]-t.data[i]),
        Math.abs(s.data[i+1]-t.data[i+1]),Math.abs(s.data[i+2]-t.data[i+2]))
      if(diff)changed++
      sum+=diff
      if(diff>1)overOneLevel++
      if(diff>3)overThreeLevels++
      peak=Math.max(peak,diff)
    }
    shots.push({name,pixels,changed,overOneLevel,overThreeLevels,peak,sum})
  }
  const total=k=>shots.reduce((n,r)=>n+r[k],0)
  const data={renderer:a.backend,views:shots.length,pixels:total('pixels'),changed:total('changed'),
    pixelsOverOneLevel:total('overOneLevel'),pixelsOverThreeLevels:total('overThreeLevels'),
    meanPeakChannelDifference:total('sum')/total('pixels'),peak:Math.max(...shots.map(s=>s.peak))}
  console.log(data)
  writeFileSync(join(after,'differences.json'),JSON.stringify({...data,shots},null,2)+'\n')
  if(process.env.QA_MAX_DELTA)assert.ok(data.peak<=Number(process.env.QA_MAX_DELTA))
}else await inspect('compare',async({shot,page,log,out})=>{
  const names=args.length?args:'at1180raincockpit at335 at520nightrain at520rainphoto at850 at1207cockpitnightrain at1345nightrain at1466 at1466dusk thiersnightrain cinema mairie motte mottewalk'.split(' ')
  for(const name of names)assert.match(name,/^[a-zA-Z0-9_-]+$/)
  log.names=names
  await page.evaluate(()=>{
    const g=window.langeais,{stage}=g
    g.hold=true;stage.time=0;stage.wind.speed.value=0
    stage.optics.atmosphere.progress=-1
    stage.coach.last=-Infinity
  })
  for(const name of names){
    await shot(name)
    const result=await page.evaluate(async name=>{
      const g=window.langeais,{stage}=g,{canvas}=stage
      const fb=document.createElement('canvas')
      fb.width=canvas.width;fb.height=canvas.height
      const ctx=fb.getContext('2d')
      for(let j=0;j<3;j++){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        stage.draw()
      }
      ctx.drawImage(canvas,0,0)
      return fb.toDataURL('image/png').split(',')[1]
    },name)
    writeFileSync(out+'/'+name+'.png',Buffer.from(result,'base64'))
  }
  console.log('Recorded',names.length)
})
