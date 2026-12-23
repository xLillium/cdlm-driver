import {inspect} from './session.mjs'
import {collectFrameTimes} from './frame-times.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {PNG} from 'pngjs'
import assert from 'node:assert/strict'

export const DEFAULT_VIEWS='at1180raincockpit at335 at520nightrain at520rainphoto at850 at1207cockpitnightrain at1345nightrain at1466 at1466dusk thiersnightrain cinema mairie motte mottewalk'.split(' ')

export function parseReferenceArgs(argv,env=process.env){
  if(argv[0]==='--diff'){
    const [,before,after]=argv
    assert.ok(before&&after,'Usage: node qa/reference-views.mjs --diff <before> <after>')
    return {mode:'diff',before,after}
  }
  const names=[]
  let frameStates=null
  let withFrames=false
  const envFrames=(env.QA_WITH_FRAMES||'').trim()
  if(envFrames&&envFrames!=='0'){
    withFrames=true
    if(envFrames!=='1')frameStates=envFrames.split(',').map(s=>s.trim()).filter(Boolean)
  }
  for(const arg of argv){
    if(arg==='--frames'){
      withFrames=true
    }else if(arg.startsWith('--frames=')){
      withFrames=true
      frameStates=arg.slice('--frames='.length).split(',').map(s=>s.trim()).filter(Boolean)
    }else{
      names.push(arg)
    }
  }
  const resolvedViews=names.length?names:DEFAULT_VIEWS
  for(const name of resolvedViews)assert.match(name,/^[a-zA-Z0-9_-]+$/)
  const resolvedFrames=withFrames?(frameStates&&frameStates.length?frameStates:resolvedViews):null
  if(resolvedFrames){
    for(const state of resolvedFrames)assert.match(state,/^[a-zA-Z0-9_-]+$/)
  }
  return {mode:'capture',names:resolvedViews,frameStates:resolvedFrames}
}

export async function collectCombinedFrames(page,frameStates,{
  savedWind,width,height,out,browserVersion='',env=process.env,log
}){
  const fx=await page.evaluate(()=>window.langeais.stage.optics.fx)
  assert.ok(fx,'Post-processing fell back to the basic renderer')
  await page.evaluate(windSpeed=>{
    const g=window.langeais,{stage}=g
    stage.wind.speed.value=windSpeed
  },savedWind)
  const evidence=await collectFrameTimes(page,frameStates,{
    width,height,params:env.QA_PARAM||'',out:env.QA_FRAMES_OUT||out,
    browserVersion,
    isolate:env.QA_ISOLATE||'',count:+(env.QA_FRAMES||96),warm:+(env.QA_WARM||32),
    shots:!!env.QA_SHOTS,strict:env.QA_STRICT==='1',
    errors:log.errors,warnings:log.warnings
  })
  log.frames=evidence.states.map(({state,avgFps,medianMs,p95Ms,worstMs,overBudget,count})=>({
    state,avgFps,medianMs,p95Ms,worstMs,overBudget,count
  }))
  return evidence
}

async function main(){
  const parsed=parseReferenceArgs(process.argv.slice(2),process.env)
  if(parsed.mode==='diff'){
    const {before,after}=parsed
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
  }else await inspect('compare',async({shot,page,log,out,width,height,browser})=>{
    const {names,frameStates}=parsed
    log.names=names
    const savedWind=await page.evaluate(()=>{
      const g=window.langeais,{stage}=g
      const windSpeed=stage.wind.speed.value
      g.hold=true;stage.time=0;stage.wind.speed.value=0
      stage.optics.atmosphere.progress=-1
      stage.coach.last=-Infinity
      return windSpeed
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
    if(frameStates){
      await collectCombinedFrames(page,frameStates,{
        savedWind,width,height,out,browserVersion:browser.version(),env:process.env,log
      })
    }
  })
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  await main()
}
