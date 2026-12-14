import {inspect} from './session.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Both captures retain the same cars, lamps, rain field, view, grade and
// camera. Only the projected illumination and RIVE beam response change.
// The brake control isolates the rear lamp pair with a fixed pedal input.
const views={
  bridge:'at402nightrainhood',interior:'at397nightcockpit',dry:'at397night',
  levee:'at779nightrainhood',underpass:'at937nightraincockpit',
  ahead:'at326nightrain',falloux:'at1189nightrain',braking:'at1189nightrain',
  gambetta:'at1438nightrain',shops:'at1466nightrain',
  daylight:'at402hood',empty:'at402nightrainhood'
}
await inspect('passing-views',async({page,out,log,shot})=>{
  await page.evaluate(()=>{
    const g=window.langeais
    g.hold=true;g.stage.time=0;g.stage.wind.speed.value=0
    g.stage.optics.atmosphere.progress=-1
    g.settings.traffic=true;g.settings.hud=false
  })
  log.views=[]
  const requested=process.argv.slice(2)
  for(const name of requested.length?requested:Object.keys(views)){
    assert.ok(views[name],name)
    await shot(views[name]+'clean')
    const row=await page.evaluate(async name=>{
      const g=window.langeais,{stage,model,civilians,car}=g
      const {passing,canvas}=stage
      const input={lookX:0,lookY:0,steer:0,brake:0,gas:0}
      const off=name==='empty',day=name==='daylight',brake=name==='braking'
      const original=g.lightSwitch
      if(off)g.lightSwitch=false
      const fb=document.createElement('canvas')
      fb.width=canvas.width;fb.height=canvas.height
      const ctx=fb.getContext('2d',{willReadFrequently:true})
      ctx.globalCompositeOperation='copy'
      const {width:w,height:h}=fb
      const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      g.arrange(0,input)
      if(off)civilians.update(0,car,{near:[]})
      const {active}=civilians
      const distance=a=>Math.hypot(model.root.position.x-a.x,model.root.position.z-a.z)
      const agents=Array.from(active.keys()).sort((a,b)=>distance(a)-distance(b))
      const first=agents[0]
      const pedals=agents.map(v=>v.brake)
      if(day)for(const v of agents){v.brake=0;active.get(v).update(v,0)}
      for(let j=0;j<4;j++){await tick();stage.draw()}
      const capture=async on=>{
        if(brake){
          if(!first||distance(first)>22)throw Error('No car ahead')
          first.brake=+on
          active.get(first).update(first,0)
        }
        passing.enabled=brake||on
        passing.update(active)
        for(let i=0;i<2;i++){await tick();stage.draw()}
        const {calls,tris,programs}=stage.stats
        ctx.drawImage(canvas,0,0)
        return {jpg:fb.toDataURL('image/jpeg',.98).split(',')[1],pixels:ctx.getImageData(0,0,w,h).data,
          calls,tris,programs,emitters:passing.count.value}
      }
      const a=await capture(false),b=await capture(true),c=await capture(true)
      const lights=passing.active.map((v,i)=>[v.id,+distance(v).toFixed(2),!!v.lights,!!v.brake,
        ...[2,3].map(j=>+passing.data[4*i+j].w.toFixed(3))])
      let visible=0,unstable=0,brighter=0,dimmer=0,peak=0,redder=0
      for(let i=0;i<a.pixels.length;i+=4){
        let max=0,again=0
        for(let j=i;j<i+3;j++){
          max=Math.max(max,Math.abs(a.pixels[j]-b.pixels[j]))
          again=Math.max(again,Math.abs(b.pixels[j]-c.pixels[j]))
        }
        peak=Math.max(peak,max)
        visible+=max>4
        unstable+=again>1
        brighter+=b.pixels[i+1]-a.pixels[i+1]>8
        dimmer+=a.pixels[i+1]-b.pixels[i+1]>8
        redder+=b.pixels[i]-a.pixels[i]>(b.pixels[i+1]-a.pixels[i+1])+14
      }
      for(const [i,v] of agents.entries())v.brake=pedals[i]
      g.lightSwitch=original
      return {street:car.road?.way.name,lights,visible,unstable,peak,brighter,dimmer,redder,
        quality:stage.quality,original:a.jpg,lit:b.jpg,draws:[a.calls,b.calls],tris:[a.tris,b.tris],
        emitters:[a.emitters,b.emitters],programs:[a.programs,b.programs]}
    },name)
    for(const key of ['original','lit']){
      writeFileSync(out+'/'+name+'-'+key+'.jpg',Buffer.from(row[key],'base64'))
      delete row[key]
    }
    log.views.push({name,state:views[name],...row})
    console.log(name,row.emitters.join('/'),row.visible,'pixels over four values, unstable',row.unstable,
      'brighter',row.brighter,'dimmer',row.dimmer,'redder',row.redder,'draws',row.draws)
  }
  for(const r of log.views){
    assert.equal(r.draws[0],r.draws[1],r.name+' draws')
    assert.equal(r.tris[0],r.tris[1],r.name+' triangles')
    assert.equal(r.programs[0],r.programs[1],r.name+' programs')
    assert.equal(r.unstable,0,r.name+' repeated view')
    if(['daylight','empty'].includes(r.name)){
      assert.equal(r.emitters[1],0)
      assert.ok(r.peak<=1,r.name+' pixels changed')
    }else{
      if(['bridge','underpass','interior'].includes(r.name))assert.ok(r.brighter>3000,r.name)
      if(r.name==='braking')assert.ok(r.redder>220)
      assert.ok(r.visible>300,r.name)
    }
  }
})
