import {inspect} from './session.mjs'
import assert from 'node:assert/strict'

// Alternating short blocks in one renderer keep camera, world, CPU clocks
// and browser lifetime comparable. Skip the transition itself and include
// both AB and BA orderings. Use drivetime.mjs separately for real frame times.
const kind=process.env.QA_PAIR||'solar'
if(['details','finishes','maps'].includes(kind))process.env.QA_PARAM=(process.env.QA_PARAM||'')+'&details='+kind
if(kind==='solar')process.env.QA_PARAM=(process.env.QA_PARAM||'')+'&solar=inspect'
await inspect('paired',async({page,shot,log})=>{
  const names=process.argv.slice(2)
  if(!names.length)names.push('at1334nightrain','at1466','thiers')
  if(kind==='audio')await page.keyboard.press('Enter')
  log.kind=kind
  log.rows=[]
  const frames=+(process.env.QA_BLOCK||36)
  const repeats=+(process.env.QA_REPEAT||4)
  for(const name of names){
    await shot(name)
    const result=await page.evaluate(async({kind,frames,repeats})=>{
      const g=window.langeais,{stage}=g
      const {mist}=stage
      const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      if(kind==='mist'||kind==='drops'){
        const {controls}=g,original=controls.poll
        // Recreate the same contact trail on a straight, then freeze it.
        controls.poll=()=>({steer:0,lookX:0,lookY:0,brake:0,gas:1,hand:0})
        try{
          for(let i=0;i<165;i++){
            await tick()
            g.hold=false;g.loop(g.last+1000/60);g.hold=true
          }
        }finally{controls.poll=original;g.hold=true}
        if(!mist.pool.count||kind==='drops'&&!mist.spray.mesh.visible)throw Error('Use a rainy straight for the plume pair')
      }
      const preview=mist.preview.visible,alpha=mist.alpha.value,drops=mist.spray.mesh.visible
      const apply=active=>{
        switch(kind){
          case 'lens':stage.optics.lens.active=active;stage.optics.lens.radius.value=10.4;break
          case 'region':for(const row of stage.region.rows)row.enabled=active;break
          case 'maps':case 'finishes':stage.architecture.enable(active);break
          case 'details':stage.details.enable(active);break
          case 'cabin':g.model.cabin.enable(active);break
          case 'traffic':g.civilians.useBatches(active);break
          case 'instances':stage.cullInstances(active);break
          case 'audio':return active?g.sound.ctx.resume():g.sound.ctx.suspend()
          case 'coach':stage.coach.enabled=active;break
          case 'solar':stage.solar.enable(active);break
          case 'mist':mist.alpha.value=active?alpha:0;mist.preview.visible=active&&preview;break
          case 'drops':mist.spray.mesh.visible=active&&drops;break
          default:throw Error('Unknown A/B pair '+kind)
        }
      }
      const blocks=[]
      const run=async(active,n)=>{
        await apply(active)
        const cpu=[],interval=[]
        let previous=0
        for(let i=0;i<5+n;i++){
          const t=await tick()
          if(kind==='coach'&&active)stage.coach.last=-Infinity
          const begin=performance.now()
          if(kind==='audio'&&active)g.sound.update(g,previous?(t-previous)*.001:1/60)
          stage.draw()
          const dt=performance.now()-begin
          if(i>=5){cpu.push(+dt.toFixed(2));interval.push(+(t-previous).toFixed(2))}
          previous=t
        }
        const {calls,tris}=stage.stats
        return {active,cpu,interval,calls,tris}
      }
      try{
        await run(false,12);await run(true,12)
        for(let j=0;j<repeats;j++){
          for(const active of [false,true,true,false])blocks.push(await run(active,frames))
        }
      }finally{await apply(true)}
      return blocks
    },{kind,frames,repeats})
    const means=a=>a.reduce((sum,n)=>sum+n,0)/a.length
    const stats=a=>{
      a.sort((x,y)=>x-y)
      return [a[Math.floor(a.length*.50)],+means(a).toFixed(3),a[Math.floor(a.length*.95)]]
    }
    const summary=[false,true].map(active=>{
      const blocks=result.filter(b=>b.active===active)
      return {cpu:stats(blocks.flatMap(b=>b.cpu)),ms:stats(blocks.flatMap(b=>b.interval)),
        calls:blocks[0].calls,tris:blocks[0].tris}
    })
    log.rows.push({name,summary,result})
    console.log(name,kind,'CPU median, mean and p95 in ms, calls',...summary.map(s=>[...s.cpu,s.calls]))
    if(kind==='audio')console.log('Audio off and on, frame intervals in ms',summary.map(s=>s.ms))
    if(kind==='region'||kind==='solar'||kind==='audio'||kind==='details'||kind==='finishes'||kind==='maps')assert.equal(summary[0].tris,summary[1].tris)
  }
})
