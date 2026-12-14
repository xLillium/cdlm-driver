import {inspect} from './session.mjs'
import assert from 'node:assert/strict'

// Sample the same moving car and camera with the previous capture, the
// blended result and the new capture. Use the real contact and steering
// path and compare on the same display frame. No timing claims here.
await inspect('coach-motion',async({page,shot,log})=>{
  log.rows=[]
  for(const name of ['at355clean','at1460hoodclean','at1270nightrainclean']){
    await shot(name)
    const result=await page.evaluate(async()=>{
      const g=window.langeais,{stage,controls}=g
      const {coach,canvas}=stage
      const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
      const w=ctx.canvas.width=960,h=ctx.canvas.height=540
      const poll=controls.poll,update=coach.update
      const read=async value=>{
        await tick()
        coach.phase.value=value
        stage.draw()
        ctx.drawImage(canvas,0,0,w,h)
        return ctx.getImageData(0,0,w,h).data
      }
      const rows=[]
      let poses=0
      try{
        controls.poll=()=>({gas:1,brake:0,hand:0,steer:0,lookX:0,lookY:0})
        for(let i=0;i<148;i++){
          await tick()
          const was=coach.captures
          g.hold=false;g.loop(g.last+1000/60);g.hold=true
          if(coach.captures===was)continue
          poses++
          if(i<65||rows.length>=12)continue
          const mix=coach.phase.value
          try{
            coach.update=()=>{}
            const a=await read(1-coach.current),b=await read(mix),c=await read(coach.current)
            let first=0,full=0,high=0,highFull=0
            for(let j=0;j<a.length;j+=4){
              const d=Math.max(Math.abs(a[j]-c[j]),Math.abs(a[j+1]-c[j+1]),Math.abs(a[j+2]-c[j+2]))
              if(d<6)continue
              const jump=Math.max(Math.abs(a[j]-b[j]),Math.abs(a[j+1]-b[j+1]),Math.abs(a[j+2]-b[j+2]))
              full+=d;first+=jump
              if(d>22)highFull++
              if(jump>22)high++
            }
            rows.push({first,full,high,highFull,mix})
          }finally{coach.update=update;coach.phase.value=mix}
        }
        // Real map travel must cut the history. No contribution from
        // the previous street may be visible on first presentation.
        const dest=g.nav.places.find(p=>p.id==='motte')
        const before=coach.captures
        g.travel(dest)
        g.render(.016,controls.poll())
        const jump=[coach.captures-before,coach.phase.value===coach.current,
          coach.origin.value.distanceTo(stage.player.position)]
        return {poses,rows,jump}
      }finally{controls.poll=poll;coach.update=update;g.hold=true}
    })
    log.rows.push({name,...result})
    const t=k=>result.rows.reduce((s,x)=>s+x[k],0)
    console.log(name,result.poses+' refreshes, total delta',t('full'),'to',t('first'),
      'strong pixels',t('highFull'),'to',t('high'),'cut',result.jump)
    assert.ok(result.rows.length>=8)
    assert.ok(t('full')>1200)
    assert.ok(t('first')<t('full')*.69)
    assert.ok(t('high')<t('highFull'))
    assert.equal(result.jump[0],1)
    assert.equal(result.jump[1],true)
    assert.ok(Math.abs(result.jump[2]-1.04)<.001)
  }
})
